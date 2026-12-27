-- Tests de la mise à jour 240 (professeurs de Tana) : après installation.sql et les mises à jour 90 à 240.
-- Données fictives. Lancer : psql -d <base> < test_profs_tana.sql
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('a0000000-0000-0000-0000-000000000021','pt@x.mg'),('a0000000-0000-0000-0000-000000000022','pm@x.mg'),('a0000000-0000-0000-0000-000000000023','p2@x.mg');
INSERT INTO app_user (id, email, first_name, last_name, auth_uid, login) VALUES
 ('b0000000-0000-0000-0000-000000000021','pt@x.mg','P','TANA','a0000000-0000-0000-0000-000000000021','proftana'),
 ('b0000000-0000-0000-0000-000000000022','pm@x.mg','P','TMV','a0000000-0000-0000-0000-000000000022','proftmv'),
 ('b0000000-0000-0000-0000-000000000023','p2@x.mg','P','DEUX','a0000000-0000-0000-0000-000000000023','proftana2');
INSERT INTO user_role (user_id, role, site_id) VALUES
 ('b0000000-0000-0000-0000-000000000021','PROFESSEUR',(SELECT id FROM site WHERE code='TANA')),
 ('b0000000-0000-0000-0000-000000000023','PROFESSEUR',(SELECT id FROM site WHERE code='TANA')),
 ('b0000000-0000-0000-0000-000000000022','PROFESSEUR',(SELECT id FROM site WHERE code='TMV'));
INSERT INTO ent_doc (key, kind, owner, value) VALUES
 ('roster','ROSTER',NULL,'{"students":["TMV"]}'),
 ('partage:TANA:doc:roster','PARTAGE',NULL,'{"students":["TANA"]}'),
 ('partage:TANA:doc:carnet:b0000000-0000-0000-0000-000000000023','PARTAGE',NULL,'{"x":1}'),
 ('partage:TANA:gestion:ent-s-depenses','PARTAGE',NULL,'[]');
-- professeur de Tana
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000021';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE key = 'partage:TANA:doc:roster') <> 1 THEN RAISE EXCEPTION 'liste de Tana non lue'; END IF; RAISE NOTICE 'ok : lit la liste de Tana'; END $$;
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE key = 'roster') <> 0 THEN RAISE EXCEPTION 'liste de Tamatave lue'; END IF; RAISE NOTICE 'ok : ne lit pas la liste de Tamatave'; END $$;
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE key LIKE '%carnet:b0000000-0000-0000-0000-000000000023') <> 0 THEN RAISE EXCEPTION 'carnet d un autre lu'; END IF; RAISE NOTICE 'ok : ne lit pas le carnet d un autre'; END $$;
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE key LIKE 'partage:TANA:gestion:%') <> 0 THEN RAISE EXCEPTION 'gestion lue'; END IF; RAISE NOTICE 'ok : ne lit pas la gestion'; END $$;
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('partage:TANA:doc:carnet:b0000000-0000-0000-0000-000000000021','PARTAGE',NULL,'{"n":1}');
UPDATE ent_doc SET value = '{"n":2}' WHERE key = 'partage:TANA:doc:carnet:b0000000-0000-0000-0000-000000000021';
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('partage:TANA:doc:carnet:b0000000-0000-0000-0000-000000000021','PARTAGE',NULL,'{"n":3}') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
DO $$ BEGIN IF (SELECT value->>'n' FROM ent_doc WHERE key = 'partage:TANA:doc:carnet:b0000000-0000-0000-0000-000000000021') <> '3' THEN RAISE EXCEPTION 'carnet non ecrit'; END IF; RAISE NOTICE 'ok : ecrit son carnet'; END $$;
SAVEPOINT s;
DO $$ BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('partage:TANA:doc:carnet:b0000000-0000-0000-0000-000000000099','PARTAGE',NULL,'{}'); RAISE EXCEPTION 'carnet d un autre cree'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : pas de carnet au nom d un autre'; END $$;
DO $$ BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('partage:TANA:doc:roster2','PARTAGE',NULL,'{}'); RAISE EXCEPTION 'autre document cree'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : pas d autre document'; END $$;
DO $$ DECLARE n int; BEGIN UPDATE ent_doc SET value = '{}' WHERE key = 'partage:TANA:doc:roster'; GET DIAGNOSTICS n = ROW_COUNT; IF n > 0 THEN RAISE EXCEPTION 'liste modifiee'; END IF; RAISE NOTICE 'ok : ne modifie pas la liste'; END $$;
DO $$ BEGIN DELETE FROM ent_doc WHERE key = 'partage:TANA:doc:carnet:b0000000-0000-0000-0000-000000000023'; RAISE EXCEPTION 'effacement permis'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : aucun effacement'; END $$;
RESET ROLE;
-- professeur de Tamatave : toujours sa liste, rien de Tana
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000022';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE key = 'roster') <> 1 THEN RAISE EXCEPTION 'prof TMV ne lit plus sa liste'; END IF; RAISE NOTICE 'ok : prof de Tamatave lit sa liste'; END $$;
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE key LIKE 'partage:TANA:%') <> 0 THEN RAISE EXCEPTION 'prof TMV lit Tana'; END IF; RAISE NOTICE 'ok : prof de Tamatave ne lit rien de Tana'; END $$;
RESET ROLE;
ROLLBACK;
