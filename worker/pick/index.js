// Cloudflare Worker behind the "选这个" buttons on the topic-pick page.
// POST /pick {round, topic, code}
//   code must equal HMAC-SHA256(PICK_SECRET, round) as hex, first 32 chars
//   (same rule as .github/workflows/topic-pick-test.yml uses for the email link).
//   If valid and not picked yet, starts the "Topic picked" workflow.
// Secrets (wrangler secret put): PICK_SECRET, GITHUB_TOKEN
//   GITHUB_TOKEN: fine-grained token, this repo only, Actions: Read and write.

const REPO = "lingyun1010/lah-video-studio";
const WORKFLOW = "topic-picked.yml";
const ORIGIN = "https://lingyun1010.github.io";
const PAGES = `${ORIGIN}/lah-video-studio`;

const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  Vary: "Origin",
};

const json = (body, status) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function expectedCode(secret, round) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(round)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

function sameString(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    if (req.method !== "POST" || url.pathname !== "/pick") return json({ error: "not found" }, 404);

    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: "bad json" }, 400);
    }
    const { round, topic, code } = body || {};
    if (!/^[a-z0-9-]{1,64}$/.test(round || "") || !/^[1-9]$/.test(String(topic)) || typeof code !== "string")
      return json({ error: "bad request" }, 400);
    if (!sameString(code, await expectedCode(env.PICK_SECRET, round))) return json({ error: "invalid link" }, 403);

    const done = await fetch(`${PAGES}/pick/${round}/choice.json`, { cf: { cacheTtl: 0 } });
    if (done.ok) return json({ error: "already picked" }, 409);

    const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "lah-pick-worker",
      },
      body: JSON.stringify({ ref: "main", inputs: { round, topic: String(topic) } }),
    });
    if (!r.ok) return json({ error: `github ${r.status}` }, 502);
    return json({ ok: true }, 200);
  },
};
