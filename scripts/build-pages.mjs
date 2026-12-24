#!/usr/bin/env node
/**
 * PSWeb Studio — static landing page builder.
 *
 * Generates:
 *   /services/<slug>               (8 service pages)
 *   /industries/<slug>             (15 industry landing pages)
 *   /industries                    (industry hub)
 *   /sitemap.xml
 *
 * Content lives in scripts/page-data/*.mjs so pages stay consistent while every
 * page keeps its own distinct copy, metadata, schema and internal links.
 *
 * Run: node scripts/build-pages.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { services } from './page-data/services.mjs';
import { industries } from './page-data/industries.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const SITE = 'https://pswebstudio.netlify.app';
const WA_NUMBER = '918793400545';
const PHONE_DISPLAY = '+91 87934 00545';
const EMAIL = 'pswebstudio.dev@gmail.com';

const serviceBySlug = new Map(services.map((s) => [s.slug, s]));
const industryBySlug = new Map(industries.map((i) => [i.slug, i]));

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */
const esc = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const attr = (value = '') => esc(value).replace(/\n/g, ' ');
const json = (value) => JSON.stringify(value, null, 2).replace(/<\//g, '<\\/');
const waLink = (message) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(message)}`;
const quoteAttr = (service, type) =>
  attr(`openQuoteModal('${service.replace(/'/g, "\\'")}','Flexible','${type.replace(/'/g, "\\'")}');return false;`);

const P = '../'; // generated pages sit one folder below the site root

/* -------------------------------------------------------------------------- */
/* Site chrome (header, offcanvas, footer, quote modal, scripts)              */
/* -------------------------------------------------------------------------- */
function header(active = '', base = P) {
  const item = (key, href, icon, label) =>
    `<li${active === key ? ' class="active"' : ''}><a href="${base}${href}"${active === key ? ' aria-current="page"' : ''}><i class="${icon}"></i> ${label}</a></li>`;

  return `
    <a class="lp-skip" href="#main-content">Skip to content</a>

    <nav class="home-bottom-nav" aria-label="Mobile navigation">
        <a href="${base || './'}" class="bottom-nav-item"><i class="fa-solid fa-house"></i><span>Home</span></a>
        <a href="${base}service" class="bottom-nav-item${active === 'services' ? ' active' : ''}"><i class="fa-solid fa-layer-group"></i><span>Services</span></a>
        <a href="${base}industries" class="bottom-nav-item${active === 'industries' ? ' active' : ''}"><i class="fa-solid fa-industry"></i><span>Industries</span></a>
        <a href="${base}blog" class="bottom-nav-item"><i class="fa-solid fa-newspaper"></i><span>Blog</span></a>
        <a href="${base}contact" class="bottom-nav-item"><i class="fa-solid fa-envelope"></i><span>Contact</span></a>
    </nav>

    <div id="preloader" class="preloader"><div class="spinner"></div></div>

    <div class="fix-area">
        <div class="offcanvas__info">
            <div class="offcanvas__wrapper">
                <div class="offcanvas__content">
                    <div class="offcanvas__top mb-5 d-flex justify-content-between align-items-center">
                        <div class="offcanvas__logo">
                            <a href="${base || './'}"><img src="${base}assets/img/logo/psweb-logo-trans.png" alt="PSWeb Studio logo"></a>
                        </div>
                        <div class="offcanvas__close">
                            <button type="button" aria-label="Close menu"><i class="fa-solid fa-xmark"></i></button>
                        </div>
                    </div>
                    <p class="text d-none d-xl-block">PSWeb Studio builds fast, responsive, SEO-friendly websites and web applications for businesses across India, from first design to launch and ongoing care.</p>
                    <div class="mobile-menu fix mb-3"></div>
                    <div class="offcanvas__contact">
                        <h3>Let's Build Something Great</h3>
                        <div class="contact-info mt-3 mb-4">
                            <p class="text text-md"><i class="fa-solid fa-envelope me-2"></i><a href="mailto:${EMAIL}">${EMAIL}</a></p>
                            <p class="text text-md mt-2"><i class="fa-solid fa-phone me-2"></i><a href="tel:+${WA_NUMBER}">${PHONE_DISPLAY}</a></p>
                            <p class="text text-md mt-2"><i class="fa-solid fa-location-dot me-2"></i>Mumbai, Maharashtra, India</p>
                        </div>
                        <a href="javascript:void(0);" onclick="openQuoteModal();return false;" class="theme-btn theme-btn-sm gap-2 log-bt"><i class="fa-solid fa-paper-plane"></i> Start a Project</a>
                        <h3 class="mb-0 mt-4">Connect With Us</h3>
                        <div class="social-icon d-flex align-items-center">
                            <a href="https://www.instagram.com/pswebstudio/" target="_blank" rel="nofollow noopener noreferrer" aria-label="Instagram"><i class="fa-brands fa-instagram"></i></a>
                            <a href="https://www.linkedin.com/company/pswebstudio/" target="_blank" rel="nofollow noopener noreferrer" aria-label="LinkedIn"><i class="fa-brands fa-linkedin-in"></i></a>
                            <a href="https://github.com/pswebstudio" target="_blank" rel="nofollow noopener noreferrer" aria-label="GitHub"><i class="fa-brands fa-github"></i></a>
                            <a href="https://www.facebook.com/profile.php?id=61596248563991" target="_blank" rel="nofollow noopener noreferrer" aria-label="Facebook"><i class="fa-brands fa-facebook"></i></a>
                            <a href="https://wa.me/${WA_NUMBER}" target="_blank" rel="nofollow noopener noreferrer" aria-label="WhatsApp"><i class="fa-brands fa-whatsapp"></i></a>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
    <div class="offcanvas__overlay"></div>

    <div class="header-top-section">
        <div class="container-fluid">
            <div class="header-top-wrapper">
                <p><span>PSWeb Studio</span> - need a fast, modern website for your business? <a href="javascript:void(0);" onclick="openQuoteModal();return false;" class="topbar-lets-talk"><b>Let's Talk</b> <i class="fa-solid fa-arrow-right-long"></i></a></p>
                <div class="header-right">
                    <ul class="header-list">
                        <li><i class="fa-solid fa-envelope"></i> <a href="mailto:${EMAIL}">${EMAIL}</a></li>
                        <li><i class="fa-solid fa-phone"></i> <a href="tel:+${WA_NUMBER}">${PHONE_DISPLAY}</a></li>
                        <li><i class="fa-brands fa-whatsapp"></i> <a href="https://wa.me/${WA_NUMBER}" target="_blank" rel="noopener noreferrer">WhatsApp</a></li>
                    </ul>
                </div>
            </div>
        </div>
    </div>

    <header id="header-sticky" class="header-1">
        <div class="container-fluid">
            <div class="mega-menu-wrapper">
                <div class="header-main">
                    <div class="header-left">
                        <div class="logo">
                            <a href="${base || './'}" class="header-logo"><img src="${base}assets/img/logo/psweb-logo-trans.png" alt="PSWeb Studio logo"></a>
                        </div>
                    </div>
                    <div class="header-right d-flex justify-content-end align-items-center">
                        <div class="mean__menu-wrapper">
                            <div class="main-menu">
                                <nav id="mobile-menu" aria-label="Primary navigation">
                                    <ul>
                                        ${item('home', base ? '' : './', 'fa-solid fa-house', 'Home')}
                                        ${item('services', 'service', 'fa-solid fa-layer-group', 'Services')}
                                        ${item('industries', 'industries', 'fa-solid fa-industry', 'Industries')}
                                        ${item('projects', 'showcase/', 'fa-solid fa-laptop-code', 'Projects')}
                                        ${item('blog', 'blog', 'fa-solid fa-newspaper', 'Blog')}
                                        ${item('about', 'about', 'fa-solid fa-circle-info', 'About')}
                                        ${item('contact', 'contact', 'fa-solid fa-envelope', 'Contact')}
                                    </ul>
                                </nav>
                            </div>
                        </div>
                        <div class="header-button"><a href="javascript:void(0);" onclick="openQuoteModal();return false;" class="theme-btn">Get a Quote</a></div>
                        <div class="header__hamburger my-auto"><div class="sidebar__toggle"><i class="fa-solid fa-bars-staggered"></i></div></div>
                    </div>
                </div>
            </div>
        </div>
    </header>`;
}

function footer(base = P) {
  const serviceLinks = [
    ['Business Website Development', 'services/business-website-development'],
    ['Custom Web Applications', 'services/custom-web-application-development'],
    ['E-commerce Development', 'services/ecommerce-website-development'],
    ['SEO Services', 'services/seo-services'],
    ['All Services', 'service'],
  ];
  const industryLinks = [
    ['Education & Coaching', 'industries/education-coaching'],
    ['Travel & Tourism', 'industries/travel-tourism'],
    ['Healthcare & Clinics', 'industries/healthcare-clinics'],
    ['Real Estate', 'industries/real-estate'],
    ['Restaurants & Cafes', 'industries/restaurants-cafes'],
    ['All Industries', 'industries'],
  ];
  const li = ([label, href]) => `<li><a href="${base}${href}">${label}</a></li>`;

  return `
    <footer class="psws-pro-footer pf-human-footer">
        <div class="container">
            <div class="pf-main">
                <div class="pf-brand">
                    <a href="${base || './'}" class="pf-brand-link" aria-label="PSWeb Studio home">
                        <span class="pf-brand-plate"><img src="${base}assets/img/logo/psweb-logo-trans.png" alt="PSWeb Studio" width="157" height="44" loading="lazy" decoding="async"></span>
                    </a>
                    <p class="pf-brand-blurb">We're a small, hands-on team building fast, thoughtful websites and web apps for businesses that care about the details.</p>
                    <ul class="pf-brand-meta">
                        <li><i class="fa-solid fa-location-dot" aria-hidden="true"></i> Mumbai, India &middot; Serving clients across India</li>
                        <li><i class="fa-regular fa-clock" aria-hidden="true"></i> Mon to Sat, 9 AM to 7 PM IST</li>
                    </ul>
                    <div class="pf-social">
                        <span class="pf-social-label">Find us online</span>
                        <div class="pf-social-links">
                            <a href="https://www.facebook.com/profile.php?id=61596248563991" target="_blank" rel="nofollow noopener noreferrer" aria-label="Facebook"><i class="fa-brands fa-facebook-f" aria-hidden="true"></i></a>
                            <a href="https://www.instagram.com/pswebstudio/" target="_blank" rel="nofollow noopener noreferrer" aria-label="Instagram"><i class="fa-brands fa-instagram" aria-hidden="true"></i></a>
                            <a href="https://www.linkedin.com/company/pswebstudio/" target="_blank" rel="nofollow noopener noreferrer" aria-label="LinkedIn"><i class="fa-brands fa-linkedin-in" aria-hidden="true"></i></a>
                            <a href="https://github.com/pswebstudio" target="_blank" rel="nofollow noopener noreferrer" aria-label="GitHub"><i class="fa-brands fa-github" aria-hidden="true"></i></a>
                            <a href="https://wa.me/${WA_NUMBER}" target="_blank" rel="nofollow noopener noreferrer" aria-label="WhatsApp"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></a>
                        </div>
                    </div>
                </div>
                <nav class="pf-nav" aria-label="Footer navigation">
                    <div class="pf-col">
                        <h3><span aria-hidden="true"><i class="fa-solid fa-layer-group"></i></span> Services</h3>
                        <ul>${serviceLinks.map(li).join('')}</ul>
                    </div>
                    <div class="pf-col">
                        <h3><span aria-hidden="true"><i class="fa-solid fa-industry"></i></span> Industries</h3>
                        <ul>${industryLinks.map(li).join('')}</ul>
                    </div>
                    <div class="pf-col">
                        <h3><span aria-hidden="true"><i class="fa-solid fa-compass"></i></span> Explore</h3>
                        <ul>
                            <li><a href="${base}showcase/">Our Work</a></li>
                            <li><a href="${base}pricing">Pricing</a></li>
                            <li><a href="${base}blog">Blog &amp; Insights</a></li>
                            <li><a href="${base}faq">FAQ</a></li>
                            <li><a href="${base}about">About Us</a></li>
                            <li><a href="${base}contact">Contact</a></li>
                            <li><a href="${base}website-packages">Website Packages</a></li>
                            <li><a href="${base}contact">Get a Quote</a></li>
                        </ul>
                    </div>
                </nav>
                <div class="pf-notes">
                    <div class="pf-note-card pf-subscribe">
                        <div class="pf-note-head">
                            <span class="pf-note-num" aria-hidden="true"><i class="fa-regular fa-envelope"></i></span>
                            <div>
                                <h3>Occasional notes on the web</h3>
                                <p>Practical tips on speed, SEO and building better websites. No spam, ever.</p>
                            </div>
                        </div>
                        <form action="#" class="psws-image-sub-form pf-sub-form">
                            <input type="email" name="email" id="newsletter-email" placeholder="Your email address" required autocomplete="email" aria-label="Email address">
                            <button type="submit" class="pf-sub-btn">Subscribe <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
                        </form>
                        <small class="pf-privacy"><i class="fa-solid fa-lock" aria-hidden="true"></i> We respect your privacy. Unsubscribe anytime.</small>
                    </div>
                    <div class="pf-note-card pf-wa-card">
                        <div class="pf-note-head">
                            <span class="pf-note-num" aria-hidden="true"><i class="fa-solid fa-headset"></i></span>
                            <div>
                                <h3>Prefer to just talk?</h3>
                                <p>Message us on WhatsApp. We usually reply within one business day.</p>
                            </div>
                        </div>
                        <a href="https://wa.me/${WA_NUMBER}" target="_blank" rel="noopener noreferrer" class="pf-wa-link">
                            <i class="fa-brands fa-whatsapp" aria-hidden="true"></i>
                            <span><strong>${PHONE_DISPLAY}</strong><small>Chat on WhatsApp</small></span>
                            <i class="fa-solid fa-arrow-right pf-wa-arrow" aria-hidden="true"></i>
                        </a>
                    </div>
                </div>
            </div>
            <div class="pf-bottom">
                <div class="pf-bottom-left"><p>&copy; 2026 PSWeb Studio. All rights reserved.</p></div>
                <div class="pf-bottom-right">
                    <a href="${base}privacy">Privacy Policy</a>
                    <a href="${base}terms">Terms &amp; Conditions</a>
                    <a href="#" class="pf-top psws-back-to-top">Back to top <i class="fa-solid fa-arrow-up" aria-hidden="true"></i></a>
                </div>
            </div>
        </div>
    </footer>`;
}

function quoteModal() {
  return `
    <div class="psm-overlay" id="contactModal" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <div class="psm-box">
            <button type="button" class="psm-close" id="closeModal" aria-label="Close modal"><i class="fa-solid fa-xmark"></i></button>
            <aside class="psm-side">
                <div class="psm-side-top">
                    <span class="psm-badge"><i class="fa-regular fa-file-lines"></i></span>
                    <h2 class="psm-title" id="modalTitle">Request a Project Proposal</h2>
                    <p class="psm-lead">Confirm your project details and share your contact information. We will send a tailored proposal.</p>
                </div>
                <div class="psm-summary" id="projectSummary">
                    <p class="psm-summary-title"><i class="fa-regular fa-clipboard"></i> Project Overview</p>
                    <div class="psm-row"><span class="psm-row-label">Service</span><span class="psm-row-value" id="summaryService">Custom Web Development</span></div>
                    <div class="psm-row"><span class="psm-row-label">Estimated Budget</span><span class="psm-row-value" id="summaryBudget">Flexible</span></div>
                    <div class="psm-row"><span class="psm-row-label">Category</span><span class="psm-row-value" id="summaryType">Commercial Website</span></div>
                </div>
                <ul class="psm-perks">
                    <li><span class="psm-perk-icon"><i class="fa-regular fa-clock"></i></span> Response within one business day</li>
                    <li><span class="psm-perk-icon"><i class="fa-solid fa-list-check"></i></span> Scope, timeline and cost breakdown</li>
                    <li><span class="psm-perk-icon"><i class="fa-solid fa-lock"></i></span> Your details stay confidential</li>
                </ul>
            </aside>
            <div class="psm-main">
                <h3 class="psm-main-title">Contact Details</h3>
                <p class="psm-main-sub">Fields marked <span class="psm-req">*</span> are required.</p>
                <form id="contactForm" class="modal-form psm-form" name="contact" method="POST" data-netlify="true" data-netlify-honeypot="bot-field">
                    <input type="hidden" name="form-name" value="contact">
                    <input type="hidden" name="service" id="modalService">
                    <input type="hidden" name="budget" id="modalBudget">
                    <input type="hidden" name="project-type" id="modalProjectType">
                    <div class="psm-fields">
                        <div class="psm-grid">
                            <div class="psm-field psm-full form-group">
                                <label for="modalName">Full Name <span class="psm-req">*</span></label>
                                <div class="psm-input"><i class="fa-regular fa-user"></i><input type="text" id="modalName" name="name" placeholder="Your full name" autocomplete="name" required></div>
                            </div>
                            <div class="psm-field form-group">
                                <label for="modalEmail">Email <span class="psm-req">*</span></label>
                                <div class="psm-input"><i class="fa-regular fa-envelope"></i><input type="email" id="modalEmail" name="email" placeholder="name@company.com" autocomplete="email" required></div>
                            </div>
                            <div class="psm-field form-group">
                                <label for="modalPhone">Contact Number <span class="psm-req">*</span></label>
                                <div class="psm-input"><i class="fa-solid fa-phone"></i><input type="tel" id="modalPhone" name="phone" placeholder="+91 98765 43210" autocomplete="tel" inputmode="tel" required></div>
                            </div>
                            <div class="psm-field form-group">
                                <label for="modalCompany">Company</label>
                                <div class="psm-input"><i class="fa-regular fa-building"></i><input type="text" id="modalCompany" name="company" placeholder="Company name" autocomplete="organization"></div>
                            </div>
                            <div class="psm-field form-group">
                                <label for="modalTimeline">Preferred Timeline</label>
                                <div class="psm-input psm-select"><i class="fa-regular fa-calendar"></i><select id="modalTimeline" name="timeline"><option value="">Select timeline</option><option>Within 2 weeks</option><option>1 month</option><option>2-3 months</option><option>Flexible</option></select></div>
                            </div>
                            <div class="psm-field psm-full form-group">
                                <label for="modalMessage">Project Requirements</label>
                                <div class="psm-input psm-textarea"><textarea id="modalMessage" name="message" rows="4" placeholder="Objectives, key features, reference websites, or anything else we should know."></textarea></div>
                            </div>
                            <div class="psm-full form-group checkbox-group">
                                <label class="psm-check" for="modalAgree"><input type="checkbox" id="modalAgree" name="agree" required checked><span>I agree to receive project communication regarding my inquiry.</span></label>
                            </div>
                            <div class="psm-full">
                                <button type="submit" class="theme-btn submit-btn psm-submit" id="submitBtn"><span class="btn-text"><i class="fa-regular fa-paper-plane"></i> Submit Project Inquiry</span><span class="btn-spinner d-none"><i class="fa-solid fa-spinner fa-spin"></i> Processing Request...</span></button>
                            </div>
                        </div>
                    </div>
                    <div class="form-success psm-success d-none">
                        <span class="psm-success-icon"><i class="fa-solid fa-circle-check"></i></span>
                        <h3>Inquiry Submitted Successfully</h3>
                        <p>Our team will review your requirements and contact you within one business day.</p>
                    </div>
                </form>
            </div>
        </div>
    </div>`;
}

function scripts(base = P) {
  return `
    <script src="${base}assets/js/jquery-3.7.1.min.js"></script>
    <script src="${base}assets/js/viewport.jquery.js"></script>
    <script src="${base}assets/js/bootstrap.bundle.min.js"></script>
    <script src="${base}assets/js/jquery.nice-select.min.js"></script>
    <script src="${base}assets/js/jquery.waypoints.js"></script>
    <script src="${base}assets/js/jquery.counterup.min.js"></script>
    <script src="${base}assets/js/swiper-bundle.min.js"></script>
    <script src="${base}assets/js/jquery.meanmenu.min.js"></script>
    <script src="${base}assets/js/wow.min.js"></script>
    <script src="${base}assets/js/main.js"></script>
    <script src="${base}assets/js/form-handler.js"></script>
    <script src="${base}assets/js/cms.js"></script>
    <script>
    (function () {
        var faqs = document.querySelectorAll('#lpFaqList .lp-faq');
        faqs.forEach(function (item) {
            item.addEventListener('toggle', function () {
                if (item.open) faqs.forEach(function (other) { if (other !== item) other.open = false; });
            });
        });
        document.querySelectorAll('.lp-jump a[href^="#"]').forEach(function (link) {
            link.addEventListener('click', function (e) {
                var target = document.querySelector(link.getAttribute('href'));
                if (!target) return;
                e.preventDefault();
                var top = target.getBoundingClientRect().top + window.pageYOffset - 84;
                window.scrollTo({ top: top, behavior: 'smooth' });
            });
        });
    })();
    </script>
    <script defer src="${base}assets/js/ps-buddy.js"></script>`;
}

/* -------------------------------------------------------------------------- */
/* Shared page shell + schema                                                 */
/* -------------------------------------------------------------------------- */
function pageShell({ title, description, canonical, schema, active, body, base = P, bodyClass = 'lp-page', css = 'landing-pages.css', preloadImage = '' }) {
  return `<!DOCTYPE html>
<html lang="en-IN">
<head>
    <meta charset="UTF-8">
    <meta http-equiv="X-UA-Compatible" content="IE=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#07141f">
    <meta name="author" content="PSWeb Studio">
    <title>${esc(title)}</title>
    <meta name="description" content="${attr(description)}">
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
    <link rel="canonical" href="${canonical}">

    <meta property="og:type" content="website">
    <meta property="og:site_name" content="PSWeb Studio">
    <meta property="og:locale" content="en_IN">
    <meta property="og:title" content="${attr(title)}">
    <meta property="og:description" content="${attr(description)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="${SITE}/assets/img/logo/psweb-logo-trans.png">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${attr(title)}">
    <meta name="twitter:description" content="${attr(description)}">
    <meta name="twitter:image" content="${SITE}/assets/img/logo/psweb-logo-trans.png">

    <link rel="icon" type="image/x-icon" href="${base}assets/img/favico/favicon.ico">
    <link rel="shortcut icon" href="${base}assets/img/favico/favicon.ico">
    <link rel="preconnect" href="https://cdnjs.cloudflare.com" crossorigin>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${preloadImage ? `    <link rel="preload" as="image" href="${preloadImage}" fetchpriority="high">\n` : ''}
    <link rel="stylesheet" href="${base}assets/css/bootstrap.min.css">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/css/all.min.css">
    <link rel="stylesheet" href="${base}assets/css/animate.css">
    <link rel="stylesheet" href="${base}assets/css/meanmenu.css">
    <link rel="stylesheet" href="${base}assets/css/swiper-bundle.min.css">
    <link rel="stylesheet" href="${base}assets/css/nice-select.css">
    <link rel="stylesheet" href="${base}assets/css/flacticon.css">
    <link rel="stylesheet" href="${base}assets/css/main.css">
    <link rel="stylesheet" href="${base}assets/css/style.css">
    <link rel="stylesheet" href="${base}assets/css/${css}">

    <script type="application/ld+json">
${json(schema)}
    </script>
</head>
<body class="${bodyClass}">
${header(active, base)}
    <div id="smooth-wrapper">
        <div id="smooth-content">
            <div class="lp-wrap">
${body}
            </div>
${footer(base)}
        </div>
    </div>
${quoteModal()}
${scripts(base)}
</body>
</html>
`;
}

function organizationNode() {
  return {
    '@type': 'Organization',
    '@id': `${SITE}/#organization`,
    name: 'PSWeb Studio',
    url: `${SITE}/`,
    logo: `${SITE}/assets/img/logo/psweb-logo-trans.png`,
    email: EMAIL,
    telephone: `+91-${WA_NUMBER.slice(2)}`,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Mumbai',
      addressRegion: 'Maharashtra',
      addressCountry: 'IN',
    },
    areaServed: { '@type': 'Country', name: 'India' },
    sameAs: [
      'https://www.instagram.com/pswebstudio/',
      'https://www.linkedin.com/company/pswebstudio/',
      'https://github.com/pswebstudio',
      'https://www.facebook.com/profile.php?id=61596248563991',
    ],
  };
}

function breadcrumbNode(canonical, trail) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${canonical}#breadcrumb`,
    itemListElement: trail.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function faqNode(canonical, faqs) {
  return {
    '@type': 'FAQPage',
    '@id': `${canonical}#faq`,
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: { '@type': 'Answer', text: faq.a },
    })),
  };
}

