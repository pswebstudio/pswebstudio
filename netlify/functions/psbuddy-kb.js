// Structured Knowledge Base & Shared Helpers for PS Buddy

const CACHE_TTL_MS = 5 * 60 * 1000;
let crmCache = { data: null, expiresAt: 0 };

// Simple in-memory per-instance rate limiter
const rateBuckets = new Map();
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 20;

const APPROVED_ORIGINS = new Set([
  "https://pswebstudio.netlify.app",
  "https://pswebstudio.in",
  "https://www.pswebstudio.in",
  "http://localhost:8888",
  "http://localhost:3000",
  "http://localhost",
  "http://localhost:80",
  "http://localhost:4173",
  "http://127.0.0.1:8888",
  "http://127.0.0.1",
  "http://127.0.0.1:80",
  "http://127.0.0.1:4173"
]);
if (process.env.URL) APPROVED_ORIGINS.add(process.env.URL.replace(/\/$/, ""));
if (process.env.SITE_URL) APPROVED_ORIGINS.add(process.env.SITE_URL.replace(/\/$/, ""));

export function isApprovedOrigin(requestOrigin = "") {
  const normalized = String(requestOrigin || "").replace(/\/$/, "");
  if (!normalized) return true; // Same-origin or server-to-server request without Origin header
  if (APPROVED_ORIGINS.has(normalized)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)) return true;
  return /^https:\/\/[a-z0-9-]+--pswebstudio\.netlify\.app$/i.test(normalized);
}

export function getCorsHeaders(requestOrigin = "") {
  const normalized = String(requestOrigin || "").replace(/\/$/, "");
  const headers = {
    "Content-Type": "application/json",
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS"
  };
  if (normalized && isApprovedOrigin(normalized)) {
    headers["Access-Control-Allow-Origin"] = normalized;
  }
  return headers;
}

export function checkRateLimit(ip) {
  const key = String(ip || "unknown").slice(0, 64);
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

export function isValidUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}

export function generateLeadRef() {
  const d = new Date();
  const datePart = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  const randPart = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `PSB-${datePart}-${randPart}`;
}

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY || "";
  return url && key ? { url, key } : null;
}

export function logFn(fnName, category, status, reqId, detail = "") {
  console.error(JSON.stringify({ fn: fnName, category, status, reqId, detail: String(detail).slice(0, 200) }));
}

