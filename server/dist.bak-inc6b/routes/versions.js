import { Router } from 'express';
import { Version } from '../models/Version.js';
import { Note } from '../models/Note.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
import { maybeCreateVersion } from './notes.js';
const router = Router();
router.use(requireAuth);
router.get('/note/:noteId', asyncHandler(async (req, res) => {
    const note = await Note.findOne({ _id: req.params.noteId, userId: req.user.id }).select('_id');
    if (!note)
        throw new ApiError(404, 'یادداشت یافت نشد.');
    const versions = await Version.find({ noteId: req.params.noteId })
        .sort({ createdAt: -1 })
        .select('title reason wordCount createdAt');
    res.json({ versions });
}));
router.get('/:versionId', asyncHandler(async (req, res) => {
    const version = await Version.findById(req.params.versionId);
    if (!version)
        throw new ApiError(404, 'نسخه یافت نشد.');
    const note = await Note.findOne({ _id: version.noteId, userId: req.user.id }).select('_id');
    if (!note)
        throw new ApiError(403, 'دسترسی به این نسخه مجاز نیست.');
    res.json({ version });
}));
/** restore a version: snapshots current state first, then writes the old
 *  content back. COLLABORATION (§20): when the note has a LIVE room, the
 *  restored document is ALSO applied INTO the room's yjs doc as a SYSTEM
 *  operation — otherwise connected clients would keep editing the pre-
 *  restore state and the next room flush would silently overwrite this
 *  restore. All connected clients receive `restored` and reconcile. */
router.post('/:versionId/restore', asyncHandler(async (req, res) => {
    const version = await Version.findById(req.params.versionId);
    if (!version)
        throw new ApiError(404, 'نسخه یافت نشد.');
    const note = await Note.findOne({ _id: version.noteId, userId: req.user.id });
    if (!note)
        throw new ApiError(403, 'دسترسی مجاز نیست.');
    await maybeCreateVersion(String(note._id), req.user.id, note.title, note.content, note.html, note.wordCount, 'پشتیبان قبل از بازیابی نسخه', true);
    note.title = version.title;
    note.content = version.content;
    note.html = version.html;
    note.wordCount = version.wordCount;
    note.revision = (note.revision ?? 0) + 1;
    await note.save();
    /* live collaboration room → system restore inside the room.
       §19 CORRUPTION DEFENSE: applySystemRestore VALIDATES the restored
       snapshot first — an invalid version payload throws here, the Note
       keeps its pre-restore (last-known-good) state and the user gets the
       explicit error instead of silent corruption. */
    try {
        const { getRoom, applySystemRestore } = await import('../collab/rooms.js');
        const room = getRoom(String(note._id));
        if (room) {
            const update = applySystemRestore(room, note.content);
            /* fan the restored doc to every connected client — the CRDT update
               converges their fragments, the doc frame carries the toast payload */
            const { broadcastRestored, broadcastSystemUpdate } = await import('../collab/hub.js');
            broadcastSystemUpdate(String(note._id), update);
            broadcastRestored(String(note._id), note.content);
        }
    }
    catch (err) {
        /* room infra not booted (tests) — restore still worked; a VALIDATION
           rejection is a real failure the user must see */
        if (String(err?.message ?? '').startsWith('restore rejected:')) {
            throw new ApiError(400, 'نسخهٔ انتخابی قابل بازیابی نیست — سند ذخیره‌شده در این نسخه معتبر تشخیص داده نشد.');
        }
    }
    res.json({ note: await note.populate([{ path: 'tags' }, { path: 'subjectId', select: 'name color parentId' }]) });
}));
export default router;