function baseGraphNodes() {
  return [
    organizationNode(),
    {
      '@type': 'WebSite',
      '@id': `${SITE}/#website`,
      url: `${SITE}/`,
      name: 'PSWeb Studio',
      publisher: { '@id': `${SITE}/#organization` },
      inLanguage: 'en-IN',
    },
  ];
}

/* -------------------------------------------------------------------------- */
/* Shared section renderers                                                   */
/* -------------------------------------------------------------------------- */
function crumbs(trail) {
  const parts = trail.map((item, index) => {
    const last = index === trail.length - 1;
    return last
      ? `<li class="cur" aria-current="page">${esc(item.name)}</li>`
      : `<li><a href="${item.href}">${esc(item.name)}</a></li>`;
  });
  return `<ol class="lp-crumbs">${parts.join('')}</ol>`;
}

function hero({ trail, eyebrow, icon, titleHtml, lead, primaryLabel, waMessage, points, highlights, snapFoot }) {
  return `
        <section class="lp-hero" aria-labelledby="page-title">
            <div class="container">
                <div class="lp-hero-grid">
                    <div>
                        ${crumbs(trail)}
                        <span class="lp-eyebrow"><i class="${icon}"></i> ${esc(eyebrow)}</span>
                        <h1 id="page-title">${titleHtml}</h1>
                        <p class="lp-hero-lead">${esc(lead)}</p>
                        <div class="lp-hero-cta">
                            <a href="javascript:void(0);" onclick="${quoteAttr(primaryLabel.service, primaryLabel.type)}" class="lp-btn primary"><i class="fa-regular fa-paper-plane"></i> ${esc(primaryLabel.text)}</a>
                            <a href="${waLink(waMessage)}" target="_blank" rel="noopener noreferrer" class="lp-btn wa"><i class="fa-brands fa-whatsapp"></i> Chat on WhatsApp</a>
                        </div>
                        <ul class="lp-hero-points">
                            ${points.map((p) => `<li><i class="fa-solid fa-circle-check"></i> ${esc(p)}</li>`).join('')}
                        </ul>
                    </div>
                    <aside class="lp-snap" aria-label="At a glance">
                        <div class="lp-snap-head">
                            <span>At a glance</span>
                            <b><i class="fa-solid fa-circle-check"></i> Built for India</b>
                        </div>
                        <ul class="lp-snap-list">
                            ${highlights.map((h) => `<li><span class="lp-snap-ico"><i class="${h.icon}"></i></span><div><h3>${esc(h.title)}</h3><p>${esc(h.text)}</p></div></li>`).join('')}
                        </ul>
                        <div class="lp-snap-foot">
                            <div><small>${esc(snapFoot.small)}</small><strong>${esc(snapFoot.strong)}</strong></div>
                            <i class="fa-solid fa-arrow-trend-up"></i>
                        </div>
                    </aside>
                </div>
            </div>
        </section>

        <nav class="lp-jump" aria-label="On this page">
            <div class="container">
                <ul>
                    <li><a href="#overview">Overview</a></li>
                    <li><a href="#problems">Challenges</a></li>
                    <li><a href="#solutions">Solutions</a></li>
                    <li><a href="#features">Features</a></li>
                    <li><a href="#benefits">Benefits</a></li>
                    <li><a href="#process">Process</a></li>
                    <li><a href="#faq">FAQs</a></li>
                </ul>
            </div>
        </nav>`;
}

