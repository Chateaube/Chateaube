-- Tests de la mise à jour 270 (comptes des parents). Données fictives.
-- Lancer : psql -d <base> < test_parents.sql
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('a0000000-0000-0000-0000-000000000051','d@x.mg'),('a0000000-0000-0000-0000-000000000052','pa@x.mg'),('a0000000-0000-0000-0000-000000000053','e1@x.mg'),('a0000000-0000-0000-0000-000000000054','e2@x.mg'),('a0000000-0000-0000-0000-000000000055','pb@x.mg');
INSERT INTO app_user (id, email, first_name, last_name, auth_uid, login) VALUES
 ('b0000000-0000-0000-0000-000000000051','d@x.mg','D','IR','a0000000-0000-0000-0000-000000000051','pd1'),
 ('b0000000-0000-0000-0000-000000000052','pa@x.mg','Parent','A','a0000000-0000-0000-0000-000000000052','pa1'),
 ('b0000000-0000-0000-0000-000000000053','e1@x.mg','E','UN','a0000000-0000-0000-0000-000000000053','pe1'),
 ('b0000000-0000-0000-0000-000000000054','e2@x.mg','E','DEUX','a0000000-0000-0000-0000-000000000054','pe2'),
 ('b0000000-0000-0000-0000-000000000055','pb@x.mg','Parent','B','a0000000-0000-0000-0000-000000000055','pb1');
INSERT INTO user_role (user_id, role, site_id) VALUES
 ('b0000000-0000-0000-0000-000000000051','DIRECTION',NULL),
 ('b0000000-0000-0000-0000-000000000052','PARENT',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000053','ELEVE',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000054','ELEVE',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000055','PARENT',(SELECT id FROM site WHERE code='TMV'));
INSERT INTO ent_doc (key, kind, owner, value) VALUES
 ('eleve:b0000000-0000-0000-0000-000000000053','ELEVE','b0000000-0000-0000-0000-000000000053','{"cls":"2de","notes":{"term":"T1"}}'),
 ('eleve:b0000000-0000-0000-0000-000000000054','ELEVE','b0000000-0000-0000-0000-000000000054','{"cls":"1re STMG"}'),
 ('devoirs:2de','DEVOIRS',NULL,'[]'), ('devoirs:1re STMG','DEVOIRS',NULL,'[]'),
 ('orientation:b0000000-0000-0000-0000-000000000053','ORIENTATION','b0000000-0000-0000-0000-000000000053','{}');
-- Direction : relie le parent A à l'élève 1
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000051';
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('parent:b0000000-0000-0000-0000-000000000052','PARENT','b0000000-0000-0000-0000-000000000052','{"children":["b0000000-0000-0000-0000-000000000053"]}');
RESET ROLE;
-- parent A : lit son enfant, son orientation et le cahier de sa classe ; rien d'autre
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000052';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind = 'ELEVE') <> 1 OR NOT EXISTS (SELECT 1 FROM ent_doc WHERE key = 'eleve:b0000000-0000-0000-0000-000000000053') THEN RAISE EXCEPTION 'fiches'; END IF; RAISE NOTICE 'ok : le parent lit la fiche de son enfant seulement'; END $$;
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind = 'ORIENTATION') <> 1 THEN RAISE EXCEPTION 'orientation'; END IF; RAISE NOTICE 'ok : orientation de son enfant'; END $$;
DO $$ BEGIN IF (SELECT array_agg(key) FROM ent_doc WHERE kind = 'DEVOIRS') <> ARRAY['devoirs:2de'] THEN RAISE EXCEPTION 'devoirs'; END IF; RAISE NOTICE 'ok : cahier de la classe de son enfant seulement'; END $$;
DO $$ BEGIN UPDATE ent_doc SET value = '{"cls":"2de","notes":{}}' WHERE key = 'eleve:b0000000-0000-0000-0000-000000000053'; IF (SELECT value->'notes'->>'term' FROM ent_doc WHERE key = 'eleve:b0000000-0000-0000-0000-000000000053') = 'T1' THEN RAISE NOTICE 'ok : le parent ne modifie pas la fiche'; ELSE RAISE EXCEPTION 'fiche modifiee'; END IF; END $$;
DO $$ BEGIN UPDATE ent_doc SET value = '{"children":["b0000000-0000-0000-0000-000000000053","b0000000-0000-0000-0000-000000000054"]}' WHERE key = 'parent:b0000000-0000-0000-0000-000000000052';
  IF (SELECT jsonb_array_length(value->'children') FROM ent_doc WHERE key = 'parent:b0000000-0000-0000-0000-000000000052') = 1 THEN RAISE NOTICE 'ok : le parent ne s ajoute pas d enfant'; ELSE RAISE EXCEPTION 'enfant ajoute'; END IF; END $$;
DO $$ BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('parent:x','PARENT','b0000000-0000-0000-0000-000000000052','{"children":[]}'); RAISE EXCEPTION 'insert'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : le parent ne crée pas de fiche'; END $$;
RESET ROLE;
-- parent B (pas relié) : rien
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000055';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind IN ('ELEVE', 'DEVOIRS', 'ORIENTATION', 'PARENT')) <> 0 THEN RAISE EXCEPTION 'parent B lit'; END IF; RAISE NOTICE 'ok : parent non relié : rien'; END $$;
RESET ROLE;
-- élève 2 : sa fiche et son cahier toujours lisibles
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000054';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind = 'ELEVE') <> 1 OR (SELECT array_agg(key) FROM ent_doc WHERE kind = 'DEVOIRS') <> ARRAY['devoirs:1re STMG'] THEN RAISE EXCEPTION 'eleve'; END IF; RAISE NOTICE 'ok : élève : sa fiche et son cahier'; END $$;
RESET ROLE;
ROLLBACK;
