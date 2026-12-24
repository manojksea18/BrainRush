import { getSetting } from '../models/SystemSetting.js';

// Admin-overridable via systemSettings { key: 'questionGeneration' }.
export const generationSettings = () =>
  getSetting('questionGeneration', {
    targetPerBucket: 60, // approved+pending questions wanted per (subjectType, predicate, type)
    maxPerRun: 60, // cap on new questions per generation job (cost control)
    batchSize: 10, // questions per OpenAI request
    model: process.env.OPENAI_MODEL || null,
    reviewModel: process.env.OPENAI_REVIEW_MODEL || null, // null = same as model
    aiReview: true,
    maxFactAgeDays: 60, // facts must have been re-verified this recently
    puzzles: true, // computed maths, logic, visual and estimation puzzles
  });

// Share of a mixed game per category (relative weights, admin-overridable via systemSettings { key: 'questionMix' }).
// The first twelve follow the product spec's starting mix (they total 100); the rest are BrainRush's extra packs.
export const questionMix = () =>
  getSetting('questionMix', {
    'world-geography': 10, sports: 9, 'history-culture': 9, 'science-technology': 10, mathematics: 5, technology: 9,
    'general-knowledge': 12, politics: 6, psychology: 7, health: 7, population: 6, 'logical-iq': 10,
    nepal: 4, 'nature-animals': 4, space: 3, 'world-records': 3, visual: 3, estimation: 2,
  });
