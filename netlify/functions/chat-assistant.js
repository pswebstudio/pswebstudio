const headers = {
  "Content-Type": "application/json"
};

const CACHE_TTL_MS = 5 * 60 * 1000;
let crmCache = { data: null, expiresAt: 0 };

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return url && key ? { url, key } : null;
}

async function fetchCrmContext() {
  if (crmCache.data && Date.now() < crmCache.expiresAt) {
    return crmCache.data;
  }

  const sb = getSupabaseConfig();
  if (!sb) return { projects: [], blogs: [] };

  const authHeaders = { apikey: sb.key, Authorization: `Bearer ${sb.key}` };
  const safeFetch = async (path) => {
    try {
      const res = await fetch(`${sb.url}/rest/v1/${path}`, { headers: authHeaders });
      return res.ok ? await res.json() : [];
    } catch (_) {
      return [];
    }
  };

  const [projects, blogs] = await Promise.all([
    safeFetch("projects?select=title,category,description,technologies,live_url&order=created_at.desc&limit=20"),
    safeFetch("blogs?select=title,category,slug&order=created_at.desc&limit=10")
  ]);

  const data = {
    projects: Array.isArray(projects) ? projects : [],
    blogs: Array.isArray(blogs) ? blogs : []
  };
  crmCache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
  return data;
}

