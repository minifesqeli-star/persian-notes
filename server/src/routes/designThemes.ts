import { Note } from '../models/Note.js';
import { Version } from '../models/Version.js';
import { assertNoteDocumentWritable, maybeCreateVersion } from './notes.js';
import { copyThemeFields } from '../services/ai/notes/themeCopy.js';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { ApiError, asyncHandler } from '../middleware/error.js';
import { DesignTheme } from '../models/DesignTheme.js';
import { portableDesign } from '../services/ai/notes/theme.js';
import { sanitizeConstraints } from '../services/ai/notes/designElements.js';

const router = Router();
router.use(requireAuth);
const name = z.string().trim().min(1).max(72);
const id = z.string().regex(/^[a-f0-9]{24}$/i);
const version = z.number().int().positive();
const fields = z.object({
  name, description: z.string().trim().max(256).default(''),
  design: z.record(z.unknown()), includeText: z.boolean().default(false),
  constraints: z.record(z.unknown()).optional(),
});
const conflict = () => new ApiError(409, 'تم تغییر کرده است. فهرست را دوباره بارگیری کنید.');
function identity(req: AuthRequest) {
  return { _id: id.parse(req.params.id), ownerId: req.user!.id };
}

function snapshot(t: Record<string, any>) {
  const {name,description,design,basedOnPreset,constraints,updatedAt} = t;
  const schemaVersion = t.schemaVersion ?? 1;
  const version = t.version ?? 1;
  const compatible = schemaVersion === 1 && (design?.designVersion ?? 1) <= 2 && (design?.layout?.version ?? 1) === 1;
  return { name, description, basedOnPreset, updatedAt, schemaVersion, version, compatible,
    design: compatible ? design : {}, constraints: compatible ? constraints : undefined };
}

function checkSchema(t: Record<string, unknown>) {
  if (!snapshot(t).compatible) throw new ApiError(422,'نسخهٔ این تم با برنامه سازگار نیست.');
}

function atVersion(req: AuthRequest, expected: number) {
  const filter = identity(req);
  return expected === 1
    ? { ...filter, $or: [{version:1},{version:{$exists:false}}] }
    : { ...filter, version:expected };
}

async function owned(req: AuthRequest) {
  const theme = await DesignTheme.findOne(identity(req)).lean();
  if (!theme) throw new ApiError(404, 'تم پیدا نشد.');
  if (version.parse(req.body.version) !== (theme.version ?? 1)) throw conflict();
  return theme;
}

function fromInput(input: z.infer<typeof fields>) {
  checkSchema(input);
  const design = portableDesign(input.design, input.includeText);
  return { name: input.name, description: input.description, design,
    basedOnPreset: design.preset, constraints: sanitizeConstraints(input.constraints) };
}

router.get('/', asyncHandler(async (req: AuthRequest, res) => {
  const themes = await DesignTheme.find({ ownerId: req.user!.id }).sort({ updatedAt: -1 }).lean();
  res.json({ themes:themes.map(t=>({...t,...snapshot(t)})) });
}));

router.post('/', asyncHandler(async (req: AuthRequest, res) => {
  const data = fromInput(fields.parse(req.body));
  const theme = await DesignTheme.create({ ...data, ownerId: req.user!.id });
  res.status(201).json({ theme });
}));

router.post('/:id/duplicate', asyncHandler(async (req: AuthRequest, res) => {
  const source = await owned(req);
  checkSchema(source);
  const theme = await DesignTheme.create({
    ownerId: req.user!.id, name: name.parse(req.body.name), description: source.description,
    design: source.design, basedOnPreset: source.basedOnPreset, constraints: source.constraints,
  });
  res.status(201).json({ theme });
}));

// Revision and its predecessor are written in one document-level CAS.
// Bounded history keeps even the largest validated snapshots under Mongo's limit.
async function revise(req: AuthRequest, source: Awaited<ReturnType<typeof owned>>, data: Record<string,unknown>) {
  checkSchema(source);
  const number = source.version ?? 1;
  const unset:Record<string,1> = {};
  if (data.design) {
    for (const key of ['constraints','basedOnPreset']) {
      if (data[key] === undefined) {delete data[key];unset[key]=1;}
    }
  }
  const theme = await DesignTheme.findOneAndUpdate(
    atVersion(req, number), {
      $set: { ...data, schemaVersion:1, version:number+1 },
      $push: { history: { $each:[snapshot(source)], $slice:-30 } },
      ...(Object.keys(unset).length ? {$unset:unset} : {}),
    }, { new:true, runValidators:true });
  if (!theme) throw conflict();
  return theme;
}

router.patch('/:id', asyncHandler(async (req: AuthRequest, res) => {
  const source = await owned(req);
  const data = req.body.design !== undefined ? fromInput(fields.parse(req.body))
    : fields.pick({ name: true, description: true }).partial().parse(req.body);
  if (!Object.keys(data).length) throw new ApiError(400, 'تغییری انتخاب نشده است.');
  res.json({ theme: await revise(req,source,data) });
}));

