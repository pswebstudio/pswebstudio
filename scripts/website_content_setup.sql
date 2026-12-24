-- Website content setup for the PSWeb Studio CRM
-- Run once in the Supabase SQL editor. Safe to re-run; nothing is dropped.
-- Admin policies use public.is_admin(); run scripts/security_hardening.sql to
-- create that helper and restrict it to your admin user UUID.

-- ---------------------------------------------------------------------------
-- Services shown across the website
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    description TEXT,
    icon_class TEXT DEFAULT 'fas fa-cog',
    features TEXT[] NOT NULL DEFAULT '{}',
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read services" ON public.services;
CREATE POLICY "Public can read services" ON public.services
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage services" ON public.services;
CREATE POLICY "Admins manage services" ON public.services
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS services_display_order_idx ON public.services(display_order);
CREATE INDEX IF NOT EXISTS services_enabled_idx ON public.services(is_enabled);

GRANT SELECT ON public.services TO anon;
GRANT ALL ON public.services TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Testimonials
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.testimonials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_name TEXT NOT NULL,
    company_name TEXT,
    content TEXT NOT NULL,
    rating INTEGER NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read testimonials" ON public.testimonials;
CREATE POLICY "Public can read testimonials" ON public.testimonials
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage testimonials" ON public.testimonials;
CREATE POLICY "Admins manage testimonials" ON public.testimonials
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS testimonials_display_order_idx ON public.testimonials(display_order);
CREATE INDEX IF NOT EXISTS testimonials_enabled_idx ON public.testimonials(is_enabled);

GRANT SELECT ON public.testimonials TO anon;
GRANT ALL ON public.testimonials TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Single-row site settings
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
    id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    site_name TEXT,
    meta_title TEXT,
    meta_description TEXT,
    contact_email TEXT,
    phone_number TEXT,
    address TEXT,
    footer_content TEXT,
    copyright_text TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read site settings" ON public.site_settings;
CREATE POLICY "Public can read site settings" ON public.site_settings
    FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins manage site settings" ON public.site_settings;
CREATE POLICY "Admins manage site settings" ON public.site_settings
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

GRANT SELECT ON public.site_settings TO anon;
GRANT ALL ON public.site_settings TO authenticated, service_role;

INSERT INTO public.site_settings (id, site_name, meta_title, meta_description, contact_email, phone_number, address, footer_content, copyright_text)
VALUES (
    1,
    'PSWeb Studio',
    'PSWeb Studio — Web Design & Development',
    'PSWeb Studio builds fast, responsive, SEO-friendly websites for businesses across travel, healthcare and services.',
    'pswebstudio.dev@gmail.com',
    '+91 87934 00545',
    'India',
    'PSWeb Studio builds fast, responsive, SEO-friendly websites for growing businesses.',
    '© 2026 PSWeb Studio. All rights reserved.'
)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Keep updated_at current on edits
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS services_touch_updated_at ON public.services;
CREATE TRIGGER services_touch_updated_at
    BEFORE UPDATE ON public.services
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS testimonials_touch_updated_at ON public.testimonials;
CREATE TRIGGER testimonials_touch_updated_at
    BEFORE UPDATE ON public.testimonials
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS site_settings_touch_updated_at ON public.site_settings;
CREATE TRIGGER site_settings_touch_updated_at
    BEFORE UPDATE ON public.site_settings
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Seed the services already shown on service.html (only when the table is empty)
-- ---------------------------------------------------------------------------
INSERT INTO public.services (title, description, icon_class, features, display_order)
SELECT v.title, v.description, v.icon_class, v.features, v.display_order
FROM (VALUES
    (
        'Frontend Web Development',
        'Semantic, standards-compliant pages in HTML5, CSS3 and modern JavaScript. Written by hand rather than assembled in a visual builder, so pages stay light and easy to maintain.',
        'fa-solid fa-laptop-code',
        ARRAY['Semantic HTML5', 'Modern CSS3', 'JavaScript ES6+', 'GSAP animations']::TEXT[],
        1
    ),
    (
        'Responsive UI & Mobile-First Design',
        'Layouts planned for phones first, then scaled up to tablets and large desktop screens. Touch-friendly navigation and clear paths to the enquiry form.',
        'fa-solid fa-mobile-screen-button',
        ARRAY['Bootstrap 5', 'Tailwind CSS', 'Touch carousels', 'Cross-browser QA']::TEXT[],
        2
    ),
    (
        'Travel & Tourism Portals',
        'Itinerary pages, tour filters, enquiry forms and WhatsApp booking triggers for DMCs, tour operators and hotels. This is the deepest area in the portfolio.',
        'fa-solid fa-plane-departure',
        ARRAY['Tour itineraries', 'Enquiry systems', 'WhatsApp chat', 'Destination guides']::TEXT[],
        3
    ),
    (
        'CRM & Admin Dashboards',
        'Password-protected admin areas for managing enquiries, bookings, leads and site content, so updates don''t need a developer for every small change.',
        'fa-solid fa-chart-line',
        ARRAY['Supabase auth', 'Lead tracking', 'Search & filters', 'Data export']::TEXT[],
        4
    ),
    (
        'Speed & Core Web Vitals',
        'Fixes for slow existing sites: render-blocking CSS and JS, oversized images, weak caching. Work is measured with PageSpeed Insights before and after, and the results are shared with you.',
        'fa-solid fa-gauge-high',
        ARRAY['WebP images', 'Lazy loading', 'Render optimization', 'LCP & CLS']::TEXT[],
        5
    ),
    (
        'Technical & On-Page SEO',
        'Proper heading structure, Schema.org JSON-LD, Open Graph cards, XML sitemaps and canonical tags. This sets up a sound base; rankings still depend on content and competition.',
        'fa-solid fa-magnifying-glass-chart',
        ARRAY['Schema JSON-LD', 'Open Graph', 'XML sitemaps', 'Search Console']::TEXT[],
        6
    )
) AS v(title, description, icon_class, features, display_order)
WHERE NOT EXISTS (SELECT 1 FROM public.services);