async function saveCrmLead(args, meta) {
  const sb = getSupabaseConfig();
  if (!sb) {
    return { ok: false, error: "CRM database is not configured." };
  }

  const payload = {
    session_id: meta.sessionId || null,
    name: String(args.name || "").trim().slice(0, 120),
    phone: String(args.phone || "").trim().slice(0, 40) || null,
    email: String(args.email || "").trim().slice(0, 160) || null,
    project_type: String(args.project_type || "").trim().slice(0, 120) || null,
    budget: String(args.budget || "").trim().slice(0, 80) || null,
    notes: String(args.notes || "").trim().slice(0, 1000) || null,
    page_url: String(meta.pageUrl || "").slice(0, 2000) || null,
    status: "new"
  };

  if (!payload.name || (!payload.phone && !payload.email)) {
    return { ok: false, error: "Name and at least a phone number or email are required." };
  }

  try {
    const res = await fetch(`${sb.url}/rest/v1/chatbot_leads`, {
      method: "POST",
      headers: {
        apikey: sb.key,
        Authorization: `Bearer ${sb.key}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      return { ok: false, error: "Failed to save lead to CRM." };
    }
    return { ok: true, message: "Lead saved to PS Web Studio CRM." };
  } catch (_) {
    return { ok: false, error: "CRM connection error." };
  }
}

function buildInstructions(crm) {
  const projectLines = crm.projects.length
    ? crm.projects
        .map((p) => `- ${p.title}${p.category ? ` (${p.category})` : ""}: ${(p.description || "").slice(0, 140)}${p.live_url ? ` [URL: ${p.live_url}]` : ""}`)
        .join("\n")
    : "- Custom business websites, travel portals, e-commerce, and CRM/admin dashboards (see /showcase/).";

  const blogLines = crm.blogs.length
    ? crm.blogs.map((b) => `- ${b.title}${b.category ? ` (${b.category})` : ""}`).join("\n")
    : "";

  return `You are PS Buddy, the advanced AI assistant for PS Web Studio in India.
Answer every visitor question clearly, warmly, and concisely. Use the live CRM/portfolio data below so your answers are accurate and grounded.

Business Facts:
- Services: Custom responsive websites, website redesigns, web apps, travel portals, CRM & admin dashboards, technical/on-page SEO, and speed optimization.
- Packages: Published packages start at ₹14,999, ₹24,999, and ₹49,999 (final quote depends on scope).
- Contact: WhatsApp +91 87934 00545 | Email pswebstudio.dev@gmail.com
- Key Pages: Contact (/contact.html), Services (/service.html), Pricing (/pricing.html), Portfolio (/showcase/), FAQ (/faq.html).

Live Portfolio Projects from CRM:
${projectLines}
${blogLines ? `\nRecent Blog Articles:\n${blogLines}` : ""}

CRM Lead Capture Rules:
- When a visitor wants a quote, callback, or wants to start a project, ask for their Name, Phone or Email, and brief project requirement (if not already provided).
- Once you have their Name AND (Phone or Email), call the \`save_crm_lead\` tool immediately to save them into the CRM, then confirm that their details have been saved and our team will reach out shortly.
- Never claim you saved a lead unless \`save_crm_lead\` returned \`ok: true\`.
- Never invent guarantees, timelines, or unpublished prices.`;
}

const TOOLS = [
  {
    type: "function",
    name: "save_crm_lead",
    description: "Save a qualified visitor lead into the PS Web Studio CRM when the user provides their name and at least a phone number or email.",
    parameters: {
      type: "object",
      properties: {
        name: { type: "string", description: "Visitor's full name" },
        phone: { type: "string", description: "Phone or WhatsApp number" },
        email: { type: "string", description: "Email address" },
        project_type: { type: "string", description: "Type of project (e.g. Business Website, CRM, Travel Portal, Redesign, SEO)" },
        budget: { type: "string", description: "Estimated budget or package if mentioned" },
        notes: { type: "string", description: "Summary of the visitor's requirements" }
      },
      required: ["name"]
    }
  }
];

export const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  }
  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    return { statusCode: 503, headers, body: JSON.stringify({ error: "AI assistant is not configured" }) };
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const message = String(body.message || "").trim().slice(0, 1200);
    if (!message) {
      return { statusCode: 400, headers, body: JSON.stringify({ error: "Message is required" }) };
    }

    const sessionId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(body.sessionId || ""))
      ? String(body.sessionId)
      : null;
    const pageUrl = String(body.pageUrl || "").slice(0, 2000);

    const history = Array.isArray(body.history)
      ? body.history.slice(-12).map((item) => ({
          role: item.role === "user" ? "user" : "assistant",
          content: String(item.content || "").slice(0, 1200)
        }))
      : [];

    const crm = await fetchCrmContext();
    const instructions = buildInstructions(crm);
    const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
    let input = [...history, { role: "user", content: message }];
    let leadSaved = false;

    for (let step = 0; step < 3; step++) {
      const result = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          instructions,
          input,
          tools: TOOLS,
          max_output_tokens: 500
        })
      });

      const data = await result.json();
      if (!result.ok) {
        return { statusCode: 502, headers, body: JSON.stringify({ error: "AI service unavailable" }) };
      }

      const outputItems = Array.isArray(data.output) ? data.output : [];
      const toolCalls = outputItems.filter((item) => item.type === "function_call");

      if (!toolCalls.length) {
        const answer = outputItems
          .flatMap((item) => item.content || [])
          .filter((part) => part.type === "output_text")
          .map((part) => part.text)
          .join("\n")
          .trim();
        if (!answer) throw new Error("Empty assistant response");
        return { statusCode: 200, headers, body: JSON.stringify({ answer, leadSaved }) };
      }

      input = [...input, ...outputItems];
      for (const call of toolCalls) {
        let args = {};
        try {
          args = JSON.parse(call.arguments || "{}");
        } catch (_) {}
        const toolResult = call.name === "save_crm_lead"
          ? await saveCrmLead(args, { sessionId, pageUrl })
          : { ok: false, error: "Unknown tool" };
        if (toolResult.ok) leadSaved = true;
        input.push({
          type: "function_call_output",
          call_id: call.call_id,
          output: JSON.stringify(toolResult)
        });
      }
    }

    return { statusCode: 500, headers, body: JSON.stringify({ error: "Could not complete assistant response" }) };
  } catch (_) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Could not answer this message" }) };
  }
};
