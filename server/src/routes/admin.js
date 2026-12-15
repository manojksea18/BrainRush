import { Router } from 'express';
import { User } from '../models/User.js';
import { Source } from '../models/Source.js';
import { VerifiedFact, FACT_STATUSES } from '../models/VerifiedFact.js';
import { JobLog } from '../models/JobLog.js';
import { GeneratedQuestion, QUESTION_STATUSES, QUESTION_TYPES } from '../models/GeneratedQuestion.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();
router.use(requireRole('admin'));

const pageParams = (q) => {
  const page = Math.max(1, Number(q.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 20));
  return { page, limit, skip: (page - 1) * limit };
};
// Only plain strings reach Mongo filters (blocks operator injection like ?status[$ne]=x).
const str = (v) => (typeof v === 'string' && v ? v : undefined);

async function paginate(Model, filter, sort, q, map = (d) => d) {
  const { page, limit, skip } = pageParams(q);
  const [items, total] = await Promise.all([
    Model.find(filter).sort(sort).skip(skip).limit(limit),
    Model.countDocuments(filter),
  ]);
  return { items: items.map(map), page, limit, total };
}

router.get('/users', async (req, res) => {
  res.json(await paginate(User, {}, { createdAt: -1 }, req.query, (u) => u.toPublic()));
});

router.get('/sources', async (_req, res) => {
  res.json({ items: await Source.find().sort({ sourceId: 1 }).lean() });
});

router.get('/facts', async (req, res) => {
  const status = str(req.query.status);
  if (status && !FACT_STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status' });
  const filter = Object.fromEntries(
    Object.entries({
      verificationStatus: status,
      category: str(req.query.category),
      predicate: str(req.query.predicate),
      subjectType: str(req.query.subjectType),
    }).filter(([, v]) => v)
  );
  res.json(await paginate(VerifiedFact, filter, { updatedAt: -1 }, req.query));
});

router.get('/facts/summary', async (_req, res) => {
  const rows = await VerifiedFact.aggregate([
    { $group: { _id: { category: '$category', predicate: '$predicate', status: '$verificationStatus' }, n: { $sum: 1 } } },
  ]);
  res.json({ items: rows.map(({ _id, n }) => ({ ..._id, count: n })) });
});

router.get('/jobs', async (req, res) => {
  const filter = Object.fromEntries(
    Object.entries({ queue: str(req.query.queue), status: str(req.query.status) }).filter(([, v]) => v)
  );
  res.json(await paginate(JobLog, filter, { createdAt: -1 }, req.query));
});

router.get('/questions', async (req, res) => {
  const status = str(req.query.status);
  const type = str(req.query.type);
  if (status && !QUESTION_STATUSES.includes(status)) return res.status(400).json({ error: 'Unknown status' });
  if (type && !QUESTION_TYPES.includes(type)) return res.status(400).json({ error: 'Unknown type' });
  const filter = Object.fromEntries(
    Object.entries({ status, type, category: str(req.query.category), predicate: str(req.query.predicate) }).filter(([, v]) => v)
  );
  res.json(await paginate(GeneratedQuestion, filter, { createdAt: -1 }, req.query));
});

// Admins may take generated content out of play, but can never create or edit questions.
router.patch('/questions/:id', async (req, res) => {
  const { status, reason } = req.body ?? {};
  if (!['REJECTED', 'QUARANTINED'].includes(status)) return res.status(400).json({ error: 'status must be REJECTED or QUARANTINED' });
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(404).json({ error: 'Not found' });
  const q = await GeneratedQuestion.findByIdAndUpdate(
    req.params.id,
    {
      $set: { status, statusReason: `Admin ${req.user.username}: ${typeof reason === 'string' ? reason.slice(0, 200) : 'no reason given'}` },
      ...(status === 'QUARANTINED' && { $unset: { activeFingerprint: 1 } }),
    },
    { returnDocument: 'after' }
  );
  if (!q) return res.status(404).json({ error: 'Not found' });
  res.json({ item: q });
});

export default router;
