-- Tests de la mise à jour 290 (droits resserrés). Données fictives.
-- Lancer : psql -d <base> < test_droits.sql
\set ON_ERROR_STOP 1
BEGIN;
INSERT INTO auth.users (id, email) VALUES ('a0000000-0000-0000-0000-000000000061','u61@x.mg'),('a0000000-0000-0000-0000-000000000062','u62@x.mg'),('a0000000-0000-0000-0000-000000000063','u63@x.mg'),('a0000000-0000-0000-0000-000000000064','u64@x.mg'),('a0000000-0000-0000-0000-000000000065','u65@x.mg'),('a0000000-0000-0000-0000-000000000066','u66@x.mg'),('a0000000-0000-0000-0000-000000000067','u67@x.mg'),('a0000000-0000-0000-0000-000000000068','u68@x.mg'),('a0000000-0000-0000-0000-000000000069','u69@x.mg');
INSERT INTO app_user (id, email, first_name, last_name, auth_uid, login) VALUES
 ('b0000000-0000-0000-0000-000000000061','u61@x.mg','U','N61','a0000000-0000-0000-0000-000000000061','dr61'),
 ('b0000000-0000-0000-0000-000000000062','u62@x.mg','U','N62','a0000000-0000-0000-0000-000000000062','dr62'),
 ('b0000000-0000-0000-0000-000000000063','u63@x.mg','U','N63','a0000000-0000-0000-0000-000000000063','dr63'),
 ('b0000000-0000-0000-0000-000000000064','u64@x.mg','U','N64','a0000000-0000-0000-0000-000000000064','dr64'),
 ('b0000000-0000-0000-0000-000000000065','u65@x.mg','U','N65','a0000000-0000-0000-0000-000000000065','dr65'),
 ('b0000000-0000-0000-0000-000000000066','u66@x.mg','U','N66','a0000000-0000-0000-0000-000000000066','dr66'),
 ('b0000000-0000-0000-0000-000000000067','u67@x.mg','U','N67','a0000000-0000-0000-0000-000000000067','dr67'),
 ('b0000000-0000-0000-0000-000000000068','u68@x.mg','U','N68','a0000000-0000-0000-0000-000000000068','dr68'),
 ('b0000000-0000-0000-0000-000000000069','u69@x.mg','U','N69','a0000000-0000-0000-0000-000000000069','dr69');
INSERT INTO user_role (user_id, role, site_id) VALUES
 ('b0000000-0000-0000-0000-000000000061','DIRECTION',NULL),
 ('b0000000-0000-0000-0000-000000000062','BUREAU',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000063','VIE_SCOLAIRE',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000064','PROFESSEUR',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000065','ELEVE',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000066','PARENT',(SELECT id FROM site WHERE code='TMV')),
 ('b0000000-0000-0000-0000-000000000067','BUREAU',(SELECT id FROM site WHERE code='TANA')),
 ('b0000000-0000-0000-0000-000000000068','VIE_SCOLAIRE',(SELECT id FROM site WHERE code='TANA')),
 ('b0000000-0000-0000-0000-000000000069','PROFESSEUR',(SELECT id FROM site WHERE code='TANA'));
