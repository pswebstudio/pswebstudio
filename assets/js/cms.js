/**
 * cms.js — Reads website content managed from the PSWeb Studio CRM.
 *
 * The admin panel (Leads CRM) writes to:
 *   - services        (Services screen)
 *   - testimonials    (Testimonials screen)
 *   - site_settings   (Site settings screen)
 *
 * This script renders that content on the public website. If the database is
 * empty, unreachable, or the tables are missing, the original static markup is
 * left untouched so the site always looks complete.
 */
(function () {
    'use strict';

    var SCRIPT_SRC = document.currentScript && document.currentScript.src;
    var SITE_ROOT = SCRIPT_SRC ? new URL('../../', SCRIPT_SRC) : new URL('./', window.location.href);
    var CONTACT_URL = new URL('contact', SITE_ROOT).href + '?service=';

    var SUPABASE_URL = 'https://jerlrkqevhevulupcowu.supabase.co';
    var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Implcmxya3FldmhldnVsdXBjb3d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYxODgyODksImV4cCI6MjEwMTc2NDI4OX0.VBKZPlgv9LiSJttmP0pI4QG-3eRPqDKnU9fyp-SvRLg';

    function rest(path) {
        return fetch(SUPABASE_URL + '/rest/v1/' + path, {
            headers: {
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': 'Bearer ' + SUPABASE_ANON_KEY
            }
        }).then(function (res) {
            if (!res.ok) throw new Error('Request failed: ' + res.status);
            return res.json();
        });
    }

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /* ---------- site settings: contact details everywhere ---------- */
    function applySettings(settings) {
        if (!settings) return;

        if (settings.contact_email) {
            var email = String(settings.contact_email).trim();
            document.querySelectorAll('a[href^="mailto:"]').forEach(function (a) {
                a.setAttribute('href', 'mailto:' + email);
                if (a.textContent.indexOf('@') !== -1) a.textContent = email;
            });
        }

        if (settings.phone_number) {
            var pretty = String(settings.phone_number).trim();
            var tel = pretty.replace(/[^\d+]/g, '');
            var wa = tel.replace(/\+/g, '');

            document.querySelectorAll('a[href^="tel:"]').forEach(function (a) {
                a.setAttribute('href', 'tel:' + tel);
                a.textContent = pretty;
            });
            document.querySelectorAll('a[href*="wa.me/"]').forEach(function (a) {
                a.setAttribute('href', a.getAttribute('href').replace(/wa\.me\/\d+/, 'wa.me/' + wa));
            });
            document.querySelectorAll('[data-cms="phone"], .psws-wa-number-bold').forEach(function (el) {
                el.textContent = pretty;
            });
        }

        if (settings.contact_email) {
            document.querySelectorAll('[data-cms="email"]').forEach(function (el) {
                el.textContent = String(settings.contact_email).trim();
            });
        }
        if (settings.address) {
            document.querySelectorAll('[data-cms="address"]').forEach(function (el) {
                el.textContent = String(settings.address).trim();
            });
        }
        if (settings.copyright_text) {
            document.querySelectorAll('[data-cms="copyright"]').forEach(function (el) {
                el.textContent = String(settings.copyright_text).trim();
            });
        }
    }

    /* ---------- services ---------- */
    function renderServices(list) {
        var grid = document.querySelector('[data-cms-services]');
        if (!grid || !list || !list.length) return;

        grid.innerHTML = list.map(function (s, index) {
            var features = Array.isArray(s.features) ? s.features : [];
            var num = String(index + 1).padStart(2, '0');
            var link = CONTACT_URL + encodeURIComponent(s.title || '');
            return '' +
                '<div class="col-xl-4 col-md-6">' +
                    '<article class="sv-card">' +
                        '<div class="sv-card-top">' +
                            '<span class="sv-ico"><i class="' + esc(s.icon_class || 'fa-solid fa-code') + '"></i></span>' +
                            '<span class="sv-num">' + num + '</span>' +
                        '</div>' +
                        '<h3>' + esc(s.title) + '</h3>' +
                        '<p>' + esc(s.description || '') + '</p>' +
                        (features.length
                            ? '<div class="sv-tags">' + features.map(function (f) {
                                return '<span class="sv-tag">' + esc(f) + '</span>';
                            }).join('') + '</div>'
                            : '') +
                        '<a href="' + link + '" class="sv-link">Discuss this service <i class="fa-solid fa-arrow-right"></i></a>' +
                    '</article>' +
                '</div>';
        }).join('');

        var heading = document.querySelector('[data-cms-services-heading]');
        if (heading) {
            heading.textContent = list.length + (list.length === 1 ? ' service, one developer' : ' services, one developer');
        }
    }

    /* ---------- testimonials ---------- */
    function renderTestimonials(list) {
        var wrapper = document.querySelector('[data-cms-testimonials]');
        if (!wrapper || !list || !list.length) return;

        wrapper.innerHTML = list.map(function (t) {
            var rating = Math.max(1, Math.min(5, Number(t.rating) || 5));
            var stars = '★★★★★'.slice(0, rating) + '☆☆☆☆☆'.slice(0, 5 - rating);
            var person = esc(t.client_name || 'Client');
            var company = t.company_name ? esc(t.company_name) : 'PSWeb Studio client';
            return '' +
                '<article class="swiper-slide psws-review-card">' +
                    '<span class="psws-review-label"><i class="fa-solid fa-circle-check"></i> Client review</span>' +
                    '<blockquote>"' + esc(t.content || '') + '"</blockquote>' +
                    '<div class="psws-review-person">' +
                        '<div class="psws-review-avatar"><img src="assets/img/logo/psweb-logo-trans.png" alt="' + person + '"></div>' +
                        '<div>' +
                            '<h3>' + person + '</h3>' +
                            '<p>' + company + ' · ' + stars + '</p>' +
                        '</div>' +
                    '</div>' +
                '</article>';
        }).join('');

        var slider = wrapper.closest('.testimonial-slider');
        if (slider && slider.swiper) {
            slider.swiper.update();
            slider.swiper.slideTo(0, 0);
        }
    }

    function boot() {
        var tasks = [];
        var hasContactInfo = document.querySelector(
            'a[href^="mailto:"], a[href^="tel:"], a[href*="wa.me/"], [data-cms]'
        );

        if (hasContactInfo) {
            tasks.push(rest('site_settings?select=*&id=eq.1').then(function (rows) {
                applySettings(rows && rows[0]);
            }));
        }

        if (document.querySelector('[data-cms-services]')) {
            tasks.push(rest('services?select=*&is_enabled=eq.true&order=display_order.asc,created_at.desc').then(renderServices));
        }

        if (document.querySelector('[data-cms-testimonials]')) {
            tasks.push(rest('testimonials?select=*&is_enabled=eq.true&order=display_order.asc,created_at.desc').then(renderTestimonials));
        }

        Promise.allSettled(tasks).catch(function () {
            /* Keep the static fallback content. */
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
