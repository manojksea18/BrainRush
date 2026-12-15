import { discover } from './discovery.js';
import { collect } from './collection.js';
import { extractBatch } from './extraction.js';
import { verifyKeys } from './verification.js';
import { refresh } from './refresh.js';
import { generateQuestions } from './question-generation.js';
import { validateQuestions } from './question-validation.js';
import { publishQuestions } from './question-publishing.js';

// Queue name -> processor(job).
export const processors = {
  'source-discovery': discover,
  'data-collection': collect,
  'fact-extraction': extractBatch,
  'fact-verification': verifyKeys,
  'data-refresh': refresh,
  'question-generation': generateQuestions,
  'question-validation': validateQuestions,
  'question-publishing': publishQuestions,
};
