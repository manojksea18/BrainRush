// Runs question generation -> validation -> publishing once, in-process, without Redis.
// Uses OpenAI when OPENAI_API_KEY and OPENAI_MODEL are set, otherwise template wording.
import { connectDb, disconnectDb } from '../src/db.js';
import { GeneratedQuestion } from '../src/models/GeneratedQuestion.js';
import { useInlineQueue } from '../src/jobs/inline.js';
import { generateQuestions } from '../src/jobs/question-generation.js';

await connectDb(process.env.MONGODB_URI);
useInlineQueue();
const r = await generateQuestions({ id: `manual-${Date.now()}`, data: {} });
console.log(`planned ${r.planned}, inserted ${r.inserted}${r.ai ? `, AI tokens in/out ${r.ai.inputTokens}/${r.ai.outputTokens}` : ' (template wording)'}`);

const summary = await GeneratedQuestion.aggregate([
  { $group: { _id: { predicate: '$predicate', type: '$type', status: '$status' }, n: { $sum: 1 } } },
  { $sort: { '_id.predicate': 1, '_id.type': 1, '_id.status': 1 } },
]);
console.table(summary.map(({ _id, n }) => ({ ..._id, questions: n })));
const reasons = await GeneratedQuestion.aggregate([{ $match: { status: 'REJECTED' } }, { $group: { _id: '$statusReason', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 10 }]);
if (reasons.length) console.table(reasons.map(({ _id, n }) => ({ reason: _id, n })));
await disconnectDb();
