import {
  getCorsHeaders,
  checkRateLimit,
  isValidUuid,
  getSupabaseConfig
} from "./psbuddy-kb.js";

export const handler = async (event) => {
  const origin = event.headers?.origin || event.headers?.Origin || "";
  const headers = getCorsHeaders(origin);
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };

  const ip = event.headers["x-nf-client-connection-ip"] || event.headers["x-forwarded-for"] || "unknown";
  if (!checkRateLimit(ip)) {
    return { statusCode: 429, headers, body: JSON.stringify({ error: "Too many requests." }) };
  }

  const sb = getSupabaseConfig();
  if (!sb) {
    return { statusCode: 503, headers, body: JSON.stringify({ error: "Chat history is not configured." }) };
  }

  const authHeaders = {
    apikey: sb.key,
    Authorization: `Bearer ${sb.key}`,
    "Content-Type": "application/json"
  };

  try {
    if (event.httpMethod === "GET") {
      const sessionId = event.queryStringParameters?.sessionId || "";
      if (!isValidUuid(sessionId)) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: "Valid sessionId is required." }) };
      }

      const res = await fetch(
        `${sb.url}/rest/v1/chatbot_messages?session_id=eq.${sessionId}&select=role,content,created_at&order=created_at.asc&limit=40`,
        { headers: authHeaders }
      );
      if (!res.ok) {
        return { statusCode: 502, headers, body: JSON.stringify({ error: "Could not load chat history." }) };
      }
      const messages = await res.json();
      return { statusCode: 200, headers, body: JSON.stringify({ messages: Array.isArray(messages) ? messages : [] }) };
    }

    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");
      const sessionId = String(body.sessionId || "");
      const role = String(body.role || "");
      const content = String(body.content || "").trim().slice(0, 1200);

      if (!isValidUuid(sessionId) || !["user", "bot"].includes(role) || !content) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid chat message." }) };
      }

      const sessionRes = await fetch(`${sb.url}/rest/v1/chatbot_sessions`, {
        method: "POST",
        headers: { ...authHeaders, Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({
          id: sessionId,
          page_url: String(body.pageUrl || "").slice(0, 2000),
          updated_at: new Date().toISOString()
        })
      });
      if (!sessionRes.ok) {
        return { statusCode: 502, headers, body: JSON.stringify({ error: "Could not save chat session." }) };
      }

      const msgRes = await fetch(`${sb.url}/rest/v1/chatbot_messages`, {
        method: "POST",
        headers: { ...authHeaders, Prefer: "return=minimal" },
        body: JSON.stringify({ session_id: sessionId, role, content })
      });
      if (!msgRes.ok) {
        return { statusCode: 502, headers, body: JSON.stringify({ error: "Could not save chat message." }) };
      }

      return { statusCode: 201, headers, body: JSON.stringify({ saved: true }) };
    }

    if (event.httpMethod === "DELETE") {
      const sessionId = event.queryStringParameters?.sessionId || "";
      if (!isValidUuid(sessionId)) {
        return { statusCode: 400, headers, body: JSON.stringify({ error: "Valid sessionId is required." }) };
      }

      const res = await fetch(`${sb.url}/rest/v1/chatbot_messages?session_id=eq.${sessionId}`, {
        method: "DELETE",
        headers: authHeaders
      });
      if (!res.ok) {
        return { statusCode: 502, headers, body: JSON.stringify({ error: "Could not clear chat history." }) };
      }
      return { statusCode: 200, headers, body: JSON.stringify({ cleared: true }) };
    }

    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed." }) };
  } catch (_) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Could not process history request." }) };
  }
};
