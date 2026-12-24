-- Advanced CRM setup for PSWeb Studio
-- Run once in the Supabase SQL editor AFTER chatbot_crm_setup.sql and psbuddy_crm_migration.sql.
-- Admin policies use public.is_admin(); run scripts/security_hardening.sql to
-- create that helper and restrict it to your admin user UUID.
-- This migration is additive and non-destructive: existing leads are kept.

-- ---------------------------------------------------------------------------
-- 1. Enrich the existing leads table with CRM fields
-- ---------------------------------------------------------------------------
ALTER TABLE public.chatbot_leads
    ADD COLUMN IF NOT EXISTS priority TEXT NOT NULL DEFAULT 'Medium',
    ADD COLUMN IF NOT EXISTS score INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'PS Buddy',
    ADD COLUMN IF NOT EXISTS assigned_to TEXT,
    ADD COLUMN IF NOT EXISTS deal_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR',
    ADD COLUMN IF NOT EXISTS next_follow_up DATE,
    ADD COLUMN IF NOT EXISTS last_contacted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS lost_reason TEXT,
    ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Normalise any legacy status values so the pipeline buckets are predictable.
UPDATE public.chatbot_leads SET status = 'New' WHERE status IS NULL OR btrim(status) = '';
UPDATE public.chatbot_leads SET status = 'New' WHERE lower(status) = 'new';
UPDATE public.chatbot_leads SET status = 'Contacted' WHERE lower(status) IN ('contacted', 'in progress', 'in-progress');
UPDATE public.chatbot_leads SET status = 'Qualified' WHERE lower(status) = 'qualified';
UPDATE public.chatbot_leads SET status = 'Proposal' WHERE lower(status) IN ('proposal', 'proposal sent');
UPDATE public.chatbot_leads SET status = 'Negotiation' WHERE lower(status) = 'negotiation';
UPDATE public.chatbot_leads SET status = 'Won' WHERE lower(status) IN ('won', 'closed won', 'converted');
UPDATE public.chatbot_leads SET status = 'Lost' WHERE lower(status) IN ('lost', 'closed lost');

CREATE INDEX IF NOT EXISTS chatbot_leads_status_created_idx
    ON public.chatbot_leads(status, created_at DESC);
CREATE INDEX IF NOT EXISTS chatbot_leads_priority_idx
    ON public.chatbot_leads(priority);
CREATE INDEX IF NOT EXISTS chatbot_leads_follow_up_idx
    ON public.chatbot_leads(next_follow_up)
    WHERE next_follow_up IS NOT NULL;
CREATE INDEX IF NOT EXISTS chatbot_leads_source_idx
    ON public.chatbot_leads(source);

-- Keep updated_at fresh on every edit.
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS chatbot_leads_touch_updated_at ON public.chatbot_leads;
CREATE TRIGGER chatbot_leads_touch_updated_at
    BEFORE UPDATE ON public.chatbot_leads
    FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Activity log (notes, calls, emails, meetings, stage changes)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_activities (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lead_id BIGINT NOT NULL REFERENCES public.chatbot_leads(id) ON DELETE CASCADE,
    author TEXT,
    kind TEXT NOT NULL DEFAULT 'note', -- note | call | email | meeting | whatsapp | status
    body TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS crm_activities_lead_created_idx
    ON public.crm_activities(lead_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 3. Tasks and follow-ups
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.crm_tasks (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lead_id BIGINT NOT NULL REFERENCES public.chatbot_leads(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    due_at DATE,
    assigned_to TEXT,
    done BOOLEAN NOT NULL DEFAULT false,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS crm_tasks_lead_done_idx
    ON public.crm_tasks(lead_id, done);
CREATE INDEX IF NOT EXISTS crm_tasks_due_idx
    ON public.crm_tasks(due_at)
    WHERE done = false;

-- ---------------------------------------------------------------------------
-- 4. Row Level Security + grants (admins only, service role keeps full access)
-- ---------------------------------------------------------------------------
ALTER TABLE public.crm_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crm_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage crm activities" ON public.crm_activities;
CREATE POLICY "Admins manage crm activities" ON public.crm_activities
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins manage crm tasks" ON public.crm_tasks;
CREATE POLICY "Admins manage crm tasks" ON public.crm_tasks
    FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

REVOKE ALL ON public.crm_activities, public.crm_tasks FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_activities, public.crm_tasks TO authenticated;
GRANT ALL ON public.crm_activities, public.crm_tasks TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.crm_activities_id_seq TO authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE public.crm_tasks_id_seq TO authenticated, service_role;

-- Admin panel needs to create, edit and remove leads (not only read them).
DROP POLICY IF EXISTS "Admins can insert chatbot leads" ON public.chatbot_leads;
CREATE POLICY "Admins can insert chatbot leads" ON public.chatbot_leads
    FOR INSERT TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update chatbot leads" ON public.chatbot_leads;
CREATE POLICY "Admins can update chatbot leads" ON public.chatbot_leads
    FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete chatbot leads" ON public.chatbot_leads;
CREATE POLICY "Admins can delete chatbot leads" ON public.chatbot_leads
    FOR DELETE TO authenticated USING (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chatbot_leads TO authenticated;

-- Optional convenience view: one row per lead with activity/task rollups.
-- security_invoker makes the view run with the caller's RLS permissions, so
-- only the admin can read it and anon has no access.
CREATE OR REPLACE VIEW public.crm_lead_overview
WITH (security_invoker = true) AS
SELECT
    l.*,
    (SELECT count(*) FROM public.crm_activities a WHERE a.lead_id = l.id) AS activity_count,
    (SELECT count(*) FROM public.crm_tasks t WHERE t.lead_id = l.id AND t.done = false) AS open_tasks,
    (SELECT max(a.created_at) FROM public.crm_activities a WHERE a.lead_id = l.id) AS last_activity_at
FROM public.chatbot_leads l;

REVOKE ALL ON public.crm_lead_overview FROM anon;
REVOKE ALL ON public.crm_lead_overview FROM PUBLIC;
GRANT SELECT ON public.crm_lead_overview TO authenticated, service_role;
