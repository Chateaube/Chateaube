-- Tests de la mise à jour 220 (demandes de certificat) : après fake_supabase.sql, installation.sql et les mises à jour 90 à 220.
-- Données fictives. Lancer : psql -d <base> < test_demandes.sql
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('a0000000-0000-0000-0000-000000000011','e@x.mg'),('a0000000-0000-0000-0000-000000000012','b@x.mg'),('a0000000-0000-0000-0000-000000000013','t@x.mg'),('a0000000-0000-0000-0000-000000000014','p@x.mg'),('a0000000-0000-0000-0000-000000000015','e2@x.mg');
INSERT INTO app_user (id, email, first_name, last_name, auth_uid, login) VALUES
 ('b0000000-0000-0000-0000-000000000011','e@x.mg','E','LEVE','a0000000-0000-0000-0000-000000000011','eleve'),
 ('b0000000-0000-0000-0000-000000000012','b@x.mg','B','UREAU','a0000000-0000-0000-0000-000000000012','bureau'),
 ('b0000000-0000-0000-0000-000000000013','t@x.mg','T','ANA','a0000000-0000-0000-0000-000000000013','tana'),
 ('b0000000-0000-0000-0000-000000000014','p@x.mg','P','ROF','a0000000-0000-0000-0000-000000000014','prof'),
 ('b0000000-0000-0000-0000-000000000015','e2@x.mg','E','DEUX','a0000000-0000-0000-0000-000000000015','eleve2');
INSERT INTO user_role (user_id, role, site_id) VALUES
 ('b0000000-0000-0000-0000-000000000011','ELEVE',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000015','ELEVE',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000012','BUREAU',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000013','BUREAU',(SELECT id FROM site WHERE code='TANA')),
 ('b0000000-0000-0000-0000-000000000014','PROFESSEUR',(SELECT id FROM site WHERE code='TMV'));
-- élève : crée la sienne
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000011';
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('demande:b0000000-0000-0000-0000-000000000011:1','DEMANDE','b0000000-0000-0000-0000-000000000011','{"status":"NOUVELLE","type":"CERTIFICAT"}');
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('demande:b0000000-0000-0000-0000-000000000011:2','DEMANDE','b0000000-0000-0000-0000-000000000011','{"status":"NOUVELLE"}');
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('demande:b0000000-0000-0000-0000-000000000011:3','DEMANDE','b0000000-0000-0000-0000-000000000011','{"status":"NOUVELLE"}');
SAVEPOINT s;
DO $$ BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('demande:b0000000-0000-0000-0000-000000000011:4','DEMANDE','b0000000-0000-0000-0000-000000000011','{"status":"NOUVELLE"}'); RAISE EXCEPTION 'quatrieme acceptee'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : 4e refusee'; END $$;
DO $$ BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('demande:b0000000-0000-0000-0000-000000000015:9','DEMANDE','b0000000-0000-0000-0000-000000000015','{"status":"NOUVELLE"}'); RAISE EXCEPTION 'au nom dun autre acceptee'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : au nom d un autre refusee'; END $$;
DO $$ BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('demande:b0000000-0000-0000-0000-000000000011:5','DEMANDE','b0000000-0000-0000-0000-000000000011','{"status":"ENVOYEE"}'); RAISE EXCEPTION 'statut force accepte'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : statut force refuse'; END $$;
DO $$ DECLARE n int; BEGIN UPDATE ent_doc SET value='{"status":"ENVOYEE"}' WHERE kind='DEMANDE'; GET DIAGNOSTICS n = ROW_COUNT; IF n > 0 THEN RAISE EXCEPTION 'eleve modifie'; END IF; RAISE NOTICE 'ok : eleve ne modifie pas'; END $$;
SELECT 'eleve lit' AS t, count(*) FROM ent_doc WHERE kind='DEMANDE';
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000015';
SELECT 'autre eleve lit (0)' AS t, count(*) FROM ent_doc WHERE kind='DEMANDE';
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000014';
SELECT 'prof lit (0)' AS t, count(*) FROM ent_doc WHERE kind='DEMANDE';
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000013';
SELECT 'tana lit (0)' AS t, count(*) FROM ent_doc WHERE kind='DEMANDE';
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000012';
SELECT 'bureau lit (3)' AS t, count(*) FROM ent_doc WHERE kind='DEMANDE';
UPDATE ent_doc SET value = value || '{"status":"EN_COURS"}' WHERE key='demande:b0000000-0000-0000-0000-000000000011:1';
SELECT 'bureau a pris' AS t, value->>'status' FROM ent_doc WHERE key='demande:b0000000-0000-0000-0000-000000000011:1';
ROLLBACK;