function sectionHead({ kicker, icon, title, lead, center = false }) {
  return `
                    <div class="lp-sec-head${center ? ' center' : ''}">
                        <span class="lp-kicker"><i class="${icon}"></i> ${esc(kicker)}</span>
                        <h2>${esc(title)}</h2>
                        <p>${esc(lead)}</p>
                    </div>`;
}

function overviewSection(item, chips) {
  return `
        <section class="lp-sec" id="overview">
            <div class="container">
                <div class="lp-intro-grid">
                    <div class="lp-prose">
                        <span class="lp-kicker"><i class="fa-solid fa-circle-info"></i> Overview</span>
                        <h2>${esc(item.introTitle)}</h2>
                        ${item.introBody.map((p) => `<p>${esc(p)}</p>`).join('')}
                        <ul class="lp-checks">
                            ${item.introChecks.map((c) => `<li><i class="fa-solid fa-circle-check"></i><span>${esc(c)}</span></li>`).join('')}
                        </ul>
                        ${chips && chips.length ? `<div class="lp-chips" aria-label="Tools and technologies">${chips.map((c) => `<span class="lp-chip"><i class="fa-solid fa-circle-check"></i> ${esc(c)}</span>`).join('')}</div>` : ''}
                    </div>
                    <aside class="lp-glance">
                        <small>${esc(item.glance.kicker)}</small>
                        <h3>${esc(item.glance.title)}</h3>
                        <p>${esc(item.glance.text)}</p>
                        <div class="lp-glance-bars">
                            ${item.glance.items.map((g) => `<div class="lp-glance-bar"><span><i class="${g.icon}"></i></span><div><b>${esc(g.title)}</b><em>${esc(g.text)}</em></div></div>`).join('')}
                        </div>
                        <a href="${item.glance.link.href}" class="lp-link-light">${esc(item.glance.link.text)} <i class="fa-solid fa-arrow-right"></i></a>
                    </aside>
                </div>
            </div>
        </section>`;
}