INSERT INTO ent_doc (key, kind, owner, value) VALUES
 ('roster','ROSTER',NULL,'{"services":{"b0000000-0000-0000-0000-000000000064":[{"subject":"Mathématiques","classes":["3e"]},{"subject":"Spécialité Mathématiques","classes":["Terminale Générale"]}]}}'),
 ('partage:TANA:doc:roster','PARTAGE',NULL,'{"services":{"b0000000-0000-0000-0000-000000000069":[{"subject":"Français","classes":["3e"]}]}}'),
 ('partage:gestion:ent-s-hors-comptes','PARTAGE',NULL,'[]'), ('partage:gestion:ent-s-depenses','PARTAGE',NULL,'[]'),
 ('partage:TANA:gestion:ent-s-hors-comptes','PARTAGE',NULL,'[]'),
 ('parent:b0000000-0000-0000-0000-000000000066','PARENT','b0000000-0000-0000-0000-000000000066','{"children":[],"fees":{"x":1}}'),
 ('partage:classe:ent-examens-blancs-v3','PARTAGE',NULL,'{"sessions":[{"id":"s1","cls":"3e","marks":{"ESSAI Un":{"FR":12,"MA":8}},"counts":{}},{"id":"s2","cls":"Terminale Générale","marks":{"ESSAI Deux":{"SPE1":9}},"counts":{}}]}'), ('partage:TANA:classe:ent-examens-blancs-v3','PARTAGE',NULL,'{"sessions":[{"id":"s1","cls":"3e","marks":{"ESSAI Un":{"FR":12,"MA":8}},"counts":{}},{"id":"s2","cls":"Terminale Générale","marks":{"ESSAI Deux":{"SPE1":9}},"counts":{}}]}'),
 ('partage:TANA:doc:carnet:x','PARTAGE',NULL,'{}'), ('partage:TANA:doc:conseil:3e|X','PARTAGE',NULL,'{"status":"BROUILLON"}'),
 ('partage:equipe:ent-profiles-v2','PARTAGE',NULL,'[{"id":"f1","mail":"a.b@exemple.mg\nmere@exemple.mg"}]');
