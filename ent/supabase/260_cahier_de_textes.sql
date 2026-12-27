-- ENT Chateaubriand — Mise à jour 260 : cahier de textes en ligne (à lancer une fois dans SQL Editor, après 250)
--  Un document par classe (« devoirs:<classe> ») : séances faites en classe et travail à faire.
--  - Le professeur y écrit SES séances (signées de son compte), sans toucher à celles des collègues.
--  - L'élève lit seulement celui de sa classe. Le personnel lit tout ; Direction, secrétariat, vie scolaire corrigent.
--  - Tana : même chose pour les professeurs et le personnel de Tana (pas encore d'élèves en ligne à Tana).
--  Ne modifie ni n'efface aucune donnée.

ALTER TABLE ent_doc DROP CONSTRAINT IF EXISTS ent_doc_kind_check;
ALTER TABLE ent_doc ADD CONSTRAINT ent_doc_kind_check CHECK (kind IN ('ROSTER', 'CARNET', 'ECOLE', 'ELEVE', 'ORIENTATION', 'CONSEIL', 'PARTAGE', 'PRISE', 'DEMANDE', 'DEVOIRS'));

-- classe de l'élève connecté (d'après sa fiche « eleve:<id> ») ; null pour le personnel
CREATE OR REPLACE FUNCTION ent_my_class() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT value->>'cls' FROM ent_doc WHERE kind = 'ELEVE' AND key = 'eleve:' || ent_me()::text AND owner = ent_me()
$$;
REVOKE ALL ON FUNCTION ent_my_class() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ent_my_class() TO authenticated;

DROP POLICY IF EXISTS doc_devoirs_read ON ent_doc;
DROP POLICY IF EXISTS doc_devoirs_write ON ent_doc;
DROP POLICY IF EXISTS doc_devoirs_prof_insert ON ent_doc;
DROP POLICY IF EXISTS doc_devoirs_prof_update ON ent_doc;
DROP POLICY IF EXISTS doc_tana_devoirs_prof ON ent_doc;
CREATE POLICY doc_devoirs_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'DEVOIRS' AND key LIKE 'devoirs:%' AND (ent_is_staff() OR key = 'devoirs:' || ent_my_class()));
CREATE POLICY doc_devoirs_write ON ent_doc FOR ALL TO authenticated
  USING (kind = 'DEVOIRS' AND key LIKE 'devoirs:%' AND ent_has_role('DIRECTION', 'BUREAU', 'VIE_SCOLAIRE'))
  WITH CHECK (kind = 'DEVOIRS' AND key LIKE 'devoirs:%' AND ent_has_role('DIRECTION', 'BUREAU', 'VIE_SCOLAIRE'));
CREATE POLICY doc_devoirs_prof_insert ON ent_doc FOR INSERT TO authenticated
  WITH CHECK (kind = 'DEVOIRS' AND key LIKE 'devoirs:%' AND owner IS NULL AND ent_has_role('PROFESSEUR'));
CREATE POLICY doc_devoirs_prof_update ON ent_doc FOR UPDATE TO authenticated
  USING (kind = 'DEVOIRS' AND key LIKE 'devoirs:%' AND ent_has_role('PROFESSEUR'))
  WITH CHECK (kind = 'DEVOIRS' AND key LIKE 'devoirs:%' AND owner IS NULL AND ent_has_role('PROFESSEUR'));
-- Tana : lecture et écriture des professeurs de Tana (le personnel de Tana a déjà tout partage:TANA:)
CREATE POLICY doc_tana_devoirs_prof ON ent_doc FOR ALL TO authenticated
  USING (kind = 'PARTAGE' AND key LIKE 'partage:TANA:doc:devoirs:%' AND ent_has_role_at('TANA', 'PROFESSEUR'))
  WITH CHECK (kind = 'PARTAGE' AND key LIKE 'partage:TANA:doc:devoirs:%' AND owner IS NULL AND ent_has_role_at('TANA', 'PROFESSEUR'));

-- contrôle : un professeur n'ajoute, ne change ou ne retire que ses séances (Direction, secrétariat, vie scolaire : libres)
CREATE OR REPLACE FUNCTION ent_devoirs_prof_check() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s text; o jsonb;
BEGIN
  IF NOT ((NEW.kind = 'DEVOIRS' AND NEW.key LIKE 'devoirs:%') OR (NEW.kind = 'PARTAGE' AND NEW.key LIKE 'partage:TANA:doc:devoirs:%')) THEN RETURN NEW; END IF;
  s := CASE WHEN NEW.key LIKE 'partage:TANA:%' THEN 'TANA' ELSE 'TMV' END;
  IF NOT ent_has_role_at(s, 'PROFESSEUR') OR ent_has_role_at(s, 'DIRECTION', 'BUREAU', 'VIE_SCOLAIRE') THEN RETURN NEW; END IF;
  o := CASE WHEN TG_OP = 'UPDATE' THEN OLD.value END;
  IF NOT ent_prof_lines_ok(o, NEW.value, ent_me()::text) THEN
    RAISE EXCEPTION 'PROF_INTERDIT : seules vos propres séances se modifient';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ent_devoirs_prof_check ON ent_doc;
CREATE TRIGGER ent_devoirs_prof_check BEFORE INSERT OR UPDATE ON ent_doc FOR EACH ROW EXECUTE FUNCTION ent_devoirs_prof_check();
-- (DELETE : aucune règle ne le permet aux professeurs)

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
    ('260', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_my_class'))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 260
SELECT ent_installed_all() AS installees;