function problemsSection(item) {
  return `
        <section class="lp-sec tint" id="problems">
            <div class="container">
                ${sectionHead({ kicker: item.problemsKicker, icon: 'fa-solid fa-triangle-exclamation', title: item.problemsTitle, lead: item.problemsLead })}
                <div class="lp-problems">
                    ${item.problems.map((p) => `<article class="lp-problem"><span class="lp-problem-ico"><i class="${p.icon}"></i></span><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></article>`).join('')}
                </div>
            </div>
        </section>`;
}

function solutionsSection(item, mode) {
  const cards = item.solutions.map((s, i) => {
    const featured = i === 1;
    let linkHref;
    let linkLabel;
    if (mode === 'industry') {
      linkHref = s.service ? `${P}services/${s.service}` : `${P}contact`;
      linkLabel = s.service ? `Explore ${serviceBySlug.get(s.service).shortName.toLowerCase()}` : 'Discuss this solution';
    } else {
      linkHref = `${P}contact?service=${item.slug}`;
      linkLabel = 'Discuss this option';
    }
    return `
                    <article class="lp-solution${featured ? ' featured' : ''}">
                        <span class="lp-solution-num">0${i + 1}</span>
                        <span class="lp-solution-tag"><i class="fa-solid fa-star"></i> ${esc(s.tag)}</span>
                        <h3>${esc(s.name)}</h3>
                        <p>${esc(s.text)}</p>
                        <ul class="lp-solution-list">
                            ${s.deliverables.map((d) => `<li><i class="fa-solid fa-check"></i><span>${esc(d)}</span></li>`).join('')}
                        </ul>
                        <p class="lp-bestfor"><b>Best for:</b> ${esc(s.bestFor)}</p>
                        <a href="${linkHref}" class="lp-solution-link">${esc(linkLabel)} <i class="fa-solid fa-arrow-right"></i></a>
                    </article>`;
  }).join('');

  return `
        <section class="lp-sec" id="solutions">
            <div class="container">
                ${sectionHead({ kicker: item.solutionsKicker, icon: 'fa-solid fa-lightbulb', title: item.solutionsTitle, lead: item.solutionsLead })}
                <div class="lp-solutions">${cards}</div>
            </div>
        </section>`;
}

function featuresSection(item) {
  return `
        <section class="lp-sec tint" id="features">
            <div class="container">
                ${sectionHead({ kicker: item.featuresKicker, icon: 'fa-solid fa-sliders', title: item.featuresTitle, lead: item.featuresLead })}
                <div class="lp-features">
                    ${item.features.map((f) => `<article class="lp-feature"><span class="lp-feature-ico"><i class="${f.icon}"></i></span><div><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p></div></article>`).join('')}
                </div>
            </div>
        </section>`;
}

function benefitsSection(item) {
  return `
        <section class="lp-sec dark" id="benefits">
            <div class="container">
                ${sectionHead({ kicker: item.benefitsKicker, icon: 'fa-solid fa-arrow-trend-up', title: item.benefitsTitle, lead: item.benefitsLead })}
                <div class="lp-benefits">
                    ${item.benefits.map((b, i) => `<article class="lp-benefit"><div class="lp-benefit-top"><span class="lp-benefit-ico"><i class="${b.icon}"></i></span><span class="lp-benefit-num">0${i + 1}</span></div><h3>${esc(b.title)}</h3><p>${esc(b.text)}</p></article>`).join('')}
                </div>
            </div>
        </section>`;
}

function processSection(item) {
  return `
        <section class="lp-sec" id="process">
            <div class="container">
                ${sectionHead({ kicker: item.processKicker, icon: 'fa-solid fa-list-check', title: item.processTitle, lead: item.processLead })}
                <div class="lp-steps">
                    ${item.process.map((step, i) => `<article class="lp-step"><div class="lp-step-num">0${i + 1}</div><h3>${esc(step.title)}</h3><p>${esc(step.text)}</p></article>`).join('')}
                </div>
            </div>
        </section>`;
}

function faqSection(item) {
  return `
        <section class="lp-sec tint" id="faq">
            <div class="container">
                ${sectionHead({ kicker: 'FAQs', icon: 'fa-solid fa-circle-question', title: item.faqTitle || 'Questions buyers ask before starting', lead: item.faqLead || 'Straight answers on scope, timelines, technology and what happens after launch.', center: true })}
                <div class="lp-faq-wrap" id="lpFaqList">
                    ${item.faqs.map((f, i) => `<details class="lp-faq"${i === 0 ? ' open' : ''}><summary>${esc(f.q)} <i class="fa-solid fa-chevron-down"></i></summary><div class="lp-faq-body">${esc(f.a)}</div></details>`).join('')}
                </div>
            </div>
        </section>`;
}

function relatedSection({ services: svcSlugs, industries: indSlugs, heading, lead }) {
  const svcCards = (svcSlugs || []).map((slug) => {
    const s = serviceBySlug.get(slug);
    return `<a class="lp-mini-card" href="${P}services/${s.slug}"><span class="lp-mini-ico"><i class="${s.icon}"></i></span><div><h3>${esc(s.name)}</h3><p>${esc(s.card)}</p><span>View service <i class="fa-solid fa-arrow-right"></i></span></div></a>`;
  }).join('');
  const indCards = (indSlugs || []).map((slug) => {
    const ind = industryBySlug.get(slug);
    return `<a class="lp-mini-card" href="${P}industries/${ind.slug}"><span class="lp-mini-ico"><i class="${ind.icon}"></i></span><div><h3>${esc(ind.name)}</h3><p>${esc(ind.card)}</p><span>View industry page <i class="fa-solid fa-arrow-right"></i></span></div></a>`;
  }).join('');

  return `
        <section class="lp-sec" id="related">
            <div class="container">
                ${sectionHead({ kicker: 'Keep exploring', icon: 'fa-solid fa-link', title: heading, lead })}
                <div class="lp-related">
                    ${svcCards}${indCards}
                </div>
                <div class="lp-link-row">
                    <a href="${P}service"><i class="fa-solid fa-layer-group"></i> All services</a>
                    <a href="${P}industries"><i class="fa-solid fa-industry"></i> All industries</a>
                    <a href="${P}website-packages"><i class="fa-solid fa-box-open"></i> Website packages</a>
                    <a href="${P}pricing"><i class="fa-solid fa-tags"></i> Pricing guide</a>
                    <a href="${P}faq"><i class="fa-solid fa-circle-question"></i> General FAQs</a>
                </div>
            </div>
        </section>`;
}

