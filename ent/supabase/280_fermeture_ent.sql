-- ENT Chateaubriand — Mise à jour 280 : mettre l'ENT en réaménagement (à lancer une fois dans SQL Editor, après 270)
--  La Direction met l'ENT en réaménagement et le rouvre avec un bouton (ENT › Paramètres). Pendant ce temps, seuls les comptes de la Direction
--  lisent et écrivent ; tout autre compte reçoit l'erreur ENT_FERME, que l'application traite comme une coupure de
--  réseau (une saisie en attente reste sur l'appareil et part à la réouverture).
--  Lancer ce fichier ne ferme rien. Ne modifie ni n'efface aucune donnée ; peut être relancé sans danger.
--  Secours, si le bouton est inaccessible : UPDATE ent_fermeture SET closed = false;

CREATE TABLE IF NOT EXISTS ent_fermeture (
  one        boolean PRIMARY KEY DEFAULT true CHECK (one),
  closed     boolean NOT NULL DEFAULT false,
  reopen_on  date,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO ent_fermeture (one) VALUES (true) ON CONFLICT DO NOTHING;
-- aucun accès direct : seulement par les deux fonctions ci-dessous
ALTER TABLE ent_fermeture ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ent_fermeture FROM PUBLIC, anon, authenticated;

-- la personne connectée : toutes les règles d'accès passent par ici, c'est donc ici que l'ENT se ferme
CREATE OR REPLACE FUNCTION ent_me() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid;
BEGIN
  SELECT id INTO v FROM app_user WHERE auth_uid = auth.uid() AND is_active;
  IF v IS NOT NULL AND EXISTS (SELECT 1 FROM ent_fermeture WHERE closed)
     AND NOT EXISTS (SELECT 1 FROM user_role WHERE user_id = v AND role = 'DIRECTION') THEN
    RAISE EXCEPTION 'ENT_FERME';
  END IF;
  RETURN v;
END $$;
REVOKE ALL ON FUNCTION ent_me() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ent_me() TO authenticated;

-- ouvert ou fermé, et date annoncée : lu par la page de connexion, avant toute connexion
CREATE OR REPLACE FUNCTION ent_fermeture_etat() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce((SELECT jsonb_build_object('closed', closed, 'reopen', reopen_on) FROM ent_fermeture), '{"closed": false, "reopen": null}'::jsonb)
$$;
REVOKE ALL ON FUNCTION ent_fermeture_etat() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ent_fermeture_etat() TO anon, authenticated;

-- fermer ou rouvrir : Direction seulement
CREATE OR REPLACE FUNCTION ent_fermeture_regler(p_closed boolean, p_reopen date DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v uuid := ent_me();
BEGIN
  IF v IS NULL OR NOT EXISTS (SELECT 1 FROM user_role WHERE user_id = v AND role = 'DIRECTION') THEN
    RAISE EXCEPTION 'Réservé à la Direction.' USING ERRCODE = '42501';
  END IF;
  INSERT INTO ent_fermeture (one, closed, reopen_on, changed_by, changed_at)
  VALUES (true, coalesce(p_closed, false), CASE WHEN p_closed THEN p_reopen END, v, now())
  ON CONFLICT (one) DO UPDATE SET closed = excluded.closed, reopen_on = excluded.reopen_on, changed_by = excluded.changed_by, changed_at = excluded.changed_at;
  RETURN ent_fermeture_etat();
END $$;
REVOKE ALL ON FUNCTION ent_fermeture_regler(boolean, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION ent_fermeture_regler(boolean, date) TO authenticated;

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
    ('280', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_me' AND prosrc LIKE '%ENT_FERME%'))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 280
SELECT ent_installed_all() AS installees;
