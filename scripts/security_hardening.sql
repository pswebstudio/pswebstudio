-- ============================================================================
-- PSWeb Studio — Supabase security hardening
-- ============================================================================
-- Fixes:
--   1. Admin/CRM policies were `TO authenticated USING (true)`, so any
--      self-registered user could read or modify leads and site content.
--      Every admin policy now checks `public.is_admin()`, which only passes
--      for the single admin auth user UUID configured below.
--   2. `crm_lead_overview` ran with owner privileges and could bypass RLS.
--      It now uses `security_invoker = true` and is not readable by anon.
--
-- BEFORE RUNNING
--   1. Copy your admin user UUID from Supabase (SQL editor):
--        select id, email, created_at from auth.users order by created_at;
--      Then replace EVERY occurrence of 8d8715c5-2eb1-4dfc-8fd4-5c4626c634f7 below (2 places).
--   2. In the Supabase Dashboard -> Authentication -> Sign In / Providers
--      (or Settings, depending on dashboard version), turn OFF
--      "Allow new users to sign up", and disable anonymous sign-ins.
--
-- Safe to re-run. Existing leads and content are not deleted.
-- ============================================================================

DO $guard$
BEGIN
  IF '8d8715c5-2eb1-4dfc-8fd4-5c4626c634f7' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'Replace 8d8715c5-2eb1-4dfc-8fd4-5c4626c634f7 in scripts/security_hardening.sql with your admin auth user UUID before running.';
  END IF;
END
$guard$;

-- ---------------------------------------------------------------------------
-- 1. Single source of truth for "is the caller the admin?"
-- ---------------------------------------------------------------------------
-- Only the configured UUID passes. Anonymous and unknown authenticated users
-- always get false.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $fn$
  SELECT auth.uid() IS NOT NULL
     AND auth.uid() = '8d8715c5-2eb1-4dfc-8fd4-5c4626c634f7'::uuid;
$fn$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Replace every policy on admin-protected tables
-- ---------------------------------------------------------------------------
-- All existing policies are dropped first so no stale permissive policy can
-- survive alongside the new ones.
DO $policies$
DECLARE
  tbl text;
  pol record;
  protected_tables text[] := ARRAY[
    'services', 'testimonials', 'site_settings', 'projects',
    'chatbot_sessions', 'chatbot_messages', 'chatbot_leads',
    'crm_activities', 'crm_tasks'
  ];
BEGIN
  FOREACH tbl IN ARRAY protected_tables LOOP
    IF to_regclass(format('public.%I', tbl)) IS NULL THEN
      RAISE NOTICE 'Table public.% does not exist; skipping', tbl;
      CONTINUE;
    END IF;
    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;
  END LOOP;

  -- Public content tables: anon can read, only the admin can write.
  IF to_regclass('public.services') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Public can read services" ON public.services
      FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY "Admins manage services" ON public.services
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$sql$;
  END IF;

  IF to_regclass('public.testimonials') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Public can read testimonials" ON public.testimonials
      FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY "Admins manage testimonials" ON public.testimonials
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$sql$;
  END IF;

  IF to_regclass('public.site_settings') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Public can read site settings" ON public.site_settings
      FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY "Admins manage site settings" ON public.site_settings
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$sql$;
  END IF;

  IF to_regclass('public.projects') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Allow public read access to projects" ON public.projects
      FOR SELECT TO anon, authenticated USING (true)$sql$;
    EXECUTE $sql$CREATE POLICY "Allow full access to authenticated users" ON public.projects
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$sql$;
  END IF;

  -- CRM and chatbot tables: admin only (visitors write via Netlify functions
  -- using the service-role key, which bypasses RLS by design).
  IF to_regclass('public.chatbot_sessions') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Admins can read chatbot sessions" ON public.chatbot_sessions
      FOR SELECT TO authenticated USING (public.is_admin())$sql$;
  END IF;

  IF to_regclass('public.chatbot_messages') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Admins can read chatbot messages" ON public.chatbot_messages
      FOR SELECT TO authenticated USING (public.is_admin())$sql$;
  END IF;

  IF to_regclass('public.chatbot_leads') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Admins can read chatbot leads" ON public.chatbot_leads
      FOR SELECT TO authenticated USING (public.is_admin())$sql$;
    EXECUTE $sql$CREATE POLICY "Admins can insert chatbot leads" ON public.chatbot_leads
      FOR INSERT TO authenticated WITH CHECK (public.is_admin())$sql$;
    EXECUTE $sql$CREATE POLICY "Admins can update chatbot leads" ON public.chatbot_leads
      FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$sql$;
    EXECUTE $sql$CREATE POLICY "Admins can delete chatbot leads" ON public.chatbot_leads
      FOR DELETE TO authenticated USING (public.is_admin())$sql$;
  END IF;

  IF to_regclass('public.crm_activities') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Admins manage crm activities" ON public.crm_activities
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$sql$;
  END IF;

  IF to_regclass('public.crm_tasks') IS NOT NULL THEN
    EXECUTE $sql$CREATE POLICY "Admins manage crm tasks" ON public.crm_tasks
      FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$sql$;
  END IF;
