import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
const ok = (m) => console.log('  ✓', m);
const fail = (m) => { console.log('  ✗', m); process.exitCode = 1; };

// --- Bouchons de l'environnement Supabase ---
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;

  -- bouchon minimal du stockage Supabase
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean,
                                file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema storage to authenticated, anon;
  grant all on storage.objects to authenticated;
`);
for (const file of process.argv.slice(2)) {
  await db.exec(readFileSync(file, 'utf8'));
  ok('migration appliquée : ' + file.split('/').pop());
}

const A = '11111111-1111-1111-1111-111111111111'; // voyageuse
const B = '22222222-2222-2222-2222-222222222222'; // expéditeur
const C = '33333333-3333-3333-3333-333333333333'; // tiers
await db.exec(`insert into auth.users values ('${A}','a@x.fr'),('${B}','b@x.fr'),('${C}','c@x.fr')`);
const n = (await db.query('select count(*)::int c from public.profiles')).rows[0].c;
n === 3 ? ok('profils créés par le trigger') : fail('trigger profils');

async function as(uid, sql, params) {
  await db.exec(`reset role; set request.jwt.claim.sub = '${uid}'; set role authenticated;`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
}
async function expectError(label, fn) {
  try { await fn(); fail(label + ' (aurait dû échouer)'); } catch { ok(label); }
}

await as(A, `update profiles set first_name='Amina', last_name='Benali' where id='${A}'`);
await as(B, `update profiles set first_name='Karim', last_name='Saidi' where id='${B}'`);
await expectError('impossible de se déclarer vérifié', () => as(A, `update profiles set verified=true where id='${A}'`));
const seen = await as(A, 'select id from profiles');
seen.rows.length === 1 ? ok('on ne lit que son propre profil') : fail('lecture des profils des autres');

await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, flight_number)
             values ('${A}','Paris','France','Alger','Algérie', current_date + 5, 'avion', 'AH1005')`);
await expectError('impossible de créer un trajet pour quelqu’un d’autre', () =>
  as(B, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
         values ('${A}','Lyon','France','Oran','Algérie', current_date + 3, 'avion')`));
await expectError('impossible de créer un trajet dans le passé', () =>
  as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
         values ('${A}','Lyon','France','Oran','Algérie', current_date - 1, 'avion')`));

const direct = await as(B, 'select * from trips');
direct.rows.length === 0 ? ok('la table trips des autres est invisible') : fail('trips visibles');
const search = await as(B, 'select * from trip_search');
const row = search.rows[0];
row && row.traveler_initials === 'A. B.' && !('flight_number' in row) && !('traveler_id' in row)
  ? ok('recherche : initiales « A. B. », ni n° de vol ni identifiant exposés')
  : fail('recherche : ' + JSON.stringify(row));
const tripId = row.id;

await expectError('C sans profil complet ne peut pas faire de demande', () =>
  as(C, `insert into requests (trip_id, sender_id, description, pages) values ('${tripId}','${C}','Acte',1)`));
await expectError('A ne peut pas faire de demande sur son propre trajet', () =>
  as(A, `insert into requests (trip_id, sender_id, description, pages) values ('${tripId}','${A}','Acte',1)`));
await expectError('impossible de créer une demande déjà acceptée', () =>
  as(B, `insert into requests (trip_id, sender_id, description, pages, status) values ('${tripId}','${B}','Acte',1,'acceptee')`));

await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${tripId}','${B}','Acte de naissance',2)`);
ok('B envoie une demande');

let mine = await as(A, 'select * from my_requests');
mine.rows[0]?.direction === 'recue' && mine.rows[0]?.counterpart_name === 'K. S.'
  ? ok('A voit la demande reçue de « K. S. » (initiales seulement)')
  : fail('vue A avant acceptation : ' + JSON.stringify(mine.rows));
const reqId = mine.rows[0].id;

const third = await as(C, 'select * from my_requests');
third.rows.length === 0 ? ok('un tiers ne voit pas la demande') : fail('fuite vers un tiers');

