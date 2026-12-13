/* ════════════════════════════════════════════════════════════════════════
   VERCEL SERVERLESS ENTRY — every `/api/*` request lands here (see the
   rewrite in vercel.json). It is the SAME Express app the self-hosted server
   builds (`server/src/app.ts` → `createApp`), started with `serveClient:
   false` because the CDN serves `client/dist` on Vercel.

   `vercel.json` already referenced this file; it was missing from the tree,
   so a Vercel deploy would have answered 404 for every API call. The build
   command compiles `server/dist` first, and `includeFiles` ships it with the
   function.

   The database connection is opened once per warm instance and reused, so a
   request never waits for a second connect after the instance is warm.
   ════════════════════════════════════════════════════════════════════════ */

import { createApp } from '../server/dist/app.js';
import { connectDB } from '../server/dist/config/db.js';

const app = createApp({ serveClient: false });

let connection = null;

export default async function handler(req, res) {
  if (!connection) connection = connectDB();
  try {
    await connection;
  } catch (err) {
    /* a cold instance that cannot reach the database must fail loudly, not
       with a blank 500: the client shows this message verbatim */
    connection = null;
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'اتصال به پایگاه داده برقرار نشد', detail: String(err?.message ?? err) }));
    return;
  }
  return app(req, res);
}
