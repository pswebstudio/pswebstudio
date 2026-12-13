import {
  getCorsHeaders,
  checkRateLimit,
  isValidUuid,
  generateLeadRef,
  getSupabaseConfig
} from "./psbuddy-kb.js";

function validateLeadPayload(raw) {
  const name = String(raw.name || "").trim().slice(0, 120);
  const email = String(raw.email || "").trim().slice(0, 160);
  const phone = String(raw.phone || "").trim().slice(0, 40);
  const business_name = String(raw.business_name || "").trim().slice(0, 140) || null;
  const service_category = String(raw.service_category || raw.project_type || "").trim().slice(0, 120) || null;
  const budget = String(raw.budget || "").trim().slice(0, 80) || null;
  const notes = String(raw.notes || raw.description || "").trim().slice(0, 1200) || null;
  const source = String(raw.source || "").trim().slice(0, 80) || "PS Buddy";

  if (!name || name.length < 2) {
    return { error: "Full name is required (at least 2 characters)." };
  }
  if (!email && !phone) {
    return { error: "Please provide at least an email address or phone number." };
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Please provide a valid email address." };
  }
  if (phone && phone.replace(/[^\d+]/g, "").length < 7) {
    return { error: "Please provide a valid phone number." };
  }

  return {
    data: {
      name,
      email: email || null,
      phone: phone || null,
      business_name,
      service_category,
      project_type: service_category,
      budget,
      notes,
      source
    }
  };
}

export async function insertCrmLead(rawArgs, meta = {}) {
  const sb = getSupabaseConfig();
  if (!sb) {
    return { ok: false, error: "CRM database is not configured." };
  }

  const validated = validateLeadPayload(rawArgs || {});
  if (validated.error) {
    return { ok: false, error: validated.error };
  }

  const sessionId = isValidUuid(meta.sessionId) ? meta.sessionId : null;
  const pageUrl = String(meta.pageUrl || "").slice(0, 2000) || null;
  const leadRef = generateLeadRef();
  const rawToken = String(meta.idempotencyKey || rawArgs?.idempotency_key || "").trim().slice(0, 128);
  const idempotencyKey = rawToken || (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const payload = {
    ...validated.data,
    session_id: sessionId,
    page_url: pageUrl,
    lead_ref: leadRef,
    idempotency_key: idempotencyKey,
    status: "New"
  };

  try {
    // Check if this exact idempotency token was already processed
    if (rawToken) {
      const dupRes = await fetch(
        `${sb.url}/rest/v1/chatbot_leads?idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=lead_ref&limit=1`,
        { headers: { apikey: sb.key, Authorization: `Bearer ${sb.key}` } }
      );
      if (!dupRes.ok) {
        return { ok: false, error: "Could not verify lead submission status." };
      }
      const existing = await dupRes.json();
      if (Array.isArray(existing) && existing.length > 0) {
        return {
          ok: true,
          duplicate: true,
          lead_ref: existing[0].lead_ref,
          message: `Your enquiry was already received (Reference: ${existing[0].lead_ref}).`
        };
      }
    }

    const res = await fetch(`${sb.url}/rest/v1/chatbot_leads`, {
      method: "POST",
      headers: {
        apikey: sb.key,
        Authorization: `Bearer ${sb.key}`,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify(payload)
    });

    if (res.status === 409) {
      // Race condition: concurrent request inserted the same idempotency_key
      const raceRes = await fetch(
        `${sb.url}/rest/v1/chatbot_leads?idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=lead_ref&limit=1`,
        { headers: { apikey: sb.key, Authorization: `Bearer ${sb.key}` } }
      );
      if (raceRes.ok) {
        const raceRows = await raceRes.json();
        if (Array.isArray(raceRows) && raceRows.length > 0) {
          return {
            ok: true,
            duplicate: true,
            lead_ref: raceRows[0].lead_ref,
            message: `Your enquiry was already received (Reference: ${raceRows[0].lead_ref}).`
          };
        }
      }
      return { ok: false, error: "Duplicate submission detected." };
    }

    if (!res.ok) {
      return { ok: false, error: "Could not save lead to CRM." };
    }

    return {
      ok: true,
      lead_ref: leadRef,
      message: `Lead saved to PSWeb Studio CRM with reference ${leadRef}.`
    };
  } catch (_) {
    return { ok: false, error: "CRM connection error." };
  }
}

export const handler = async (event) => {
  const origin = event.headers?.origin || event.headers?.Origin || "";
  const headers = getCorsHeaders(origin);
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  const ip = event.headers["x-nf-client-connection-ip"] || event.headers["x-forwarded-for"] || "unknown";
  if (!checkRateLimit(ip)) {
    return { statusCode: 429, headers, body: JSON.stringify({ error: "Too many requests. Please wait a moment." }) };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const result = await insertCrmLead(body, {
      sessionId: body.sessionId,
      pageUrl: body.pageUrl
    });

    if (!result.ok) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: result.error }) };
    }
    return { statusCode: 201, headers, body: JSON.stringify(result) };
  } catch (_) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: "Invalid request payload." }) };
  }
};
