-- 200 : la CPE (vie scolaire) saisit avec la Direction et le secrétariat l'appréciation générale du conseil de classe.
-- Fiches « conseil:<classe>|<élève> » seulement (décision et appréciation générale) : ni notes, ni carnets, ni moyennes.
-- Elle lit, crée et modifie ces fiches ; elle ne peut ni en effacer ni en valider une (seule la Direction valide).
-- Ne modifie ni n'efface aucune donnée.

DROP POLICY IF EXISTS doc_conseil_cpe_read ON ent_doc;
CREATE POLICY doc_conseil_cpe_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'CONSEIL' AND ent_has_role('VIE_SCOLAIRE'));

DROP POLICY IF EXISTS doc_conseil_cpe_insert ON ent_doc;
CREATE POLICY doc_conseil_cpe_insert ON ent_doc FOR INSERT TO authenticated
  WITH CHECK (kind = 'CONSEIL' AND key LIKE 'conseil:%' AND ent_has_role('VIE_SCOLAIRE') AND value->>'status' IS DISTINCT FROM 'VALIDEE');

DROP POLICY IF EXISTS doc_conseil_cpe_write ON ent_doc;
CREATE POLICY doc_conseil_cpe_write ON ent_doc FOR UPDATE TO authenticated
  USING (kind = 'CONSEIL' AND ent_has_role('VIE_SCOLAIRE'))
  WITH CHECK (kind = 'CONSEIL' AND key LIKE 'conseil:%' AND ent_has_role('VIE_SCOLAIRE') AND value->>'status' IS DISTINCT FROM 'VALIDEE');

-- suivi des mises à jour (150) : 200 s'ajoute à la liste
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
    ('200', EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_conseil_cpe_write'))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 200
SELECT ent_installed_all() AS installees;