function ctaSection({ eyebrow, title, text, service, type, waMessage }) {
  return `
        <section class="lp-cta-band" aria-labelledby="cta-title">
            <div class="container">
                <div class="lp-cta">
                    <span class="lp-eyebrow"><i class="fa-regular fa-paper-plane"></i> ${esc(eyebrow)}</span>
                    <h2 id="cta-title">${esc(title)}</h2>
                    <p>${esc(text)}</p>
                    <div class="lp-cta-actions">
                        <a href="javascript:void(0);" onclick="${quoteAttr(service, type)}" class="lp-btn primary"><i class="fa-regular fa-paper-plane"></i> Request a proposal</a>
                        <a href="${waLink(waMessage)}" target="_blank" rel="noopener noreferrer" class="lp-btn wa"><i class="fa-brands fa-whatsapp"></i> WhatsApp ${PHONE_DISPLAY}</a>
                    </div>
                    <p class="lp-cta-note">Written scope and price within one business day. No obligation, no sales pressure.</p>
                </div>
            </div>
        </section>`;
}

const floatingWa = (message) => `
    <a class="lp-wa-float" href="${waLink(message)}" target="_blank" rel="noopener noreferrer" aria-label="Chat with PSWeb Studio on WhatsApp">
        <i class="fa-brands fa-whatsapp" aria-hidden="true"></i><span>WhatsApp us</span>
    </a>`;

/* -------------------------------------------------------------------------- */
/* Service pages                                                              */
/* -------------------------------------------------------------------------- */
function renderService(s) {
  const canonical = `${SITE}/services/${s.slug}`;
  const waMessage = `Hi PSWeb Studio, I'd like to discuss ${s.name} for my business.`;
  const trail = [
    { name: 'Home', href: `${P}` },
    { name: 'Services', href: `${P}service` },
    { name: s.name },
  ];
  const crumbTrail = [
    { name: 'Home', url: `${SITE}/` },
    { name: 'Services', url: `${SITE}/service` },
    { name: s.name, url: canonical },
  ];
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      ...baseGraphNodes(),
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: s.title,
        description: s.description,
        isPartOf: { '@id': `${SITE}/#website` },
        about: { '@id': `${canonical}#service` },
        breadcrumb: { '@id': `${canonical}#breadcrumb` },
        inLanguage: 'en-IN',
      },
      breadcrumbNode(canonical, crumbTrail),
      {
        '@type': 'Service',
        '@id': `${canonical}#service`,
        name: s.name,
        serviceType: s.name,
        description: s.description,
        url: canonical,
        provider: { '@id': `${SITE}/#organization` },
        areaServed: { '@type': 'Country', name: 'India' },
        audience: {
          '@type': 'BusinessAudience',
          audienceType: 'Small businesses, startups, professionals, established companies and entrepreneurs across India',
        },
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: `${s.name} scope`,
          itemListElement: s.solutions.map((sol) => ({
            '@type': 'Offer',
            itemOffered: { '@type': 'Service', name: sol.name, description: sol.text },
          })),
        },
      },
      faqNode(canonical, s.faqs),
    ],
  };

  const body = `
            <main id="main-content">
${hero({
  trail,
  eyebrow: s.heroEyebrow,
  icon: s.icon,
  titleHtml: s.heroTitleHtml,
  lead: s.heroLead,
  primaryLabel: { text: s.ctaButton || 'Request a proposal', service: s.name, type: 'Service Enquiry' },
  waMessage,
  points: s.heroPoints,
  highlights: s.heroHighlights,
  snapFoot: s.snapFoot,
})}
${overviewSection(s, s.tech)}
${problemsSection(s)}
${solutionsSection(s, 'service')}
${featuresSection(s)}
${benefitsSection(s)}
${processSection(s)}
${faqSection(s)}
${relatedSection({
  services: s.relatedServices,
  industries: s.relatedIndustries,
  heading: `More ways we help ${s.audienceShort || 'businesses'} grow online`,
  lead: 'Combine this service with a related capability, or see how it is applied in a specific industry.',
})}
${ctaSection({
  eyebrow: 'Start a conversation',
  title: s.ctaTitle,
  text: s.ctaText,
  service: s.name,
  type: 'Service Enquiry',
  waMessage,
})}
            </main>
${floatingWa(waMessage)}`;

  return pageShell({
    title: s.title,
    description: s.description,
    canonical,
    schema,
    active: 'services',
    body,
  });
}

/* -------------------------------------------------------------------------- */
/* Industry pages (contact-style UI)                                          */
/* -------------------------------------------------------------------------- */
function ipKicker(icon, text) {
  return `<span class="ip-kicker"><i class="${icon}" aria-hidden="true"></i> ${esc(text)}</span>`;
}

function ipSectionHead({ kicker, icon, title, lead, center = false, id = '' }) {
  return `
                    <div class="ip-sec-head${center ? ' center' : ''}">
                        ${ipKicker(icon, kicker)}
                        <h2${id ? ` id="${id}"` : ''}>${esc(title)}</h2>
                        ${lead ? `<p>${esc(lead)}</p>` : ''}
                    </div>`;
}

function ipBanner({ base, trail, eyebrow, icon, titleHtml, lead, primaryLabel, waMessage, points = [], foot }) {
  return `
        <section class="pj-banner ip-banner" aria-labelledby="page-title">
            <img class="pj-banner-img" src="${base}assets/img/banner/pswebstudio-1.jpg" alt="" width="1600" height="520" fetchpriority="high" decoding="async">
            <div class="container">
                <div class="pj-banner-main">
                    <div class="pj-banner-copy ip-banner-copy">
                        ${crumbs(trail)}
                        <span class="pj-banner-lead"><i class="${icon}" aria-hidden="true"></i> ${esc(eyebrow)}</span>
                        <h1 id="page-title">${titleHtml}</h1>
                        <p class="ip-banner-lead-text">${esc(lead)}</p>
                        <div class="ip-banner-cta">
                            <a href="javascript:void(0);" onclick="${quoteAttr(primaryLabel.service, primaryLabel.type)}" class="pj-btn green"><i class="fa-regular fa-paper-plane" aria-hidden="true"></i> ${esc(primaryLabel.text)}</a>
                            <a href="${waLink(waMessage)}" target="_blank" rel="noopener noreferrer" class="pj-btn ip-btn-banner"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Chat on WhatsApp</a>
                        </div>
                        ${points && points.length ? `<ul class="ip-banner-points">
                            ${points.map((p) => `<li><i class="fa-solid fa-circle-check" aria-hidden="true"></i> ${esc(p)}</li>`).join('')}
                        </ul>` : ''}
                    </div>
                </div>
                <div class="pj-banner-footer">
                    <p class="pj-banner-trust"><strong>${esc(foot.small)}</strong><br>${esc(foot.strong)}</p>
                    <div class="pj-banner-social">
                        <a href="${waLink(waMessage)}" target="_blank" rel="noopener noreferrer">WhatsApp <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>
                        <span aria-hidden="true">/</span>
                        <a href="mailto:${EMAIL}">Email <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>
                    </div>
                </div>
            </div>
        </section>`;
}

function ipGlanceCards(highlights) {
  return `
                    <div class="ip-glance-head">
                        <span><i class="fa-solid fa-circle-info" aria-hidden="true"></i> At a glance</span>
                        <span class="ip-glance-local"><i class="fa-solid fa-earth-asia" aria-hidden="true"></i> Built for India</span>
                    </div>
                    <div class="pj-stats ip-glance-cards">
                        ${highlights.map((h, i) => `<article class="pj-card pj-stat ip-glance-card">
                            <div class="pj-stat-head">
                                <span class="pj-stat-label">Snapshot 0${i + 1}</span>
                                <span class="pj-ico"><i class="${h.icon}" aria-hidden="true"></i></span>
                            </div>
                            <h2 class="ip-glance-title">${esc(h.title)}</h2>
                            <p class="pj-stat-desc">${esc(h.text)}</p>
                        </article>`).join('')}
                    </div>`;
}

function ipJumpNav(links) {
  return `
                    <nav class="pj-card ip-jump lp-jump" aria-label="On this page">
                        <ul>
                            ${links.map((l) => `<li><a href="${l.href}"><i class="${l.icon}" aria-hidden="true"></i> ${esc(l.label)}</a></li>`).join('')}
                        </ul>
                    </nav>`;
}

function ipOverview(item) {
  return `
        <section class="ip-sec" id="overview">
            <div class="row g-4">
                <div class="col-lg-7">
                    <div class="pj-card ct-section h-100">
                        ${ipKicker('fa-solid fa-circle-info', 'Overview')}
                        <h2 class="ct-card-title ip-card-title">${esc(item.introTitle)}</h2>
                        <div class="ip-prose">
                            ${item.introBody.map((p) => `<p>${esc(p)}</p>`).join('')}
                        </div>
                        <ul class="ip-checks">
                            ${item.introChecks.map((c) => `<li><i class="fa-solid fa-circle-check" aria-hidden="true"></i><span>${esc(c)}</span></li>`).join('')}
                        </ul>
                    </div>
                </div>
                <div class="col-lg-5">
                    <div class="pj-card ct-section h-100 d-flex flex-column">
                        ${ipKicker('fa-solid fa-bolt', item.glance.kicker)}
                        <h2 class="ct-card-title ip-card-title">${esc(item.glance.title)}</h2>
                        <p class="ct-card-subtitle">${esc(item.glance.text)}</p>
                        <div class="ip-glance-list">
                            ${item.glance.items.map((g) => `<div class="ct-info-tile ip-glance-tile">
                                <div class="ct-ico"><i class="${g.icon}" aria-hidden="true"></i></div>
                                <div class="ct-tile-text">
                                    <h3>${esc(g.title)}</h3>
                                    <p>${esc(g.text)}</p>
                                </div>
                            </div>`).join('')}
                        </div>
                        <div class="ct-direct-card ip-glance-direct">
                            <a href="${item.glance.link.href}" class="pj-btn green">${esc(item.glance.link.text)} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                        </div>
                    </div>
                </div>
            </div>
        </section>`;
}

