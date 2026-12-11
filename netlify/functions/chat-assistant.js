const headers = {
  "Content-Type": "application/json"
};

export const handler = async (event) => {
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  const key = process.env.OPENAI_API_KEY;
  if (!key) return { statusCode: 503, headers, body: JSON.stringify({ error: "AI assistant is not configured" }) };
  try {
    const body = JSON.parse(event.body || "{}");
    const message = String(body.message || "").trim().slice(0, 1200);
    if (!message) return { statusCode: 400, headers, body: JSON.stringify({ error: "Message is required" }) };
    const history = Array.isArray(body.history) ? body.history.slice(-12).map((item) => ({
      role: item.role === "user" ? "user" : "assistant",
      content: String(item.content || "").slice(0, 1200)
    })) : [];
    const result = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
        instructions: "You are PS Buddy, the helpful website assistant for PS Web Studio in India. Answer the visitor's actual question clearly and warmly. Use only the business facts below; if a fact is missing, say so plainly and offer the WhatsApp contact +91 87934 00545 or pswebstudio.dev@gmail.com. Never invent guarantees, prices, timelines, policies, or claim you submitted a lead. Business facts: custom responsive websites, redesigns, web apps, travel portals, CRM/admin dashboards, technical/on-page SEO, and speed improvements. Published packages start at ₹14,999, ₹24,999, and ₹49,999; scope determines final price. Contact page: /contact.html. Services: /service.html. Pricing: /pricing.html. Portfolio: /showcase/.",
        input: [...history, { role: "user", content: message }],
        max_output_tokens: 450
      })
    });
    const data = await result.json();
    if (!result.ok) return { statusCode: 502, headers, body: JSON.stringify({ error: "AI service unavailable" }) };
    const answer = data.output?.flatMap((item) => item.content || []).filter((part) => part.type === "output_text").map((part) => part.text).join("\n").trim();
    if (!answer) throw new Error("Empty assistant response");
    return { statusCode: 200, headers, body: JSON.stringify({ answer }) };
  } catch (_) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: "Could not answer this message" }) };
  }
};
