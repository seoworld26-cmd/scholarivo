import { normalizeOrcidWorks, type NormalizedOrcidWork } from "./orcid.ts";

const serverEnvironment = (key: string) =>
  (globalThis as unknown as { Deno?: { env: { get: (name: string) => string | undefined } } }).Deno?.env.get(key);

const fetchJson = async (url: string) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
    if (!response.ok) throw new Error(`orcid_http_${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
};

export async function fetchPublicOrcidWorks(orcidId: string): Promise<NormalizedOrcidWork[]> {
  const api = serverEnvironment("ORCID_API_BASE_URL") || "https://pub.sandbox.orcid.org/v3.0";
  const summaries = normalizeOrcidWorks(await fetchJson(`${api}/${orcidId}/works`));
  const detailed: NormalizedOrcidWork[] = [];
  // Deliberately sequential: ORCID requests stay bounded for personal and batch synchronization.
  for (const work of summaries) {
    if (!work.putCode) { detailed.push(work); continue; }
    try {
      const record = await fetchJson(`${api}/${orcidId}/work/${encodeURIComponent(work.putCode)}`);
      detailed.push(normalizeOrcidWorks({ group: [record] })[0] || work);
    } catch {
      detailed.push(work);
    }
  }
  return detailed;
}
