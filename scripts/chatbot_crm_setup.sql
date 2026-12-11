-- Run once in the Supabase SQL editor to add the PS Buddy inbox to the existing CRM.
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
CREATE POLICY "Visitors can create chatbot sessions" ON public.chatbot_sessions
    FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Visitors can update chatbot sessions" ON public.chatbot_sessions;
CREATE POLICY "Visitors can update chatbot sessions" ON public.chatbot_sessions
    FOR UPDATE TO anon USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "Visitors can add chatbot messages" ON public.chatbot_messages;
CREATE POLICY "Visitors can add chatbot messages" ON public.chatbot_messages
    FOR INSERT TO anon WITH CHECK (true);
DROP POLICY IF EXISTS "Admins can read chatbot sessions" ON public.chatbot_sessions;
CREATE POLICY "Admins can read chatbot sessions" ON public.chatbot_sessions
    FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins can read chatbot messages" ON public.chatbot_messages;
CREATE POLICY "Admins can read chatbot messages" ON public.chatbot_messages
    FOR SELECT TO authenticated USING (true);

GRANT INSERT, UPDATE ON public.chatbot_sessions TO anon;
GRANT INSERT ON public.chatbot_messages TO anon;
GRANT SELECT ON public.chatbot_sessions, public.chatbot_messages TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.chatbot_messages_id_seq TO anon;