await expectError('B ne peut pas accepter sa propre demande', () => as(B, `select respond_request('${reqId}', true)`));
await expectError('B ne peut pas modifier le statut directement', async () => {
  const r = await as(B, `update requests set status='acceptee' where id='${reqId}' returning id`);
  if (r.rows.length === 0) throw new Error('bloqué');
});

await as(A, `select respond_request('${reqId}', true)`);
mine = await as(A, 'select * from my_requests');
const sent = await as(B, 'select * from my_requests');
mine.rows[0].status === 'acceptee' && mine.rows[0].counterpart_name === 'Karim S.' && sent.rows[0].counterpart_name === 'Amina B.'
  ? ok('après acceptation : « Karim S. » et « Amina B. » se voient')
  : fail('après acceptation : ' + JSON.stringify([mine.rows, sent.rows]));
await expectError('impossible de ré-accepter une demande déjà traitée', () => as(A, `select respond_request('${reqId}', false)`));

await as(B, `select cancel_request('${reqId}')`);
(await as(B, 'select status from my_requests')).rows[0].status === 'annulee' ? ok('B annule sa demande') : fail('annulation');

await expectError('un visiteur non connecté ne voit rien', async () => {
  await db.exec(`reset role; set request.jwt.claim.sub = ''; set role anon;`);
  try { await db.query('select * from trip_search'); } finally { await db.exec('reset role'); }
});

