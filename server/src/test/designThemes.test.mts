import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import express from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

process.env.EMAIL_VERIFICATION = 'false';
process.env.AI_PROVIDER = 'local';
const app = express();
const path = '/api/design-themes';
let db: MongoMemoryServer;
let owner: string, other: string;
before(async () => {
  db = await MongoMemoryServer.create();
  await mongoose.connect(db.getUri());
  app.use(express.json());
  app.use('/api/auth', (await import('../routes/auth.js')).default);
  app.use('/api/notes',(await import('../routes/notes.js')).default);
  app.use(path, (await import('../routes/designThemes.js')).default);
  app.use((await import('../middleware/error.js')).errorHandler);
  async function register(n: number) {
    const { body } = await request(app).post('/api/auth/register')
      .send({ name:'Sampa', email:'theme' + n + '@example.org', password:'Test-Only-123' }).expect(201);
    return 'Bearer ' + body.token;
  }
  owner = await register(1);
  other = await register(2);
});
after(async () => { await mongoose.disconnect(); await db?.stop(); });

const input = { name:'درس اول', design:{
  preset:'exam', typography:{ fontSize:18 }, overrides:{}, designMeta:{ lastRevision:4 },
  content:'private', border:{ headerLabel:'private', thickness:2 },
  layout:{ size:{ preset:'A5' }, header:{ enabled:true,text:'private' } },
} };

test('portable design, private ownership, independent copies, optimistic updates and deletion', async () => {
  await request(app).get(path).expect(401);
  const { body:{ theme } } = await request(app).post(path).set('Authorization', owner).send(input).expect(201);
  const url = path + '/' + theme._id;
  assert.equal(theme.design.layout.size.widthMm, 148);
  assert.equal(theme.design.layout.header.enabled, false);
  assert.equal(theme.version, 1);
  assert.doesNotMatch(JSON.stringify(theme), /private|designMeta|overrides/);
  const hidden = await request(app).get(path).set('Authorization', other).expect(200);
  assert.deepEqual(hidden.body.themes, []);
  await request(app).patch(url).set('Authorization', other).send({name:'x',version:1}).expect(404);
  await request(app).delete(url).set('Authorization', other).send({version:1}).expect(404);
  const copy = await request(app).post(url + '/duplicate').set('Authorization', owner).send({name:'copy',version:1}).expect(201);
  assert.notEqual(copy.body.theme._id, theme._id);
  await request(app).patch(url).set('Authorization', owner).send({name:'new',version:1}).expect(200);
  await request(app).patch(url).set('Authorization', owner).send({name:'stale',version:1}).expect(409);
  await request(app).delete(url).set('Authorization', owner).send({version:2}).expect(204);
  const list = await request(app).get(path).set('Authorization', owner).expect(200);
  assert.deepEqual(list.body.themes.map((t: {name:string}) => t.name), ['copy']);
});

test('accepts header text by explicit choice and rejects empty designs', async () => {
  await request(app).post(path).set('Authorization', owner).send({ name:'bad', design:{content:1} }).expect(400);
  const result = await request(app).post(path).set('Authorization', owner).send({...input,includeText:true}).expect(201);
  assert.equal(result.body.theme.design.layout.header.text, 'private');
});

test('revision snapshots are private, restorable and never overwrite a concurrent change',async()=>{
  const {body:{theme}} = await request(app).post(path).set('Authorization',owner).send(input).expect(201);
  const url = path + '/' + theme._id;
  await request(app).patch(url).set('Authorization',owner)
    .send({...input,name:'second',version:1,design:{typography:{fontSize:14}}}).expect(200);
  await request(app).get(url+'/history').set('Authorization',other).expect(404);
  const {body:{history}} = await request(app).get(url+'/history').set('Authorization',owner).expect(200);
  assert.equal(history[0].version,1);
  const restore = () => request(app).post(url+'/restore').set('Authorization',owner).send({version:2,restoreVersion:1});
  const restored = await restore(); assert.equal(restored.status,200,JSON.stringify(restored.body));
  assert.equal(restored.body.theme.version,3);
  assert.equal(restored.body.theme.name,input.name);
  assert.equal(restored.body.theme.design.typography.fontSize,18);
  await restore().expect(409);
  await request(app).patch(url).set('Authorization',owner)
    .send({...input,version:3,design:{designVersion:9,typography:{fontSize:15}}}).expect(422);
  const result = await request(app).get(url+'/history').set('Authorization',owner).expect(200);
  assert.equal(result.body.history.length,2);
});

test('two selected notes change, third untouched, safe retry, conflict and rollback',async()=>{
  const {body:{theme}} = await request(app).post(path).set('Authorization',owner).send(input).expect(201);
  const target = path+'/'+theme._id+'/apply';
  const create = async () => {
    const {body:{note}} = await request(app).post('/api/notes').set('Authorization',owner)
      .send({title:'مثال',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'جزوه'}]}]}}).expect(201);
    return note;
  };
  const notes = await Promise.all([create(),create(),create()]);
  const load = async (n:{_id:string}) => (await request(app).get('/api/notes/'+n._id).set('Authorization',owner)).body.note;
  const apply = (i:number) => request(app).post(target).set('Authorization',owner).send({
    noteId:notes[i]._id,version:1,revision:0,paths:['typography.fontSize','layout'],full:true});
  const first = await apply(0);
  assert.equal(first.status,200,JSON.stringify(first.body));
  await apply(1).expect(200);
  await apply(1).expect(409);
  for (const n of notes.slice(0,2)) {
    const changed = await load(n);
    assert.deepEqual(changed.content.content,n.content.content);
    assert.equal(changed.content.noteDesign.typography.fontSize,18);
    assert.equal(changed.content.noteDesign.layout.size.preset,'A5');
    assert.equal(changed.revision,1);
  }
  assert.deepEqual((await load(notes[2])).content,notes[2].content);
  const undo = {noteId:notes[0]._id,...first.body};
  await request(app).post(path+'/undo').set('Authorization',other).send(undo).expect(409);
  await request(app).post(path+'/undo').set('Authorization',owner).send(undo).expect(204);
  assert.deepEqual((await load(notes[0])).content,notes[0].content);
  await request(app).post(path+'/undo').set('Authorization',owner).send(undo).expect(409);
});