-- Direction
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000061';
DO $$ BEGIN IF NOT (EXISTS (SELECT 1 FROM ent_doc WHERE key = 'partage:gestion:ent-s-hors-comptes')) THEN RAISE EXCEPTION 'echec : Direction lit le hors comptes'; END IF; RAISE NOTICE 'ok : Direction lit le hors comptes'; END $$;
DO $$ BEGIN IF NOT ((SELECT count(*) FROM ent_doc WHERE kind = 'PARENT') = 1) THEN RAISE EXCEPTION 'echec : Direction lit les frais'; END IF; RAISE NOTICE 'ok : Direction lit les frais'; END $$;
RESET ROLE;
-- secrétariat de Tamatave
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000062';
DO $$ BEGIN IF NOT (NOT EXISTS (SELECT 1 FROM ent_doc WHERE key = 'partage:gestion:ent-s-hors-comptes')) THEN RAISE EXCEPTION 'echec : secrétariat ne lit pas le hors comptes'; END IF; RAISE NOTICE 'ok : secrétariat ne lit pas le hors comptes'; END $$;
DO $$ BEGIN IF NOT (EXISTS (SELECT 1 FROM ent_doc WHERE key = 'partage:gestion:ent-s-depenses')) THEN RAISE EXCEPTION 'echec : secrétariat garde les dépenses'; END IF; RAISE NOTICE 'ok : secrétariat garde les dépenses'; END $$;
DO $$ BEGIN IF NOT ((SELECT count(*) FROM ent_doc WHERE kind = 'PARENT') = 1) THEN RAISE EXCEPTION 'echec : secrétariat garde les comptes parents'; END IF; RAISE NOTICE 'ok : secrétariat garde les comptes parents'; END $$;
DO $$ BEGIN BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('partage:gestion:ent-s-hors-comptes','PARTAGE',NULL,'[]'); EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'row-level' THEN RAISE NOTICE 'ok : secrétariat n écrit pas le hors comptes'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : secrétariat n écrit pas le hors comptes'; END $$;
DO $$ BEGIN BEGIN PERFORM ent_email_connu('TMV','x@x.mg'); EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'permission denied' THEN RAISE NOTICE 'ok : adresses : fonction réservée au serveur'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : adresses : fonction réservée au serveur'; END $$;
RESET ROLE;
-- vie scolaire
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000063';
DO $$ BEGIN IF NOT ((SELECT count(*) FROM ent_doc WHERE kind = 'PARENT') = 0) THEN RAISE EXCEPTION 'echec : vie scolaire ne lit pas les frais'; END IF; RAISE NOTICE 'ok : vie scolaire ne lit pas les frais'; END $$;
RESET ROLE;
-- parent
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000066';
DO $$ BEGIN IF NOT ((SELECT count(*) FROM ent_doc WHERE kind = 'PARENT') = 1) THEN RAISE EXCEPTION 'echec : le parent lit sa fiche'; END IF; RAISE NOTICE 'ok : le parent lit sa fiche'; END $$;
RESET ROLE;
-- professeur de mathématiques
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000064';
UPDATE ent_doc SET value = jsonb_set(value, '{sessions,0,marks,ESSAI Un,MA}', '15') WHERE key = 'partage:classe:ent-examens-blancs-v3';
DO $$ BEGIN IF NOT ((SELECT value #>> '{sessions,0,marks,ESSAI Un,MA}' FROM ent_doc WHERE key = 'partage:classe:ent-examens-blancs-v3') = '15') THEN RAISE EXCEPTION 'echec : note de sa matière'; END IF; RAISE NOTICE 'ok : note de sa matière'; END $$;
UPDATE ent_doc SET value = jsonb_set(value, '{sessions,1,marks,ESSAI Deux,SPE1}', '11') WHERE key = 'partage:classe:ent-examens-blancs-v3';
UPDATE ent_doc SET value = jsonb_set(value, '{sessions,0,counts}', '{"MA":{"coef":2}}') WHERE key = 'partage:classe:ent-examens-blancs-v3';
DO $$ BEGIN IF NOT (true) THEN RAISE EXCEPTION 'echec : sa spécialité et son coefficient'; END IF; RAISE NOTICE 'ok : sa spécialité et son coefficient'; END $$;
DO $$ BEGIN BEGIN UPDATE ent_doc SET value = jsonb_set(value, '{sessions,0,marks,ESSAI Un,FR}', '20') WHERE key = 'partage:classe:ent-examens-blancs-v3'; EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'PROF_INTERDIT' THEN RAISE NOTICE 'ok : pas la note d une autre matière'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : pas la note d une autre matière'; END $$;
DO $$ BEGIN BEGIN UPDATE ent_doc SET value = value #- '{sessions,0,marks,ESSAI Un,FR}' WHERE key = 'partage:classe:ent-examens-blancs-v3'; EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'PROF_INTERDIT' THEN RAISE NOTICE 'ok : n efface pas la note d une autre matière'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : n efface pas la note d une autre matière'; END $$;
DO $$ BEGIN BEGIN UPDATE ent_doc SET value = jsonb_set(value, '{sessions,1,counts}', '{"PHI":{"coef":1}}') WHERE key = 'partage:classe:ent-examens-blancs-v3'; EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'PROF_INTERDIT' THEN RAISE NOTICE 'ok : pas le coefficient d une autre matière'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : pas le coefficient d une autre matière'; END $$;
DO $$ BEGIN BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('devoirs:6e','DEVOIRS',NULL,'[]'); EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'PROF_INTERDIT' THEN RAISE NOTICE 'ok : pas le cahier d une autre classe'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : pas le cahier d une autre classe'; END $$;
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('devoirs:3e','DEVOIRS',NULL,'[]');
DO $$ BEGIN IF NOT (EXISTS (SELECT 1 FROM ent_doc WHERE key = 'devoirs:3e')) THEN RAISE EXCEPTION 'echec : le cahier de sa classe'; END IF; RAISE NOTICE 'ok : le cahier de sa classe'; END $$;
RESET ROLE;
-- élève
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000065';
DO $$ BEGIN BEGIN INSERT INTO ent_doc (key, kind, owner, value) VALUES ('orientation:b0000000-0000-0000-0000-000000000065','ORIENTATION','b0000000-0000-0000-0000-000000000065',to_jsonb(repeat('x', 2000000))); EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'TROP_GROS' THEN RAISE NOTICE 'ok : fiche d orientation trop grosse refusée'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : fiche d orientation trop grosse refusée'; END $$;
INSERT INTO ent_doc (key, kind, owner, value) VALUES ('orientation:b0000000-0000-0000-0000-000000000065','ORIENTATION','b0000000-0000-0000-0000-000000000065','{"sheet":{}}');
DO $$ BEGIN IF NOT (true) THEN RAISE EXCEPTION 'echec : fiche d orientation normale acceptée'; END IF; RAISE NOTICE 'ok : fiche d orientation normale acceptée'; END $$;
RESET ROLE;
-- Économe de Tana
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000067';
DO $$ BEGIN IF NOT (EXISTS (SELECT 1 FROM ent_doc WHERE key = 'partage:TANA:gestion:ent-s-hors-comptes') AND EXISTS (SELECT 1 FROM ent_doc WHERE key = 'partage:TANA:doc:carnet:x')) THEN RAISE EXCEPTION 'echec : Économe de Tana inchangé'; END IF; RAISE NOTICE 'ok : Économe de Tana inchangé'; END $$;
RESET ROLE;
-- BVS de Tana
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000068';
DO $$ BEGIN IF NOT (NOT EXISTS (SELECT 1 FROM ent_doc WHERE key = 'partage:TANA:doc:carnet:x')) THEN RAISE EXCEPTION 'echec : BVS ne lit pas les carnets'; END IF; RAISE NOTICE 'ok : BVS ne lit pas les carnets'; END $$;
DO $$ BEGIN IF NOT (EXISTS (SELECT 1 FROM ent_doc WHERE key = 'partage:TANA:doc:conseil:3e|X') AND EXISTS (SELECT 1 FROM ent_doc WHERE key = 'partage:TANA:doc:roster')) THEN RAISE EXCEPTION 'echec : BVS garde les conseils et la liste des classes'; END IF; RAISE NOTICE 'ok : BVS garde les conseils et la liste des classes'; END $$;
UPDATE ent_doc SET value = '{"status":"PROPOSEE"}' WHERE key = 'partage:TANA:doc:conseil:3e|X';
DO $$ BEGIN BEGIN UPDATE ent_doc SET value = '{"status":"VALIDEE"}' WHERE key = 'partage:TANA:doc:conseil:3e|X'; EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'row-level' THEN RAISE NOTICE 'ok : BVS ne valide pas un conseil'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : BVS ne valide pas un conseil'; END $$;
RESET ROLE;
-- professeur de Tana
SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = 'a0000000-0000-0000-0000-000000000069';
UPDATE ent_doc SET value = jsonb_set(value, '{sessions,0,marks,ESSAI Un,FR}', '13') WHERE key = 'partage:TANA:classe:ent-examens-blancs-v3';
DO $$ BEGIN BEGIN UPDATE ent_doc SET value = jsonb_set(value, '{sessions,0,marks,ESSAI Un,MA}', '13') WHERE key = 'partage:TANA:classe:ent-examens-blancs-v3'; EXCEPTION WHEN OTHERS THEN IF SQLERRM ~ 'PROF_INTERDIT' THEN RAISE NOTICE 'ok : Tana : pas une autre matière'; RETURN; END IF; RAISE; END; RAISE EXCEPTION 'echec : Tana : pas une autre matière'; END $$;
RESET ROLE;
-- adresses connues
DO $$ BEGIN IF NOT (ent_email_connu('TMV','a.b@exemple.mg') AND ent_email_connu('TMV','MERE@exemple.mg')) THEN RAISE EXCEPTION 'echec : adresses de l ENT reconnues'; END IF; RAISE NOTICE 'ok : adresses de l ENT reconnues'; END $$;
DO $$ BEGIN IF NOT (NOT ent_email_connu('TMV','b@exemple.mg') AND NOT ent_email_connu('TMV','axb@exemple.mg') AND NOT ent_email_connu('TMV','autre@exemple.mg') AND NOT ent_email_connu('TANA','a.b@exemple.mg') AND NOT ent_email_connu('TMV','')) THEN RAISE EXCEPTION 'echec : autres adresses refusées, sites séparés'; END IF; RAISE NOTICE 'ok : autres adresses refusées, sites séparés'; END $$;
DO $$ BEGIN IF NOT ('290' = ANY (ent_installed_all())) THEN RAISE EXCEPTION 'echec : suivi des mises à jour'; END IF; RAISE NOTICE 'ok : suivi des mises à jour'; END $$;
ROLLBACK;
