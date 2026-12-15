import { GeneratedQuestion } from '../models/GeneratedQuestion.js';
import { VerifiedFact } from '../models/VerifiedFact.js';
import { checkQuestion } from '../questions/validate.js';
import { reviewQuestions } from '../questions/review.js';
import { templateWording } from '../questions/wording.js';
import { generationSettings } from '../questions/settings.js';
import { enqueue } from './runner.js';

const reject = (q, reason, checks) =>
  GeneratedQuestion.updateOne({ _id: q._id }, { $set: { status: 'REJECTED', statusReason: reason, checks, lastValidatedAt: new Date() } });

export async function validateQuestions(job) {
  const settings = await generationSettings();
  const ids = job.data.questionIds;
  await GeneratedQuestion.updateMany({ _id: { $in: ids }, status: 'GENERATED' }, { $set: { status: 'VALIDATING' } });
  const questions = await GeneratedQuestion.find({ _id: { $in: ids }, status: 'VALIDATING' }).lean();
  const facts = new Map(
    (await VerifiedFact.find({ factId: { $in: [...new Set(questions.flatMap((q) => q.factIds))] } }).lean()).map((f) => [f.factId, f])
  );

  const passed = [];
  let rejected = 0;
  for (const q of questions) {
    const similar = await GeneratedQuestion.find({ _id: { $ne: q._id }, type: q.type, factIds: { $in: q.factIds }, status: { $in: ['VALIDATING', 'APPROVED'] } }, { prompt: 1, options: 1 }).lean();
    let result = checkQuestion(q, facts, { similar, maxFactAgeDays: settings.maxFactAgeDays });
    // AI wording that breaks a wording rule falls back to the deterministic template once.
    const wordingOnly = result.checks.filter((c) => !c.ok).every((c) => ['wording', 'explanation', 'ambiguity'].includes(c.name));
    if (!result.ok && q.wording === 'ai' && result.rebuilt && wordingOnly) {
      const failed = result.checks.filter((c) => !c.ok).map((c) => `${c.name}: ${c.detail}`).join('; ');
      Object.assign(q, templateWording(result.rebuilt));
      result = checkQuestion(q, facts, { similar, maxFactAgeDays: settings.maxFactAgeDays });
      result.checks.push({ name: 'ai-wording', ok: true, detail: `replaced by template (${failed})` });
    }
    if (!result.ok) {
      rejected++;
      const first = result.checks.find((c) => !c.ok);
      await reject(q, `${first.name}: ${first.detail}`, result.checks);
      continue;
    }
    passed.push({ q, rebuilt: result.rebuilt, checks: result.checks });
  }

  const review = await reviewQuestions(passed, settings);
  const approved = [];
  for (const [i, { q, checks }] of passed.entries()) {
    const r = review?.results.get(i);
    if (review) checks.push({ name: 'ai-review', ok: r?.ok === true, detail: r?.issue ?? (r ? '' : 'no review returned') });
    if (review && r?.ok !== true) {
      rejected++;
      await reject(q, `ai-review: ${r?.issue ?? 'no review returned'}`, checks);
      continue;
    }
    await GeneratedQuestion.updateOne(
      { _id: q._id },
      { $set: { checks, lastValidatedAt: new Date(), prompt: q.prompt, explanation: q.explanation, funFact: q.funFact, wording: q.wording } }
    );
    approved.push(String(q._id));
  }
  if (approved.length) await enqueue('question-publishing', { questionIds: approved }, { jobId: `publish-${job.id}` });
  return { validated: questions.length, passed: approved.length, rejected, ai: review?.usage ?? null };
}
