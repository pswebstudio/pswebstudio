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

function createRequestId() {
  return `psbuddy-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function jsonResponse(statusCode, headers, requestId, payload) {
  return {
    statusCode,
    headers: { ...headers, "X-Request-Id": requestId },
    body: JSON.stringify({ ...payload, requestId })
  };
}

function getGroqKey() {
  const key = String(process.env.GROQ_API_KEY || "").trim();
  if (!key || /^(new_groq_api_key|your[_-].*key|replace[_-].*|placeholder)$/i.test(key)) {
    return null;
  }
  return key;
}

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
  const requestId = createRequestId();
  const requestHeaders = event.headers || {};
  const origin = requestHeaders.origin || requestHeaders.Origin || "";
  const headers = getCorsHeaders(origin);

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: { ...headers, "X-Request-Id": requestId }, body: "" };
  }
  if (event.httpMethod !== "POST") {
    return jsonResponse(405, headers, requestId, { error: "Method not allowed", code: "METHOD_NOT_ALLOWED" });
  }

  const ip = requestHeaders["x-nf-client-connection-ip"] || requestHeaders["x-forwarded-for"] || "unknown";
  if (!checkRateLimit(ip)) {
    return jsonResponse(429, headers, requestId, {
      error: "You're sending messages too quickly. Please wait a moment and try again.",
      code: "RATE_LIMITED"
    });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return jsonResponse(400, headers, requestId, { error: "Invalid request body.", code: "INVALID_JSON" });
  }

  const message = String(body.message || "").trim().slice(0, 1200);
  if (!message) {
    return jsonResponse(400, headers, requestId, { error: "Message is required.", code: "MESSAGE_REQUIRED" });
  }

  const groqKey = getGroqKey();
  if (!groqKey) {
    console.error("PS Buddy configuration error", { requestId, code: "GROQ_API_KEY_MISSING_OR_PLACEHOLDER" });
    return jsonResponse(503, headers, requestId, {
      error: "PS Buddy is not configured yet. Add a valid GROQ_API_KEY in Netlify environment variables, then redeploy.",
      code: "AI_NOT_CONFIGURED"
    });
  }

  try {
    const sessionId = isValidUuid(body.sessionId) ? body.sessionId : null;
    const pageUrl = String(body.pageUrl || "").slice(0, 2000);
    const history = Array.isArray(body.history)
      ? body.history.slice(-12).filter((item) => item && typeof item === "object").map((item) => ({
          role: item.role === "user" ? "user" : "assistant",
          content: String(item.content || "").slice(0, 1200)
        }))
      : [];

    const crm = await fetchCrmContext();
    const systemPrompt = buildSystemPrompt(crm);
    const configuredModel = String(process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL).trim();
    const model = DEPRECATED_GROQ_MODELS.has(configuredModel)
      ? DEFAULT_GROQ_MODEL
      : configuredModel || DEFAULT_GROQ_MODEL;

    const messages = [
      { role: "system", content: systemPrompt },
      ...history,
      { role: "user", content: message }
    ];

    let leadSaved = false;
    let leadRef = null;

    for (let step = 0; step < 3; step++) {
      let result = await callGroq(groqKey, model, messages);
      let activeModel = model;

      if (!result.ok && (result.status === 400 || result.status === 404) && model !== FALLBACK_GROQ_MODEL) {
        // Retry only with the known supported GPT-OSS fallback. Never log provider payloads.
        result = await callGroq(groqKey, FALLBACK_GROQ_MODEL, messages);
        activeModel = FALLBACK_GROQ_MODEL;
      }

      if (!result.ok) {
        const providerStatus = result.status;
        const code = providerStatus === 401
          ? "GROQ_UNAUTHORIZED"
          : providerStatus === 429
            ? "GROQ_RATE_LIMITED"
            : providerStatus >= 500
              ? "GROQ_UPSTREAM_ERROR"
              : "GROQ_REQUEST_REJECTED";

        console.error("PS Buddy provider request failed", {
          requestId,
          providerStatus,
          model: activeModel,
          code
        });

        if (providerStatus === 401) {
          return jsonResponse(503, headers, requestId, {
            error: "The Groq API key configured in Netlify is invalid or unauthorized. Replace it with a valid key and redeploy.",
            code: "AI_CREDENTIALS_INVALID"
          });
        }
        if (providerStatus === 429) {
          return jsonResponse(429, headers, requestId, {
            error: "PS Buddy is busy right now. Please try again in a few seconds.",
            code: "AI_RATE_LIMITED"
          });
        }
        return jsonResponse(502, headers, requestId, {
          error: "The AI provider could not complete the request. Please try again shortly.",
          code
        });
      }

      const choice = result.data?.choices?.[0]?.message;
      if (!choice) {
        console.error("PS Buddy provider returned an empty completion", { requestId, model: activeModel });
        return jsonResponse(502, headers, requestId, {
          error: "The AI provider returned an empty response. Please try again.",
          code: "AI_EMPTY_RESPONSE"
        });
      }

      const toolCalls = Array.isArray(choice.tool_calls) ? choice.tool_calls : [];
      if (!toolCalls.length) {
        const answer = String(choice.content || "").trim();
        if (!answer) {
          return jsonResponse(502, headers, requestId, {
            error: "The AI provider returned an empty response. Please try again.",
            code: "AI_EMPTY_RESPONSE"
          });
        }
        return jsonResponse(200, headers, requestId, { answer, leadSaved, leadRef });
      }

      messages.push(choice);
      for (const call of toolCalls) {
        let args = {};
        try {
          args = JSON.parse(call.function?.arguments || "{}");
        } catch {
          args = {};
        }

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

    return jsonResponse(500, headers, requestId, {
      error: "Could not complete assistant response. Please try again.",
      code: "AI_TOOL_LOOP_LIMIT"
    });
  } catch (err) {
    const isAbort = err && err.name === "AbortError";
    const code = isAbort ? "AI_TIMEOUT" : "AI_HANDLER_ERROR";
    console.error("PS Buddy handler failed", { requestId, code });
    return jsonResponse(isAbort ? 504 : 500, headers, requestId, {
      error: isAbort
        ? "The AI request timed out. Please try again."
        : "Could not process your message. Please try again.",
      code
    });
  }
};
