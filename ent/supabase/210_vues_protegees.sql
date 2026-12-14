-- =============================================================================
--  ENT Chateaubriand — Mise à jour 21 : vues protégées (à lancer une fois, après 200)
--  Alerte Supabase « Security Definer View » (v_published_grades, v_account_statement…) : une vue de PostgreSQL
--  lit les tables avec les droits de son créateur, sans les règles d'accès (RLS) de la personne connectée.
--  Toute personne connectée (élève, parent compris) pouvait donc lire par l'adresse de l'API ce que ces vues
--  montrent (notes publiées, comptes des familles…), même si l'application ne s'en sert pas.
--  Ici, chaque vue du schéma public lit désormais avec les droits de la personne connectée (security_invoker) :
--  elle ne montre que ce que les règles des tables autorisent. L'application ne lit aucune de ces vues :
--  rien ne change pour elle.
--  Alerte « Function Search Path Mutable » : chaque fonction du schéma public reçoit un chemin de recherche fixe
--  (public, extensions), pour qu'aucun objet créé ailleurs ne puisse se substituer aux tables qu'elle utilise.
--  Ne modifie ni n'efface aucune donnée ; peut être relancé sans risque.
-- =============================================================================

DO $$ DECLARE v text; BEGIN
  FOR v IN SELECT viewname FROM pg_views WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true)', v);
  END LOOP;
END $$;

-- fonctions de l'école sans chemin de recherche fixe (les fonctions des extensions ne sont pas touchées)
DO $$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
           WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p')
             AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
             AND NOT coalesce(array_to_string(p.proconfig, ',') LIKE '%search_path=%', false) LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions, pg_temp', f);
  END LOOP;
END $$;

-- suivi des mises à jour (150) : 210 s'ajoute à la liste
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
                          AND NOT coalesce(c.reloptions @> ARRAY['security_invoker=true'], false)))
  )
  SELECT array_agg(n ORDER BY n::int) FILTER (WHERE ok) FROM f
$$;
REVOKE ALL ON FUNCTION ent_installed_all() FROM PUBLIC;

-- Vérification : 0 vue non protégée, 0 fonction sans chemin fixe, et la liste des mises à jour installées doit finir par 210
SELECT count(*) AS vues_non_protegees FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'v' AND NOT coalesce(c.reloptions @> ARRAY['security_invoker=true'], false);
SELECT count(*) AS fonctions_sans_chemin_fixe FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public' AND p.prokind IN ('f', 'p') AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  AND NOT coalesce(array_to_string(p.proconfig, ',') LIKE '%search_path=%', false);
SELECT ent_installed_all() AS installees;
