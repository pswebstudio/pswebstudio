const headers = { "Content-Type": "application/json" };

export const handler = async (event) => {
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { statusCode: 503, headers, body: JSON.stringify({ error: "Chat logging is not configured" }) };
  try {
    const body = JSON.parse(event.body || "{}");
    const sessionId = String(body.sessionId || "");
    const role = String(body.role || "");
    const content = String(body.content || "").trim().slice(0, 1200);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId) || !["user", "bot"].includes(role) || !content) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid chat message" }) };
    }
    const base = url.replace(/\/$/, "");
    const authHeaders = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
    const session = await fetch(`${base}/rest/v1/chatbot_sessions`, {
      method: "POST", headers: { ...authHeaders, Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ id: sessionId, page_url: String(body.pageUrl || "").slice(0, 2000), updated_at: new Date().toISOString() })
    });
    if (!session.ok) return { statusCode: 502, headers, body: JSON.stringify({ error: "Could not save chat" }) };
    const message = await fetch(`${base}/rest/v1/chatbot_messages`, {
      method: "POST", headers: { ...authHeaders, Prefer: "return=minimal" },
      body: JSON.stringify({ session_id: sessionId, role, content })
    });
    if (!message.ok) return { statusCode: 502, headers, body: JSON.stringify({ error: "Could not save chat message" }) };
    return { statusCode: 201, headers, body: JSON.stringify({ saved: true }) };
  } catch (_) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Could not save chat" }) };
  }
};
