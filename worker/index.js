const maxBytes = 1_650_000;

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function accountState(db, owner) {
  const row = await db.prepare("SELECT revision, data FROM wordbook_state WHERE owner = ?").bind(owner).first();
  return row ? { revision: row.revision, data: JSON.parse(row.data) } : { revision: 0, data: null };
}

async function readJson(request) {
  if (Number(request.headers.get("Content-Length")) > maxBytes) throw new RangeError();
  if (!request.body) throw Error();
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let total = 0, text = "";
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    total += part.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new RangeError();
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

function validSnapshot(data) {
  return Array.isArray(data?.words) && Array.isArray(data?.history)
    && data.words.every(word => typeof word?.word === "string" && typeof word.meaning === "string")
    && data.history.every(word => typeof word?.word === "string" && typeof word.meaning === "string")
    && data.learning?.settings && typeof data.learning.days === "object" && data.learning.days !== null
    && !Array.isArray(data.learning.days) && Object.entries(data.learning.days).every(([day, record]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(day) && Array.isArray(record?.new) && Array.isArray(record.review));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/wordbook") {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
    }
    const owner = request.headers.get("oai-authenticated-user-id");
    if (!owner) return json({ error: "sign_in_required" }, 401);
    if (!env.DB) return json({ error: "database_unavailable" }, 503);
    if (request.method === "GET") return json(await accountState(env.DB, owner));
    if (request.method !== "PUT") return json({ error: "method_not_allowed" }, 405);
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return json({ error: "cross_origin_request" }, 403);
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
      return json({ error: "invalid_content_type" }, 415);
    }
    let requestBody;
    try {
      requestBody = await readJson(request);
    } catch (error) {
      return error instanceof RangeError ? json({ error: "state_too_large" }, 413) : json({ error: "invalid_state" }, 400);
    }
    const { revision, data } = requestBody ?? {};
    if (!Number.isSafeInteger(revision) || revision < 0 || !validSnapshot(data)) return json({ error: "invalid_state" }, 400);
    const contents = JSON.stringify(data);
    const result = revision === 0
      ? await env.DB.prepare("INSERT OR IGNORE INTO wordbook_state (owner, revision, data) VALUES (?, 1, ?)").bind(owner, contents).run()
      : await env.DB.prepare("UPDATE wordbook_state SET revision = revision + 1, data = ? WHERE owner = ? AND revision = ?").bind(contents, owner, revision).run();
    if (result.meta.changes === 0) return json(await accountState(env.DB, owner), 409);
    return json({ revision: revision + 1 });
  },
};
