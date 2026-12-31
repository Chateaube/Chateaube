-- ENT Chateaubriand — Mise à jour 290 : droits resserrés (à lancer une fois dans SQL Editor, après 280)
--  1. « Hors comptes » de Tamatave : la Direction seulement (le secrétariat garde la caisse, les dépenses, les salaires).
--  2. Fiche d'un compte parent (elle contient ses frais) : le parent, la Direction et le secrétariat ; plus la vie scolaire.
--  3. Examens blancs : un professeur ne change que les notes de SES matières, dans SES classes.
--  4. Cahier de textes : un professeur n'écrit que dans celui de SES classes.
--  5. Tana : la vie scolaire (BVS) ne lit plus les carnets de notes ; elle prépare les conseils sans les valider.
--  6. Fiche d'orientation d'un élève : 1 Mo au plus.
--  7. E-mails : la fonction « comptes » vérifie que l'adresse est bien dans l'ENT du site.
--  Ne modifie ni n'efface aucune donnée ; peut être relancé sans risque.

-- 1. Hors comptes
DROP POLICY IF EXISTS doc_partage_gestion ON ent_doc;
CREATE POLICY doc_partage_gestion ON ent_doc FOR ALL TO authenticated
  USING (kind = 'PARTAGE' AND key LIKE 'partage:gestion:%' AND (ent_has_role('DIRECTION') OR (ent_has_role('BUREAU') AND key <> 'partage:gestion:ent-s-hors-comptes')))
  WITH CHECK (kind = 'PARTAGE' AND key LIKE 'partage:gestion:%' AND (ent_has_role('DIRECTION') OR (ent_has_role('BUREAU') AND key <> 'partage:gestion:ent-s-hors-comptes')));

-- 2. Fiche d'un compte parent
DROP POLICY IF EXISTS doc_parent_read ON ent_doc;
CREATE POLICY doc_parent_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'PARENT' AND (owner = ent_me() OR ent_has_role('DIRECTION', 'BUREAU')));

