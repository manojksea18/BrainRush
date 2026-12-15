// Wikimedia asks API clients to send a descriptive User-Agent with contact info: set HTTP_USER_AGENT in production.
const userAgent = () => process.env.HTTP_USER_AGENT || 'BrainRushKnowledgeEngine/0.1 (open-data quiz generator)';

export async function fetchJson(url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: { 'User-Agent': userAgent(), Accept: 'application/json', ...init.headers },
    signal: AbortSignal.timeout(120_000),
  });
  // Non-2xx (incl. 429 rate limits) throws so BullMQ retries with exponential backoff.
  if (!res.ok) throw new Error(`${init.method || 'GET'} ${new URL(url).host} failed: HTTP ${res.status}`);
  return res.json();
}
