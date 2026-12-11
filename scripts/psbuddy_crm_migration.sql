-- Non-destructive migration for PS Buddy CRM Lead Management
-- Run manually in Supabase SQL Editor after chatbot_crm_setup.sql

ALTER TABLE public.chatbot_leads
    ADD COLUMN IF NOT EXISTS lead_ref TEXT,
    ADD COLUMN IF NOT EXISTS business_name TEXT,
    ADD COLUMN IF NOT EXISTS service_category TEXT,
    ADD COLUMN IF NOT EXISTS idempotency_key TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS chatbot_leads_lead_ref_idx
    ON public.chatbot_leads(lead_ref)
    WHERE lead_ref IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS chatbot_leads_idempotency_idx
    ON public.chatbot_leads(idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS chatbot_leads_status_idx
    ON public.chatbot_leads(status);

-- Normalize default status to 'New'
ALTER TABLE public.chatbot_leads
    ALTER COLUMN status SET DEFAULT 'New';
