(function () {
    "use strict";

    if (document.getElementById("ps-buddy-widget")) return;

    const script = document.currentScript;
    if (!script || !script.src) return;

    const siteRoot = new URL("../../", script.src);
    const whatsappUrl = "https://wa.me/918793400545";
    const pageUrl = (page) => new URL(page, siteRoot).href;
    const mascotUrl = new URL("../img/ps-buddy-mascot.png", script.src).href;
    const mascotStateImages = {
        idle: mascotUrl,
        blinking: new URL("../img/ps-buddy-states/blink.png", script.src).href,
        smiling: mascotUrl,
        waving: new URL("../img/ps-buddy-states/wave.png", script.src).href,
        listening: new URL("../img/ps-buddy-states/listen.png", script.src).href,
        thinking: new URL("../img/ps-buddy-states/think.png", script.src).href,
        talking: new URL("../img/ps-buddy-states/talk.png", script.src).href,
        excited: new URL("../img/ps-buddy-states/talk.png", script.src).href,
        success: new URL("../img/ps-buddy-states/success.png", script.src).href,
        error: new URL("../img/ps-buddy-states/blink.png", script.src).href
    };
    const mascot = '<img class="ps-buddy-mascot" src="' + mascotUrl + '" alt="" aria-hidden="true" data-state="idle">';
    const mascotStates = new Set([
        "idle", "blinking", "smiling", "waving", "listening",
        "thinking", "talking", "excited", "success", "error"
    ]);
    const styles = document.createElement("link");
    styles.rel = "stylesheet";
    styles.href = new URL("../css/ps-buddy.css", script.src).href;
    document.head.appendChild(styles);

    ["pswsWhatsappPopup", "pswsWhatsappLauncher"].forEach((id) => {
        const oldWidget = document.getElementById(id);
        if (oldWidget) oldWidget.remove();
    });

    const widget = document.createElement("section");
    widget.id = "ps-buddy-widget";
    widget.className = "ps-buddy";
    widget.innerHTML = `
        <aside class="ps-buddy-invite" id="ps-buddy-invite">
            <span class="ps-buddy-invite-icon">${mascot}</span>
            <span><strong>Hi! I'm PS Buddy</strong><br>What can I help you with?</span>
            <button type="button" class="ps-buddy-invite-close" aria-label="Dismiss invitation">×</button>
        </aside>
        <section class="ps-buddy-panel" id="ps-buddy-panel" role="dialog" aria-modal="false" aria-labelledby="ps-buddy-title" hidden>
            <header class="ps-buddy-header">
                <span class="ps-buddy-avatar">${mascot}</span>
                <span class="ps-buddy-heading">
                    <strong id="ps-buddy-title">PS Buddy</strong>
                    <span>PS Web Studio assistant</span>
                    <span class="ps-buddy-status"><span aria-hidden="true"></span>Available</span>
                </span>
                <button type="button" class="ps-buddy-minimize" aria-label="Minimize chat" title="Minimize chat">−</button>
                <button type="button" class="ps-buddy-reset" aria-label="Start a new chat" title="Start a new chat">↻</button>
                <button type="button" class="ps-buddy-close" aria-label="Close chat">×</button>
            </header>
            <div class="ps-buddy-trust">Quick answers about services, projects, and getting started</div>
            <div class="ps-buddy-messages" id="ps-buddy-messages" aria-live="polite" aria-relevant="additions text"></div>
            <form class="ps-buddy-form" id="ps-buddy-form">
                <label class="ps-buddy-sr-only" for="ps-buddy-input">Message PS Buddy</label>
                <input id="ps-buddy-input" name="message" type="text" maxlength="500" placeholder="Ask me anything..." autocomplete="off" required>
                <button type="submit" aria-label="Send message"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 20 18-8L3 4l2 7 9 1-9 1-2 7Z" fill="currentColor"/></svg></button>
            </form>
            <footer class="ps-buddy-footer">Chats may be stored so our team can follow up. <a href="${whatsappUrl}?text=Hi%20PS%20Web%20Studio%2C%20I%20have%20a%20question." target="_blank" rel="noopener noreferrer">Chat with our team</a></footer>
        </section>
        <button type="button" class="ps-buddy-launcher" id="ps-buddy-launcher" aria-label="Open chat with PS Buddy" aria-expanded="false" aria-controls="ps-buddy-panel">
            ${mascot}<span class="ps-buddy-launcher-label">Chat with PS Buddy</span>
        </button>
    `;
    document.body.appendChild(widget);

    const panel = widget.querySelector("#ps-buddy-panel");
    const launcher = widget.querySelector("#ps-buddy-launcher");
    const invite = widget.querySelector("#ps-buddy-invite");
    const messages = widget.querySelector("#ps-buddy-messages");
    const input = widget.querySelector("#ps-buddy-input");
    const form = widget.querySelector("#ps-buddy-form");
    let projectBrief = null;
    let hasWelcomed = false;
    let mascotStateTimeout = 0;
    const conversationId = window.crypto?.randomUUID?.() || ("psb-" + Date.now() + "-" + Math.random().toString(36).slice(2));
    const transcript = [];
    let pending = false;
    const supabaseUrl = "https://jerlrkqevhevulupcowu.supabase.co";
    const supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Implcmxya3FldmhldnVsdXBjb3d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYxODgyODksImV4cCI6MjEwMTc2NDI4OX0.VBKZPlgv9LiSJttmP0pI4Q-3eRPqDKnU9fyp-SvRLg";

    function recordMessage(role, content) {
        transcript.push({ role, content: String(content).slice(0, 1200), created_at: new Date().toISOString() });
        try {
            const history = JSON.parse(localStorage.getItem("psBuddyHistory") || "[]");
            history.push({ role, content: String(content).slice(0, 1200), at: Date.now() });
            localStorage.setItem("psBuddyHistory", JSON.stringify(history.slice(-40)));
        } catch (_) { /* Private browsing may disable local storage. */ }
        if (window.crypto?.randomUUID) {
            const createdAt = new Date().toISOString();
            fetch(`${supabaseUrl}/rest/v1/chatbot_sessions`, {
                method: "POST", headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
                body: JSON.stringify({ id: conversationId, page_url: location.href, updated_at: createdAt })
            }).then(() => fetch(`${supabaseUrl}/rest/v1/chatbot_messages`, {
                method: "POST", headers: { apikey: supabaseAnonKey, Authorization: `Bearer ${supabaseAnonKey}`, "Content-Type": "application/json", Prefer: "return=minimal" },
                body: JSON.stringify({ session_id: conversationId, role, content: String(content).slice(0, 1200), created_at: createdAt })
            })).catch(() => {});
        }
    }

    async function askAssistant(question) {
        try {
            const response = await fetch("/.netlify/functions/chat-assistant", {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: question, history: transcript.slice(0, -1).slice(-12), page: location.pathname, sessionId: conversationId })
            });
            if (response.ok) {
                const data = await response.json();
                if (data.answer) return { text: data.answer };
            }
        } catch (_) { /* Keep the site assistant useful when the AI endpoint is not configured. */ }
        return answerIntent(question);
    }

    function setMascotState(state, duration) {
        if (!mascotStates.has(state)) {
            throw new RangeError("Unsupported PS Buddy mascot state: " + state);
        }

        window.clearTimeout(mascotStateTimeout);
        widget.querySelectorAll(".ps-buddy-mascot").forEach((character) => {
            character.dataset.state = state;
            character.src = mascotStateImages[state];
        });

        if (duration) {
            mascotStateTimeout = window.setTimeout(() => {
                widget.querySelectorAll(".ps-buddy-mascot").forEach((character) => {
                    character.dataset.state = "idle";
                    character.src = mascotStateImages.idle;
                });
            }, duration);
        }
    }

    function updateDialogMode() {
        panel.setAttribute("aria-modal", window.matchMedia("(max-width: 600px)").matches ? "true" : "false");
    }

    const projectQuestions = [
        {
            key: "project",
            prompt: "What are you looking to build?",
            choices: ["A new website", "A redesign", "A web app or portal"]
        },
        {
            key: "industry",
            prompt: "Which industry or audience is it for?",
            choices: ["Travel & tourism", "Healthcare", "Professional services", "Something else"]
        },
        {
            key: "budget",
            prompt: "Do you have a budget range in mind?",
            choices: ["Under ₹15,000", "₹15,000–₹50,000", "₹50,000+", "I'd like advice"]
        },
        {
            key: "timeline",
            prompt: "When would you like to get started?",
            choices: ["As soon as possible", "Within 1–2 months", "I'm flexible"]
        }
    ];

    function scrollMessages() {
        messages.scrollTop = messages.scrollHeight;
    }

    function addMessage(text, sender, actions, choices, animateMascot, persist) {
        if (sender === "bot" && animateMascot !== false) setMascotState("talking", 900);
        if (persist !== false && (sender === "bot" || sender === "user")) recordMessage(sender, text);

        const row = document.createElement("div");
        row.className = "ps-buddy-message ps-buddy-message-" + sender;
        const bubble = document.createElement("div");
        bubble.className = "ps-buddy-bubble";
        bubble.textContent = text;
        row.appendChild(bubble);

        if (Array.isArray(choices) && choices.length) {
            const options = document.createElement("div");
            options.className = "ps-buddy-choices";
            choices.forEach((choice) => {
                const button = document.createElement("button");
                button.type = "button";
                button.className = "ps-buddy-chip";
                button.textContent = choice;
                options.appendChild(button);
            });
            row.appendChild(options);
        }

        if (Array.isArray(actions) && actions.length) {
            const actionList = document.createElement("div");
            actionList.className = "ps-buddy-actions";
            actions.forEach((action) => {
                const link = document.createElement("a");
                link.className = "ps-buddy-action" + (action.primary ? " is-primary" : "");
                link.href = action.href;
                link.textContent = action.label;
                if (action.external) {
                    link.target = "_blank";
                    link.rel = "noopener noreferrer";
                }
                actionList.appendChild(link);
            });
            row.appendChild(actionList);
        }

        messages.appendChild(row);
        scrollMessages();
    }

    function answerQuestion(index) {
        const question = projectQuestions[index];
        addMessage(question.prompt, "bot", null, question.choices);
    }

    function startProjectBrief() {
        projectBrief = {};
        addMessage("Absolutely! I'll help you put together a short project brief. Nothing is sent anywhere unless you choose to open WhatsApp at the end.", "bot");
        answerQuestion(0);
    }

    function finishProjectBrief() {
        const brief = projectBrief;
        projectBrief = null;
        const summary = [
            "Hi PS Web Studio! I'd like to discuss a project.",
            "Project: " + brief.project,
            "Industry: " + brief.industry,
            "Budget: " + brief.budget,
            "Timeline: " + brief.timeline
        ].join("\n");
        addMessage("Thanks! Your brief is ready. Review it in WhatsApp and send it when you're ready; PS Web Studio can then confirm the scope and next steps.", "bot", [
            {
                label: "Review brief in WhatsApp",
                href: whatsappUrl + "?text=" + encodeURIComponent(summary),
                primary: true,
                external: true
            },
            { label: "See pricing", href: pageUrl("pricing.html") }
        ]);
    }

    function answerIntent(text) {
        const query = text.toLowerCase();

        if (/\b(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(query)) {
            return {
                text: "Hi! I'm PS Buddy, your PS Web Studio guide. I can help with services, pricing, past projects or starting a project."
            };
        }
        if (/\b(price|pricing|cost|budget|how much|quote|package|packages)\b/.test(query)) {
            return {
                text: "Website packages start at ₹14,999 for Starter, ₹24,999 for Business and ₹49,999 for Custom. Final pricing depends on scope; the team can provide a clear, no-obligation quote.",
                actions: [{ label: "Explore pricing", href: pageUrl("pricing.html"), primary: true }]
            };
        }
        if (/\b(seo|google|ranking|rank|search engine)\b/.test(query)) {
            return {
                text: "Projects can include technical and on-page SEO foundations. Search rankings depend on many factors, so no specific position or result can be guaranteed.",
                actions: [{ label: "SEO & web services", href: pageUrl("service.html"), primary: true }]
            };
        }
        if (/\b(service|services|what do you do|offer|build|website|redesign|booking|crm|dashboard)\b/.test(query)) {
            return {
                text: "PS Web Studio builds responsive business websites, redesigns, custom web apps and portals, travel booking platforms, CRM/admin dashboards, and speed or on-page SEO improvements.",
                actions: [{ label: "View services", href: pageUrl("service.html"), primary: true }]
            };
        }
        if (/\b(portfolio|projects|work|examples|clients)\b/.test(query)) {
            return {
                text: "Take a look at the project showcase for examples of travel platforms, business websites and custom tools.",
                actions: [{ label: "Browse projects", href: pageUrl("showcase/"), primary: true }]
            };
        }
        if (/\b(time|timeline|how long|delivery|turnaround|when)\b/.test(query)) {
            return {
                text: "Timing depends on the pages, features and content involved. Share a short project brief and the team can confirm a realistic schedule; proposals are typically provided within one business day."
            };
        }
        if (/\b(maintenan|support|after launch|post.launch|updates|bug fix)\b/.test(query)) {
            return {
                text: "A post-launch support period for delivered work is included as defined in the quote. Ongoing maintenance and updates can be arranged separately."
            };
        }
        if (/\b(own|ownership|domain|hosting|source code|source files)\b/.test(query)) {
            return {
                text: "The domain, hosting and source files are registered in your name. Exact deliverables and any third-party service costs are confirmed in the written scope."
            };
        }
        if (/\b(contact|email|phone|call|whatsapp|talk|human|team|person|reach)\b/.test(query)) {
            return {
                text: "You can reach PS Web Studio by phone at +91 87934 00545 or email pswebstudio.dev@gmail.com. WhatsApp opens directly with the team.",
                actions: [
                    { label: "Chat on WhatsApp", href: whatsappUrl + "?text=Hi%20PS%20Web%20Studio%2C%20I%20have%20a%20question.", primary: true, external: true },
                    { label: "Contact page", href: pageUrl("contact.html") }
                ]
            };
        }
        if (/\b(faq|frequently asked|question|help)\b/.test(query)) {
            return {
                text: "I can help with pricing, services, timelines, SEO, support and getting in touch. For more detailed answers, browse the FAQ page.",
                actions: [{ label: "Browse FAQs", href: pageUrl("faq.html"), primary: true }]
            };
        }

        return {
            text: "I don't want to guess about that. Try asking about services, pricing, project timelines or support, or message the PS Web Studio team directly.",
            actions: [
                { label: "Start a project", href: pageUrl("contact.html"), primary: true },
                { label: "Message the team", href: whatsappUrl + "?text=Hi%20PS%20Web%20Studio%2C%20I%20have%20a%20question.", external: true }
            ]
        };
    }

    function submitMessage(rawText) {
        const text = rawText.trim();
        if (!text || pending) return;
        addMessage(text, "user");

        if (projectBrief) {
            if (/^(cancel|stop|never mind)$/i.test(text)) {
                projectBrief = null;
                addMessage("No problem. Your draft was not sent. Ask me another question whenever you're ready.", "bot");
                return;
            }

            const nextAnswer = Object.keys(projectBrief).length;
            projectBrief[projectQuestions[nextAnswer].key] = text;
            if (nextAnswer + 1 < projectQuestions.length) {
                answerQuestion(nextAnswer + 1);
            } else {
                finishProjectBrief();
            }
            return;
        }

        if (/\b(start|plan|brief|new project|build me|need a website)\b/i.test(text)) {
            startProjectBrief();
            return;
        }

        pending = true;
        input.disabled = true;
        setMascotState("listening");
        askAssistant(text).then((result) => {
            setMascotState("thinking", 220);
            window.setTimeout(() => addMessage(result.text, "bot", result.actions), 220);
        }).catch(() => {
            addMessage("I couldn't retrieve that answer just now. Please try again, or contact our team and we'll get back to you.", "bot", [
                { label: "Chat with the team", href: whatsappUrl + "?text=" + encodeURIComponent(text), primary: true, external: true },
                { label: "Contact page", href: pageUrl("contact.html") }
            ]);
        }).finally(() => { pending = false; input.disabled = false; input.focus(); });
    }

    function openChat() {
        panel.hidden = false;
        launcher.setAttribute("aria-expanded", "true");
        updateDialogMode();
        invite.hidden = true;
        if (!hasWelcomed) {
            hasWelcomed = true;
            const saved = (() => { try { return JSON.parse(localStorage.getItem("psBuddyHistory") || "[]"); } catch (_) { return []; } })();
            if (saved.length) {
                saved.slice(-20).forEach((item) => addMessage(item.content, item.role === "user" ? "user" : "bot", null, null, false, false));
                transcript.push(...saved.slice(-20).map((item) => ({ role: item.role, content: item.content })));
            } else addMessage("Hi there! I'm PS Buddy, your PS Web Studio assistant. I can answer questions about our services, pricing, projects and more. What would you like to know?", "bot", null, [
                "Our services", "Pricing", "Portfolio", "Start a project"
            ], false);
        }
        window.requestAnimationFrame(() => input.focus());
    }

    function closeChat() {
        projectBrief = null;
        messages.replaceChildren();
        hasWelcomed = false;
        setMascotState("idle");
        panel.hidden = true;
        launcher.setAttribute("aria-expanded", "false");
        launcher.focus();
    }

    function minimizeChat() {
        setMascotState("idle");
        panel.hidden = true;
        launcher.setAttribute("aria-expanded", "false");
        launcher.focus();
    }

    launcher.addEventListener("pointerenter", () => setMascotState("waving", 650));
    launcher.addEventListener("click", () => {
        if (panel.hidden) openChat();
        else closeChat();
    });
    widget.querySelector(".ps-buddy-minimize").addEventListener("click", minimizeChat);
    widget.querySelector(".ps-buddy-close").addEventListener("click", closeChat);
    widget.querySelector(".ps-buddy-invite-close").addEventListener("click", () => {
        invite.hidden = true;
    });
    widget.querySelector(".ps-buddy-reset").addEventListener("click", () => {
        projectBrief = null;
        messages.replaceChildren();
        transcript.length = 0;
        try { localStorage.removeItem("psBuddyHistory"); } catch (_) { /* Ignore unavailable storage. */ }
        hasWelcomed = false;
        openChat();
    });
    widget.addEventListener("click", (event) => {
        const chip = event.target.closest(".ps-buddy-chip");
        if (!chip || !widget.contains(chip)) return;
        chip.parentElement.querySelectorAll("button").forEach((choice) => {
            choice.disabled = true;
        });
        submitMessage(chip.textContent);
    });
    form.addEventListener("submit", (event) => {
        event.preventDefault();
        submitMessage(input.value);
        input.value = "";
    });
    document.addEventListener("keydown", (event) => {
        if (panel.hidden) return;

        if (event.key === "Escape") {
            minimizeChat();
            return;
        }

        if (event.key !== "Tab" || !window.matchMedia("(max-width: 600px)").matches) return;

        const focusable = panel.querySelectorAll("button:not(:disabled), input:not(:disabled), a[href]");
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    });
    window.addEventListener("resize", updateDialogMode);
    window.setInterval(() => {
        const character = widget.querySelector(".ps-buddy-mascot");
        if (character && character.dataset.state === "idle" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            setMascotState("blinking", 220);
        }
    }, 4800);
})();
