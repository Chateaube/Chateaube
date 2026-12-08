-- =============================================================================
--  ENT Chateaubriand — Mise à jour 17 : notes des élèves envoyées par les professeurs (à lancer une fois, après 160)
--  À partir du 2e trimestre, dès qu'un professeur valide un devoir, ses notes partent sur le compte de chaque élève
--  concerné, sans attendre la Direction. Le professeur ne passe que par la fonction ent_publish_notes, qui vérifie :
--   - qu'il a bien cette matière dans la classe de l'élève (liste envoyée par la Direction) ;
--   - qu'il n'écrit que SA matière, dans la partie « notes du trimestre » (notesLive) de la fiche de l'élève.
--  Il ne peut toujours ni lire ni changer le reste de la fiche. Ne modifie ni n'efface aucune donnée.
-- =============================================================================

CREATE OR REPLACE FUNCTION ent_publish_notes(p_term text, p_subject text, p_items jsonb) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE me text; ros jsonb; it jsonb; d record; cls text; owner_id text; slot text; nl jsonb; n int := 0;
BEGIN
  me := ent_me()::text;
  IF me IS NULL OR NOT ent_has_role('PROFESSEUR') THEN RAISE EXCEPTION 'INTERDIT : réservé aux professeurs'; END IF;
  IF coalesce(p_term, '') = '' OR coalesce(p_subject, '') = '' OR jsonb_typeof(p_items) <> 'array' THEN RAISE EXCEPTION 'FORME_INVALIDE'; END IF;
  IF pg_column_size(p_items) > 2 * 1024 * 1024 THEN RAISE EXCEPTION 'TROP_GROS'; END IF;
  SELECT value INTO ros FROM ent_doc WHERE key = 'roster';
  slot := p_subject || '|' || me;
  FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    SELECT key, value INTO d FROM ent_doc WHERE key = it->>'key' AND kind = 'ELEVE' FOR UPDATE;
    IF NOT FOUND THEN CONTINUE; END IF;
    cls := d.value->>'cls';
    -- matière de ce professeur dans cette classe (et pas confiée par la Direction à un autre professeur)
    IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(ros->'services'->me) = 'array' THEN ros->'services'->me ELSE '[]'::jsonb END) s
                   WHERE s->>'subject' = p_subject AND jsonb_typeof(s->'classes') = 'array' AND (s->'classes') ? cls) THEN CONTINUE; END IF;
    owner_id := ros->'owners'->>(cls || '|' || p_subject);
    IF owner_id IS NOT NULL AND owner_id <> me THEN CONTINUE; END IF;
    nl := CASE WHEN d.value->'notesLive'->>'term' = p_term THEN d.value->'notesLive' ELSE jsonb_build_object('term', p_term) END;
    nl := jsonb_set(nl, '{bySubject}', CASE WHEN jsonb_typeof(it->'notes') = 'object'
      THEN coalesce(nl->'bySubject', '{}'::jsonb) || jsonb_build_object(slot, it->'notes')
      ELSE coalesce(nl->'bySubject', '{}'::jsonb) - slot END) || jsonb_build_object('publishedAt', to_jsonb(now()));
    UPDATE ent_doc SET value = jsonb_set(d.value, '{notesLive}', nl) WHERE key = d.key;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION ent_publish_notes(text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ent_publish_notes(text, text, jsonb) TO authenticated;

-- suivi des mises à jour (150) : 170 s'ajoute à la liste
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
    ('170', to_regprocedure('ent_publish_notes(text,text,jsonb)') IS NOT NULL)
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 170
SELECT ent_installed_all() AS installees;