function ipProblems(item) {
  return `
        <section class="ip-sec" id="problems">
            ${ipSectionHead({ kicker: item.problemsKicker, icon: 'fa-solid fa-triangle-exclamation', title: item.problemsTitle, lead: item.problemsLead })}
            <div class="ip-grid ip-problems-grid">
                ${item.problems.map((p) => `<article class="pj-card ip-tile-card ip-problem">
                    <span class="pj-ico"><i class="${p.icon}" aria-hidden="true"></i></span>
                    <h3>${esc(p.title)}</h3>
                    <p>${esc(p.text)}</p>
                </article>`).join('')}
            </div>
        </section>`;
}

function ipSolutions(item) {
  const cards = item.solutions.map((s, i) => {
    const featured = i === 1;
    const linkHref = s.service ? `${P}services/${s.service}` : `${P}contact`;
    const linkLabel = s.service ? `Explore ${serviceBySlug.get(s.service).shortName.toLowerCase()}` : 'Discuss this solution';
    return `
                    <article class="pj-card ip-solution${featured ? ' featured' : ''}">
                        <div class="ip-solution-top">
                            <span class="ip-num">0${i + 1}</span>
                            <span class="ip-tag"><i class="fa-solid fa-star" aria-hidden="true"></i> ${esc(s.tag)}</span>
                        </div>
                        <h3>${esc(s.name)}</h3>
                        <p class="ip-solution-text">${esc(s.text)}</p>
                        <ul class="ip-checks">
                            ${s.deliverables.map((d) => `<li><i class="fa-solid fa-check" aria-hidden="true"></i><span>${esc(d)}</span></li>`).join('')}
                        </ul>
                        <p class="ip-bestfor"><b>Best for:</b> ${esc(s.bestFor)}</p>
                        <a href="${linkHref}" class="ip-link">${esc(linkLabel)} <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                    </article>`;
  }).join('');

  return `
        <section class="ip-sec" id="solutions">
            ${ipSectionHead({ kicker: item.solutionsKicker, icon: 'fa-solid fa-lightbulb', title: item.solutionsTitle, lead: item.solutionsLead })}
            <div class="ip-grid ip-solutions-grid">${cards}
            </div>
        </section>`;
}

function ipFeatures(item) {
  return `
        <section class="ip-sec" id="features">
            <div class="pj-card ct-section ip-panel">
                ${ipSectionHead({ kicker: item.featuresKicker, icon: 'fa-solid fa-sliders', title: item.featuresTitle, lead: item.featuresLead })}
                <div class="ct-info-grid ip-features-grid">
                    ${item.features.map((f) => `<div class="ct-info-tile">
                        <div class="ct-ico"><i class="${f.icon}" aria-hidden="true"></i></div>
                        <div class="ct-tile-text">
                            <h3>${esc(f.title)}</h3>
                            <p>${esc(f.text)}</p>
                        </div>
                    </div>`).join('')}
                </div>
            </div>
        </section>`;
}

function ipBenefits(item) {
  return `
        <section class="ip-sec" id="benefits">
            ${ipSectionHead({ kicker: item.benefitsKicker, icon: 'fa-solid fa-arrow-trend-up', title: item.benefitsTitle, lead: item.benefitsLead })}
            <div class="ip-grid ip-benefits-grid">
                ${item.benefits.map((b, i) => `<article class="pj-card ip-tile-card ip-benefit">
                    <div class="ip-benefit-top">
                        <span class="pj-ico"><i class="${b.icon}" aria-hidden="true"></i></span>
                        <span class="ip-num">0${i + 1}</span>
                    </div>
                    <h3>${esc(b.title)}</h3>
                    <p>${esc(b.text)}</p>
                </article>`).join('')}
            </div>
        </section>`;
}

function ipProcess(item) {
  return `
        <section class="ip-sec" id="process">
            <div class="pj-card ct-section ip-panel">
                ${ipSectionHead({ kicker: item.processKicker, icon: 'fa-solid fa-list-check', title: item.processTitle, lead: item.processLead })}
                <ol class="ip-steps">
                    ${item.process.map((step, i) => `<li class="ip-step">
                        <span class="ip-step-num">0${i + 1}</span>
                        <div>
                            <h3>${esc(step.title)}</h3>
                            <p>${esc(step.text)}</p>
                        </div>
                    </li>`).join('')}
                </ol>
            </div>
        </section>`;
}

function ipFaq(item) {
  return `
        <section class="ip-sec" id="faq">
            ${ipSectionHead({ kicker: 'FAQs', icon: 'fa-solid fa-circle-question', title: item.faqTitle || 'Questions buyers ask before starting', lead: item.faqLead || 'Straight answers on scope, timelines, technology and what happens after launch.', center: true })}
            <div class="pj-card ip-faq-card">
                <div class="ip-faq-wrap" id="lpFaqList">
                    ${item.faqs.map((f, i) => `<details class="lp-faq"${i === 0 ? ' open' : ''}>
                        <summary>${esc(f.q)} <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>
                        <div class="lp-faq-body">${esc(f.a)}</div>
                    </details>`).join('')}
                </div>
            </div>
        </section>`;
}

function ipRelated({ services: svcSlugs, industries: indSlugs, heading, lead }) {
  const svcCards = (svcSlugs || []).map((slug) => {
    const s = serviceBySlug.get(slug);
    return `<a class="pj-card ip-related-card" href="${P}services/${s.slug}">
                        <span class="pj-ico"><i class="${s.icon}" aria-hidden="true"></i></span>
                        <div>
                            <h3>${esc(s.name)}</h3>
                            <p>${esc(s.card)}</p>
                            <span class="ip-link">View service <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span>
                        </div>
                    </a>`;
  }).join('');
  const indCards = (indSlugs || []).map((slug) => {
    const ind = industryBySlug.get(slug);
    return `<a class="pj-card ip-related-card" href="${P}industries/${ind.slug}">
                        <span class="pj-ico"><i class="${ind.icon}" aria-hidden="true"></i></span>
                        <div>
                            <h3>${esc(ind.name)}</h3>
                            <p>${esc(ind.card)}</p>
                            <span class="ip-link">View industry page <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></span>
                        </div>
                    </a>`;
  }).join('');

  return `
        <section class="ip-sec" id="related">
            ${ipSectionHead({ kicker: 'Keep exploring', icon: 'fa-solid fa-link', title: heading, lead })}
            <div class="ip-grid ip-related-grid">
                ${svcCards}${indCards}
            </div>
            <div class="ip-link-row">
                <a href="${P}service"><i class="fa-solid fa-layer-group" aria-hidden="true"></i> All services</a>
                <a href="${P}industries"><i class="fa-solid fa-industry" aria-hidden="true"></i> All industries</a>
                <a href="${P}website-packages"><i class="fa-solid fa-box-open" aria-hidden="true"></i> Website packages</a>
                <a href="${P}pricing"><i class="fa-solid fa-tags" aria-hidden="true"></i> Pricing guide</a>
                <a href="${P}faq"><i class="fa-solid fa-circle-question" aria-hidden="true"></i> General FAQs</a>
            </div>
        </section>`;
}

function ipCta({ eyebrow, title, text, service, type, waMessage, titleId = '' }) {
  return `
        <section class="ip-sec ip-cta-sec"${titleId ? ` aria-labelledby="${titleId}"` : ''}>
            <div class="ct-direct-card ip-cta">
                <div class="ip-cta-copy">
                    <span class="ip-kicker"><i class="fa-regular fa-paper-plane" aria-hidden="true"></i> ${esc(eyebrow)}</span>
                    <h2${titleId ? ` id="${titleId}"` : ''}>${esc(title)}</h2>
                    <p>${esc(text)}</p>
                </div>
                <div class="ip-cta-actions">
                    <a href="javascript:void(0);" onclick="${quoteAttr(service, type)}" class="pj-btn green"><i class="fa-regular fa-paper-plane" aria-hidden="true"></i> Request a proposal</a>
                    <a href="${waLink(waMessage)}" target="_blank" rel="noopener noreferrer" class="pj-btn ip-btn-wa"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> WhatsApp ${PHONE_DISPLAY}</a>
                    <p class="ip-cta-note">Written scope and price within one business day. No obligation, no sales pressure.</p>
                </div>
            </div>
        </section>`;
}

