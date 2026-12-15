import { aiEnabled, structuredCall } from '../ai/openai.js';
import { answerText } from './wording.js';

// AI language review. It may only flag problems (ambiguity, meaning drift, grammar);
// it never decides whether a fact is true. Facts and answers are checked by code.
const INSTRUCTIONS = `You review quiz questions for a game. The facts and correct answers are already verified by code: do NOT judge whether facts are true.
For each item set ok=false and give a short issue if ANY of these hold:
- the question can reasonably be read in more than one way, or more than one option could be argued correct;
- the question's meaning differs from the draft question;
- the question gives away the answer;
- the explanation contradicts the correct answer;
- grammar or spelling errors, or inappropriate content.
Otherwise ok=true and issue=null.`;

const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['id', 'ok', 'issue'],
        properties: { id: { type: 'string' }, ok: { type: 'boolean' }, issue: { type: ['string', 'null'] } },
      },
    },
  },
};

/** pairs: [{ q, rebuilt }] -> { results: Map(index -> {ok, issue}), usage } ; null when AI is off */
export async function reviewQuestions(pairs, settings) {
  const model = settings.reviewModel || settings.model;
  if (!settings.aiReview || !aiEnabled() || !model || !pairs.length) return null;
  const results = new Map();
  const usage = { inputTokens: 0, outputTokens: 0 };
  for (let i = 0; i < pairs.length; i += settings.batchSize) {
    const batch = pairs.slice(i, i + settings.batchSize);
    const input = JSON.stringify(batch.map(({ q, rebuilt }, j) => ({
      id: String(i + j), type: q.type, draftQuestion: rebuilt.prompt, question: q.prompt,
      options: q.options.map((o) => o.label), correctAnswer: answerText({ built: { ...rebuilt, answer: q.answer } }), explanation: q.explanation,
    })));
    const { data, usage: u } = await structuredCall({ model, instructions: INSTRUCTIONS, input, name: 'quiz_review', schema: SCHEMA });
    usage.inputTokens += u.inputTokens;
    usage.outputTokens += u.outputTokens;
    for (const it of data.items) results.set(Number(it.id), it);
  }
  return { results, usage };
}
