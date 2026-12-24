-- Run once in the Supabase SQL editor to add the PS Buddy inbox to the existing CRM.
-- Public visitors write through the Netlify function using the server-side service role key.
-- Admin policies use public.is_admin(); run scripts/security_hardening.sql to
-- create that helper and restrict it to your admin user UUID.
CREATE TABLE IF NOT EXISTS public.chatbot_sessions (
    id UUID PRIMARY KEY,
    page_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.chatbot_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id UUID NOT NULL REFERENCES public.chatbot_sessions(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'bot')),
    content TEXT NOT NULL CHECK (char_length(content) <= 1200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chatbot_messages_session_created_idx
    ON public.chatbot_messages(session_id, created_at);
CREATE INDEX IF NOT EXISTS chatbot_sessions_updated_idx
    ON public.chatbot_sessions(updated_at DESC);

ALTER TABLE public.chatbot_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chatbot_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Visitors can create chatbot sessions" ON public.chatbot_sessions;
DROP POLICY IF EXISTS "Visitors can update chatbot sessions" ON public.chatbot_sessions;
DROP POLICY IF EXISTS "Visitors can add chatbot messages" ON public.chatbot_messages;
DROP POLICY IF EXISTS "Admins can read chatbot sessions" ON public.chatbot_sessions;
CREATE POLICY "Admins can read chatbot sessions" ON public.chatbot_sessions
    FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "Admins can read chatbot messages" ON public.chatbot_messages;
CREATE POLICY "Admins can read chatbot messages" ON public.chatbot_messages
    FOR SELECT TO authenticated USING (public.is_admin());

REVOKE ALL ON public.chatbot_sessions, public.chatbot_messages FROM anon, authenticated;
GRANT SELECT ON public.chatbot_sessions, public.chatbot_messages TO authenticated;
GRANT ALL ON public.chatbot_sessions, public.chatbot_messages TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.chatbot_messages_id_seq TO service_role;

-- Leads captured directly by PS Buddy into the CRM
CREATE TABLE IF NOT EXISTS public.chatbot_leads (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id UUID REFERENCES public.chatbot_sessions(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    phone TEXT,
    email TEXT,
    project_type TEXT,
    budget TEXT,
    notes TEXT,
    page_url TEXT,
    status TEXT NOT NULL DEFAULT 'new',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chatbot_leads_created_idx
    ON public.chatbot_leads(created_at DESC);

ALTER TABLE public.chatbot_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read chatbot leads" ON public.chatbot_leads;
CREATE POLICY "Admins can read chatbot leads" ON public.chatbot_leads
    FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Admins can update chatbot leads" ON public.chatbot_leads;
CREATE POLICY "Admins can update chatbot leads" ON public.chatbot_leads
    FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

REVOKE ALL ON public.chatbot_leads FROM anon, authenticated;
GRANT SELECT, UPDATE ON public.chatbot_leads TO authenticated;
GRANT ALL ON public.chatbot_leads TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.chatbot_leads_id_seq TO service_role;
