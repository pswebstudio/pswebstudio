/**
 * form-handler.js — Centralized Form & Quote Modal Handler for PSWeb Studio
 * 
 * Handles all website forms:
 * 1. Offcanvas Contact Form / Triggers
 * 2. Contact Page Form (#contact-form1)
 * 3. Quote Modal Form (#contactForm)
 * 4. Newsletter Forms (.newsletter-content form)
 * 
 * Stores all submissions in Supabase and sends email notifications via EmailJS
 * directly to pswebstudio.dev@gmail.com.
 */

(function () {
    'use strict';

    // Resolve the site root from this script's URL so clean links also work in subfolders.
    const SITE_ROOT_URL = new URL('../../', (document.currentScript && document.currentScript.src) || window.location.href);

    // ========================
    // CONFIGURATION
    // ========================
    const SUPABASE_URL = 'https://jerlrkqevhevulupcowu.supabase.co';
    const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Implcmxya3FldmhldnVsdXBjb3d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYxODgyODksImV4cCI6MjEwMTc2NDI4OX0.VBKZPlgv9LiSJttmP0pI4QG-3eRPqDKnU9fyp-SvRLg';

    // EmailJS Configuration
    const EMAILJS_PUBLIC_KEY = 'MbGaigcq6jsw45cDx';
    const EMAILJS_SERVICE_ID = 'service_b2li8zd';
    const EMAILJS_TEMPLATE_ID = 'template_9hlhaxr';
    const EMAILJS_NEWSLETTER_TEMPLATE_ID = '';

    const RECIPIENT_EMAIL = 'pswebstudio.dev@gmail.com';
    const WHATSAPP_NUMBER = '918793400545';

    // ========================
    // SUPABASE REST HELPERS
    // ========================
    function supabaseInsert(table, data) {
        return fetch(SUPABASE_URL + '/rest/v1/' + table, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': SUPABASE_ANON_KEY,
                'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
                'Prefer': 'return=minimal'
            },
            body: JSON.stringify(data)
        });
    }

    // Mirrors every website enquiry into the PSWeb Studio CRM (chatbot_leads)
    // through the Netlify function that holds the service-role key.
    // Resolves true only when the CRM confirms the lead was stored.
    async function sendToCrm(payload) {
        try {
            var res = await fetch('/.netlify/functions/psbuddy-lead', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(Object.assign({}, payload, {
                    pageUrl: window.location.href,
                    idempotencyKey: 'web-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10)
                }))
            });
            if (res.ok) {
                console.log('✅ Lead synced to CRM');
                return true;
            }
            console.warn('CRM lead sync failed with status:', res.status);
            return false;
        } catch (err) {
            console.warn('CRM lead sync error:', err);
            return false;
        }
    }

    // ========================
    // EMAILJS HELPER
    // Resolves true only when EmailJS accepts the message.
    // ========================
    async function sendEmailNotification(templateId, templateParams) {
        if (!EMAILJS_PUBLIC_KEY || !EMAILJS_SERVICE_ID || !templateId) {
            console.warn('EmailJS not configured — skipping email notification.');
            return false;
        }

        var params = Object.assign({}, templateParams);
        ['phone', 'service', 'budget', 'timeline'].forEach(function (k) {
            if (!params[k]) params[k] = 'Not provided';
        });
        params.to_email = RECIPIENT_EMAIL;
        params.page_url = window.location.href;
        params.submitted_at = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

        try {
            var res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    service_id: EMAILJS_SERVICE_ID,
                    template_id: templateId,
                    user_id: EMAILJS_PUBLIC_KEY,
                    template_params: params
                })
            });
            if (!res.ok) {
                var text = '';
                try { text = await res.text(); } catch (readErr) { text = ''; }
                console.error('EmailJS failed:', res.status, text);
                return false;
            }
            console.log('✅ EmailJS notification delivered to ' + RECIPIENT_EMAIL);
            return true;
        } catch (err) {
            console.error('EmailJS network error:', err);
            return false;
        }
    }

    // Saves an enquiry to the database, CRM and email in parallel and reports
    // each channel separately. The submission only counts as delivered when at
    // least one channel succeeds.
    async function saveInquiry(data, crmPayload, emailParams) {
        var dbSaved = false;
        try {
            var res = await supabaseInsert('inquiries', data);
            if (res.ok) {
                dbSaved = true;
                console.log('✅ Saved to Supabase (inquiries)');
            } else {
                console.error('Supabase insert failed with status:', res.status);
            }
        } catch (dbErr) {
            console.error('Supabase DB error:', dbErr);
        }

        var results = await Promise.all([
            sendToCrm(crmPayload),
            sendEmailNotification(EMAILJS_TEMPLATE_ID, emailParams)
        ]);
        var crmSaved = results[0] === true;
        var emailSent = results[1] === true;

        return {
            db: dbSaved,
            crm: crmSaved,
            email: emailSent,
            ok: dbSaved || crmSaved || emailSent
        };
    }

    function buildWhatsAppFallbackUrl(text) {
        var message = text || "Hi PSWeb Studio, I'd like to send an enquiry.";
        return 'https://wa.me/' + WHATSAPP_NUMBER + '?text=' + encodeURIComponent(message);
    }

    function showWhatsAppFallback(message, waText) {
        var existing = document.getElementById('pswsWaFallback');
        if (existing) existing.remove();

        var box = document.createElement('div');
        box.id = 'pswsWaFallback';
        box.className = 'psws-fallback';
        box.setAttribute('role', 'alert');

        var text = document.createElement('p');
        text.className = 'psws-fallback-msg';
        text.textContent = message;

        var link = document.createElement('a');
        link.className = 'psws-fallback-btn';
        link.href = buildWhatsAppFallbackUrl(waText);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.innerHTML = '<i class="fa-brands fa-whatsapp" aria-hidden="true"></i> Continue on WhatsApp';

        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'psws-fallback-close';
        close.setAttribute('aria-label', 'Dismiss');
        close.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
        close.addEventListener('click', function () { box.remove(); });

        box.appendChild(text);
        box.appendChild(link);
        box.appendChild(close);
        document.body.appendChild(box);
    }

    // ========================
    // TOAST / UI FEEDBACK
    // ========================
    function showToast(message, type) {
        var toast = document.getElementById('toastNotification');
        if (toast) {
            var toastContent = toast.querySelector('.toast-content p') || toast.querySelector('p');
            if (toastContent) toastContent.textContent = message;
            toast.classList.add('show');
            setTimeout(function () { toast.classList.remove('show'); }, 4000);
            return;
        }

        var toastEl = document.createElement('div');
        toastEl.className = 'psws-toast psws-toast--' + (type || 'success');
        toastEl.innerHTML =
            '<div class="psws-toast-icon">' +
            (type === 'error'
                ? '<i class="fa-solid fa-circle-xmark"></i>'
                : '<i class="fa-solid fa-circle-check"></i>') +
            '</div>' +
            '<div class="psws-toast-msg">' + message + '</div>';
        document.body.appendChild(toastEl);

        requestAnimationFrame(function () { toastEl.classList.add('psws-toast--visible'); });
        setTimeout(function () {
            toastEl.classList.remove('psws-toast--visible');
            setTimeout(function () { toastEl.remove(); }, 400);
        }, 4000);
    }

    function injectToastStyles() {
        if (document.getElementById('psws-toast-styles')) return;
        var style = document.createElement('style');
        style.id = 'psws-toast-styles';
        style.textContent =
            '.psws-toast{position:fixed;bottom:95px;right:25px;display:flex;align-items:center;gap:12px;' +
            'background:#fff;color:#1e293b;padding:16px 22px;border-radius:12px;box-shadow:0 10px 35px rgba(0,0,0,.18);' +
            'z-index:2147483647;transform:translateY(30px);opacity:0;transition:all .35s cubic-bezier(.4,0,.2,1);font-size:14.5px;font-weight:500;border:1px solid #e2e8f0;}' +
            '.psws-toast--visible{transform:translateY(0);opacity:1;}' +
            '.psws-toast--success .psws-toast-icon{color:#10b981;font-size:22px;}' +
            '.psws-toast--error .psws-toast-icon{color:#ef4444;font-size:22px;}' +
            '.psws-toast--error{border-left:4px solid #ef4444;}' +
            '.psws-toast--success{border-left:4px solid #10b981;}' +
            '.psws-fallback{position:fixed;right:25px;bottom:95px;z-index:2147483647;display:flex;flex-direction:column;gap:10px;width:min(360px,calc(100vw - 32px));padding:16px 40px 16px 18px;background:#fff;color:#1e293b;border:1px solid #e2e8f0;border-left:4px solid #ef4444;border-radius:12px;box-shadow:0 10px 35px rgba(0,0,0,.18);font-size:14px;line-height:1.45;}' +
            '.psws-fallback-msg{margin:0;font-weight:500;}' +
            '.psws-fallback-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:10px 14px;border-radius:9px;background:#25d366;color:#fff!important;font-size:14px;font-weight:700;text-decoration:none;}' +
            '.psws-fallback-btn:hover{background:#1da851;color:#fff!important;}' +
            '.psws-fallback-close{position:absolute;top:8px;right:8px;width:26px;height:26px;border:0;border-radius:7px;background:transparent;color:#64748b;cursor:pointer;line-height:1;}' +
            '.psws-fallback-close:hover{background:#f1f5f9;color:#0f172a;}' +
            '@media (max-width:576px){.psws-fallback{right:16px;bottom:90px;}}' +
            '.topbar-lets-talk{display:inline-flex;align-items:center;cursor:pointer;text-decoration:none;transition:all .25s ease;color:inherit;}' +
            '.topbar-lets-talk b{color:var(--theme,#0d9ce0)!important;border-bottom:1.5px solid var(--theme,#0d9ce0)!important;transition:all .25s ease;}' +
            '.topbar-lets-talk:hover b{color:#ffffff!important;border-bottom-color:#ffffff!important;}' +
            '.topbar-lets-talk i{font-size:11px;margin-left:4px;color:var(--theme,#0d9ce0);transition:transform .25s ease,color .25s ease;}' +
            '.topbar-lets-talk:hover i{color:#ffffff;transform:translateX(3px);}';
        document.head.appendChild(style);
    }

    // ========================
    // FORM: SET LOADING STATE
    // ========================
    function setFormLoading(btn, isLoading) {
        if (!btn) return;
        if (isLoading) {
            btn.disabled = true;
            btn.dataset.originalText = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Sending...';
        } else {
            btn.disabled = false;
            btn.innerHTML = btn.dataset.originalText || 'Send Message';
        }
    }

    // ========================
    // GLOBAL QUOTE MODAL SYSTEM
    // ========================
    window.openQuoteModal = function (prefillService, prefillBudget, prefillType) {
        var modal = document.getElementById('contactModal');
        if (!modal) {
            console.warn('contactModal not found on page');
            window.location.href = new URL('contact', SITE_ROOT_URL).href;
            return;
        }

        var service = prefillService || (document.getElementById('service-required') ? document.getElementById('service-required').value : '') || 'Custom Web Development';
        var budget = prefillBudget || (document.getElementById('budget-range') ? document.getElementById('budget-range').value : '') || 'Flexible';
        var projectType = prefillType || (document.getElementById('project-type') ? document.getElementById('project-type').value : '') || 'Commercial Website';

        var sInput = document.getElementById('modalService');
        var bInput = document.getElementById('modalBudget');
        var tInput = document.getElementById('modalProjectType');
        if (sInput) sInput.value = service;
        if (bInput) bInput.value = budget;
        if (tInput) tInput.value = projectType;

        var sSum = document.getElementById('summaryService');
        var bSum = document.getElementById('summaryBudget');
        var tSum = document.getElementById('summaryType');
        if (sSum) sSum.textContent = service;
        if (bSum) bSum.textContent = budget;
        if (tSum) tSum.textContent = projectType;

        modal.classList.add('active');
        document.body.classList.add('overflow-hidden');

        // Close offcanvas if it was open
        var offcanvas = document.querySelector('.offcanvas__info');
        var overlay = document.querySelector('.offcanvas__overlay');
        if (offcanvas) offcanvas.classList.remove('info-open');
        if (overlay) overlay.classList.remove('overlay-open');

        // Reset form states
        var form = document.getElementById('contactForm');
        if (form) {
            var successDiv = form.querySelector('.form-success');
            if (successDiv) successDiv.classList.add('d-none');
            var submitBtn = form.querySelector('#submitBtn') || form.querySelector('button[type="submit"]');
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.classList.remove('d-none');
            }
            var btnText = form.querySelector('.btn-text');
            var btnSpinner = form.querySelector('.btn-spinner');
            if (btnText) btnText.classList.remove('d-none');
            if (btnSpinner) btnSpinner.classList.add('d-none');
        }
    };

    window.closeQuoteModal = function () {
        var modal = document.getElementById('contactModal');
        if (modal) {
            modal.classList.remove('active');
            document.body.classList.remove('overflow-hidden');
        }
    };

    // ========================
    // HANDLER: OFFCANVAS CONTACT (#contact-form)
    // ========================
    function handleOffcanvasContact(form) {
        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            var btn = form.querySelector('button[type="submit"]');
            setFormLoading(btn, true);

            var data = {
                name: (form.querySelector('[name="name"]') || {}).value || '',
                email: (form.querySelector('[name="email"]') || {}).value || '',
                message: (form.querySelector('[name="message"]') || {}).value || '',
                source: 'offcanvas-contact'
            };

            if (!data.name || !data.email || !data.message) {
                showToast('Please fill in all required fields.', 'error');
                setFormLoading(btn, false);
                return;
            }

            try {
                var result = await saveInquiry(
                    data,
                    {
                        name: data.name,
                        email: data.email,
                        phone: data.phone || null,
                        service_category: 'General Website Inquiry',
                        notes: data.message,
                        source: 'Website · Offcanvas'
                    },
                    {
                        to_email: RECIPIENT_EMAIL,
                        from_name: data.name,
                        from_email: data.email,
                        user_name: data.name,
                        user_email: data.email,
                        name: data.name,
                        email: data.email,
                        phone: 'Not provided',
                        subject: 'Offcanvas Quick Inquiry',
                        service: 'General Website Inquiry',
                        budget: 'Flexible',
                        message: data.message,
                        source: 'Offcanvas Contact Form (' + (window.location.pathname || '/') + ')'
                    }
                );

                if (!result.ok) {
                    console.error('Offcanvas inquiry failed on all channels:', result);
                    showWhatsAppFallback(
                        "We couldn't save your message right now. Send it on WhatsApp so it isn't lost.",
                        "Hi PSWeb Studio, I'm " + data.name + " (" + data.email + "). " + data.message
                    );
                    return;
                }

                showToast('Your message has been sent successfully! We will get back to you soon.', 'success');
                form.reset();

                // Close offcanvas if open
                setTimeout(function () {
                    var offcanvas = document.querySelector('.offcanvas__info');
                    var overlay = document.querySelector('.offcanvas__overlay');
                    if (offcanvas) offcanvas.classList.remove('info-open');
                    if (overlay) overlay.classList.remove('overlay-open');
                }, 1200);

            } catch (err) {
                console.error('Offcanvas form error:', err);
                showToast('Something went wrong. Please WhatsApp us at +91 87934 00545.', 'error');
            } finally {
                setFormLoading(btn, false);
            }
        });
    }

    // ========================
    // HANDLER: CONTACT PAGE FORM (#contact-form1)
    // ========================
    function handleContactPageForm(form) {
        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            var btn = form.querySelector('button[type="submit"]');
            setFormLoading(btn, true);

            var data = {
                name: (form.querySelector('[name="name"]') || {}).value || '',
                phone: (form.querySelector('[name="phone"]') || {}).value || '',
                email: (form.querySelector('[name="email"]') || {}).value || '',
                subject: (form.querySelector('[name="subject"]') || {}).value || 'Website Inquiry',
                message: (form.querySelector('[name="message"]') || {}).value || '',
                source: 'contact-page'
            };

            if (!data.name || !data.email || !data.message) {
                showToast('Please fill in all required fields.', 'error');
                setFormLoading(btn, false);
                return;
            }

            try {
                var result = await saveInquiry(
                    data,
                    {
                        name: data.name,
                        email: data.email,
                        phone: data.phone || null,
                        service_category: data.subject || 'Website Inquiry',
                        notes: data.message,
                        source: 'Website · Contact page'
                    },
                    {
                        to_email: RECIPIENT_EMAIL,
                        from_name: data.name,
                        from_email: data.email,
                        user_name: data.name,
                        user_email: data.email,
                        name: data.name,
                        email: data.email,
                        phone: data.phone || 'Not provided',
                        subject: data.subject || 'Contact Page Inquiry',
                        service: data.subject || 'Website Inquiry',
                        budget: 'Flexible',
                        message: data.message,
                        source: 'Contact Page Form'
                    }
                );

                if (!result.ok) {
                    console.error('Contact page inquiry failed on all channels:', result);
                    showWhatsAppFallback(
                        "We couldn't save your message right now. Send it on WhatsApp so it isn't lost.",
                        "Hi PSWeb Studio, I'm " + data.name + " (" + data.email + "). " + data.message
                    );
                    return;
                }

                showToast('Thank you! Your message has been sent successfully. We will contact you within 24 hours.', 'success');
                form.reset();
            } catch (err) {
                console.error('Contact form error:', err);
                showToast('Something went wrong. Please try again or WhatsApp us at +91 87934 00545.', 'error');
            } finally {
                setFormLoading(btn, false);
            }
        });
    }

    // ========================
    // HANDLER: QUOTE MODAL (#contactForm)
    // ========================
    function handleQuoteModal(form) {
        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            var submitBtn = form.querySelector('#submitBtn') || form.querySelector('button[type="submit"]');
            var btnText = form.querySelector('.btn-text');
            var btnSpinner = form.querySelector('.btn-spinner');

            if (submitBtn) submitBtn.disabled = true;
            if (btnText) btnText.classList.add('d-none');
            if (btnSpinner) btnSpinner.classList.remove('d-none');

            var data = {
                name: (form.querySelector('[name="name"]') || {}).value || '',
                email: (form.querySelector('[name="email"]') || {}).value || '',
                phone: (form.querySelector('[name="phone"]') || {}).value || '',
                service: (form.querySelector('[name="service"]') || {}).value || '',
                budget: (form.querySelector('[name="budget"]') || {}).value || '',
                subject: (form.querySelector('[name="project-type"]') || {}).value || (form.querySelector('[name="service"]') || {}).value || 'Project Quote Request',
                message: (form.querySelector('[name="message"]') || {}).value || '',
                source: 'quote-modal'
            };

            var company = (form.querySelector('[name="company"]') || {}).value || '';
            var timeline = (form.querySelector('[name="timeline"]') || {}).value || '';
            if (company) data.message = 'Company: ' + company + '\n' + (data.message || '');
            if (timeline) data.message = 'Timeline: ' + timeline + '\n' + (data.message || '');

            if (!data.name || !data.email || !data.phone) {
                showToast('Please fill in all required fields (*).', 'error');
                if (submitBtn) submitBtn.disabled = false;
                if (btnText) btnText.classList.remove('d-none');
                if (btnSpinner) btnSpinner.classList.add('d-none');
                return;
            }

            try {
                var result = await saveInquiry(
                    data,
                    {
                        name: data.name,
                        email: data.email,
                        phone: data.phone,
                        business_name: company || null,
                        service_category: data.service || 'Custom Web Development',
                        budget: data.budget || null,
                        notes: data.message || null,
                        source: 'Website · Quote modal'
                    },
                    {
                        to_email: RECIPIENT_EMAIL,
                        from_name: data.name,
                        from_email: data.email,
                        user_name: data.name,
                        user_email: data.email,
                        name: data.name,
                        email: data.email,
                        phone: data.phone,
                        company: company || 'Not provided',
                        timeline: timeline || 'Flexible',
                        subject: 'Quote Request — ' + (data.service || 'Website Project'),
                        service: data.service || 'Custom Web Development',
                        budget: data.budget || 'Flexible',
                        message: data.message || 'No additional requirements provided.',
                        source: 'Quote Modal (' + (data.service || '') + ' | ' + (data.budget || '') + ')'
                    }
                );

                if (!result.ok) {
                    console.error('Quote request failed on all channels:', result);
                    showWhatsAppFallback(
                        "We couldn't save your quote request right now. Send it on WhatsApp so it isn't lost.",
                        "Hi PSWeb Studio, I'm " + data.name + ". I'd like a quote for " + (data.service || 'a website') +
                            (data.budget ? ' (budget: ' + data.budget + ')' : '') + '. ' + (data.message || '') +
                            ' Email: ' + data.email + ', Phone: ' + data.phone
                    );
                    return;
                }

                // Show success in modal
                var successDiv = form.querySelector('.form-success');
                if (successDiv) successDiv.classList.remove('d-none');
                if (submitBtn) submitBtn.classList.add('d-none');
                showToast('Quote request sent successfully! We will contact you within 24 hours.', 'success');

                setTimeout(function () {
                    window.closeQuoteModal();
                }, 4000);

            } catch (err) {
                console.error('Quote form error:', err);
                showToast('There was an error sending your request. Please try again or WhatsApp us.', 'error');
            } finally {
                if (submitBtn) submitBtn.disabled = false;
                if (btnText) btnText.classList.remove('d-none');
                if (btnSpinner) btnSpinner.classList.add('d-none');
            }
        });
    }

    // ========================
    // HANDLER: NEWSLETTER FORMS
    // ========================
    function handleNewsletter(form) {
        form.addEventListener('submit', async function (e) {
            e.preventDefault();
            var btn = form.querySelector('button[type="submit"]');
            var emailInput = form.querySelector('[name="email"]') || form.querySelector('input[type="email"]') || form.querySelector('input[type="text"]');
            setFormLoading(btn, true);

            var email = emailInput ? emailInput.value.trim() : '';

            if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                showToast('Please enter a valid email address.', 'error');
                setFormLoading(btn, false);
                return;
            }

            try {
                // 1. Supabase DB insert
                var dbSaved = false;
                var alreadySubscribed = false;
                try {
                    var res = await supabaseInsert('newsletter_subscribers', {
                        email: email,
                        source: window.location.pathname || 'website'
                    });
                    if (res.status === 409) {
                        alreadySubscribed = true;
                    } else if (res.ok) {
                        dbSaved = true;
                        console.log('✅ Saved to Supabase (newsletter_subscribers)');
                    } else {
                        console.error('Newsletter insert failed with status:', res.status);
                    }
                } catch (dbErr) {
                    console.error('Supabase DB error:', dbErr);
                }

                if (alreadySubscribed) {
                    showToast('You are already subscribed! Thank you.', 'success');
                    form.reset();
                    return;
                }

                // 2. EmailJS notification
                var emailSent = await sendEmailNotification(EMAILJS_NEWSLETTER_TEMPLATE_ID || EMAILJS_TEMPLATE_ID, {
                    to_email: RECIPIENT_EMAIL,
                    from_name: 'Newsletter Subscriber',
                    from_email: email,
                    user_name: 'Subscriber',
                    user_email: email,
                    name: 'Subscriber',
                    email: email,
                    phone: 'N/A',
                    subject: 'New Newsletter Subscriber: ' + email,
                    service: 'Newsletter Subscription',
                    budget: 'N/A',
                    message: 'New newsletter subscription from ' + email + ' on page: ' + (window.location.pathname || '/'),
                    source: 'Newsletter Footer Form'
                });

                if (!dbSaved && !emailSent) {
                    console.error('Newsletter subscription failed on all channels');
                    showToast('Something went wrong. Please try again.', 'error');
                    return;
                }

                showToast('Subscribed successfully! Thank you.', 'success');
                form.reset();
            } catch (err) {
                console.error('Newsletter form error:', err);
                showToast('Something went wrong. Please try again.', 'error');
            } finally {
                setFormLoading(btn, false);
            }
        });
    }

    // ========================
    // INITIALIZE & BIND
    // ========================
    function init() {
        injectToastStyles();

        // Bind modal close buttons
        var modal = document.getElementById('contactModal');
        if (modal) {
            var closeBtn = document.getElementById('closeModal');
            if (closeBtn) closeBtn.addEventListener('click', window.closeQuoteModal);
            modal.addEventListener('click', function (e) {
                if (e.target === modal) window.closeQuoteModal();
            });
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape') window.closeQuoteModal();
            });
        }

        // Global delegate for any click on topbar "Let's Talk" or "Get a Quote"
        document.addEventListener('click', function (e) {
            var trigger = e.target.closest('.topbar-lets-talk, .open-quote-modal, .open-quote-btn, [data-open-modal="quote"]');
            if (trigger) {
                e.preventDefault();
                window.openQuoteModal();
            }
        });

        // 1. Offcanvas contact forms
        document.querySelectorAll('#contact-form').forEach(function (form) {
            handleOffcanvasContact(form);
        });

        // 2. Contact page form
        document.querySelectorAll('#contact-form1').forEach(function (form) {
            form.removeAttribute('action');
            form.setAttribute('method', 'POST');
            handleContactPageForm(form);
        });

        // 3. Quote modal form
        var quoteForm = document.getElementById('contactForm');
        if (quoteForm) {
            handleQuoteModal(quoteForm);
        }

        // 4. Newsletter forms (legacy + current footer subscribe form)
        document.querySelectorAll('.newsletter-content form, .psws-image-sub-form').forEach(function (form) {
            handleNewsletter(form);
        });

        console.log('✅ PSWeb Studio — Central Form Handler Active (Supabase DB + EmailJS: ' + RECIPIENT_EMAIL + ')');
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