/* -------------------------------------------------------------------------- */
/* Industry pages                                                             */
/* -------------------------------------------------------------------------- */
function renderIndustry(ind) {
  const canonical = `${SITE}/industries/${ind.slug}`;
  const waMessage = `Hi PSWeb Studio, I run a ${ind.shortName} business and want to discuss a website.`;
  const trail = [
    { name: 'Home', href: `${P}` },
    { name: 'Industries', href: `${P}industries` },
    { name: ind.name },
  ];
  const crumbTrail = [
    { name: 'Home', url: `${SITE}/` },
    { name: 'Industries', url: `${SITE}/industries` },
    { name: ind.name, url: canonical },
  ];
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      ...baseGraphNodes(),
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: ind.title,
        description: ind.description,
        isPartOf: { '@id': `${SITE}/#website` },
        about: { '@id': `${canonical}#service` },
        breadcrumb: { '@id': `${canonical}#breadcrumb` },
        inLanguage: 'en-IN',
      },
      breadcrumbNode(canonical, crumbTrail),
      {
        '@type': 'Service',
        '@id': `${canonical}#service`,
        name: `Website development for ${ind.name}`,
        serviceType: ind.serviceType,
        description: ind.description,
        url: canonical,
        provider: { '@id': `${SITE}/#organization` },
        areaServed: { '@type': 'Country', name: 'India' },
        audience: { '@type': 'BusinessAudience', audienceType: ind.audience },
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: `Website solutions for ${ind.name}`,
          itemListElement: ind.solutions.map((sol) => ({
            '@type': 'Offer',
            itemOffered: { '@type': 'Service', name: sol.name, description: sol.text },
          })),
        },
      },
      faqNode(canonical, ind.faqs),
    ],
  };

  const banner = ipBanner({
    base: P,
    trail,
    eyebrow: ind.heroEyebrow,
    icon: ind.icon,
    titleHtml: ind.heroTitleHtml,
    lead: ind.heroLead,
    primaryLabel: { text: ind.ctaButton || 'Get a tailored proposal', service: `Website for ${ind.name}`, type: ind.name },
    waMessage,
    points: ind.heroPoints,
    foot: ind.snapFoot,
  });

  const jumpLinks = [
    { href: '#overview', icon: 'fa-solid fa-circle-info', label: 'Overview' },
    { href: '#problems', icon: 'fa-solid fa-triangle-exclamation', label: 'Challenges' },
    { href: '#solutions', icon: 'fa-solid fa-lightbulb', label: 'Solutions' },
    { href: '#features', icon: 'fa-solid fa-sliders', label: 'Features' },
    { href: '#benefits', icon: 'fa-solid fa-arrow-trend-up', label: 'Benefits' },
    { href: '#process', icon: 'fa-solid fa-list-check', label: 'Process' },
    { href: '#faq', icon: 'fa-solid fa-circle-question', label: 'FAQs' },
  ];

  const body = `
${banner}
        <main class="pj-page ip-main" id="main-content">
            <div class="container">
${ipGlanceCards(ind.heroHighlights)}
${ipJumpNav(jumpLinks)}
${ipOverview(ind)}
${ipProblems(ind)}
${ipSolutions(ind)}
${ipFeatures(ind)}
${ipBenefits(ind)}
${ipProcess(ind)}
${ipFaq(ind)}
${ipRelated({
  services: ind.featuredServices,
  industries: ind.relatedIndustries,
  heading: `Services and industries related to ${ind.shortName}`,
  lead: 'See the specific services that power these builds, or explore another sector we work with.',
})}
${ipCta({
  eyebrow: `Let's talk about your ${ind.shortName} website`,
  title: ind.ctaTitle,
  text: ind.ctaText,
  service: `Website for ${ind.name}`,
  type: ind.name,
  waMessage,
})}
            </div>
        </main>
${floatingWa(waMessage)}`;

  return pageShell({
    title: ind.title,
    description: ind.description,
    canonical,
    schema,
    active: 'industries',
    body,
    bodyClass: 'ip-body',
    css: 'industry-pages.css',
    preloadImage: `${P}assets/img/banner/pswebstudio-1.jpg`,
  });
}

/* -------------------------------------------------------------------------- */
/* Industry hub                                                               */
/* -------------------------------------------------------------------------- */
function renderIndustryHub() {
  const canonical = `${SITE}/industries`;
  const trail = [
    { name: 'Home', href: './' },
    { name: 'Industries' },
  ];
  const crumbTrail = [
    { name: 'Home', url: `${SITE}/` },
    { name: 'Industries', url: canonical },
  ];
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      ...baseGraphNodes(),
      {
        '@type': 'CollectionPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: 'Website Development by Industry | PSWeb Studio',
        description: 'Industry-specific website development for 15 sectors across India: education, healthcare, real estate, retail, manufacturing, hospitality and more.',
        isPartOf: { '@id': `${SITE}/#website` },
        breadcrumb: { '@id': `${canonical}#breadcrumb` },
        inLanguage: 'en-IN',
      },
      breadcrumbNode(canonical, crumbTrail),
      {
        '@type': 'ItemList',
        '@id': `${canonical}#industries`,
        name: 'Industries served by PSWeb Studio',
        numberOfItems: industries.length,
        itemListElement: industries.map((ind, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: ind.name,
          url: `${SITE}/industries/${ind.slug}`,
        })),
      },
    ],
  };

  const hubMessage = "Hi PSWeb Studio, I'd like to discuss a website for my industry.";
  const banner = ipBanner({
    base: '',
    trail,
    eyebrow: 'Industry solutions',
    icon: 'fa-solid fa-industry',
    titleHtml: 'Websites built around how your industry actually sells.',
    lead: 'Generic templates make every business look the same. We start with the way your customers decide, then design the pages, enquiry flows and features that fit your sector. Explore tailored website solutions for 15 industries across India.',
    primaryLabel: { text: 'Request a proposal', service: 'Industry Website', type: 'Commercial Website' },
    waMessage: hubMessage,
    points: [],
    foot: { small: 'Built for India', strong: 'Clear scope. Direct support.' },
  });

  const cards = industries.map((ind, i) => `
                    <article class="pj-card ip-hub-card">
                        <div class="ip-hub-card-top">
                            <span class="pj-ico"><i class="${ind.icon}" aria-hidden="true"></i></span>
                            <span class="ip-num">${String(i + 1).padStart(2, '0')}</span>
                        </div>
                        <h3>${esc(ind.name)}</h3>
                        <p>${esc(ind.card)}</p>
                        <div class="ip-tags">${ind.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>
                        <a href="industries/${ind.slug}" class="ip-link">View industry page <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a>
                    </article>`).join('');

  const serviceTiles = services.slice(0, 4).map((s) => `<div class="ct-info-tile">
                        <div class="ct-ico"><i class="${s.icon}" aria-hidden="true"></i></div>
                        <div class="ct-tile-text">
                            <h3>${esc(s.name)}</h3>
                            <p>${esc(s.card)}</p>
                            <p class="ip-tile-link"><a class="ip-link" href="services/${s.slug}">Explore service <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></a></p>
                        </div>
                    </div>`).join('');

  const insideTiles = [
    { icon: 'fa-solid fa-triangle-exclamation', title: 'Sector-specific problems', text: 'Six real gaps that stop buyers in your industry from enquiring, such as outdated menus, unclear room categories or slow quote turnaround.' },
    { icon: 'fa-solid fa-lightbulb', title: 'Three solution paths', text: 'A core website, a campaign landing page and a custom application option, each with deliverables, best-fit businesses and the service that powers it.' },
    { icon: 'fa-solid fa-sliders', title: 'Features, benefits and process', text: 'The features that matter to your customers, the outcomes they support and a five-stage delivery process from discovery to launch.' },
    { icon: 'fa-solid fa-circle-question', title: 'FAQs and a clear next step', text: 'Answers on scope, timelines, integrations and pricing plus quote and WhatsApp contact options that reach the developer directly.' },
  ].map((t) => `<div class="ct-info-tile">
                        <div class="ct-ico"><i class="${t.icon}" aria-hidden="true"></i></div>
                        <div class="ct-tile-text">
                            <h3>${esc(t.title)}</h3>
                            <p>${esc(t.text)}</p>
                        </div>
                    </div>`).join('');

  const hubJump = [
    { href: '#industries-list-title', icon: 'fa-solid fa-layer-group', label: 'Find your industry' },
    { href: '#hub-services-title', icon: 'fa-solid fa-screwdriver-wrench', label: 'How we deliver' },
    { href: '#hub-inside-title', icon: 'fa-solid fa-book-open', label: "What's inside" },
    { href: '#hub-cta-title', icon: 'fa-regular fa-paper-plane', label: 'Get a proposal' },
  ];

  const body = `
${banner}
            <main class="pj-page ip-main" id="main-content">
                <div class="container">
                    <div class="ip-glance-head">
                        <span><i class="fa-solid fa-industry" aria-hidden="true"></i> At a glance</span>
                        <span class="ip-glance-local"><i class="fa-solid fa-earth-asia" aria-hidden="true"></i> Built for India</span>
                    </div>
                    <div class="pj-stats ip-glance-cards">
                        <article class="pj-card pj-stat ip-glance-card">
                            <div class="pj-stat-head">
                                <span class="pj-stat-label">Coverage</span>
                                <span class="pj-ico"><i class="fa-solid fa-layer-group" aria-hidden="true"></i></span>
                            </div>
                            <h2 class="ip-glance-title">15 industry playbooks</h2>
                            <p class="pj-stat-desc">Each page covers sector-specific problems, three solution paths, features, benefits, process and FAQs.</p>
                        </article>
                        <article class="pj-card pj-stat ip-glance-card">
                            <div class="pj-stat-head">
                                <span class="pj-stat-label">Build</span>
                                <span class="pj-ico"><i class="fa-solid fa-mobile-screen" aria-hidden="true"></i></span>
                            </div>
                            <h2 class="ip-glance-title">Mobile-first, SEO-ready builds</h2>
                            <p class="pj-stat-desc">Fast, responsive pages structured for search and enquiries, delivered by one accountable developer.</p>
                        </article>
                        <article class="pj-card pj-stat ip-glance-card">
                            <div class="pj-stat-head">
                                <span class="pj-stat-label">Reach</span>
                                <span class="pj-ico"><i class="fa-solid fa-location-dot" aria-hidden="true"></i></span>
                            </div>
                            <h2 class="ip-glance-title">Serving businesses across India</h2>
                            <p class="pj-stat-desc">From coaching institutes and clinics to hotels, factories, stores and startups.</p>
                        </article>
                    </div>
${ipJumpNav(hubJump)}

                    <section class="ip-sec" aria-labelledby="industries-list-title">
                        ${ipSectionHead({ kicker: 'Choose your sector', icon: 'fa-solid fa-layer-group', title: 'Find your industry', lead: 'Each page covers the real problems buyers in that sector face, the website features that solve them, a delivery process and answers to common questions. No two pages are the same.', id: 'industries-list-title' })}
                        <div class="ip-grid ip-hub-grid">${cards}
                        </div>
                    </section>

                    <section class="ip-sec" aria-labelledby="hub-services-title">
                        <div class="pj-card ct-section ip-panel">
                            ${ipSectionHead({ kicker: 'How we deliver it', icon: 'fa-solid fa-screwdriver-wrench', title: 'One team, every capability behind your industry page', lead: 'An industry solution is assembled from our core services. You get one accountable developer instead of a chain of subcontractors.', id: 'hub-services-title' })}
                            <div class="ct-info-grid ip-hub-service-grid">
                                ${serviceTiles}
                            </div>
                            <div class="ip-link-row">
                                <a href="service"><i class="fa-solid fa-layer-group" aria-hidden="true"></i> View all ${services.length} services</a>
                                <a href="website-packages"><i class="fa-solid fa-box-open" aria-hidden="true"></i> Compare website packages</a>
                                <a href="showcase/"><i class="fa-solid fa-laptop-code" aria-hidden="true"></i> See real projects</a>
                                <a href="contact"><i class="fa-solid fa-envelope" aria-hidden="true"></i> Contact the developer</a>
                            </div>
                        </div>
                    </section>

                    <section class="ip-sec" aria-labelledby="hub-inside-title">
                        <div class="pj-card ct-section ip-panel">
                            ${ipSectionHead({ kicker: 'Inside every industry playbook', icon: 'fa-solid fa-book-open', title: 'What you will find on each industry page', lead: 'Every industry page follows the same practical structure, but the problems, solutions, features, process notes and FAQs are written for that sector alone.', id: 'hub-inside-title' })}
                            <div class="ct-info-grid ip-hub-inside-grid">
                                ${insideTiles}
                            </div>
                        </div>
                    </section>

${ipCta({
  eyebrow: "Don't see your industry?",
  title: 'If your customers search, compare and enquire online, we can help.',
  text: 'Tell us how your business wins customers today. We will map the pages and features that shorten that journey and send a written scope within one business day.',
  service: 'Industry Website',
  type: 'Commercial Website',
  waMessage: hubMessage,
  titleId: 'hub-cta-title',
})}
                </div>
            </main>
${floatingWa(hubMessage)}`;

  return pageShell({
    title: 'Website Development by Industry | PSWeb Studio',
    description: 'Industry-specific website development for 15 sectors across India: education, healthcare, real estate, retail, manufacturing, hospitality and more.',
    canonical,
    schema,
    active: 'industries',
    body,
    base: '',
    bodyClass: 'ip-body',
    css: 'industry-pages.css',
    preloadImage: 'assets/img/banner/pswebstudio-1.jpg',
  });
}

