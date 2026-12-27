-- ENT Chateaubriand — Mise à jour 250 : l'appel en ligne des professeurs (à lancer une fois dans SQL Editor, après 240)
--  - Le professeur fait l'appel de SES cours : il ajoute ses lignes d'absence et de retard (signées de son compte),
--    sans justifier, sans toucher aux lignes des autres, sans rien effacer. La vie scolaire garde tous ses droits.
--  - Tana aussi : un professeur de Tana lit la vie de classe de Tana et y fait son appel, avec les mêmes contrôles ;
--    il ne voit rien de Tamatave.
--  Ne modifie ni n'efface aucune donnée.

-- lignes d'appel nouvelles ou changées par le professeur : absences et retards de l'appel, jamais justifiées
CREATE OR REPLACE FUNCTION ent_prof_call_ok(o jsonb, n jsonb, me text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT ent_prof_lines_ok(o, n, me) AND NOT EXISTS (
    SELECT 1 FROM (SELECT y FROM jsonb_array_elements(CASE WHEN jsonb_typeof(n) = 'array' THEN n ELSE '[]'::jsonb END) y
                   EXCEPT SELECT x FROM jsonb_array_elements(CASE WHEN jsonb_typeof(o) = 'array' THEN o ELSE '[]'::jsonb END) x) d(z)
    WHERE z->>'source' IS DISTINCT FROM 'APPEL' OR z->>'kind' NOT IN ('ABSENCE', 'RETARD')
       OR coalesce(z->>'justified', 'false') <> 'false' OR z ? 'reason' OR z ? 'verdict')
$$;
GRANT EXECUTE ON FUNCTION ent_prof_call_ok(jsonb, jsonb, text) TO authenticated;

DROP POLICY IF EXISTS doc_partage_classe_prof_read ON ent_doc;
DROP POLICY IF EXISTS doc_partage_classe_prof_insert ON ent_doc;
DROP POLICY IF EXISTS doc_partage_classe_prof_update ON ent_doc;
CREATE POLICY doc_partage_classe_prof_read ON ent_doc FOR SELECT TO authenticated
  USING (kind = 'PARTAGE' AND ((key LIKE 'partage:classe:%' AND ent_has_role_at('TMV', 'PROFESSEUR'))
                            OR (key LIKE 'partage:TANA:classe:%' AND ent_has_role_at('TANA', 'PROFESSEUR'))));
CREATE POLICY doc_partage_classe_prof_insert ON ent_doc FOR INSERT TO authenticated
  WITH CHECK (kind = 'PARTAGE' AND ((key IN ('partage:classe:ent-s-sanctions', 'partage:classe:ent-objets-v1', 'partage:classe:ent-passeport-v3', 'partage:classe:ent-journal-profs-v1', 'partage:classe:ent-absences-eleves-v1') AND ent_has_role_at('TMV', 'PROFESSEUR'))
                                 OR (key IN ('partage:TANA:classe:ent-s-sanctions', 'partage:TANA:classe:ent-objets-v1', 'partage:TANA:classe:ent-passeport-v3', 'partage:TANA:classe:ent-journal-profs-v1', 'partage:TANA:classe:ent-absences-eleves-v1') AND ent_has_role_at('TANA', 'PROFESSEUR'))));
CREATE POLICY doc_partage_classe_prof_update ON ent_doc FOR UPDATE TO authenticated
  USING (kind = 'PARTAGE' AND ((key IN ('partage:classe:ent-s-sanctions', 'partage:classe:ent-objets-v1', 'partage:classe:ent-passeport-v3', 'partage:classe:ent-journal-profs-v1', 'partage:classe:ent-absences-eleves-v1', 'partage:classe:ent-examens-blancs-v3') AND ent_has_role_at('TMV', 'PROFESSEUR'))
                            OR (key IN ('partage:TANA:classe:ent-s-sanctions', 'partage:TANA:classe:ent-objets-v1', 'partage:TANA:classe:ent-passeport-v3', 'partage:TANA:classe:ent-journal-profs-v1', 'partage:TANA:classe:ent-absences-eleves-v1', 'partage:TANA:classe:ent-examens-blancs-v3') AND ent_has_role_at('TANA', 'PROFESSEUR'))))
  WITH CHECK (kind = 'PARTAGE' AND ((key IN ('partage:classe:ent-s-sanctions', 'partage:classe:ent-objets-v1', 'partage:classe:ent-passeport-v3', 'partage:classe:ent-journal-profs-v1', 'partage:classe:ent-absences-eleves-v1', 'partage:classe:ent-examens-blancs-v3') AND ent_has_role_at('TMV', 'PROFESSEUR'))
                                 OR (key IN ('partage:TANA:classe:ent-s-sanctions', 'partage:TANA:classe:ent-objets-v1', 'partage:TANA:classe:ent-passeport-v3', 'partage:TANA:classe:ent-journal-profs-v1', 'partage:TANA:classe:ent-absences-eleves-v1', 'partage:TANA:classe:ent-examens-blancs-v3') AND ent_has_role_at('TANA', 'PROFESSEUR'))));

-- contrôle du contenu écrit par un professeur (Tamatave et Tana ; la Direction, le secrétariat et la vie scolaire ne sont pas concernés)
CREATE OR REPLACE FUNCTION ent_doc_prof_check() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me text; o jsonb; k text; s text;
BEGIN
  IF NEW.kind <> 'PARTAGE' OR (NEW.key NOT LIKE 'partage:classe:%' AND NEW.key NOT LIKE 'partage:TANA:classe:%') THEN RETURN NEW; END IF;
  s := CASE WHEN NEW.key LIKE 'partage:TANA:%' THEN 'TANA' ELSE 'TMV' END;
  IF NOT ent_has_role_at(s, 'PROFESSEUR') OR ent_has_role_at(s, 'DIRECTION', 'BUREAU', 'VIE_SCOLAIRE') THEN RETURN NEW; END IF;
  me := ent_me()::text;
  k := regexp_replace(NEW.key, '^partage:TANA:', 'partage:');
  o := CASE WHEN TG_OP = 'UPDATE' THEN OLD.value END;
  IF k IN ('partage:classe:ent-s-sanctions', 'partage:classe:ent-objets-v1', 'partage:classe:ent-journal-profs-v1') THEN
    IF NOT ent_prof_lines_ok(o, NEW.value, me) THEN RAISE EXCEPTION 'PROF_INTERDIT : seules vos propres lignes se modifient'; END IF;
    RETURN NEW;
  END IF;
  IF k = 'partage:classe:ent-absences-eleves-v1' THEN
    IF NOT ent_prof_call_ok(o, NEW.value, me) THEN RAISE EXCEPTION 'PROF_INTERDIT : seul votre appel (absences, retards) se saisit ici'; END IF;
    RETURN NEW;
  END IF;
  IF k = 'partage:classe:ent-passeport-v3' THEN
    IF jsonb_typeof(NEW.value) <> 'object'
       OR (NEW.value - 'forgets' - 'colles') IS DISTINCT FROM (coalesce(o, '{}'::jsonb) - 'forgets' - 'colles')
       OR NOT ent_prof_lines_ok(o->'forgets', NEW.value->'forgets', me)
       OR NOT ent_prof_lines_ok(o->'colles', NEW.value->'colles', me) THEN
      RAISE EXCEPTION 'PROF_INTERDIT : seuls vos propres oublis et colles se modifient';
    END IF;
    RETURN NEW;
  END IF;
  IF k = 'partage:classe:ent-examens-blancs-v3' THEN
    IF TG_OP <> 'UPDATE' OR ent_blanc_cadre(NEW.value) IS DISTINCT FROM ent_blanc_cadre(OLD.value) THEN
      RAISE EXCEPTION 'PROF_INTERDIT : seules les notes des examens blancs se saisissent ici';
    END IF;
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'PROF_INTERDIT';
END $$;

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
    ('250', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_prof_call_ok'))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 240
-- Vérification : la liste des mises à jour installées doit finir par 250
SELECT ent_installed_all() AS installees;
