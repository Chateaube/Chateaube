-- =============================================================================
--  ENT Chateaubriand — Mise à jour 22 : demandes de certificat de scolarité en ligne (à lancer une fois, après 210)
--  L'élève demande son certificat depuis son portail : à retirer au secrétariat, ou par e-mail.
--  - L'élève ne crée que ses propres demandes (3 en cours au plus), ne les modifie pas et ne lit que les siennes.
--  - La Direction et le secrétariat du site (Tamatave ou Tana) les lisent et les traitent ; le site vient du nom
--    du document (« demande:… » Tamatave, « partage:TANA:demande:… » Tana), jamais de ce que l'élève envoie.
--  - Rien d'autre ne change ; ne modifie ni n'efface aucune donnée ; peut être relancé sans risque.
-- =============================================================================

ALTER TABLE ent_doc DROP CONSTRAINT IF EXISTS ent_doc_kind_check;
ALTER TABLE ent_doc ADD CONSTRAINT ent_doc_kind_check CHECK (kind IN ('ROSTER', 'CARNET', 'ECOLE', 'ELEVE', 'ORIENTATION', 'CONSEIL', 'PARTAGE', 'PRISE', 'DEMANDE'));

-- site d'une demande, d'après le nom du document
CREATE OR REPLACE FUNCTION ent_demande_site(p_key text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = public, extensions AS $$
  SELECT CASE WHEN p_key LIKE 'partage:TANA:%' THEN 'TANA' ELSE 'TMV' END
$$;

DROP POLICY IF EXISTS doc_demande_read ON ent_doc;
DROP POLICY IF EXISTS doc_demande_insert ON ent_doc;
DROP POLICY IF EXISTS doc_demande_update ON ent_doc;
CREATE POLICY doc_demande_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'DEMANDE' AND (owner = ent_me() OR ent_has_role_at(ent_demande_site(key), 'DIRECTION', 'BUREAU')));
CREATE POLICY doc_demande_insert ON ent_doc FOR INSERT TO authenticated
  WITH CHECK (kind = 'DEMANDE' AND owner = ent_me()
    AND (key LIKE 'demande:' || ent_me()::text || ':%' OR key LIKE 'partage:TANA:demande:' || ent_me()::text || ':%')
    AND value->>'status' = 'NOUVELLE' AND length(value::text) < 2000
    AND (SELECT count(*) FROM ent_doc d WHERE d.kind = 'DEMANDE' AND d.owner = ent_me() AND d.value->>'status' IN ('NOUVELLE', 'EN_COURS')) < 3);
CREATE POLICY doc_demande_update ON ent_doc FOR UPDATE TO authenticated
  USING (kind = 'DEMANDE' AND ent_has_role_at(ent_demande_site(key), 'DIRECTION', 'BUREAU'))
  WITH CHECK (kind = 'DEMANDE' AND ent_has_role_at(ent_demande_site(key), 'DIRECTION', 'BUREAU'));

-- suivi des mises à jour (150) : 220 s'ajoute à la liste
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
    ('220', EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ent_doc' AND policyname = 'doc_demande_insert'))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 220
SELECT ent_installed_all() AS installees;
