// All calls go through the Next.js /api rewrite, so the httpOnly auth cookie is sent automatically.
export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const details = data?.details ? Object.values(data.details).flat().join(" ") : "";
    throw new Error([data?.error || `Request failed (${res.status})`, details].filter(Boolean).join(": "));
  }
  return data;
}
hwo 