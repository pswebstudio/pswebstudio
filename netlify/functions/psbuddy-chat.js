import {
  getCorsHeaders,
  checkRateLimit,
  isValidUuid,
  fetchCrmContext,
  buildSystemPrompt
} from "./psbuddy-kb.js";
import { insertCrmLead } from "./psbuddy-lead.js";

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";
const FALLBACK_GROQ_MODEL = "openai/gpt-oss-20b";
const DEPRECATED_GROQ_MODELS = new Set([
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant"
]);
const REQUEST_TIMEOUT_MS = 30000;

const TOOLS = [
  {
    type: "function",
    function: {
      name: "save_crm_lead",
      description:
        "Save a confirmed customer quotation/enquiry into the PSWeb Studio CRM. Only call after the customer confirms their details.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Customer's full name" },
          email: { type: "string", description: "Customer's email address" },
          phone: { type: "string", description: "Customer's phone or WhatsApp number" },
          business_name: { type: "string", description: "Business or company name (optional)" },
          service_category: {
            type: "string",
            description: "Required service: Website Development, Web Application Development, or SEO"
          },
          budget: { type: "string", description: "Estimated budget (optional)" },
          notes: { type: "string", description: "Project description and additional requirements" }
        },
        required: ["name"]
      }
    }
  }
];

async function callGroq(apiKey, model, messages) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages,
        tools: TOOLS,
        tool_choice: "auto",
        temperature: 1,
        max_completion_tokens: 550
      }),
      signal: controller.signal
    });

    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

export const handler = async (event) => {
  const requestHeaders = event.headers || {};
  const origin = requestHeaders.origin || requestHeaders.Origin || "";
  const headers = getCorsHeaders(origin);
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const ip = requestHeaders["x-nf-client-connection-ip"] || requestHeaders["x-forwarded-for"] || "unknown";
  if (!checkRateLimit(ip)) {
    return {
      statusCode: 429,
      headers,
      body: JSON.stringify({ error: "You're sending messages too quickly. Please wait a moment and try again." })
    };
  }

  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {
    return { statusCode: 503, headers, body: JSON.stringify({ error: "AI assistant is not configured." }) };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const message = String(body.message || "").trim().slice(0, 1200);
    if (!message) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: "Message is required." }) };
    }

    const sessionId = isValidUuid(body.sessionId) ? body.sessionId : null;
    const pageUrl = String(body.pageUrl || "").slice(0, 2000);
    const history = Array.isArray(body.history)
      ? body.history.slice(-12).map((item) => ({
          role: item.role === "user" ? "user" : "assistant",
          content: String(item.content || "").slice(0, 1200)
        }))
      : [];

    const crm = await fetchCrmContext();
    const systemPrompt = buildSystemPrompt(crm);
    const configuredModel = String(process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL).trim();
    // Old Llama model IDs were shut down for free/developer accounts.
    const model = DEPRECATED_GROQ_MODELS.has(configuredModel)
      ? DEFAULT_GROQ_MODEL
      : configuredModel;

    const messages = [
      { role: "system", content: systemPrompt },
      ...history,
      { role: "user", content: message }
    ];

    let leadSaved = false;
    let leadRef = null;

    for (let step = 0; step < 3; step++) {
      let result = await callGroq(groqKey, model, messages);

      if (!result.ok && (result.status === 400 || result.status === 404) && model !== FALLBACK_GROQ_MODEL) {
        console.warn("PS Buddy Groq primary model failed; retrying fallback.", {
          status: result.status,
          model,
          providerError: String(result.data?.error?.message || result.data?.error || "").slice(0, 300)
        });
        result = await callGroq(groqKey, FALLBACK_GROQ_MODEL, messages);
      }

      if (!result.ok) {
        console.error("PS Buddy Groq request failed.", {
          status: result.status,
          model: result.status === 400 || result.status === 404 ? FALLBACK_GROQ_MODEL : model,
          providerError: String(result.data?.error?.message || result.data?.error || "").slice(0, 300)
        });
        if (result.status === 401) {
          return {
            statusCode: 502,
            headers,
            body: JSON.stringify({ error: "AI API key is invalid or unauthorized." })
          };
        }
        if (result.status === 429) {
          return {
            statusCode: 429,
            headers,
            body: JSON.stringify({ error: "PS Buddy is busy right now. Please try again in a few seconds." })
          };
        }
        return {
          statusCode: 502,
          headers,
          body: JSON.stringify({ error: "AI service is temporarily unavailable. Please try again." })
        };
      }

      const choice = result.data?.choices?.[0]?.message;
      if (!choice) {
        return { statusCode: 502, headers, body: JSON.stringify({ error: "Empty response from AI." }) };
      }

      const toolCalls = Array.isArray(choice.tool_calls) ? choice.tool_calls : [];
      if (!toolCalls.length) {
        const answer = String(choice.content || "").trim();
        if (!answer) {
          return { statusCode: 502, headers, body: JSON.stringify({ error: "Empty response from AI." }) };
        }
        return {
          statusCode: 200,
          headers,
          body: JSON.stringify({ answer, leadSaved, leadRef })
        };
      }

      messages.push(choice);
      for (const call of toolCalls) {
        let args = {};
        try {
          args = JSON.parse(call.function?.arguments || "{}");
        } catch (_) {}

        const toolResult =
          call.function?.name === "save_crm_lead"
            ? await insertCrmLead(args, { sessionId, pageUrl, idempotencyKey: body.idempotencyKey })
            : { ok: false, error: "Unknown tool" };

        if (toolResult.ok) {
          leadSaved = true;
          leadRef = toolResult.lead_ref || null;
        }

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(toolResult)
        });
      }
    }

    return { statusCode: 500, headers, body: JSON.stringify({ error: "Could not complete assistant response." }) };
  } catch (err) {
    console.error("PS Buddy handler error:", err?.message || err);
    const isAbort = err && err.name === "AbortError";
    return {
      statusCode: isAbort ? 504 : 500,
      headers,
      body: JSON.stringify({
        error: isAbort
          ? "Request timed out. Please try again."
          : "Could not process your message. Please try again."
      })
    };
  }
};
