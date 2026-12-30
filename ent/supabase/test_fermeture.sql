-- Tests de la mise à jour 280 (fermeture de l'ENT). Données fictives.
-- Lancer : psql -d <base> < test_fermeture.sql
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('a0000000-0000-0000-0000-000000000081','f81@x.mg'),('a0000000-0000-0000-0000-000000000082','f82@x.mg'),('a0000000-0000-0000-0000-000000000083','f83@x.mg'),('a0000000-0000-0000-0000-000000000084','f84@x.mg'),('a0000000-0000-0000-0000-000000000085','f85@x.mg'),('a0000000-0000-0000-0000-000000000086','f86@x.mg'),('a0000000-0000-0000-0000-000000000087','f87@x.mg');
INSERT INTO app_user (id, email, first_name, last_name, auth_uid, login) VALUES ('b0000000-0000-0000-0000-000000000081','f81@x.mg','F','81','a0000000-0000-0000-0000-000000000081','f81'),('b0000000-0000-0000-0000-000000000082','f82@x.mg','F','82','a0000000-0000-0000-0000-000000000082','f82'),('b0000000-0000-0000-0000-000000000083','f83@x.mg','F','83','a0000000-0000-0000-0000-000000000083','f83'),('b0000000-0000-0000-0000-000000000084','f84@x.mg','F','84','a0000000-0000-0000-0000-000000000084','f84'),('b0000000-0000-0000-0000-000000000085','f85@x.mg','F','85','a0000000-0000-0000-0000-000000000085','f85'),('b0000000-0000-0000-0000-000000000086','f86@x.mg','F','86','a0000000-0000-0000-0000-000000000086','f86'),('b0000000-0000-0000-0000-000000000087','f87@x.mg','F','87','a0000000-0000-0000-0000-000000000087','f87');
INSERT INTO user_role (user_id, role, site_id) VALUES ('b0000000-0000-0000-0000-000000000081','DIRECTION',NULL),('b0000000-0000-0000-0000-000000000082','DIRECTION',NULL),('b0000000-0000-0000-0000-000000000083','PROFESSEUR',(SELECT id FROM site WHERE code='TMV')),('b0000000-0000-0000-0000-000000000084','BUREAU',(SELECT id FROM site WHERE code='TMV')),('b0000000-0000-0000-0000-000000000085','VIE_SCOLAIRE',(SELECT id FROM site WHERE code='TMV')),('b0000000-0000-0000-0000-000000000086','ELEVE',(SELECT id FROM site WHERE code='TMV')),('b0000000-0000-0000-0000-000000000087','PARENT',(SELECT id FROM site WHERE code='TMV'));
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('carnet:b0000000-0000-0000-0000-000000000083','CARNET','b0000000-0000-0000-0000-000000000083','{"a":1}'), ('eleve:b0000000-0000-0000-0000-000000000086','ELEVE','b0000000-0000-0000-0000-000000000086','{"cls":"2de"}'), ('partage:equipe:essai-f','PARTAGE',NULL,'[]');
-- installer ne ferme rien
DO $$ BEGIN IF (ent_fermeture_etat()->>'closed')::boolean THEN RAISE EXCEPTION 'ferme'; END IF; RAISE NOTICE 'ok : ouvert au départ'; END $$;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000083';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind = 'CARNET') <> 1 THEN RAISE EXCEPTION 'carnet'; END IF; RAISE NOTICE 'ok : ouvert, le professeur lit son carnet'; END $$;
DO $$ BEGIN PERFORM ent_fermeture_regler(true, NULL); RAISE EXCEPTION 'pas refuse'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : un professeur ne ferme pas l ENT'; END $$;
DO $$ BEGIN UPDATE ent_fermeture SET closed = true; RAISE EXCEPTION 'pas refuse'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : aucun accès direct au réglage'; END $$;
RESET ROLE;
SET LOCAL ROLE anon; SET LOCAL request.jwt.claim.sub = '';
DO $$ BEGIN PERFORM ent_fermeture_regler(true, NULL); RAISE EXCEPTION 'pas refuse'; EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'ok : sans connexion, on ne ferme pas'; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000081';
DO $$ BEGIN IF ent_fermeture_regler(true, '2027-01-04') <> '{"closed": true, "reopen": "2027-01-04"}'::jsonb THEN RAISE EXCEPTION 'etat'; END IF; RAISE NOTICE 'ok : la Direction ferme'; END $$;
RESET ROLE;
SET LOCAL ROLE anon; SET LOCAL request.jwt.claim.sub = '';
DO $$ BEGIN IF NOT (ent_fermeture_etat()->>'closed')::boolean THEN RAISE EXCEPTION 'etat'; END IF; RAISE NOTICE 'ok : la page de connexion voit la fermeture'; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000083';
DO $$ DECLARE q text; BEGIN
  FOREACH q IN ARRAY ARRAY['SELECT count(*) FROM ent_doc', 'SELECT key FROM ent_doc WHERE kind = ''PARTAGE''', 'SELECT id FROM app_user',
    'INSERT INTO ent_doc (key, kind, owner, value) VALUES (''partage:equipe:x'',''PARTAGE'',NULL,''[]'')', 'UPDATE ent_doc SET value = ''[1]'' WHERE kind = ''PARTAGE''',
    'UPDATE ent_doc SET value = ''{}'' WHERE owner = ''b0000000-0000-0000-0000-000000000083''', 'DELETE FROM ent_doc', 'SELECT ent_my_sites()', 'SELECT ent_fermeture_regler(false, NULL)'] LOOP
    BEGIN EXECUTE q; RAISE EXCEPTION 'passe : %', q; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'ENT_FERME' THEN RAISE; END IF; END;
  END LOOP; RAISE NOTICE 'ok : fermé pour PROFESSEUR (lecture, écriture, réouverture)'; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000084';
DO $$ DECLARE q text; BEGIN
  FOREACH q IN ARRAY ARRAY['SELECT count(*) FROM ent_doc', 'SELECT key FROM ent_doc WHERE kind = ''PARTAGE''', 'SELECT id FROM app_user',
    'INSERT INTO ent_doc (key, kind, owner, value) VALUES (''partage:equipe:x'',''PARTAGE'',NULL,''[]'')', 'UPDATE ent_doc SET value = ''[1]'' WHERE kind = ''PARTAGE''',
    'UPDATE ent_doc SET value = ''{}'' WHERE owner = ''b0000000-0000-0000-0000-000000000084''', 'DELETE FROM ent_doc', 'SELECT ent_my_sites()', 'SELECT ent_fermeture_regler(false, NULL)'] LOOP
    BEGIN EXECUTE q; RAISE EXCEPTION 'passe : %', q; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'ENT_FERME' THEN RAISE; END IF; END;
  END LOOP; RAISE NOTICE 'ok : fermé pour BUREAU (lecture, écriture, réouverture)'; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000085';
DO $$ DECLARE q text; BEGIN
  FOREACH q IN ARRAY ARRAY['SELECT count(*) FROM ent_doc', 'SELECT key FROM ent_doc WHERE kind = ''PARTAGE''', 'SELECT id FROM app_user',
    'INSERT INTO ent_doc (key, kind, owner, value) VALUES (''partage:equipe:x'',''PARTAGE'',NULL,''[]'')', 'UPDATE ent_doc SET value = ''[1]'' WHERE kind = ''PARTAGE''',
    'UPDATE ent_doc SET value = ''{}'' WHERE owner = ''b0000000-0000-0000-0000-000000000085''', 'DELETE FROM ent_doc', 'SELECT ent_my_sites()', 'SELECT ent_fermeture_regler(false, NULL)'] LOOP
    BEGIN EXECUTE q; RAISE EXCEPTION 'passe : %', q; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'ENT_FERME' THEN RAISE; END IF; END;
  END LOOP; RAISE NOTICE 'ok : fermé pour VIE_SCOLAIRE (lecture, écriture, réouverture)'; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000086';
DO $$ DECLARE q text; BEGIN
  FOREACH q IN ARRAY ARRAY['SELECT count(*) FROM ent_doc', 'SELECT key FROM ent_doc WHERE kind = ''PARTAGE''', 'SELECT id FROM app_user',
    'INSERT INTO ent_doc (key, kind, owner, value) VALUES (''partage:equipe:x'',''PARTAGE'',NULL,''[]'')', 'UPDATE ent_doc SET value = ''[1]'' WHERE kind = ''PARTAGE''',
    'UPDATE ent_doc SET value = ''{}'' WHERE owner = ''b0000000-0000-0000-0000-000000000086''', 'DELETE FROM ent_doc', 'SELECT ent_my_sites()', 'SELECT ent_fermeture_regler(false, NULL)'] LOOP
    BEGIN EXECUTE q; RAISE EXCEPTION 'passe : %', q; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'ENT_FERME' THEN RAISE; END IF; END;
  END LOOP; RAISE NOTICE 'ok : fermé pour ELEVE (lecture, écriture, réouverture)'; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000087';
DO $$ DECLARE q text; BEGIN
  FOREACH q IN ARRAY ARRAY['SELECT count(*) FROM ent_doc', 'SELECT key FROM ent_doc WHERE kind = ''PARTAGE''', 'SELECT id FROM app_user',
    'INSERT INTO ent_doc (key, kind, owner, value) VALUES (''partage:equipe:x'',''PARTAGE'',NULL,''[]'')', 'UPDATE ent_doc SET value = ''[1]'' WHERE kind = ''PARTAGE''',
    'UPDATE ent_doc SET value = ''{}'' WHERE owner = ''b0000000-0000-0000-0000-000000000087''', 'DELETE FROM ent_doc', 'SELECT ent_my_sites()', 'SELECT ent_fermeture_regler(false, NULL)'] LOOP
    BEGIN EXECUTE q; RAISE EXCEPTION 'passe : %', q; EXCEPTION WHEN raise_exception THEN IF SQLERRM <> 'ENT_FERME' THEN RAISE; END IF; END;
  END LOOP; RAISE NOTICE 'ok : fermé pour PARENT (lecture, écriture, réouverture)'; END $$;
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000082';
DO $$ BEGIN IF (SELECT count(*) FROM ent_doc WHERE kind = 'CARNET') < 1 THEN RAISE EXCEPTION 'lecture'; END IF; UPDATE ent_doc SET value = '[2]' WHERE key = 'partage:equipe:essai-f'; IF NOT FOUND THEN RAISE EXCEPTION 'ecriture'; END IF; RAISE NOTICE 'ok : l autre compte de la Direction lit et écrit'; END $$;
SELECT ent_fermeture_regler(false, '2027-01-04');
RESET ROLE;
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000083';
DO $$ BEGIN IF (SELECT value->>'a' FROM ent_doc WHERE kind = 'CARNET') <> '1' OR ent_fermeture_etat()->>'reopen' IS NOT NULL THEN RAISE EXCEPTION 'reouverture'; END IF; RAISE NOTICE 'ok : rouvert par l autre compte, carnet intact'; END $$;
RESET ROLE;
ROLLBACK;