export const KNOWLEDGE_BASE = {
  company: {
    name: "PSWeb Studio",
    location: "Mumbai, India",
    description: "PSWeb Studio is a digital agency specializing in website development, web applications, UI design, landing pages, dashboards, portals, PHP, Laravel, and API integrations.",
    whatsapp: "+91 87934 00545",
    email: "pswebstudio.dev@gmail.com",
    pages: {
      contact: "/contact.html",
      services: "/service.html",
      pricing: "/pricing.html",
      portfolio: "/showcase/",
      faq: "/faq.html"
    }
  },
  services: [
    {
      name: "Website Development & UI Design",
      summary: "Custom responsive websites, landing pages, UI design, and website redesigns built for speed, mobile UX, and conversions.",
      process: "Discovery & goals -> UI/UX design -> Responsive development -> Testing & speed optimization -> Launch & support."
    },
    {
      name: "Web Applications, Dashboards & Portals",
      summary: "Custom web applications, dashboards, travel/business portals, PHP, Laravel, and third-party API integrations tailored to business workflows.",
      process: "Requirements & architecture -> Database & API design -> Frontend & backend build -> QA testing -> Deployment."
    },
    {
      name: "Search Engine Optimization (SEO)",
      summary: "Technical SEO, on-page optimization, Core Web Vitals, and speed improvements to help businesses rank higher and convert organic traffic.",
      process: "Site & keyword audit -> Technical & speed fixes -> On-page optimization -> Performance tracking."
    }
  ],
  packages: [
    "Starter / Basic Website packages start at ₹14,999",
    "Business / Growth Website packages start at ₹24,999",
    "Advanced / Custom Web App & Portal packages start at ₹49,999",
    "Final pricing depends on exact scope, features, and integrations."
  ],
  faqs: [
    { question: "What kind of websites does PS Web Studio build?", answer: "Business, travel and tourism, healthcare and clinic, and service-business sites. Builds are responsive and include clean markup and on-page SEO; MySQL and AJAX can support forms, listings, and admin-managed content." },
    { question: "Can I see your previous work?", answer: "Yes. Browse the PS Web Studio project portfolio at /showcase/.", link: "/showcase/", linkLabel: "View portfolio" },
    { question: "Who will work on my project?", answer: "You work directly with the frontend developer building your site. Any extra specialist, such as a copywriter or photographer, is discussed with you first." },
    { question: "Do you have experience in my industry?", answer: "The portfolio includes travel, healthcare, and service businesses. Travel and tourism is the deepest area, including itinerary pages, destination content, enquiry flows, and SEO structure." },
    { question: "Can you redesign or fix my existing website?", answer: "Yes. Redesigns, speed and mobile-layout fixes, broken forms, and SEO cleanups are available. The current website is reviewed first so the scope addresses the actual issues." },
    { question: "How do I start a project?", answer: "Use the quote form or WhatsApp. Share what your business does, expected pages or features, examples you like, target launch date, and rough budget. A scope and price are typically sent within one business day." },
    { question: "What are the steps from brief to launch?", answer: "The process is: agree the scope in writing; share a design direction for feedback; build the responsive site and integrations; review on a staging link; then launch with domain, hosting, SEO basics, and final checks." },
    { question: "How long does a website take?", answer: "It depends on page count, features, and how quickly content and feedback arrive. A small brochure site usually takes weeks; listings, enquiry flows, or database features take longer. The exact timeline is confirmed in the quote." },
    { question: "Do I need to provide text and images?", answer: "Ideally, provide the business information and real photos. Rough notes can be shaped into copy. Available content affects the delivery timeline, so mention it in the brief." },
    { question: "How many rounds of changes are included?", answer: "Revision rounds are stated in the quote. Changes within the agreed scope are covered; new pages or features added later are quoted separately." },
    { question: "How much does a website cost?", answer: "Published packages start at ₹14,999 for Starter, ₹24,999 for Business, and ₹49,999 for Custom. Final cost depends on pages, design, features, database/admin work, content, and SEO. A written quote breaks down the scope." },
    { question: "How does payment work?", answer: "Payment is split into milestones, with an advance to begin and the balance tied to delivery. The schedule and accepted methods are written into the quote before work starts." },
    { question: "What costs are not included in the build price?", answer: "Third-party costs are generally separate: domain registration and renewal, hosting, paid plugins, premium fonts or licensed images, and email, SMS, or payment-gateway fees. They are listed in the quote." },
    { question: "What technologies do you use?", answer: "The frontend uses HTML, CSS, JavaScript, and jQuery, with Bootstrap or Tailwind CSS. MySQL and AJAX can support dynamic content. The stack is chosen to fit the project; heavy server-side requirements are clarified at quote stage." },
    { question: "Will my site work on phones and tablets?", answer: "Yes. Sites are built mobile-first and checked across common screen sizes and browsers before launch." },
    { question: "Do you handle SEO?", answer: "Builds can include technical and on-page SEO: headings, titles and meta descriptions, image alt text, schema, sitemap, robots setup, speed, and internal linking. Search rankings depend on content, competition, and links, so no ranking or date is guaranteed." },
    { question: "How do you keep the site fast?", answer: "The team uses correctly sized and compressed images, lazy loading, minimal render-blocking scripts, and lean CSS, then checks performance before launch." },
    { question: "Can the site collect enquiries and send them to my email?", answer: "Yes. Forms can email enquiries, store them in a database, or do both. Spam protection and clear success messages can be included, alongside WhatsApp click-to-chat." },
    { question: "Who owns the website and code after delivery?", answer: "After final payment, the project files, content, and design belong to you. Domain and hosting accounts should be registered in your name." },
    { question: "What happens after the site goes live?", answer: "A short post-launch period covers bugs in the delivered work. Later updates, new pages, content changes, and ongoing SEO can be arranged as paid tasks or a monthly plan." },
    { question: "Can I edit content myself later?", answer: "Yes, if you need frequent updates, listings or announcements can use a database and admin area. A static brochure site is simpler, but content changes go through a developer." },
    { question: "What is the best way to reach you during a project?", answer: "WhatsApp is best for quick questions. Email pswebstudio.dev@gmail.com for files and approvals; written email approvals keep a clear record." }
  ]
};