/* -------------------------------------------------------------------------- */
/* Sitemap                                                                    */
/* -------------------------------------------------------------------------- */
function renderSitemap() {
  const rootPages = [
    ['', '1.0'],
    ['service', '0.9'],
    ['industries', '0.9'],
    ['website-packages', '0.8'],
    ['pricing', '0.8'],
    ['web-development-pricing', '0.7'],
    ['website-design-cost', '0.7'],
    ['about', '0.7'],
    ['showcase/', '0.7'],
    ['blog', '0.7'],
    ['contact', '0.8'],
    ['faq', '0.6'],
    ['privacy', '0.2'],
    ['terms', '0.2'],
  ];
  const today = new Date().toISOString().slice(0, 10);
  const entry = (loc, priority) =>
    `    <url>\n        <loc>${SITE}/${loc}</loc>\n        <lastmod>${today}</lastmod>\n        <changefreq>monthly</changefreq>\n        <priority>${priority}</priority>\n    </url>`;

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
    ...rootPages.map(([loc, pr]) => entry(loc, pr)),
    ...services.map((s) => entry(`services/${s.slug}`, '0.8')),
    ...industries.map((i) => entry(`industries/${i.slug}`, '0.8')),
  ].join('\n')}\n</urlset>\n`;
}

/* -------------------------------------------------------------------------- */
/* Validate, build                                                            */
/* -------------------------------------------------------------------------- */
function validate() {
  const errors = [];
  const unique = (list, label) => {
    const seen = new Set();
    list.forEach((x) => {
      if (seen.has(x.slug)) errors.push(`Duplicate ${label} slug: ${x.slug}`);
      seen.add(x.slug);
    });
  };
  unique(services, 'service');
  unique(industries, 'industry');

  services.forEach((s) => {
    for (const key of ['title', 'description', 'heroTitleHtml', 'heroLead', 'introTitle', 'card', 'ctaTitle', 'ctaText']) {
      if (!s[key]) errors.push(`Service ${s.slug} missing ${key}`);
    }
    if (s.heroHighlights.length !== 3) errors.push(`Service ${s.slug}: heroHighlights should have 3 items`);
    if (s.heroPoints.length !== 3) errors.push(`Service ${s.slug}: heroPoints should have 3 items`);
    if (s.problems.length !== 6) errors.push(`Service ${s.slug}: expected 6 problems`);
    if (s.solutions.length !== 3) errors.push(`Service ${s.slug}: expected 3 solutions`);
    if (s.features.length !== 6) errors.push(`Service ${s.slug}: expected 6 features`);
    if (s.benefits.length !== 4) errors.push(`Service ${s.slug}: expected 4 benefits`);
    if (s.process.length !== 5) errors.push(`Service ${s.slug}: expected 5 process steps`);
    if (s.faqs.length < 5) errors.push(`Service ${s.slug}: expected at least 5 FAQs`);
    s.relatedServices.forEach((slug) => { if (!serviceBySlug.has(slug)) errors.push(`Service ${s.slug}: unknown related service ${slug}`); });
    s.relatedIndustries.forEach((slug) => { if (!industryBySlug.has(slug)) errors.push(`Service ${s.slug}: unknown related industry ${slug}`); });
  });

  industries.forEach((ind) => {
    for (const key of ['title', 'description', 'heroTitleHtml', 'heroLead', 'introTitle', 'card', 'ctaTitle', 'ctaText']) {
      if (!ind[key]) errors.push(`Industry ${ind.slug} missing ${key}`);
    }
    if (ind.heroHighlights.length !== 3) errors.push(`Industry ${ind.slug}: heroHighlights should have 3 items`);
    if (ind.heroPoints.length !== 3) errors.push(`Industry ${ind.slug}: heroPoints should have 3 items`);
    if (ind.problems.length !== 6) errors.push(`Industry ${ind.slug}: expected 6 problems`);
    if (ind.solutions.length !== 3) errors.push(`Industry ${ind.slug}: expected 3 solutions`);
    if (ind.features.length !== 6) errors.push(`Industry ${ind.slug}: expected 6 features`);
    if (ind.benefits.length !== 4) errors.push(`Industry ${ind.slug}: expected 4 benefits`);
    if (ind.process.length !== 5) errors.push(`Industry ${ind.slug}: expected 5 process steps`);
    if (ind.faqs.length < 5) errors.push(`Industry ${ind.slug}: expected at least 5 FAQs`);
    ind.solutions.forEach((sol) => { if (sol.service && !serviceBySlug.has(sol.service)) errors.push(`Industry ${ind.slug}: unknown solution service ${sol.service}`); });
    ind.featuredServices.forEach((slug) => { if (!serviceBySlug.has(slug)) errors.push(`Industry ${ind.slug}: unknown featured service ${slug}`); });
    ind.relatedIndustries.forEach((slug) => { if (!industryBySlug.has(slug)) errors.push(`Industry ${ind.slug}: unknown related industry ${slug}`); });
  });

  if (errors.length) {
    console.error('Validation failed:\n - ' + errors.join('\n - '));
    process.exit(1);
  }
}

async function write(relPath, content) {
  const full = join(ROOT, relPath);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, content, 'utf8');
  console.log(`  wrote ${relPath}`);
}

async function main() {
  validate();
  await mkdir(join(ROOT, 'services'), { recursive: true });
  await mkdir(join(ROOT, 'industries'), { recursive: true });

  console.log('Building service pages…');
  for (const s of services) await write(`services/${s.slug}.html`, renderService(s));

  console.log('Building industry pages…');
  for (const ind of industries) await write(`industries/${ind.slug}.html`, renderIndustry(ind));

  console.log('Building hubs and sitemap…');
  await write('industries.html', renderIndustryHub());
  await write('sitemap.xml', renderSitemap());

  console.log(`Done: ${services.length} services, ${industries.length} industries, 1 hub, 1 sitemap.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
