-- ENT Chateaubriand — Mise à jour 240 : les professeurs de Tana dans l'ENT (à lancer une fois dans SQL Editor)
--  - Un professeur de Tana lit la liste des classes de Tana et la fiche de l'école de Tana ;
--    il lit et écrit SON carnet de notes seulement (« partage:TANA:doc:carnet:<son compte> »).
--  - Il ne lit rien de Tamatave : la liste des classes de Tamatave (ROSTER) est réservée aux comptes de Tamatave
--    et à la Direction. Rien n'est effacé ; les autres règles ne changent pas.

DROP POLICY IF EXISTS doc_tana_prof_read ON ent_doc;
DROP POLICY IF EXISTS doc_tana_prof_carnet ON ent_doc;
CREATE POLICY doc_tana_prof_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'PARTAGE' AND ent_has_role_at('TANA', 'PROFESSEUR')
         AND (key IN ('partage:TANA:doc:roster', 'partage:TANA:doc:ecole')
              OR key LIKE 'partage:TANA:doc:prise:%'
              OR key = 'partage:TANA:doc:carnet:' || ent_me()::text));
CREATE POLICY doc_tana_prof_carnet ON ent_doc FOR ALL TO authenticated
  USING (kind = 'PARTAGE' AND ent_has_role_at('TANA', 'PROFESSEUR')
         AND key IN ('partage:TANA:doc:carnet:' || ent_me()::text, 'partage:TANA:doc:prise:' || ent_me()::text))
  WITH CHECK (kind = 'PARTAGE' AND owner IS NULL AND ent_has_role_at('TANA', 'PROFESSEUR')
         AND key IN ('partage:TANA:doc:carnet:' || ent_me()::text, 'partage:TANA:doc:prise:' || ent_me()::text));

-- Liste des classes de Tamatave : plus lisible depuis un compte de Tana (sauf la Direction, sur les deux sites)
DROP POLICY IF EXISTS doc_roster_read ON ent_doc;
CREATE POLICY doc_roster_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'ROSTER' AND ent_is_staff() AND ent_has_role_at('TMV', 'DIRECTION', 'BUREAU', 'VIE_SCOLAIRE', 'PROFESSEUR'));

CREATE OR REPLACE FUNCTION ent_installed_all() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH f(n, ok) AS (VALUES
    ('10',  to_regprocedure('ent_me()') IS NOT NULL),
    ('20',  to_regprocedure('ent_code_changed()') IS NOT NULL),
    ('30',  to_regclass('public.ent_doc_history') IS NOT NULL),
    ('40',  EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_ecole_read')),
    ('50',  EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_conseil')),
    ('60',  EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_partage_gestion')),
    ('70',  EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_prise_read')),
    ('80',  EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_partage_ecole_read')),
    ('90',  to_regprocedure('ent_my_sites()') IS NOT NULL),
    ('100', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_next_receipt')),
    ('110', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_login_check' AND prosrc LIKE '%v_hash%')),
    ('120', EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_eleve_staff_update')),
    ('130', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_prof_lines_ok')),
    ('140', to_regclass('public.ent_login_lock') IS NOT NULL),
    ('150', to_regprocedure('ent_installed()') IS NOT NULL),
    ('160', EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'ent_doc_check')),
    ('170', to_regprocedure('ent_publish_notes(text,text,jsonb)') IS NOT NULL),
    ('180', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_me' AND proconfig IS NOT NULL AND NOT has_function_privilege('anon', oid, 'EXECUTE'))),
    ('190', to_regprocedure('ent_prof_classes()') IS NOT NULL),
    ('200', EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_conseil_cpe_write')),
    ('210', NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                        WHERE n.nspname = 'public' AND c.relkind = 'v'
                          AND NOT coalesce(c.reloptions @> ARRAY['security_invoker=true'], false))),
    ('220', EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_demande_insert')),
    ('230', to_regclass('public.ent_mail_log') IS NOT NULL),
    ('240', EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_tana_prof_carnet'))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 240
SELECT ent_installed_all() AS installees;
