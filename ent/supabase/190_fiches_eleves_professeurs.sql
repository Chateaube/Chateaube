-- 190 : fiche du portail de chaque élève (« eleve:<id> ») : un professeur ne lit plus que celles des élèves
-- de SES classes (liste des classes envoyée par la Direction). Avant : toutes les fiches de l'école.
-- La Direction, le secrétariat et la vie scolaire lisent toujours toutes les fiches ; l'élève lit la sienne.
-- L'envoi des notes par les professeurs (ent_publish_notes) ne change pas. Ne modifie ni n'efface aucune donnée.

-- classes du professeur connecté, d'après la liste envoyée aux professeurs (toutes ses matières, tous les sites)
CREATE OR REPLACE FUNCTION ent_prof_classes() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT coalesce(array_agg(DISTINCT c), '{}')
  FROM ent_doc r,
       jsonb_array_elements(CASE WHEN jsonb_typeof(r.value->'services'->(ent_me()::text)) = 'array' THEN r.value->'services'->(ent_me()::text) ELSE '[]'::jsonb END) s,
       jsonb_array_elements_text(CASE WHEN jsonb_typeof(s->'classes') = 'array' THEN s->'classes' ELSE '[]'::jsonb END) c
  WHERE r.kind = 'ROSTER' AND ent_me() IS NOT NULL
$$;
REVOKE ALL ON FUNCTION ent_prof_classes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ent_prof_classes() TO authenticated;

DROP POLICY IF EXISTS doc_eleve_read ON ent_doc;
CREATE POLICY doc_eleve_read ON ent_doc FOR SELECT TO authenticated USING (
  kind = 'ELEVE' AND (
    owner = ent_me()
    OR ent_has_role('DIRECTION', 'BUREAU', 'VIE_SCOLAIRE')
    OR (ent_has_role('PROFESSEUR') AND value->>'cls' = ANY (ent_prof_classes()))
  )
);

-- suivi des mises à jour (150) : 190 s'ajoute à la liste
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
    ('190', to_regprocedure('ent_prof_classes()') IS NOT NULL)
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 190
SELECT ent_installed_all() AS installees;