// ---------------- Messagerie, photo de remise, statuts ----------------
if (process.argv.length > 3) {
  console.log('  — messagerie —');
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Marseille','France','Tunis','Tunisie', current_date + 10, 'ferry')`);
  const trip2 = (await as(B, `select id from trip_search where to_city = 'Tunis'`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${trip2}','${B}','Procuration',1)`);
  const req2 = (await as(A, `select id from my_requests where to_city = 'Tunis'`)).rows[0].id;

  await expectError('pas de message avant acceptation', () =>
    as(B, `insert into messages (request_id, author_id, body) values ('${req2}','${B}','Bonjour')`));

  await as(A, `select respond_request('${req2}', true)`);
  await as(B, `insert into messages (request_id, author_id, body) values ('${req2}','${B}','Bonjour, je peux passer jeudi ?')`);
  await as(A, `insert into messages (request_id, author_id, body) values ('${req2}','${A}','Oui, gare Saint-Charles 18h')`);
  ok('les deux participants échangent des messages');

  const seenByC = await as(C, `select * from messages`);
  seenByC.rows.length === 0 ? ok('un tiers ne lit pas la conversation') : fail('fuite de messages');
  await expectError('un tiers ne peut pas écrire', () =>
    as(C, `insert into messages (request_id, author_id, body) values ('${req2}','${C}','spam')`));
  await expectError('impossible d’usurper l’auteur', () =>
    as(B, `insert into messages (request_id, author_id, body) values ('${req2}','${A}','faux')`));
  await expectError('impossible de forger un message système', () =>
    as(B, `insert into messages (request_id, author_id, body, is_system) values ('${req2}','${B}','Livré','true')`));
  await expectError('photo hors du dossier de la demande refusée', () =>
    as(A, `insert into messages (request_id, author_id, photo_path) values ('${req2}','${A}','autre/x.jpg')`));

  await expectError('remise refusée sans photo du contenu', () => as(A, `select mark_handed_over('${req2}')`));

  await as(A, `insert into storage.objects (bucket_id, name) values ('remises', '${req2}/contenu.jpg')`);
  ok('le voyageur dépose la photo dans le bucket');
  await expectError('un tiers ne peut pas déposer de photo', () =>
    as(C, `insert into storage.objects (bucket_id, name) values ('remises', '${req2}/pirate.jpg')`));
  (await as(B, `select * from storage.objects`)).rows.length === 1 ? ok('l’expéditeur voit la photo') : fail('photo invisible pour B');
  (await as(C, `select * from storage.objects`)).rows.length === 0 ? ok('un tiers ne voit pas la photo') : fail('photo visible par C');

  await as(A, `insert into messages (request_id, author_id, photo_path) values ('${req2}','${A}','${req2}/contenu.jpg')`);
  await expectError('l’expéditeur ne peut pas marquer « remis »', () => as(B, `select mark_handed_over('${req2}')`));
  await as(A, `select mark_handed_over('${req2}')`);
  ok('le voyageur confirme la remise (avec photo)');
  await expectError('plus d’annulation après remise', () => as(B, `select cancel_request('${req2}')`));

  await expectError('le voyageur ne peut pas marquer « livré »', () => as(A, `select mark_delivered('${req2}')`));
  await as(B, `select mark_delivered('${req2}')`);
  const final = (await as(B, `select status from my_requests where id = '${req2}'`)).rows[0].status;
  const sys = (await as(B, `select count(*)::int c from messages where request_id = '${req2}' and is_system`)).rows[0].c;
  final === 'livree' && sys === 2 ? ok('statut « livré » + 2 messages système') : fail(`final=${final} sys=${sys}`);
}

// ---------------- Vérification d'identité + rendez-vous ----------------
if (process.argv.length > 4) {  // identité + rendez-vous (+ durcissement)
  console.log('  — identité —');
  await expectError('impossible d’envoyer une demande déjà validée', () =>
    as(B, `insert into identity_checks (user_id, id_photo_path, selfie_path, status) values ('${B}','${B}/id.jpg','${B}/s.jpg','validee')`));
  await expectError('impossible de déposer des photos dans le dossier d’un autre', () =>
    as(B, `insert into identity_checks (user_id, id_photo_path, selfie_path) values ('${B}','${A}/id.jpg','${A}/s.jpg')`));
  await as(B, `insert into identity_checks (user_id, id_photo_path, selfie_path) values ('${B}','${B}/id.jpg','${B}/s.jpg')`);
  ok('B envoie sa demande de vérification');
  await expectError('une seule demande en attente à la fois', () =>
    as(B, `insert into identity_checks (user_id, id_photo_path, selfie_path) values ('${B}','${B}/id2.jpg','${B}/s2.jpg')`));
  await expectError('B ne peut pas se valider lui-même', async () => {
    const r = await as(B, `update identity_checks set status='validee' where user_id='${B}' returning id`);
    if (r.rows.length === 0) throw new Error('bloqué');
  });
  (await as(A, `select * from identity_checks`)).rows.length === 0 ? ok('A ne voit pas la demande de B') : fail('fuite identité');

  await as(B, `insert into storage.objects (bucket_id, name) values ('identites', '${B}/id.jpg')`);
  ok('B dépose sa pièce dans son dossier');
  await expectError('B ne peut pas déposer dans le dossier de A', () =>
    as(B, `insert into storage.objects (bucket_id, name) values ('identites', '${A}/id.jpg')`));
  (await as(A, `select * from storage.objects where bucket_id='identites'`)).rows.length === 0
    ? ok('A ne voit pas la pièce d’identité de B') : fail('pièce visible par A');

  await db.exec(`update identity_checks set status='validee', reviewed_at=now() where user_id='${B}'`); // admin
  (await as(B, `select verified from profiles`)).rows[0].verified === true
    ? ok('validation par l’admin → profil « vérifié »') : fail('verified non mis à jour');
  await expectError('plus de nouvelle demande une fois vérifié', () =>
    as(B, `insert into identity_checks (user_id, id_photo_path, selfie_path) values ('${B}','${B}/x.jpg','${B}/y.jpg')`));

  console.log('  — rendez-vous —');
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Lyon','France','Oran','Algérie', current_date + 8, 'avion')`);
  const trip3 = (await as(B, `select id from trip_search where to_city = 'Oran' and from_city = 'Lyon'`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${trip3}','${B}','Diplôme',1)`);
  const req3 = (await as(A, `select id from my_requests where from_city = 'Lyon'`)).rows[0].id;

  await expectError('pas de rendez-vous avant acceptation', () =>
    as(B, `select propose_meeting('${req3}', 'Gare Part-Dieu', now() + interval '2 days')`));
  await as(A, `select respond_request('${req3}', true)`);
  await expectError('pas de rendez-vous dans le passé', () =>
    as(B, `select propose_meeting('${req3}', 'Gare Part-Dieu', now() - interval '1 hour')`));
  await expectError('un tiers ne peut pas proposer de rendez-vous', () =>
    as(C, `select propose_meeting('${req3}', 'Chez moi', now() + interval '2 days')`));

  await as(B, `select propose_meeting('${req3}', 'Gare Part-Dieu, hall 1', now() + interval '2 days')`);
  const seenA = (await as(A, `select * from my_requests where id='${req3}'`)).rows[0];
  seenA.meeting_place === 'Gare Part-Dieu, hall 1' && seenA.meeting_proposed_by_me === false && seenA.meeting_confirmed === false
    ? ok('B propose, A voit la proposition') : fail('proposition : ' + JSON.stringify(seenA));
  await expectError('B ne peut pas confirmer sa propre proposition', () => as(B, `select confirm_meeting('${req3}')`));
  await as(A, `select confirm_meeting('${req3}')`);
  const conf = (await as(B, `select meeting_confirmed from my_requests where id='${req3}'`)).rows[0].meeting_confirmed;
  const sysMsgs = (await as(B, `select count(*)::int c from messages where request_id='${req3}' and is_system`)).rows[0].c;
  conf === true && sysMsgs === 2 ? ok('A confirme → rendez-vous confirmé + 2 messages système') : fail(`conf=${conf} sys=${sysMsgs}`);

  await as(A, `select propose_meeting('${req3}', 'Aéroport Saint-Exupéry', now() + interval '3 days')`);
  (await as(B, `select meeting_confirmed from my_requests where id='${req3}'`)).rows[0].meeting_confirmed === false
    ? ok('une nouvelle proposition annule la confirmation précédente') : fail('confirmation non réinitialisée');
}

// ---------------- Heure de départ ----------------
if (process.argv.length > 6) {
  console.log('  — heure de départ —');
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, departure_time)
               values ('${A}','Nice','France','Djerba','Tunisie', current_date + 4, 'avion', '14:30')`);
  const r = (await as(B, `select departure_time, traveler_initials from trip_search where to_city = 'Djerba'`)).rows[0];
  r && String(r.departure_time).startsWith('14:30') && r.traveler_initials === 'A. B.'
    ? ok('heure de départ visible dans la recherche (14:30)') : fail('heure : ' + JSON.stringify(r));
  const g = (await as(B, `select has_table_privilege('anon', 'public.trip_search', 'select') as anon_ok`)).rows[0];
  g.anon_ok === false ? ok('la vue reste fermée aux visiteurs non connectés') : fail('trip_search ouverte à anon');
}

// ---------------- Notifications ----------------
if (process.argv.length > 7) {
  console.log('  — notifications —');
  const kindsA = (await as(A, `select kind from notifications order by created_at`)).rows.map((r) => r.kind);
  const kindsB = (await as(B, `select kind from notifications order by created_at`)).rows.map((r) => r.kind);
  kindsA.includes('demande_recue') && kindsA.includes('demande_annulee') && kindsA.includes('message') && kindsA.includes('document_livre')
    ? ok('le voyageur est notifié : demande reçue, annulée, message, livraison') : fail('A : ' + kindsA.join(','));
  kindsB.includes('demande_acceptee') && kindsB.includes('document_remis') && kindsB.includes('rdv_confirme') && kindsB.includes('identite_validee')
    ? ok('l’expéditeur est notifié : acceptation, remise, rendez-vous, identité') : fail('B : ' + kindsB.join(','));
  const first = (await as(A, `select title from notifications where kind='demande_recue' order by created_at limit 1`)).rows[0];
  first.title.includes('K. S.') ? ok('avant acceptation, la notification ne montre que les initiales (« K. S. »)') : fail('titre : ' + first.title);
  (await as(C, `select * from notifications`)).rows.length === 0 ? ok('un tiers ne voit aucune notification des autres') : fail('fuite notifications');
  await expectError('impossible de créer une notification soi-même', () =>
    as(B, `insert into notifications (user_id, kind, title, body) values ('${A}','x','faux','faux')`));
  await expectError('impossible de modifier le texte d’une notification', () =>
    as(A, `update notifications set title='piraté'`));
  const marked = await as(A, `update notifications set read_at = now() where read_at is null returning id`);
  marked.rows.length > 0 && (await as(A, `select count(*)::int c from notifications where read_at is null`)).rows[0].c === 0
    ? ok('on peut marquer ses notifications comme lues') : fail('lecture');
  const other = await as(B, `update notifications set read_at = now() where user_id = '${A}' returning id`);
  other.rows.length === 0 ? ok('impossible de marquer celles des autres') : fail('read_at d’autrui');

  // Anti-spam e-mail : un seul e-mail par conversation toutes les 30 min
  const reqM = (await as(B, `select id from my_requests where from_city = 'Lyon'`)).rows[0].id;
  await as(B, `insert into messages (request_id, author_id, body) values ('${reqM}','${B}','Message 1')`);
  await as(B, `insert into messages (request_id, author_id, body) values ('${reqM}','${B}','Message 2')`);
  const flags = (await as(A, `select send_email from notifications where kind='message' and request_id='${reqM}' order by created_at`)).rows.map((r) => r.send_email);
  flags.length === 2 && flags[0] === true && flags[1] === false
    ? ok('2 messages rapprochés → 2 notifications, 1 seul e-mail') : fail('flags ' + JSON.stringify(flags));
}

// ---------------- Pièces jointes (vocal, PDF) ----------------
if (process.argv.length > 9) {
  console.log('  — pièces jointes —');
  const reqP = (await as(B, `select id from my_requests where from_city = 'Lyon'`)).rows[0].id;
  await as(B, `insert into storage.objects (bucket_id, name) values ('pieces-jointes', '${reqP}/scan.pdf')`);
  await as(B, `insert into messages (request_id, author_id, attachment_path, attachment_type, attachment_name, attachment_size)
               values ('${reqP}','${B}','${reqP}/scan.pdf','pdf','acte-naissance.pdf', 120000)`);
  ok('B envoie un PDF dans la conversation');
  await as(A, `insert into messages (request_id, author_id, attachment_path, attachment_type, attachment_name, attachment_duration_ms)
               values ('${reqP}','${A}','${reqP}/vocal.m4a','audio','vocal.m4a', 8000)`);
  ok('A envoie un message vocal');
  const notif = (await as(A, `select body from notifications where kind='message' and request_id='${reqP}' order by created_at desc limit 1`)).rows[0];
  const notifB = (await as(B, `select body from notifications where kind='message' and request_id='${reqP}' order by created_at desc limit 1`)).rows[0];
  notif?.body === '📄 acte-naissance.pdf' && notifB?.body === '🎤 Message vocal'
    ? ok('notifications : « 📄 acte-naissance.pdf » et « 🎤 Message vocal »') : fail('notif : ' + JSON.stringify([notif, notifB]));
  (await as(C, `select * from storage.objects where bucket_id='pieces-jointes'`)).rows.length === 0
    ? ok('un tiers ne voit pas les pièces jointes') : fail('pièce jointe visible par C');
  await expectError('un tiers ne peut pas déposer de pièce jointe', () =>
    as(C, `insert into storage.objects (bucket_id, name) values ('pieces-jointes', '${reqP}/x.pdf')`));
  await expectError('pièce jointe hors du dossier de la demande refusée', () =>
    as(B, `insert into messages (request_id, author_id, attachment_path, attachment_type, attachment_name) values ('${reqP}','${B}','autre/x.pdf','pdf','x.pdf')`));
  await expectError('impossible de forger un « fichier supprimé »', () =>
    as(B, `insert into messages (request_id, author_id, attachment_type, attachment_name, attachment_deleted_at) values ('${reqP}','${B}','pdf','x.pdf', now())`));
  await expectError('type de pièce jointe inconnu refusé', () =>
    as(B, `insert into messages (request_id, author_id, attachment_path, attachment_type, attachment_name) values ('${reqP}','${B}','${reqP}/x.exe','exe','x.exe')`));
}

// ---------------- Avis, blocage, signalement, alertes ----------------
if (process.argv.length > 10) {
  console.log('  — avis —');
  // req2 (Marseille → Tunis) a été livrée plus haut : B = expéditeur, A = voyageuse
  const delivered = (await as(B, `select id from my_requests where to_city = 'Tunis'`)).rows[0].id;
  const pending = (await as(B, `select id from my_requests where from_city = 'Lyon'`)).rows[0].id; // acceptée, pas livrée
  await expectError('pas d’avis avant la livraison', () => as(B, `select leave_review('${pending}', 5, 'super')`));
  await expectError('un tiers ne peut pas laisser d’avis', () => as(C, `select leave_review('${delivered}', 1, 'faux')`));
  await expectError('note hors 1–5 refusée', () => as(B, `select leave_review('${delivered}', 6, null)`));
  await as(B, `select leave_review('${delivered}', 5, 'Très sérieuse, merci !')`);
  ok('l’expéditeur note la voyageuse après livraison');
  await expectError('un seul avis par livraison', () => as(B, `select leave_review('${delivered}', 1, 'bis')`));
  await as(A, `select leave_review('${delivered}', 4, null)`);
  ok('la voyageuse note l’expéditeur');
  const card = (await as(C, `select traveler_rating, traveler_reviews, traveler_deliveries from trip_search where traveler_initials = 'A. B.' limit 1`)).rows[0];
  Number(card.traveler_rating) === 5 && card.traveler_reviews === 1 && card.traveler_deliveries === 1
    ? ok('carte voyageur : ⭐ 5 · 1 avis · 1 livraison') : fail('stats ' + JSON.stringify(card));
  const mine = (await as(B, `select my_review_rating, counterpart_rating from my_requests where id = '${delivered}'`)).rows[0];
  mine.my_review_rating === 5 ? ok('« mon avis » visible dans la demande') : fail(JSON.stringify(mine));
  (await as(C, `select * from reviews`)).rows.length === 0 ? ok('un tiers ne lit pas les avis bruts') : fail('avis visibles par C');
  const avisNotif = (await as(A, `select title from notifications where kind = 'avis_recu'`)).rows[0];
  avisNotif?.title === '⭐ Nouvel avis : 5/5' ? ok('notification « ⭐ Nouvel avis : 5/5 »') : fail(JSON.stringify(avisNotif));

  console.log('  — alertes —');
  await as(C, `update profiles set first_name='Chloé', last_name='Durand' where id='${C}'`);
  await as(C, `insert into trip_alerts (to_city) values ('Annaba')`);
  await as(C, `insert into trip_alerts (from_city, to_city) values ('Lyon', 'Sétif')`);
  await expectError('pas deux fois la même alerte', () => as(C, `insert into trip_alerts (to_city) values ('Annaba')`));
  await expectError('impossible de créer une alerte pour quelqu’un d’autre', () =>
    as(C, `insert into trip_alerts (user_id, to_city) values ('${A}', 'Oran')`));
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, departure_time)
               values ('${A}','Paris','France','Annaba','Algérie', current_date + 9, 'avion', '08:15')`);
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Paris','France','Sétif','Algérie', current_date + 9, 'avion')`);
  const alerts = (await as(C, `select title, body from notifications where kind = 'alerte_trajet'`)).rows;
  alerts.length === 1 && alerts[0].title === '🔔 Un voyageur part vers Annaba' && alerts[0].body.includes('A. B.') && alerts[0].body.includes('08h15')
    ? ok('alerte déclenchée (Annaba, avec heure) et pas pour Paris → Sétif (filtre Lyon)') : fail(JSON.stringify(alerts));
  (await as(A, `select * from trip_alerts`)).rows.length === 0 ? ok('les alertes des autres sont invisibles') : fail('alertes visibles');

  console.log('  — signalement et blocage —');
  const reqC = await (async () => {
    const t = (await as(C, `select id from trip_search where to_city = 'Annaba'`)).rows[0].id;
    await as(C, `insert into requests (trip_id, sender_id, description, pages) values ('${t}','${C}','Contrat signé',1)`);
    return (await as(C, `select id from my_requests where to_city = 'Annaba'`)).rows[0].id;
  })();
  await expectError('un tiers ne peut pas signaler via une demande qui ne le concerne pas', () =>
    as(B, `select report_user('${reqC}', 'spam', 'x')`));
  await as(A, `select report_user('${reqC}', 'contenu_suspect', 'Il refuse d’ouvrir l’enveloppe')`);
  const rep = (await as(A, `select reason from reports`)).rows;
  rep.length === 1 && rep[0].reason === 'contenu_suspect' ? ok('signalement enregistré') : fail(JSON.stringify(rep));
  (await as(C, `select * from reports`)).rows.length === 0 ? ok('la personne signalée ne voit pas le signalement') : fail('signalement visible');
  await expectError('motif de signalement inconnu refusé', () => as(A, `select report_user('${reqC}', 'xyz', null)`));

  await as(A, `select block_user('${reqC}')`);
  (await as(C, `select status from my_requests where id = '${reqC}'`)).rows[0].status === 'annulee'
    ? ok('bloquer annule la demande en cours') : fail('statut après blocage');
  (await as(C, `select * from trip_search where traveler_initials = 'A. B.'`)).rows.length === 0
    ? ok('les trajets de la personne qui bloque disparaissent de la recherche') : fail('trajets encore visibles');
  await expectError('plus de nouvelle demande possible', async () => {
    const tid = (await db.query(`select id from trips where to_city = 'Sétif'`)).rows[0].id;
    await as(C, `insert into requests (trip_id, sender_id, description, pages) values ('${tid}','${C}','Autre',1)`);
  });
  (await as(A, `select counterpart_blocked from my_requests where id = '${reqC}'`)).rows[0].counterpart_blocked === true
    ? ok('« bloqué » indiqué dans la demande') : fail('counterpart_blocked');
  await as(A, `select unblock_user('${reqC}')`);
  (await as(C, `select * from trip_search where traveler_initials = 'A. B.'`)).rows.length > 0
    ? ok('débloquer rend les trajets visibles à nouveau') : fail('déblocage');
}
if (process.argv.length > 10) {
  for (const city of ['Oran', 'Alger', 'Tunis', 'Rabat', 'Fès', 'Oujda', 'Agadir', 'Nador']) {
    await as(C, `insert into trip_alerts (to_city) values ('${city}')`);
  }
  await expectError('10 alertes maximum par personne', () => as(C, `insert into trip_alerts (to_city) values ('Sfax')`));
}
if (process.argv.length > 11) {
  console.log('  — notifications push —');
  const tok = 'ExponentPushToken[abcDEF123_-]';
  await as(A, `select register_push_token('${tok}', 'android')`);
  (await as(A, `select user_id from push_tokens`)).rows[0]?.user_id === A ? ok('jeton push enregistré') : fail('jeton A');
  (await as(B, `select * from push_tokens`)).rows.length === 0 ? ok('les jetons des autres sont invisibles') : fail('jetons visibles');
  await expectError('jeton au mauvais format refusé', () => as(A, `select register_push_token('nimporte', 'android')`));
  await expectError('insertion directe interdite', () =>
    as(B, `insert into push_tokens (token, user_id, platform) values ('ExponentPushToken[x]', '${A}', 'ios')`));
  await as(B, `select register_push_token('${tok}', 'android')`);
  (await db.query(`select user_id from push_tokens where token = '${tok}'`)).rows[0].user_id === B
    ? ok('le téléphone passe au nouveau compte connecté') : fail('réattribution');
  await as(A, `delete from push_tokens`);
  (await db.query(`select count(*)::int c from push_tokens`)).rows[0].c === 1 ? ok('A ne peut pas supprimer le jeton de B') : fail('suppression');
  await as(B, `update profiles set email_notifications = false where id = '${B}'`);
  (await db.query(`select email_notifications from profiles where id = '${B}'`)).rows[0].email_notifications === false
    ? ok('on peut couper les e-mails') : fail('préférence e-mail');
  await as(A, `update profiles set email_notifications = true where id = '${B}'`);
  (await db.query(`select email_notifications from profiles where id = '${B}'`)).rows[0].email_notifications === false
    ? ok('impossible de changer la préférence de quelqu’un d’autre') : fail('préférence modifiée par A');
}
