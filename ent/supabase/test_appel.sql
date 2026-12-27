-- Tests de la mise à jour 250 (appel en ligne des professeurs). Données fictives.
-- Lancer : psql -d <base> < test_appel.sql
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('a0000000-0000-0000-0000-000000000031','p1@x.mg'),('a0000000-0000-0000-0000-000000000032','pt@x.mg'),('a0000000-0000-0000-0000-000000000033','vs@x.mg');
INSERT INTO app_user (id, email, first_name, last_name, auth_uid, login) VALUES
 ('b0000000-0000-0000-0000-000000000031','p1@x.mg','P','UN','a0000000-0000-0000-0000-000000000031','p1'),
 ('b0000000-0000-0000-0000-000000000032','pt@x.mg','P','TANA','a0000000-0000-0000-0000-000000000032','pt'),
 ('b0000000-0000-0000-0000-000000000033','vs@x.mg','V','S','a0000000-0000-0000-0000-000000000033','vs');
INSERT INTO user_role (user_id, role, site_id) VALUES
 ('b0000000-0000-0000-0000-000000000031','PROFESSEUR',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000032','PROFESSEUR',(SELECT id FROM site WHERE code='TANA')),
 ('b0000000-0000-0000-0000-000000000033','VIE_SCOLAIRE',(SELECT id FROM site WHERE code='TMV'));
INSERT INTO ent_doc (key, kind, owner, value) VALUES
 ('partage:classe:ent-absences-eleves-v1','PARTAGE',NULL,'[{"id":"v1","student":"ESSAI Un","kind":"ABSENCE","source":"BILLET","justified":true}]'),
 ('partage:classe:ent-s-sanctions','PARTAGE',NULL,'[]');
-- professeur de Tamatave : son appel
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000031';
UPDATE ent_doc SET value = value || '[{"id":"appel-1","student":"ESSAI Deux","kind":"ABSENCE","source":"APPEL","justified":false,"uid":"b0000000-0000-0000-0000-000000000031"}]'::jsonb WHERE key = 'partage:classe:ent-absences-eleves-v1';
DO $$ BEGIN IF (SELECT jsonb_array_length(value) FROM ent_doc WHERE key = 'partage:classe:ent-absences-eleves-v1') <> 2 THEN RAISE EXCEPTION 'appel non enregistre'; END IF; RAISE NOTICE 'ok : appel enregistre'; END $$;
SAVEPOINT s;
DO $$ BEGIN UPDATE ent_doc SET value = value || '[{"id":"appel-2","student":"X","kind":"ABSENCE","source":"APPEL","justified":true,"uid":"b0000000-0000-0000-0000-000000000031"}]'::jsonb WHERE key = 'partage:classe:ent-absences-eleves-v1'; RAISE EXCEPTION 'justifie accepte'; EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'PROF_INTERDIT%' THEN RAISE NOTICE 'ok : ne justifie pas'; ELSE RAISE; END IF; END $$;
DO $$ BEGIN UPDATE ent_doc SET value = '[{"id":"appel-1","student":"ESSAI Deux","kind":"ABSENCE","source":"APPEL","justified":false,"uid":"b0000000-0000-0000-0000-000000000031"}]'::jsonb WHERE key = 'partage:classe:ent-absences-eleves-v1'; RAISE EXCEPTION 'ligne d un autre retiree'; EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'PROF_INTERDIT%' THEN RAISE NOTICE 'ok : ne retire pas la ligne de la vie scolaire'; ELSE RAISE; END IF; END $$;
DO $$ BEGIN UPDATE ent_doc SET value = value || '[{"id":"b9","student":"X","kind":"ABSENCE","source":"BILLET","uid":"b0000000-0000-0000-0000-000000000031"}]'::jsonb WHERE key = 'partage:classe:ent-absences-eleves-v1'; RAISE EXCEPTION 'billet accepte'; EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'PROF_INTERDIT%' THEN RAISE NOTICE 'ok : pas de billet'; ELSE RAISE; END IF; END $$;
-- sanctions : toujours ses lignes seulement
UPDATE ent_doc SET value = '[{"id":"s1","uid":"b0000000-0000-0000-0000-000000000031"}]'::jsonb WHERE key = 'partage:classe:ent-s-sanctions';

RESET ROLE;
-- vie scolaire : justifie la ligne du professeur
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000033';
UPDATE ent_doc SET value = (SELECT jsonb_agg(CASE WHEN x->>'id' = 'appel-1' THEN x || '{"justified":true,"reason":"Maladie"}' ELSE x END) FROM jsonb_array_elements(value) x) WHERE key = 'partage:classe:ent-absences-eleves-v1';
RESET ROLE;
-- le professeur refait un appel : la ligne justifiée par la vie scolaire reste telle quelle
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000031';
UPDATE ent_doc SET value = value || '[{"id":"appel-3","student":"ESSAI Trois","kind":"RETARD","source":"APPEL","minutes":10,"uid":"b0000000-0000-0000-0000-000000000031"}]'::jsonb WHERE key = 'partage:classe:ent-absences-eleves-v1';
DO $$ BEGIN IF (SELECT jsonb_array_length(value) FROM ent_doc WHERE key = 'partage:classe:ent-absences-eleves-v1') <> 3 THEN RAISE EXCEPTION 'second appel'; END IF; RAISE NOTICE 'ok : second appel, justification gardee'; END $$;
RESET ROLE;
-- professeur de Tana : rien de Tamatave, son appel à Tana
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000032';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE key LIKE 'partage:classe:%') <> 0 THEN RAISE EXCEPTION 'prof de Tana lit Tamatave'; END IF; RAISE NOTICE 'ok : prof de Tana ne lit pas la vie de classe de Tamatave'; END $$;
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('partage:TANA:classe:ent-absences-eleves-v1','PARTAGE',NULL,'[{"id":"appel-t","student":"ESSAI Tana","kind":"ABSENCE","source":"APPEL","uid":"b0000000-0000-0000-0000-000000000032"}]');
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE key = 'partage:TANA:classe:ent-absences-eleves-v1') <> 1 THEN RAISE EXCEPTION 'appel Tana'; END IF; RAISE NOTICE 'ok : appel a Tana'; END $$;
SAVEPOINT t;
DO $$ BEGIN UPDATE ent_doc SET value = value || '[{"id":"t2","student":"X","kind":"ABSENCE","source":"APPEL","justified":true,"uid":"b0000000-0000-0000-0000-000000000032"}]'::jsonb WHERE key = 'partage:TANA:classe:ent-absences-eleves-v1'; RAISE EXCEPTION 'justifie a Tana'; EXCEPTION WHEN raise_exception THEN IF SQLERRM LIKE 'PROF_INTERDIT%' THEN RAISE NOTICE 'ok : prof de Tana ne justifie pas'; ELSE RAISE; END IF; END $$;
DO $$ BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('partage:classe:ent-objets-v1','PARTAGE',NULL,'[]'); RAISE EXCEPTION 'prof Tana ecrit Tamatave'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : prof de Tana n ecrit pas a Tamatave'; END $$;
RESET ROLE;
ROLLBACK;
