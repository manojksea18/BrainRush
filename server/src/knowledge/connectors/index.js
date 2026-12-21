import * as wikidata from './wikidata.js';
import * as worldbank from './worldbank.js';
import * as nasa from './nasa.js';

// Each connector exports fetchRows(params) -> plain rows, and extract(row, source) -> observation (throws to reject).
export const connectors = { wikidata, worldbank, nasa };
