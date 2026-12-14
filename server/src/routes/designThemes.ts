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

async function owned(req: AuthRequest) {
  const theme = await DesignTheme.findOne(identity(req)).lean();
  if (!theme) throw new ApiError(404, 'تم پیدا نشد.');
  if (version.parse(req.body.version) !== (theme.version ?? 1)) throw conflict();
  return theme;
}

function fromInput(input: z.infer<typeof fields>) {
  const design = portableDesign(input.design, input.includeText);
  return { name: input.name, description: input.description, design,
    basedOnPreset: design.preset, constraints: sanitizeConstraints(input.constraints) };
}

router.get('/', asyncHandler(async (req: AuthRequest, res) => {
  const themes = await DesignTheme.find({ ownerId: req.user!.id }).sort({ updatedAt: -1 }).lean();
  res.json({ themes });
}));

router.post('/', asyncHandler(async (req: AuthRequest, res) => {
  const data = fromInput(fields.parse(req.body));
  const theme = await DesignTheme.create({ ...data, ownerId: req.user!.id });
  res.status(201).json({ theme });
}));

router.post('/:id/duplicate', asyncHandler(async (req: AuthRequest, res) => {
  const source = await owned(req);
  const theme = await DesignTheme.create({
    ownerId: req.user!.id, name: name.parse(req.body.name), description: source.description,
    design: source.design, basedOnPreset: source.basedOnPreset, constraints: source.constraints,
  });
  res.status(201).json({ theme });
}));

router.patch('/:id', asyncHandler(async (req: AuthRequest, res) => {
  const source = await owned(req);
  const data = req.body.design !== undefined ? fromInput(fields.parse(req.body))
    : fields.pick({ name: true, description: true }).partial().parse(req.body);
  if (!Object.keys(data).length) throw new ApiError(400, 'تغییری انتخاب نشده است.');
  const theme = await DesignTheme.findOneAndUpdate(
    { ...identity(req), version: source.version },
    { $set: data, $inc: { version: 1 },
      ...('design' in data && !('constraints' in data && data.constraints) ? { $unset: { constraints: 1 } } : {}) },
    { new: true, runValidators: true });
  if (!theme) throw conflict();
  res.json({ theme });
}));

router.delete('/:id', asyncHandler(async (req: AuthRequest, res) => {
  const source = await owned(req);
  const result = await DesignTheme.deleteOne({ ...identity(req), version: source.version });
  if (!result.deletedCount) throw conflict();
  res.sendStatus(204);
}));

export default router;
