// Slugs are stored on facts and questions; add a category here to extend the platform.
export const CATEGORIES = [
  { slug: 'nepal', name: 'Nepal Knowledge' },
  { slug: 'world-geography', name: 'World Geography' },
  { slug: 'general-knowledge', name: 'General Knowledge' },
  { slug: 'science-technology', name: 'Science' }, // slug kept from when it also held technology
  { slug: 'history-culture', name: 'History and Culture' },
  { slug: 'mathematics', name: 'Mathematics' },
  { slug: 'logical-iq', name: 'Logical IQ' },
  { slug: 'visual', name: 'Visual Intelligence' },
  { slug: 'estimation', name: 'Estimation' },
  { slug: 'world-records', name: 'World Records' },
  { slug: 'nature-animals', name: 'Nature and Animals' },
  { slug: 'space', name: 'Space and Astronomy' },
  { slug: 'sports', name: 'Sports and Games' },
  { slug: 'technology', name: 'Technology' },
  { slug: 'politics', name: 'Politics and Government' },
  { slug: 'psychology', name: 'Psychology' },
  { slug: 'health', name: 'Health and the Human Body' },
  { slug: 'population', name: 'Population' },
];
export const CATEGORY_NAME = Object.fromEntries(CATEGORIES.map((c) => [c.slug, c.name]));
export const CATEGORY_SLUGS = new Set(CATEGORIES.map((c) => c.slug));