END
$policies$;

-- ---------------------------------------------------------------------------
-- 3. Tighten table grants to match the policies
-- ---------------------------------------------------------------------------
DO $grants$
BEGIN
  IF to_regclass('public.services') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.services FROM anon, authenticated';
    EXECUTE 'GRANT SELECT ON public.services TO anon';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.services TO authenticated';
    EXECUTE 'GRANT ALL ON public.services TO service_role';
  END IF;

  IF to_regclass('public.testimonials') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.testimonials FROM anon, authenticated';
    EXECUTE 'GRANT SELECT ON public.testimonials TO anon';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.testimonials TO authenticated';
    EXECUTE 'GRANT ALL ON public.testimonials TO service_role';
  END IF;

  IF to_regclass('public.site_settings') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.site_settings FROM anon, authenticated';
    EXECUTE 'GRANT SELECT ON public.site_settings TO anon';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.site_settings TO authenticated';
    EXECUTE 'GRANT ALL ON public.site_settings TO service_role';
  END IF;

  IF to_regclass('public.projects') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.projects FROM anon, authenticated';
    EXECUTE 'GRANT SELECT ON public.projects TO anon';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.projects TO authenticated';
    EXECUTE 'GRANT ALL ON public.projects TO service_role';
  END IF;

  IF to_regclass('public.chatbot_sessions') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.chatbot_sessions FROM anon, authenticated';
    EXECUTE 'GRANT SELECT ON public.chatbot_sessions TO authenticated';
    EXECUTE 'GRANT ALL ON public.chatbot_sessions TO service_role';
  END IF;

  IF to_regclass('public.chatbot_messages') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.chatbot_messages FROM anon, authenticated';
    EXECUTE 'GRANT SELECT ON public.chatbot_messages TO authenticated';
    EXECUTE 'GRANT ALL ON public.chatbot_messages TO service_role';
  END IF;

  IF to_regclass('public.chatbot_messages_id_seq') IS NOT NULL THEN
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.chatbot_messages_id_seq TO service_role';
  END IF;

  IF to_regclass('public.chatbot_leads') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.chatbot_leads FROM anon, authenticated';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.chatbot_leads TO authenticated';
    EXECUTE 'GRANT ALL ON public.chatbot_leads TO service_role';
  END IF;

  IF to_regclass('public.chatbot_leads_id_seq') IS NOT NULL THEN
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.chatbot_leads_id_seq TO service_role, authenticated';
  END IF;

  IF to_regclass('public.crm_activities') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.crm_activities FROM anon, authenticated';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_activities TO authenticated';
    EXECUTE 'GRANT ALL ON public.crm_activities TO service_role';
  END IF;

  IF to_regclass('public.crm_activities_id_seq') IS NOT NULL THEN
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.crm_activities_id_seq TO authenticated, service_role';
  END IF;

  IF to_regclass('public.crm_tasks') IS NOT NULL THEN
    EXECUTE 'REVOKE ALL ON public.crm_tasks FROM anon, authenticated';
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON public.crm_tasks TO authenticated';
    EXECUTE 'GRANT ALL ON public.crm_tasks TO service_role';
  END IF;

  IF to_regclass('public.crm_tasks_id_seq') IS NOT NULL THEN
    EXECUTE 'GRANT USAGE, SELECT ON SEQUENCE public.crm_tasks_id_seq TO authenticated, service_role';
  END IF;
END
$grants$;

-- ---------------------------------------------------------------------------
-- 4. crm_lead_overview must enforce the caller's RLS, and never be anon-readable
-- ---------------------------------------------------------------------------
DO $view$
BEGIN
  IF to_regclass('public.crm_lead_overview') IS NOT NULL THEN
    EXECUTE 'ALTER VIEW public.crm_lead_overview SET (security_invoker = true)';
    EXECUTE 'REVOKE ALL ON public.crm_lead_overview FROM anon';
    EXECUTE 'REVOKE ALL ON public.crm_lead_overview FROM PUBLIC';
    EXECUTE 'GRANT SELECT ON public.crm_lead_overview TO authenticated';
    EXECUTE 'GRANT SELECT ON public.crm_lead_overview TO service_role';
  ELSE
    RAISE NOTICE 'View public.crm_lead_overview does not exist; skipping';
  END IF;
END
$view$;
