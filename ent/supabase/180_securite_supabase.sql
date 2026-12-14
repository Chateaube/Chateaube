-- 180 : avertissements de sécurité de Supabase (Advisors › Security). À coller une fois dans SQL Editor.
-- Ne change aucune donnée et aucun droit d'accès aux élèves : resserre seulement les fonctions.
--  1. « Function Search Path Mutable » : chaque fonction de l'ENT reçoit un search_path fixe.
--  2. « anon … security definer » : un visiteur non connecté ne peut plus appeler que la vérification de connexion.
--  3. « authenticated … security definer » : les fonctions de déclencheur (appelées par la base seule) ne
--     sont plus appelables directement. Les autres restent ouvertes aux comptes connectés : l'application
--     et les règles de lecture (RLS) en ont besoin, et elles vérifient elles-mêmes les droits.
-- Les extensions (citext, btree_gist) restent dans public : les déplacer pourrait casser des colonnes.

DO $$
DECLARE f record;
BEGIN
  FOR f IN
    SELECT p.oid, p.oid::regprocedure AS sig, p.prosecdef AS definer,
           p.prorettype IN ('trigger'::regtype, 'event_trigger'::regtype) AS is_trigger,
           p.proname,
           NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c WHERE c LIKE 'search_path=%') AS no_path
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prokind = 'f'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e') -- pas les fonctions des extensions
  LOOP
    IF f.no_path THEN
      EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions, pg_temp', f.sig);
    END IF;
    -- connexion : seules fonctions laissées aux visiteurs non connectés (inchangées)
    CONTINUE WHEN f.proname IN ('ent_login_check', 'ent_login_email', 'ent_first_direction');
    IF f.definer THEN
      IF f.is_trigger THEN
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.sig);
      ELSE
        -- garder l'accès des comptes connectés s'ils l'avaient (même par PUBLIC), puis fermer aux visiteurs
        IF has_function_privilege('authenticated', f.oid, 'EXECUTE') THEN
          EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.sig);
        END IF;
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', f.sig);
      END IF;
    END IF;
  END LOOP;
END $$;

-- suivi des mises à jour (150) : 180 s'ajoute à la liste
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
    ('180', EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ent_me' AND proconfig IS NOT NULL AND NOT has_function_privilege('anon', oid, 'EXECUTE')))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : la liste des mises à jour installées doit finir par 180
SELECT ent_installed_all() AS installees;
