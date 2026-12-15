// Slugs are stored on facts and questions; add a category here to extend the platform.
export const CATEGORIES = [
  { slug: 'nepal', name: 'Nepal Knowledge' },
  { slug: 'world-geography', name: 'World Geography' },
  { slug: 'general-knowledge', name: 'General Knowledge' },
  { slug: 'science-technology', name: 'Science and Technology' },
  { slug: 'history-culture', name: 'History and Culture' },
  { slug: 'mathematics', name: 'Mathematics' },
  { slug: 'logical-iq', name: 'Logical IQ' },
  { slug: 'visual', name: 'Visual Intelligence' },
  { slug: 'estimation', name: 'Estimation' },
  { slug: 'world-records', name: 'World Records' },
  { slug: 'nature-animals', name: 'Nature and Animals' },
  { slug: 'space', name: 'Space and Astronomy' },
];
export const CATEGORY_SLUGS = new Set(CATEGORIES.map((c) => c.slug));