router.get('/:id/history', asyncHandler(async (req:AuthRequest,res)=>{
  const t = await DesignTheme.findOne(identity(req)).select('+history').lean();
  if (!t) throw new ApiError(404,'تم پیدا نشد.');
  res.json({ history: (t.history ?? []).map(snapshot).reverse() });
}));

router.post('/:id/restore', asyncHandler(async (req:AuthRequest,res)=>{
  const source = await owned(req);
  const target = version.parse(req.body.restoreVersion);
  const stored = await DesignTheme.findOne(atVersion(req,source.version ?? 1)).select('+history').lean();
  if (!stored) throw conflict();
  const entry = stored.history?.find(h=>h.version === target);
  if (!entry) throw new ApiError(404,'نسخهٔ موردنظر پیدا نشد.');
  checkSchema(entry);
  res.json({ theme: await revise(req,source,fromInput(fields.parse({...entry,constraints:entry.constraints ?? undefined,includeText:true}))) });
}));

router.delete('/:id', asyncHandler(async (req: AuthRequest, res) => {
  const source = await owned(req);
  const result = await DesignTheme.deleteOne(atVersion(req,source.version ?? 1));
  if (!result.deletedCount) throw conflict();
  res.sendStatus(204);
}));

// One conditional write per selected document. A stale note is never
// overwritten and failed rows can be retried independently.
const change = z.object({
  noteId:id, revision:z.number().int().min(0),
  paths:z.array(z.string().max(128)).min(1).max(900),
  full:z.boolean().default(false),
  positions:z.array(z.object({x:z.number().finite(),y:z.number().finite()})).optional(),
});
async function destination(req:AuthRequest, noteId:string, revision:number) {
  const match = {_id:noteId,userId:req.user!.id,trashed:false,groupId:null,
    ...(revision ? {revision} : {$or:[{revision:0},{revision:{$exists:false}}]})};
  const note = await Note.findOne(match);
  if (!note) throw new ApiError(409,'جزوه در دسترس نیست یا تغییر کرده است. فهرست را تازه کنید.');
  assertNoteDocumentWritable(note);
  return {match,note,content:note.content as Record<string,any>};
}

router.post('/:id/apply',asyncHandler(async (req:AuthRequest,res)=>{
  const source = await owned(req);
  checkSchema(source);
  const input = change.parse(req.body);
  const {match,note,content} = await destination(req,input.noteId,input.revision);
  const design = copyThemeFields(content.noteDesign ?? {},source.design,input.paths,input.full);
  const set:Record<string,unknown> = {'content.noteDesign':design};
  const floats = content.floatingElements ?? [];
  if (input.paths.includes('layout') && floats.length) {
    if (input.positions?.length!==floats.length) throw new ApiError(409,'جای اشیای شناور را دوباره بررسی کنید.');
    set['content.floatingElements']=floats.map((f:object,i:number)=>({...f,...input.positions![i]}));
  }
  await maybeCreateVersion(input.noteId,req.user!.id,note.title,content,note.html,note.wordCount,'پیش از تغییر تم',true);
  const backup = await Version.findOne({noteId:note._id,userId:req.user!.id}).sort({createdAt:-1});
  if (!backup || JSON.stringify(backup.content)!==JSON.stringify(content))
    throw new ApiError(409,'ذخیرهٔ نسخهٔ پشتیبان ممکن نشد.');
  const result = await Note.updateOne(match,{$set:set,$inc:{revision:1}});
  if (!result.modifiedCount) throw new ApiError(409,'این جزوه تغییر کرده است.');
  res.json({revision:input.revision+1,backupId:backup._id});
}));

router.post('/undo',asyncHandler(async(req:AuthRequest,res)=>{
  const input = change.pick({noteId:true,revision:true}).extend({backupId:id}).parse(req.body);
  const {match,content} = await destination(req,input.noteId,input.revision);
  const backup = await Version.findOne({_id:input.backupId,noteId:input.noteId,userId:req.user!.id});
  if (!backup) throw new ApiError(404,'نسخهٔ پشتیبان پیدا نشد.');
  const previous = backup.content as Record<string,any>;
  const before = previous.noteDesign;
  const shapes = (list:Record<string,unknown>[] = []) => list.map(({x,y,...rest})=>rest);
  if (JSON.stringify(shapes(previous.floatingElements))!==JSON.stringify(shapes(content.floatingElements)))
    throw new ApiError(409,'اشیای شناور جزوه تغییر کرده‌اند.');
  if (JSON.stringify(before?.constraints)!==JSON.stringify(content.noteDesign?.constraints) ||
      JSON.stringify(previous.content)!==JSON.stringify(content.content) ||
      JSON.stringify(before?.overrides)!==JSON.stringify(content.noteDesign?.overrides))
    throw new ApiError(409,'بازگردانی با تغییرات تازهٔ جزوه تداخل دارد.');
  const set:Record<string,unknown>={};
  if (before) set['content.noteDesign']=before;
  if (previous.floatingElements) set['content.floatingElements']=previous.floatingElements;
  const result = await Note.updateOne(match,{$set:set,$inc:{revision:1},...(!before?{$unset:{'content.noteDesign':1}}:{})});
  if (!result.modifiedCount) throw new ApiError(409,'این جزوه تغییر کرده است.');
  res.sendStatus(204);
}));

export default router;