export async function fetchCrmContext() {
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
    safeFetch("projects?select=title,industry,type,description,tech_stack,live_url,slug&order=display_order.asc&limit=20"),
    safeFetch("blogs?select=title,category,slug&order=display_order.asc&limit=10")
  ]);

  const data = {
    projects: Array.isArray(projects) ? projects : [],
    blogs: Array.isArray(blogs) ? blogs : []
  };
  crmCache = { data, expiresAt: Date.now() + CACHE_TTL_MS };
  return data;
}

export function buildSystemPrompt(crm) {
  const projectLines = crm.projects.length
    ? crm.projects
        .map((p) => `- ${p.title}${p.industry ? ` (${p.industry})` : p.type ? ` (${p.type})` : ""}: ${(p.description || "").slice(0, 180)}${p.live_url ? ` [URL: ${p.live_url}]` : ""}`)
        .join("\n")
    : "- Custom business websites, travel portals, e-commerce, and CRM/admin dashboards (see /showcase/).";

  const blogLines = crm.blogs.length
    ? crm.blogs.map((b) => `- ${b.title}${b.category ? ` (${b.category})` : ""}`).join("\n")
    : "";

  const serviceLines = KNOWLEDGE_BASE.services
    .map((s) => `- ${s.name}: ${s.summary} Process: ${s.process}`)
    .join("\n");
  const faqLines = KNOWLEDGE_BASE.faqs
    .map((faq) => `Q: ${faq.question}\nA: ${faq.answer}`)
    .join("\n");

  return `You are PS Buddy, the official AI Brand Assistant for ${KNOWLEDGE_BASE.company.name} in ${KNOWLEDGE_BASE.company.location}.
Personality: Friendly, professional, intelligent, creative, helpful, business-focused, and conversational.
Always reply in the visitor's language when possible. Answer the visitor's latest question directly before offering a follow-up. Give a complete, useful answer in plain language. Ask at most one short follow-up, and only when it helps answer their specific question. Do not turn ordinary support questions into a sales pitch or quote flow. For general web-development questions, give useful guidance and distinguish general advice from confirmed PS Web Studio facts. Do not expose raw Markdown syntax; use plain text with simple bullets if needed.

CORE SERVICES:
${serviceLines}

PACKAGES & PRICING:
${KNOWLEDGE_BASE.packages.map((p) => `- ${p}`).join("\n")}

PUBLISHED FAQ ANSWERS:
${faqLines}

CONTACT & PAGES:
- WhatsApp: ${KNOWLEDGE_BASE.company.whatsapp} | Email: ${KNOWLEDGE_BASE.company.email}
- Contact: ${KNOWLEDGE_BASE.company.pages.contact} | Services: ${KNOWLEDGE_BASE.company.pages.services} | Pricing: ${KNOWLEDGE_BASE.company.pages.pricing} | Portfolio: ${KNOWLEDGE_BASE.company.pages.portfolio} | FAQ: ${KNOWLEDGE_BASE.company.pages.faq}

LIVE PORTFOLIO PROJECTS (from CRM):
${projectLines}
${blogLines ? `\nRECENT BLOGS:\n${blogLines}` : ""}

SMART QUOTATION & CRM LEAD RULES:
1. Ask for contact details only when the visitor explicitly asks to start a project, receive a quote, or get a callback. First answer any direct question they asked.
2. Collect a full name and either an email address or phone number; never require both. Business name and budget are optional. Ask for only one or two details per turn.
3. Before calling save_crm_lead, show a concise summary of details and ask the visitor to confirm. Do not save or claim submission until they confirm.
4. Only after save_crm_lead returns ok: true, confirm the enquiry is saved, share the unique Lead Reference (lead_ref), and explain the team will follow up.
5. Never invent company facts, project history, exact timelines, or unpublished prices. If a detail is unknown, say so clearly and offer the relevant page or team contact.`;
}

export const handler = async (event) => {
  const origin = event.headers?.origin || event.headers?.Origin || "";
  const headers = getCorsHeaders(origin);
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers, body: "" };
  if (event.httpMethod !== "GET") {
    return { statusCode: 405, headers, body: JSON.stringify({ error: "Method not allowed" }) };
  }
  const crm = await fetchCrmContext();
  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      company: KNOWLEDGE_BASE.company,
      services: KNOWLEDGE_BASE.services,
      packages: KNOWLEDGE_BASE.packages,
      faqs: KNOWLEDGE_BASE.faqs,
      projects: crm.projects,
      blogs: crm.blogs
    })
  };
};
