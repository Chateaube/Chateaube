-- Tests de la mise à jour 260 (cahier de textes en ligne). Données fictives.
-- Lancer : psql -d <base> < test_cahier.sql
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('a0000000-0000-0000-0000-000000000041','p1@x.mg'),('a0000000-0000-0000-0000-000000000042','p2@x.mg'),('a0000000-0000-0000-0000-000000000043','e1@x.mg'),('a0000000-0000-0000-0000-000000000044','e2@x.mg'),('a0000000-0000-0000-0000-000000000045','pt@x.mg');
INSERT INTO app_user (id, email, first_name, last_name, auth_uid, login) VALUES
 ('b0000000-0000-0000-0000-000000000041','p1@x.mg','P','UN','a0000000-0000-0000-0000-000000000041','cp1'),
 ('b0000000-0000-0000-0000-000000000042','p2@x.mg','P','DEUX','a0000000-0000-0000-0000-000000000042','cp2'),
 ('b0000000-0000-0000-0000-000000000043','e1@x.mg','E','UN','a0000000-0000-0000-0000-000000000043','ce1'),
 ('b0000000-0000-0000-0000-000000000044','e2@x.mg','E','DEUX','a0000000-0000-0000-0000-000000000044','ce2'),
 ('b0000000-0000-0000-0000-000000000045','pt@x.mg','P','TANA','a0000000-0000-0000-0000-000000000045','cpt');
INSERT INTO user_role (user_id, role, site_id) VALUES
 ('b0000000-0000-0000-0000-000000000041','PROFESSEUR',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000042','PROFESSEUR',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000043','ELEVE',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000044','ELEVE',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000045','PROFESSEUR',(SELECT id FROM site WHERE code='TANA'));
INSERT INTO ent_doc (key, kind, owner, value) VALUES
 ('eleve:b0000000-0000-0000-0000-000000000043','ELEVE','b0000000-0000-0000-0000-000000000043','{"cls":"2de"}'),
 ('eleve:b0000000-0000-0000-0000-000000000044','ELEVE','b0000000-0000-0000-0000-000000000044','{"cls":"1re STMG"}'),
 ('roster','ROSTER',NULL,'{"services":{"b0000000-0000-0000-0000-000000000041":[{"subject":"Anglais","classes":["2de"]}],"b0000000-0000-0000-0000-000000000042":[{"subject":"Espagnol","classes":["2de"]}]}}'),
 ('partage:TANA:doc:roster','PARTAGE',NULL,'{"services":{"b0000000-0000-0000-0000-000000000045":[{"subject":"Anglais","classes":["2de"]}]}}');
-- professeur 1 : crée le cahier de la 2de
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000041';
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('devoirs:2de','DEVOIRS',NULL,'[{"id":"h1","done":"Cours 1","uid":"b0000000-0000-0000-0000-000000000041"}]');
RESET ROLE;
-- professeur 2 : ajoute sa séance ; ne peut ni changer ni retirer celle du collègue
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000042';
UPDATE ent_doc SET value = value || '[{"id":"h2","done":"Cours 2","uid":"b0000000-0000-0000-0000-000000000042"}]'::jsonb WHERE key = 'devoirs:2de';
DO $$ BEGIN IF (SELECT jsonb_array_length(value) FROM ent_doc WHERE key = 'devoirs:2de') <> 2 THEN RAISE EXCEPTION 'ajout'; END IF; RAISE NOTICE 'ok : deux professeurs dans le même cahier'; END $$;
DO $$ BEGIN UPDATE ent_doc SET value = '[{"id":"h2","done":"Cours 2","uid":"b0000000-0000-0000-0000-000000000042"}]'::jsonb WHERE key = 'devoirs:2de'; RAISE EXCEPTION 'retrait accepte'; EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'PROF_INTERDIT%' THEN RAISE NOTICE 'ok : ne retire pas la séance du collègue'; ELSE RAISE; END IF; END $$;
DO $$ BEGIN UPDATE ent_doc SET value = '[{"id":"h1","done":"Change","uid":"b0000000-0000-0000-0000-000000000041"},{"id":"h2","done":"Cours 2","uid":"b0000000-0000-0000-0000-000000000042"}]'::jsonb WHERE key = 'devoirs:2de'; RAISE EXCEPTION 'modif acceptee'; EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'PROF_INTERDIT%' THEN RAISE NOTICE 'ok : ne change pas la séance du collègue'; ELSE RAISE; END IF; END $$;
DO $$ BEGIN DELETE FROM ent_doc WHERE key = 'devoirs:2de'; IF EXISTS (SELECT 1 FROM ent_doc WHERE key = 'devoirs:2de') THEN RAISE NOTICE 'ok : ne supprime pas le cahier'; ELSE RAISE EXCEPTION 'cahier supprime'; END IF; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : ne supprime pas le cahier'; END $$;
RESET ROLE;
-- élève de 2de : lit le cahier de sa classe ; élève de 1re : non
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000043';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind = 'DEVOIRS') <> 1 THEN RAISE EXCEPTION 'eleve 2de ne lit pas'; END IF; RAISE NOTICE 'ok : élève de 2de lit son cahier'; END $$;
DO $$ BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('devoirs:2de-x','DEVOIRS',NULL,'[]'); RAISE EXCEPTION 'eleve ecrit'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : élève n écrit pas'; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000044';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind = 'DEVOIRS') <> 0 THEN RAISE EXCEPTION 'eleve 1re lit la 2de'; END IF; RAISE NOTICE 'ok : élève de 1re ne lit pas la 2de'; END $$;
RESET ROLE;
-- professeur de Tana : rien de Tamatave ; son cahier à Tana
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000045';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind = 'DEVOIRS') <> 0 THEN RAISE EXCEPTION 'prof Tana lit Tamatave'; END IF; RAISE NOTICE 'ok : prof de Tana ne lit pas Tamatave'; END $$;
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('partage:TANA:doc:devoirs:2de','PARTAGE',NULL,'[{"id":"t1","done":"Cours","uid":"b0000000-0000-0000-0000-000000000045"}]');
DO $$ BEGIN UPDATE ent_doc SET value = '[{"id":"t1","done":"Cours","uid":"autre"}]'::jsonb WHERE key = 'partage:TANA:doc:devoirs:2de'; RAISE EXCEPTION 'signature changee'; EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'PROF_INTERDIT%' THEN RAISE NOTICE 'ok : Tana, seulement ses séances'; ELSE RAISE; END IF; END $$;
RESET ROLE;
ROLLBACK;
