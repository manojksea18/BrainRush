import { aiEnabled, structuredCall } from '../ai/openai.js';
import { PREDICATES } from './build.js';

const INSTRUCTIONS = `You write wording for a quiz game called BrainRush. For each item you get a draft question, its options, the correct answer and the verified facts behind it.
Rewrite the question, explanation and fun fact so they are clear, lively and concise.
Rules:
- Use ONLY the facts given. Never add numbers, dates, names, places or claims that are not in the facts.
- Keep exactly the same meaning as the draft question: same subjects, same comparison direction (e.g. larger vs smaller), same year and unit. For TRUE_FALSE keep the statement as a statement and keep the subjects in the same order.
- Every name listed in mustInclude must appear verbatim in the question.
- The question must not reveal the answer and must not list the options.
- The explanation (1-2 sentences) must state the correct answer and the supporting values from the facts.
- funFact: rephrase the given fun fact in one sentence, or null if none is given.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'question', 'explanation', 'funFact'],
        properties: {
          id: { type: 'string' },
          question: { type: 'string' },
          explanation: { type: 'string' },
          funFact: { type: ['string', 'null'] },
        },
      },
    },
  },
};

export const answerText = ({ built, spec }) => {
  if (typeof built.answer === 'boolean') return built.answer ? 'True' : 'False';
  if (typeof built.answer === 'number') return `${built.answer} ${built.unit ?? ''}`.trim();
  const label = (id) => built.options.find((o) => o.id === id)?.label;
  return Array.isArray(built.answer) ? built.answer.map(label).join(' > ') : label(built.answer);
};

const factLines = (built) =>
  built.factSnapshot.map((f) => `${f.subject}: ${f.value}${f.unit && f.unit !== 'count' ? ` ${f.unit}` : ''}${f.observedAt ? ` (${new Date(f.observedAt).getUTCFullYear()})` : ''}`);

export const templateWording = (built) => ({ prompt: built.prompt, explanation: built.explanation, funFact: built.funFact, wording: 'template' });

/** planned: [{ spec, built }] -> same order, each with { prompt, explanation, funFact, wording, ai? } */
export async function wordQuestions(planned, settings) {
  if (!aiEnabled() || !settings.model) return { items: planned.map((p) => templateWording(p.built)), usage: null };
  const items = [];
  const usage = { inputTokens: 0, outputTokens: 0 };
  for (let i = 0; i < planned.length; i += settings.batchSize) {
    const batch = planned.slice(i, i + settings.batchSize);
    const input = JSON.stringify(
      batch.map(({ spec, built }, j) => ({
        id: String(j),
        type: spec.type,
        draftQuestion: built.prompt,
        options: built.options.map((o) => o.label),
        correctAnswer: answerText({ built }),
        facts: factLines(built),
        draftExplanation: built.explanation,
        funFact: built.funFact,
        mustInclude: built.promptMustInclude,
        topic: PREDICATES[spec.predicate] ? spec.predicate : undefined,
      }))
    );
    let byId = new Map();
    try {
      const { data, usage: u } = await structuredCall({ model: settings.model, instructions: INSTRUCTIONS, input, name: 'quiz_wording', schema: SCHEMA });
      usage.inputTokens += u.inputTokens;
      usage.outputTokens += u.outputTokens;
      byId = new Map(data.items.map((it) => [it.id, it]));
      const share = (n) => Math.round(n / batch.length);
      batch.forEach(({ built }, j) => {
        const it = byId.get(String(j));
        items.push(
          it
            ? { prompt: it.question.trim(), explanation: it.explanation.trim(), funFact: built.funFact ? it.funFact?.trim() || built.funFact : null, wording: 'ai', ai: { model: settings.model, inputTokens: share(u.inputTokens), outputTokens: share(u.outputTokens) } }
            : templateWording(built)
        );
      });
    } catch (err) {
      // AI outage must not stop the pipeline: fall back to deterministic wording.
      console.error('AI wording failed, using templates:', err.message);
      batch.forEach(({ built }) => items.push(templateWording(built)));
    }
  }
  return { items, usage };
}
