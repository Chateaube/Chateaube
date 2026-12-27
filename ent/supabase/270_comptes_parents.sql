-- ENT Chateaubriand — Mise à jour 270 : comptes des parents (à lancer une fois dans SQL Editor, après 260)
--  La Direction crée le compte d'un parent et le relie à ses enfants (fiche « parent:<id du parent> »).
--  Le parent lit seulement la fiche de SES enfants (notes publiées, vie scolaire…), leur orientation et le cahier de
--  textes de leurs classes. Il n'écrit rien. Ne modifie ni n'efface aucune donnée.

ALTER TABLE ent_doc DROP CONSTRAINT IF EXISTS ent_doc_kind_check;
ALTER TABLE ent_doc ADD CONSTRAINT ent_doc_kind_check CHECK (kind IN ('ROSTER', 'CARNET', 'ECOLE', 'ELEVE', 'ORIENTATION', 'CONSEIL', 'PARTAGE', 'PRISE', 'DEMANDE', 'DEVOIRS', 'PARENT'));

-- enfants du parent connecté (comptes élèves) ; tableau vide pour tout autre compte
CREATE OR REPLACE FUNCTION ent_my_children() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT array_agg(c::uuid) FROM ent_doc d, jsonb_array_elements_text(CASE WHEN jsonb_typeof(d.value->'children') = 'array' THEN d.value->'children' ELSE '[]'::jsonb END) c
                    WHERE d.kind = 'PARENT' AND d.key = 'parent:' || ent_me()::text AND d.owner = ent_me()
                      AND c ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                      AND EXISTS (SELECT 1 FROM user_role r WHERE r.user_id = ent_me() AND r.role = 'PARENT')), '{}'::uuid[])
$$;
REVOKE ALL ON FUNCTION ent_my_children() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ent_my_children() TO authenticated;

-- classes que la personne connectée suit : la sienne (élève) ou celles de ses enfants (parent)
CREATE OR REPLACE FUNCTION ent_my_classes() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT value->>'cls') FILTER (WHERE value->>'cls' IS NOT NULL), '{}'::text[]) FROM ent_doc
   WHERE kind = 'ELEVE' AND (owner = ent_me() OR owner = ANY (ent_my_children()))
$$;
REVOKE ALL ON FUNCTION ent_my_classes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ent_my_classes() TO authenticated;

-- fiche « parent:<id> » : lue par le parent et l'équipe ; écrite par la Direction et le secrétariat
DROP POLICY IF EXISTS doc_parent_read ON ent_doc;
DROP POLICY IF EXISTS doc_parent_write ON ent_doc;
CREATE POLICY doc_parent_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'PARENT' AND (owner = ent_me() OR ent_has_role('DIRECTION', 'BUREAU', 'VIE_SCOLAIRE')));
CREATE POLICY doc_parent_write ON ent_doc FOR ALL TO authenticated
  USING (kind = 'PARENT' AND ent_has_role('DIRECTION', 'BUREAU'))
  WITH CHECK (kind = 'PARENT' AND key = 'parent:' || owner::text AND ent_has_role('DIRECTION', 'BUREAU'));

-- fiches des élèves : aussi lues par leurs parents (lecture seule)
DROP POLICY IF EXISTS doc_eleve_read ON ent_doc;
CREATE POLICY doc_eleve_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'ELEVE' AND (owner = ent_me() OR owner = ANY (ent_my_children())
    OR ent_has_role('DIRECTION', 'BUREAU', 'VIE_SCOLAIRE')
    OR (ent_has_role('PROFESSEUR') AND (value->>'cls') = ANY (ent_prof_classes()))));
DROP POLICY IF EXISTS doc_orientation_read ON ent_doc;
CREATE POLICY doc_orientation_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'ORIENTATION' AND (owner = ent_me() OR owner = ANY (ent_my_children()) OR ent_has_role('DIRECTION', 'BUREAU')));
-- cahier de textes : la classe de l'élève, ou celles de ses enfants pour un parent
DROP POLICY IF EXISTS doc_devoirs_read ON ent_doc;
CREATE POLICY doc_devoirs_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'DEVOIRS' AND key LIKE 'devoirs:%' AND (ent_is_staff() OR substr(key, 9) = ANY (ent_my_classes())));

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
    ('240', EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_tana_prof_carnet')),
    ('250', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_prof_call_ok')),
    ('260', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_my_class')),
    ('270', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_my_children'))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 270
SELECT ent_installed_all() AS installees;