-- 3 et 4. Matières et classes du professeur connecté, d'après la liste des classes envoyée par la Direction (par site)
CREATE OR REPLACE FUNCTION ent_lettres(t text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT CASE WHEN x IN ('maths', 'math') THEN 'mathematiques' ELSE x END
    FROM (SELECT regexp_replace(translate(lower(coalesce(t, '')), 'àâäéèêëîïôöùûüç', 'aaaeeeeiioouuuc'), '[^a-z]', '', 'g')) s(x)
$$;
CREATE OR REPLACE FUNCTION ent_prof_services(p_site text) RETURNS TABLE (subject text, cls text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT ent_lettres(s->>'subject'), c
    FROM ent_doc r,
         jsonb_array_elements(CASE WHEN jsonb_typeof(r.value->'services'->(ent_me()::text)) = 'array' THEN r.value->'services'->(ent_me()::text) ELSE '[]'::jsonb END) s,
         jsonb_array_elements_text(CASE WHEN jsonb_typeof(s->'classes') = 'array' THEN s->'classes' ELSE '[]'::jsonb END) c
   WHERE ent_me() IS NOT NULL
     AND ((p_site = 'TMV' AND r.kind = 'ROSTER') OR (p_site = 'TANA' AND r.kind = 'PARTAGE' AND r.key = 'partage:TANA:doc:roster'))
$$;
REVOKE ALL ON FUNCTION ent_prof_services(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ent_prof_services(text) TO authenticated;

-- matière de chaque case des examens blancs (rules/mockExam.js) ; case inconnue : seule la classe est vérifiée
CREATE OR REPLACE FUNCTION ent_blanc_matiere(c text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = pg_catalog AS $$
  SELECT CASE
    WHEN c IN ('FR', 'FR_E', 'FR_O') THEN 'francais' WHEN c IN ('MA', 'MA_EA') THEN 'mathematiques'
    WHEN c = 'HG' THEN 'histoiregeographie' WHEN c = 'EMC' THEN 'emc' WHEN c IN ('ANG', 'LVA') THEN 'anglais' WHEN c = 'LVB' THEN 'espagnol'
    WHEN c = 'ES' THEN 'enseignementscientifique' WHEN c = 'EPS' THEN 'eps' WHEN c = 'PHI' THEN 'philosophie'
    WHEN c = 'SGN' THEN 'sciencesdegestionetnumerique' WHEN c = 'MSGN' THEN 'management' WHEN c = 'DE' THEN 'droiteteconomie'
    WHEN c = 'PC' THEN 'physiquechimie' WHEN c = 'SVT' THEN 'svt' WHEN c = 'TECH' THEN 'technologie' WHEN c = 'SCI' THEN 'sciences'
    WHEN c IN ('SPE_AB', 'SPE1', 'SPE2') THEN 'specialite' WHEN c = 'GO' THEN 'grandoral' END
$$;
-- vrai si le professeur n'a changé que des notes de ses matières dans ses classes
CREATE OR REPLACE FUNCTION ent_prof_blanc_ok(o jsonb, n jsonb, p_site text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  WITH notes(cote, sid, cls, eleve, cellule, v) AS (
    SELECT d.cote, s->>'id', s->>'cls', m.key, k.key, k.value
      FROM (VALUES ('o', o), ('n', n)) d(cote, doc),
           jsonb_array_elements(CASE WHEN jsonb_typeof(d.doc->'sessions') = 'array' THEN d.doc->'sessions' ELSE '[]'::jsonb END) s,
           jsonb_each(CASE WHEN jsonb_typeof(s->'marks') = 'object' THEN s->'marks' ELSE '{}'::jsonb END) m,
           jsonb_each(CASE WHEN jsonb_typeof(m.value) = 'object' THEN m.value ELSE '{}'::jsonb END) k
    UNION ALL -- « compte dans la moyenne » : une case par épreuve
    SELECT d.cote, s->>'id', s->>'cls', '', k.key, k.value
      FROM (VALUES ('o', o), ('n', n)) d(cote, doc),
           jsonb_array_elements(CASE WHEN jsonb_typeof(d.doc->'sessions') = 'array' THEN d.doc->'sessions' ELSE '[]'::jsonb END) s,
           jsonb_each(CASE WHEN jsonb_typeof(s->'counts') = 'object' THEN s->'counts' ELSE '{}'::jsonb END) k
  ), change AS (
    SELECT sid, cls, cellule FROM (
      (SELECT sid, cls, eleve, cellule, v FROM notes WHERE cote = 'n' EXCEPT SELECT sid, cls, eleve, cellule, v FROM notes WHERE cote = 'o')
      UNION ALL
      (SELECT sid, cls, eleve, cellule, v FROM notes WHERE cote = 'o' EXCEPT SELECT sid, cls, eleve, cellule, v FROM notes WHERE cote = 'n')) x
  )
  SELECT NOT EXISTS (
    SELECT 1 FROM change c WHERE NOT EXISTS (
      SELECT 1 FROM ent_prof_services(p_site) p
       WHERE p.cls = c.cls AND (ent_blanc_matiere(c.cellule) IS NULL
         OR (length(p.subject) >= 3 AND (p.subject LIKE '%' || ent_blanc_matiere(c.cellule) || '%' OR ent_blanc_matiere(c.cellule) LIKE '%' || p.subject || '%')))))
$$;
REVOKE ALL ON FUNCTION ent_prof_blanc_ok(jsonb, jsonb, text) FROM PUBLIC, anon, authenticated;

-- contrôles ajoutés à ceux de 160, 250 et 260 (qui restent en place)
CREATE OR REPLACE FUNCTION ent_doc_290_check() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE s text := CASE WHEN NEW.key LIKE 'partage:TANA:%' THEN 'TANA' ELSE 'TMV' END; k text := regexp_replace(NEW.key, '^partage:TANA:doc:', '');
BEGIN
  IF NEW.kind = 'ORIENTATION' AND octet_length(NEW.value::text) > 1024 * 1024 THEN RAISE EXCEPTION 'TROP_GROS : fiche d''orientation de plus de 1 Mo'; END IF;
  IF NEW.key IN ('partage:classe:ent-examens-blancs-v3', 'partage:TANA:classe:ent-examens-blancs-v3') OR k LIKE 'devoirs:%' THEN
    IF NOT ent_has_role_at(s, 'PROFESSEUR') OR ent_has_role_at(s, 'DIRECTION', 'BUREAU', 'VIE_SCOLAIRE') THEN RETURN NEW; END IF;
    IF k LIKE 'devoirs:%' THEN
      IF NOT EXISTS (SELECT 1 FROM ent_prof_services(s) p WHERE p.cls = substr(k, 9)) THEN RAISE EXCEPTION 'PROF_INTERDIT : cette classe n''est pas dans vos classes'; END IF;
    ELSIF NOT ent_prof_blanc_ok(CASE WHEN TG_OP = 'UPDATE' THEN OLD.value END, NEW.value, s) THEN
      RAISE EXCEPTION 'PROF_INTERDIT : seules les notes de vos matières et de vos classes se modifient';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS ent_doc_290_check ON ent_doc;
CREATE TRIGGER ent_doc_290_check BEFORE INSERT OR UPDATE ON ent_doc FOR EACH ROW EXECUTE FUNCTION ent_doc_290_check();

-- 5. Tana : Direction et Économe comme avant ; BVS sans les carnets, et sans valider les conseils
DROP POLICY IF EXISTS doc_tana_equipe ON ent_doc;
DROP POLICY IF EXISTS doc_tana_bvs ON ent_doc;
CREATE POLICY doc_tana_equipe ON ent_doc FOR ALL TO authenticated
  USING (kind = 'PARTAGE' AND key LIKE 'partage:TANA:%' AND key NOT LIKE 'partage:TANA:gestion:%' AND ent_has_role_at('TANA', 'DIRECTION', 'BUREAU'))
  WITH CHECK (kind = 'PARTAGE' AND key LIKE 'partage:TANA:%' AND key NOT LIKE 'partage:TANA:gestion:%' AND ent_has_role_at('TANA', 'DIRECTION', 'BUREAU'));
CREATE POLICY doc_tana_bvs ON ent_doc FOR ALL TO authenticated
  USING (kind = 'PARTAGE' AND key LIKE 'partage:TANA:%' AND key NOT LIKE 'partage:TANA:gestion:%' AND key NOT LIKE 'partage:TANA:doc:carnet:%' AND ent_has_role_at('TANA', 'VIE_SCOLAIRE'))
  WITH CHECK (kind = 'PARTAGE' AND key LIKE 'partage:TANA:%' AND key NOT LIKE 'partage:TANA:gestion:%' AND key NOT LIKE 'partage:TANA:doc:carnet:%' AND ent_has_role_at('TANA', 'VIE_SCOLAIRE')
              AND (key NOT LIKE 'partage:TANA:doc:conseil:%' OR value->>'status' IS DISTINCT FROM 'VALIDEE'));

-- 7. L'adresse est-elle déjà dans l'ENT de ce site ? (fonction « comptes » seulement ; répond oui ou non, ne montre rien)
CREATE OR REPLACE FUNCTION ent_email_connu(p_site text, p_email text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT length(coalesce(p_email, '')) BETWEEN 6 AND 120 AND EXISTS (
    SELECT 1 FROM ent_doc d
     WHERE ((d.kind = 'PARTAGE' AND d.key IN (SELECT CASE WHEN p_site = 'TANA' THEN 'partage:TANA:' ELSE 'partage:' END || 'equipe:' || x
                                                FROM unnest(ARRAY['ent-import-v1', 'ent-profiles-v2', 'ent-fiche-v1', 'ent-signatures-v1']) x))
            OR (d.kind = 'DEMANDE' AND ent_demande_site(d.key) = p_site))
       AND position(lower(p_email) IN lower(d.value::text)) > 0
       AND replace(lower(d.value::text), '\n', ' ') ~ ('(^|[^a-z0-9._%+-])' || regexp_replace(lower(p_email), '([.+*?()\[\]{}|^$\\-])', '\\\1', 'g') || '($|[^a-z0-9-])'))
$$;
REVOKE ALL ON FUNCTION ent_email_connu(text, text) FROM PUBLIC, anon, authenticated;
DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT EXECUTE ON FUNCTION ent_email_connu(text, text) TO service_role; END IF; END $$;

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
    ('270', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_my_children')),
    ('280', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_me' AND prosrc LIKE '%ENT_FERME%')),
    ('290', to_regprocedure('ent_email_connu(text,text)') IS NOT NULL)
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 290
SELECT ent_installed_all() AS installees;
