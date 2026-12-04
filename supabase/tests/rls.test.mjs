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

// Active un bloc de tests seulement si la migration correspondante est chargée
const has = (name) => process.argv.slice(2).some((f) => f.includes(name));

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

// Remise : depuis « preuve_remise », le voyageur saisit le code de l'expéditeur
async function handOverSql(id) {
  if (!has('preuve_remise')) return `select mark_handed_over('${id}')`;
  const c = (await db.query(`select handover_code from requests where id = $1`, [id])).rows[0]?.handover_code ?? '000000';
  return `select mark_handed_over('${id}', '${c}')`;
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
// (avec l'anonymat jusqu'au rendez-vous, on garde les initiales après l'acceptation)
const [nameK, nameAm] = has('anonymat_rdv') ? ['K. S.', 'A. B.'] : ['Karim S.', 'Amina B.'];
mine.rows[0].status === 'acceptee' && mine.rows[0].counterpart_name === nameK && sent.rows[0].counterpart_name === nameAm
  ? ok(`après acceptation : « ${nameK} » et « ${nameAm} » se voient`)
  : fail('après acceptation : ' + JSON.stringify([mine.rows, sent.rows]));
await expectError('impossible de ré-accepter une demande déjà traitée', () => as(A, `select respond_request('${reqId}', false)`));

await as(B, `select cancel_request('${reqId}')`);
(await as(B, 'select status from my_requests')).rows[0].status === 'annulee' ? ok('B annule sa demande') : fail('annulation');

await expectError('un visiteur non connecté ne voit rien', async () => {
  await db.exec(`reset role; set request.jwt.claim.sub = ''; set role anon;`);
  try { await db.query('select * from trip_search'); } finally { await db.exec('reset role'); }
});

// ---------------- Messagerie, photo de remise, statuts ----------------
if (has('_messages')) {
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

  await expectError('remise refusée sans photo du contenu', async () => as(A, await handOverSql(req2)));

  await as(A, `insert into storage.objects (bucket_id, name) values ('remises', '${req2}/contenu.jpg')`);
  ok('le voyageur dépose la photo dans le bucket');
  await expectError('un tiers ne peut pas déposer de photo', () =>
    as(C, `insert into storage.objects (bucket_id, name) values ('remises', '${req2}/pirate.jpg')`));
  (await as(B, `select * from storage.objects`)).rows.length === 1 ? ok('l’expéditeur voit la photo') : fail('photo invisible pour B');
  (await as(C, `select * from storage.objects`)).rows.length === 0 ? ok('un tiers ne voit pas la photo') : fail('photo visible par C');

  await as(A, `insert into messages (request_id, author_id, photo_path) values ('${req2}','${A}','${req2}/contenu.jpg')`);
  await expectError('l’expéditeur ne peut pas marquer « remis »', async () => as(B, await handOverSql(req2)));
  await as(A, await handOverSql(req2));
  ok('le voyageur confirme la remise (avec photo)');
  await expectError('plus d’annulation après remise', () => as(B, `select cancel_request('${req2}')`));

  await expectError('le voyageur ne peut pas marquer « livré »', () => as(A, `select mark_delivered('${req2}')`));
  await as(B, `select mark_delivered('${req2}')`);
  const final = (await as(B, `select status from my_requests where id = '${req2}'`)).rows[0].status;
  const sys = (await as(B, `select count(*)::int c from messages where request_id = '${req2}' and is_system`)).rows[0].c;
  final === 'livree' && sys === 2 ? ok('statut « livré » + 2 messages système') : fail(`final=${final} sys=${sys}`);
}

// ---------------- Vérification d'identité + rendez-vous ----------------
if (has('identite_rdv')) {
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
if (has('heure_depart')) {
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
if (has('_notifications')) {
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
if (has('pieces_jointes')) {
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
if (has('confiance_alertes')) {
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
  await as(C, `insert into trip_alerts (to_city, to_country) values ('Annaba', 'Algérie')`);
  await as(C, `insert into trip_alerts (from_city, to_city, to_country) values ('Lyon', 'Sétif', 'Algérie')`);
  await expectError('pas deux fois la même alerte', () => as(C, `insert into trip_alerts (to_city, to_country) values ('Annaba', 'Algérie')`));
  await expectError('impossible de créer une alerte pour quelqu’un d’autre', () =>
    as(C, `insert into trip_alerts (user_id, to_city, to_country) values ('${A}', 'Oran', 'Algérie')`));
  await db.exec(`update trips set created_at = created_at - interval '2 days'`);
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, departure_time)
               values ('${A}','Paris','France','Annaba','Algérie', current_date + 9, 'avion', '08:15')`);
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Paris','France','Sétif','Algérie', current_date + 9, 'avion')`);
  const alerts = (await as(C, `select title, body from notifications where kind = 'alerte_trajet'`)).rows;
  alerts.length === 1 && alerts[0].title === '🔔 Un voyageur part vers Annaba' && alerts[0].body.includes('A. B.') && alerts[0].body.includes('08h15')
    ? ok('alerte déclenchée (Annaba, avec heure) et pas pour Paris → Sétif (filtre Lyon)') : fail(JSON.stringify(alerts));
  (await as(A, `select * from trip_alerts`)).rows.length === 0 ? ok('les alertes des autres sont invisibles') : fail('alertes visibles');
  await as(C, `insert into trip_alerts (to_country) values ('Tunisie')`);
  await db.exec(`update trips set created_at = created_at - interval '2 days'`);
  await db.exec(`update notifications set created_at = created_at - interval '2 days' where kind = 'alerte_trajet'`);
  for (const city of ['Djerba', 'Sousse']) {
    await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
                 values ('${A}','Paris','France','${city}','Tunisie', current_date + 9, 'avion')`);
  }
  const tn = (await as(C, `select send_email from notifications where kind = 'alerte_trajet' and (title like '%Djerba%' or title like '%Sousse%') order by created_at`)).rows;
  tn.length === 2 && tn.filter((n) => n.send_email).length === 1
    ? ok('alerte « tout le pays » : 2 notifications, 1 seul e-mail sur 24 h') : fail('alertes pays ' + JSON.stringify(tn));
  const me = (await as(A, `select deliveries from my_stats()`)).rows[0];
  me.deliveries >= 1 ? ok('mes statistiques (livraisons) visibles dans le profil') : fail('my_stats ' + JSON.stringify(me));
  await expectError('impossible de gonfler ses statistiques', () => as(A, `update profiles set deliveries = 99 where id = '${A}'`));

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

  const before = (await db.query(`select count(*)::int c from notifications where user_id = '${C}'`)).rows[0].c;
  await as(A, `select block_user('${reqC}')`);
  (await db.query(`select count(*)::int c from notifications where user_id = '${C}'`)).rows[0].c === before
    ? ok('la personne bloquée n’est pas prévenue') : fail('notification envoyée au bloqué');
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
if (has('confiance_alertes')) {
  for (const city of ['Rabat', 'Fès', 'Oujda', 'Agadir', 'Nador', 'Tanger', 'Meknès']) {
    await as(C, `insert into trip_alerts (to_city, to_country) values ('${city}', 'Maroc')`);
  }
  await expectError('10 alertes maximum par personne', () => as(C, `insert into trip_alerts (to_city, to_country) values ('Sfax', 'Tunisie')`));
}
if (has('_push')) {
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
if (has('ecritures_sures')) {
  console.log('  — écritures sûres —');
  const tA = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, departure_time, capacity_pages)
                           values ('${A}','Nice','France','Tunis','Tunisie', current_date + 6, 'avion', '10:00', 3) returning id`)).rows[0].id;
  await expectError('rendez-vous « confirmé » impossible à la création', () =>
    as(B, `insert into requests (trip_id, sender_id, description, pages, meeting_place, meeting_confirmed)
           values ('${tA}','${B}','Acte de mariage',1,'Chez moi', true)`));
  await expectError('date de création forgée refusée', () =>
    as(B, `insert into requests (trip_id, sender_id, description, pages, created_at)
           values ('${tA}','${B}','Acte de mariage',1, now() - interval '1 year')`));
  await expectError('plus de pages que la capacité du trajet refusé', () =>
    as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${tA}','${B}','Dossier',5)`));
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${tA}','${B}','Acte de mariage',1)`);
  const rq = (await as(B, `select id from my_requests where to_city = 'Tunis' and from_city = 'Nice'`)).rows[0].id;
  await expectError('une seule demande active par trajet', () =>
    as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${tA}','${B}','Autre acte',1)`));
  await as(B, `select cancel_request('${rq}')`);
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${tA}','${B}','Acte de mariage',1)`);
  ok('on peut redemander après une annulation');
  const rq2 = (await as(B, `select id from my_requests where from_city = 'Nice' and status = 'en_attente'`)).rows[0].id;
  await as(A, `select respond_request('${rq2}', true)`);

  // Messages : colonnes forgées refusées
  await expectError('message antidaté refusé', () =>
    as(B, `insert into messages (request_id, author_id, body, created_at) values ('${rq2}','${B}','Salut', now() - interval '2 days')`));

  // Rendez-vous
  await expectError('rendez-vous après le départ refusé', () =>
    as(B, `select propose_meeting('${rq2}', 'Aéroport de Nice', ((current_date + 6) + time '09:00') at time zone 'Europe/Paris')`));
  const at1 = `((current_date + 5) + time '18:00') at time zone 'Europe/Paris'`;
  await as(B, `select propose_meeting('${rq2}', 'Gare de Nice', ${at1})`);
  const seenAt = (await as(A, `select meeting_at from my_requests where id = '${rq2}'`)).rows[0].meeting_at;
  await as(B, `select propose_meeting('${rq2}', 'Gare de Nice', ((current_date + 5) + time '19:00') at time zone 'Europe/Paris')`);
  await expectError('confirmer une proposition qui a changé entre-temps est refusé', () =>
    as(A, `select confirm_meeting('${rq2}', $1::timestamptz, 'Gare de Nice')`, [seenAt]));
  const seenAt2 = (await as(A, `select meeting_at from my_requests where id = '${rq2}'`)).rows[0].meeting_at;
  await as(A, `select confirm_meeting('${rq2}', $1::timestamptz, 'Gare de Nice')`, [seenAt2]);
  ok('confirmation de la proposition affichée');
  for (let i = 0; i < 3; i++) await as(B, `select propose_meeting('${rq2}', 'Gare de Nice', ${at1})`);
  await expectError('plus de 5 propositions par heure refusées', () =>
    as(B, `select propose_meeting('${rq2}', 'Gare de Nice', ${at1})`));

  // Remise : il faut une vraie photo dans le stockage
  await as(A, `insert into messages (request_id, author_id, photo_path) values ('${rq2}','${A}','${rq2}/fausse.jpg')`);
  await expectError('remise refusée si la photo n’existe pas dans le stockage', async () => as(A, await handOverSql(rq2)));
  await as(A, `insert into storage.objects (bucket_id, name) values ('remises', '${rq2}/vraie.jpg')`);
  await as(A, `insert into messages (request_id, author_id, photo_path) values ('${rq2}','${A}','${rq2}/vraie.jpg')`);
  await as(A, await handOverSql(rq2));
  ok('remise acceptée avec une vraie photo');

  // Trajets
  await expectError('impossible de supprimer un trajet', () => as(A, `delete from trips where id = '${tA}'`));
  await expectError('impossible de changer la date d’un trajet', () =>
    as(A, `update trips set travel_date = current_date + 9 where id = '${tA}'`));
  await expectError('annulation refusée avec un document en main', () =>
    as(A, `update trips set status = 'annule' where id = '${tA}'`));

  // (les trajets créés plus haut datent « d'hier » pour ne pas atteindre la limite de 5 par jour)
  await db.exec(`update trips set created_at = created_at - interval '2 days'`);
  const tA2 = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
                            values ('${A}','Nice','France','Sfax','Tunisie', current_date + 8, 'ferry') returning id`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${tA2}','${B}','Diplôme',1)`);
  await as(A, `update trips set status = 'annule' where id = '${tA2}'`);
  const st = (await as(B, `select status from my_requests where to_city = 'Sfax'`)).rows[0].status;
  const nt = (await as(B, `select kind from notifications where kind = 'trajet_annule'`)).rows.length;
  st === 'annulee' && nt === 1 ? ok('trajet annulé : demande annulée et expéditeur prévenu') : fail(`annulation trajet ${st} ${nt}`);
  await expectError('un trajet annulé ne peut pas être rouvert', () => as(A, `update trips set status = 'ouvert' where id = '${tA2}'`));

  // Badge vérifié
  await db.exec(`update profiles set verified = true where id = '${A}'`);
  await as(A, `update profiles set last_name = 'Autre' where id = '${A}'`);
  (await db.query(`select verified from profiles where id = '${A}'`)).rows[0].verified === false
    ? ok('changer de nom retire le badge vérifié') : fail('badge conservé');
  await expectError('nom de plus de 50 caractères refusé', () =>
    as(A, `update profiles set first_name = repeat('a', 51) where id = '${A}'`));
}
if (has('anti_abus_purge')) {
  console.log('  — anti-abus et purge —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'`);
  for (let i = 0; i < 5; i++) {
    await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
                 values ('${A}','Paris','France','Oujda','Maroc', current_date + ${10 + i}, 'avion')`);
  }
  await expectError('6e trajet de la journée refusé', () =>
    as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
           values ('${A}','Paris','France','Oujda','Maroc', current_date + 20, 'avion')`));

  const trips = (await as(A, `select id from trips where to_city = 'Oujda' order by travel_date`)).rows.map((r) => r.id);
  await db.exec(`update requests set created_at = created_at - interval '2 days'`);
  for (const t of trips) await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${t}','${B}','Acte',1)`);
  const more = [];
  await db.exec(`update trips set created_at = created_at - interval '2 days'`);
  for (let i = 0; i < 6; i++) {
    more.push((await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
                            values ('${A}','Lille','France','Nador','Maroc', current_date + ${30 + i}, 'avion') returning id`)).rows[0]?.id);
    if (i === 4) await db.exec(`update trips set created_at = created_at - interval '2 days'`);
  }
  for (let i = 0; i < 5; i++) await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${more[i]}','${B}','Acte',1)`);
  await expectError('11e demande de la journée refusée', () =>
    as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${more[5]}','${B}','Acte',1)`));

  // Conversation : 30 messages par minute, et un seul e-mail toutes les 30 min même si les messages sont lus
  const rq = (await as(B, `select id from my_requests where to_city = 'Oujda' order by created_at limit 1`)).rows[0].id;
  await as(A, `select respond_request('${rq}', true)`);
  await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','Bonjour')`);
  await as(A, `update notifications set read_at = now() where request_id = '${rq}'`);
  await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','Vous êtes là ?')`);
  const mails = (await db.query(`select count(*)::int c from notifications where request_id = '${rq}' and kind = 'message' and send_email`)).rows[0].c;
  mails === 1 ? ok('un seul e-mail pour une conversation en direct (même lue)') : fail(`e-mails de chat : ${mails}`);
  await db.exec(`update messages set created_at = created_at - interval '2 minutes'`);
  for (let i = 0; i < 30; i++) await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','m${i}')`);
  await expectError('31e message de la minute refusé', () =>
    as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','encore')`));
  await db.exec(`update messages set created_at = created_at - interval '2 minutes'`);

  // Rendez-vous : un seul e-mail toutes les 30 min
  const at = `((current_date + 9) + time '18:00') at time zone 'Europe/Paris'`;
  await as(B, `select propose_meeting('${rq}', 'Gare du Nord', ${at})`);
  await as(B, `select propose_meeting('${rq}', 'Gare de Lyon', ${at})`);
  const rdvMails = (await db.query(`select count(*)::int c from notifications where request_id = '${rq}' and kind = 'rdv_propose' and send_email`)).rows[0].c;
  rdvMails === 1 ? ok('un seul e-mail pour plusieurs propositions de rendez-vous') : fail(`e-mails rdv : ${rdvMails}`);

  // Après annulation : plus aucun message ni fichier
  await as(B, `select cancel_request('${rq}')`);
  await expectError('message refusé après l’annulation', () =>
    as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','Allô ?')`));
  await expectError('dépôt de photo refusé après l’annulation', () =>
    as(A, `insert into storage.objects (bucket_id, name) values ('remises', '${rq}/tard.jpg')`));
  (await as(B, `select count(*)::int c from messages where request_id = '${rq}'`)).rows[0].c > 0
    ? ok('l’historique reste lisible après l’annulation') : fail('historique perdu');
}
if (has('anonymat_rdv')) {
  console.log('  — anonymat jusqu’au rendez-vous —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'; update requests set created_at = created_at - interval '2 days'`);
  const t = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
                          values ('${A}','Lyon','France','Alger','Algérie', current_date + 12, 'avion') returning id`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${t}','${B}','Procuration',1)`);
  const rq = (await as(B, `select id from my_requests where trip_id = '${t}'`)).rows[0].id;
  await as(A, `select respond_request('${rq}', true)`);
  const nameB = (await as(B, `select counterpart_name from my_requests where id = '${rq}'`)).rows[0].counterpart_name;
  const nameA = (await as(A, `select counterpart_name from my_requests where id = '${rq}'`)).rows[0].counterpart_name;
  /^[A-Z]\. [A-Z]\.$/.test(nameB) && /^[A-Z]\. [A-Z]\.$/.test(nameA)
    ? ok('après acceptation : initiales seulement des deux côtés') : fail(`noms visibles : ${nameA} / ${nameB}`);
  const acc = (await as(B, `select title from notifications where request_id = '${rq}' and kind = 'demande_acceptee'`)).rows[0].title;
  /^✅ [A-Z]\. [A-Z]\. accepte/.test(acc) ? ok('notification d’acceptation avec initiales') : fail(`notif : ${acc}`);
  await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','Bonjour')`);
  const msg = (await as(A, `select title from notifications where request_id = '${rq}' and kind = 'message'`)).rows[0].title;
  /^💬 [A-Z]\. [A-Z]\.$/.test(msg) ? ok('notification de message avec initiales avant le rendez-vous') : fail(`notif : ${msg}`);
  await as(B, `select propose_meeting('${rq}', 'Gare Part-Dieu', ((current_date + 10) + time '18:00') at time zone 'Europe/Paris')`);
  const at = (await as(A, `select meeting_at from my_requests where id = '${rq}'`)).rows[0].meeting_at;
  await as(A, `select confirm_meeting('${rq}', $1::timestamptz, 'Gare Part-Dieu')`, [at]);
  const after = (await as(B, `select counterpart_name from my_requests where id = '${rq}'`)).rows[0].counterpart_name;
  !/^[A-Z]\. [A-Z]\.$/.test(after) ? ok('rendez-vous confirmé : le prénom apparaît pour se retrouver') : fail(`toujours initiales : ${after}`);
}
if (has('moderation')) {
  console.log('  — modération —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'; update requests set created_at = created_at - interval '2 days'; update messages set created_at = created_at - interval '5 minutes'`);
  const t = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, notes)
                          values ('${A}','Nice','France','Sousse','Tunisie', current_date + 15, 'avion', 'Départ tôt, pas de BÂTARD svp') returning id, notes`)).rows[0];
  t.notes === 'Départ tôt, pas de ••• svp' ? ok('note de trajet adoucie (accents et majuscules compris)') : fail(`note : ${t.notes}`);
  await expectError('demande d’argent refusée', () =>
    as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${t.id}','${B}','Des espèces pour ma mère',1)`));
  await expectError('demande de médicaments refusée', () =>
    as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${t.id}','${B}','Médicaments + ordonnance',1)`));
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${t.id}','${B}','Acte de naissance et procuration',2)`);
  ok('demande de papiers acceptée (Oran, Orly… ne sont pas confondus avec des objets)');
  const rq = (await as(B, `select id from my_requests where trip_id = '${t.id}'`)).rows[0].id;
  await as(A, `select respond_request('${rq}', true)`);
  const m1 = (await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','Espèce de zebi, 9a7ba ! On se voit à Orly ?') returning body`)).rows[0].body;
  m1 === 'Espèce de •••, ••• ! On se voit à Orly ?' ? ok('message adouci (arabizi)') : fail(`message : ${m1}`);
  const m2 = (await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','يا كلب شرموطة مرحبا') returning body`)).rows[0].body;
  !m2.includes('كلب') && !m2.includes('شرموطة') && m2.includes('مرحبا') ? ok('message adouci (arabe), le reste intact') : fail(`message : ${m2}`);
  const m3 = (await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','Conseil : contactez Zoubida ou Nicole à Constantine') returning body`)).rows[0].body;
  m3 === 'Conseil : contactez Zoubida ou Nicole à Constantine' ? ok('pas de faux positif (Conseil, Constantine, Zoubida, Nicole)') : fail(`faux positif : ${m3}`);
  await expectError('prénom grossier refusé', () => as(A, `update profiles set first_name = 'Connard' where id = '${A}'`));
  await as(A, `update profiles set first_name = 'Nicolas' where id = '${A}'`);
  ok('prénom normal accepté');
}
if (has('deux_sens')) {
  console.log('  — les deux sens (Maghreb → France) —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'; delete from trip_alerts; update notifications set created_at = created_at - interval '2 days'`);
  await as(C, `insert into trip_alerts (from_country, to_country) values ('Tunisie', 'France')`);
  ok('alerte « depuis la Tunisie vers la France » acceptée');
  await as(C, `insert into trip_alerts (to_city, to_country) values ('Lyon', 'France')`);
  await expectError('alerte France → France refusée', () => as(C, `insert into trip_alerts (from_country, to_country) values ('France', 'France')`));
  if (!has('europe_afrique')) await expectError('alerte Maroc → Tunisie refusée', () => as(C, `insert into trip_alerts (from_country, to_country) values ('Maroc', 'Tunisie')`));
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Tunis','Tunisie','Lyon','France', current_date + 6, 'avion')`);
  const n = (await as(C, `select count(*)::int as n from notifications where kind = 'alerte_trajet' and title like '%Lyon%'`)).rows[0].n;
  n === 1 ? ok('trajet Tunis → Lyon : une seule notification malgré deux alertes') : fail(`notifications Tunis → Lyon : ${n}`);
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Casablanca','Maroc','Paris','France', current_date + 7, 'avion')`);
  const m = (await as(C, `select count(*)::int as n from notifications where kind = 'alerte_trajet' and title like '%Paris%'`)).rows[0].n;
  m === 0 ? ok('trajet Casablanca → Paris : pas d’alerte (on attendait la Tunisie)') : fail(`notifications Casa → Paris : ${m}`);
  const s = (await as(B, `select count(*)::int as n from trip_search where from_country = 'Tunisie' and to_country = 'France'`)).rows[0].n;
  s === 1 ? ok('recherche Tunisie → France') : fail(`recherche retour : ${s}`);
}
if (has('europe_afrique')) {
  console.log('  — Europe et Afrique —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'; delete from trip_alerts; update notifications set created_at = created_at - interval '2 days'`);
  await as(C, `insert into trip_alerts (from_country, to_city, to_country) values ('Belgique', 'Dakar', 'Sénégal')`);
  ok('alerte Belgique → Dakar acceptée');
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Bruxelles','Belgique','Dakar','Sénégal', current_date + 6, 'avion')`);
  const n = (await as(C, `select count(*)::int as n from notifications where kind = 'alerte_trajet' and title like '%Dakar%'`)).rows[0].n;
  n === 1 ? ok('trajet Bruxelles → Dakar : alerte reçue') : fail(`notifications Dakar : ${n}`);
  await expectError('pays trop long refusé', () => as(C, `insert into trip_alerts (to_country) values (repeat('x', 80))`));
}
if (has('demande_complete')) {
  console.log('  — demande complète —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'; update requests set created_at = created_at - interval '2 days'`);
  const t = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, capacity_pages)
                          values ('${A}','Marseille','France','Alger','Algérie', current_date + 8, 'ferry', 10) returning id`)).rows[0].id;
  const before = (await as(B, `select my_request_status from trip_search where id = '${t}'`)).rows[0].my_request_status;
  before === null ? ok('recherche : aucune demande en cours') : fail(`statut avant : ${before}`);
  await expectError('date limite passée refusée', () =>
    as(B, `insert into requests (trip_id, sender_id, description, pages, deliver_by) values ('${t}','${B}','Acte de naissance',1, current_date - 1)`));
  await as(B, `insert into requests (trip_id, sender_id, description, pages, recipient_name, final_city, deliver_by, message)
               values ('${t}','${B}','Acte de naissance',2,'Samia (ma sœur)','Oran', current_date + 20, 'Merci, elle viendra à Alger, espèce de connard')`);
  const st = (await as(B, `select my_request_status from trip_search where id = '${t}'`)).rows[0].my_request_status;
  st === 'en_attente' ? ok('recherche : « Demande envoyée » sur le trajet') : fail(`statut : ${st}`);
  const r = (await as(A, `select recipient_name, final_city, deliver_by, message from my_requests where trip_id = '${t}'`)).rows[0];
  r.recipient_name === 'Samia (ma sœur)' && r.final_city === 'Oran' && r.deliver_by && r.message.includes('•••')
    ? ok('le voyageur voit destinataire, ville finale, date limite et message (adouci)') : fail(JSON.stringify(r));
  const t2 = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
                           values ('${A}','Marseille','France','Oran','Algérie', current_date + 9, 'ferry') returning id`)).rows[0].id;
  try {
    await as(B, `insert into requests (trip_id, sender_id, description, pages, message) values ('${t2}','${B}','Diplôme',1,'je glisse 200 euros en espèces')`);
    fail('argent dans le message accepté');
  } catch (e) {
    /documents papier/.test(e.message) ? ok('argent dans le message refusé par la modération') : fail(`autre erreur : ${e.message}`);
  }
  const other = (await as(C, `select my_request_status from trip_search where id = '${t}'`)).rows[0]?.my_request_status ?? null;
  other === null ? ok('le statut d’un autre n’est pas visible') : fail(`fuite statut : ${other}`);
}
if (has('confiance_donnees')) {
  console.log('  — confiance et données —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'; update requests set created_at = created_at - interval '2 days'; update messages set created_at = created_at - interval '5 minutes'`);
  const t = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, capacity_pages)
                          values ('${A}','Nice','France','Tunis','Tunisie', current_date + 12, 'avion', 10) returning id`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages, recipient_name) values ('${t}','${B}','Procuration',1,'Mounir')`);
  const rq = (await as(B, `select id from my_requests where trip_id = '${t}'`)).rows[0].id;
  const card = (await as(A, `select * from member_card('${rq}')`)).rows[0];
  /^[A-Z]\. [A-Z]\.$/.test(card.name) && Array.isArray(card.recent_reviews) && card.member_since
    ? ok('fiche membre : initiales, ancienneté, avis') : fail(JSON.stringify(card));
  await expectError('fiche membre refusée à un tiers', () => as(C, `select * from member_card('${rq}')`));
  await as(A, `select respond_request('${rq}', true)`);
  const m1 = (await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','Appelez-moi au 06 12 34 56 78 ou +213 555 12 34 56, ou mounir.b@gmail.com') returning body`)).rows[0].body;
  !/\d{2} \d{2}/.test(m1) && m1.includes('[numéro masqué]') && m1.includes('[e-mail masqué]')
    ? ok('numéros et e-mails masqués avant le rendez-vous') : fail(`message : ${m1}`);
  const m2 = (await as(B, `insert into messages (request_id, author_id, body) values ('${rq}','${B}','RDV à 18h30 le 12/12, 2 pages') returning body`)).rows[0].body;
  m2 === 'RDV à 18h30 le 12/12, 2 pages' ? ok('heures, dates et nombres courts intacts') : fail(`faux positif : ${m2}`);
  await expectError('suppression du compte refusée avec un document en cours', () => as(B, `select delete_my_account()`));
  await as(B, `select cancel_request('${rq}')`).catch(async () => { await db.exec(`update requests set status = 'annulee' where id = '${rq}'`); });
  await db.exec(`insert into auth.users values ('44444444-4444-4444-4444-444444444444','d@x.fr')`);
  const D = '44444444-4444-4444-4444-444444444444';
  await db.exec(`update profiles set first_name = 'Dalila', last_name = 'Kaci' where id = '${D}'`);
  await as(D, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${D}','Lyon','France','Oran','Algérie', current_date + 5, 'avion')`);
  await as(D, `select delete_my_account()`);
  const gone = (await db.query(`select (select count(*)::int from auth.users where id = '${D}') u, (select count(*)::int from profiles where id = '${D}') p, (select count(*)::int from trips where traveler_id = '${D}') t`)).rows[0];
  gone.u === 0 && gone.p === 0 && gone.t === 0 ? ok('compte supprimé avec ses données') : fail(JSON.stringify(gone));
}
if (has('finitions')) {
  console.log('  — finitions —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'`);
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Bordeaux','France','Agadir','Maroc', current_date + 30, 'avion')`);
  await expectError('même trajet publié deux fois refusé', () => as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Bordeaux','France','Agadir','Maroc', current_date + 30, 'avion')`));
  await as(A, `update trips set status = 'annule' where from_city = 'Bordeaux' and to_city = 'Agadir'`);
  await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Bordeaux','France','Agadir','Maroc', current_date + 30, 'avion')`);
  ok('republier après annulation possible');
}
if (has('moderation_contacts')) {
  console.log('  — modération des coordonnées —');
  await db.exec(`update trips set created_at = created_at - interval '2 days'; update requests set created_at = created_at - interval '2 days'; update messages set created_at = created_at - interval '5 minutes'`);
  await expectError('prix dans le mot du trajet refusé', () => as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, notes)
               values ('${A}','Nantes','France','Fès','Maroc', current_date + 20, 'avion', '20€ la page')`));
  const tn = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, notes)
               values ('${A}','Nantes','France','Fès','Maroc', current_date + 20, 'avion', 'Appelez-moi au 06 12 34 56 78 ou insta @yacine_dz') returning id, notes`)).rows[0];
  !/06 12/.test(tn.notes) && tn.notes.includes('[pseudo masqué]') ? ok('coordonnées masquées dans le mot du trajet') : fail(`notes : ${tn.notes}`);
  await as(B, `insert into requests (trip_id, sender_id, description, pages, recipient_name, message)
               values ('${tn.id}','${B}','Diplôme',1,'Samir','Écrivez-moi : samir at gmail dot com')`);
  const rq = (await as(B, `select id, message from my_requests where trip_id = '${tn.id}'`)).rows[0];
  rq.message.includes('[e-mail masqué]') ? ok('e-mail « at … dot com » masqué dans le mot au voyageur') : fail(`message : ${rq.message}`);
  await as(A, `select respond_request('${rq.id}', true)`);
  try {
    await as(B, `select propose_meeting('${rq.id}', 'chez moi, 12 rue de la Paix, 06 12 34 56 78', ((current_date + 15) + time '18:00') at time zone 'Europe/Paris')`);
    fail('domicile accepté comme lieu de rendez-vous');
  } catch (e) { /lieu public/.test(e.message) ? ok('domicile refusé comme lieu de rendez-vous') : fail(`autre erreur : ${e.message}`); }
  await as(B, `select propose_meeting('${rq.id}', 'Gare de Nantes, 27 boulevard de Stalingrad, tél 06 12 34 56 78', ((current_date + 15) + time '18:00') at time zone 'Europe/Paris')`);
  const mp = (await as(B, `select meeting_place from my_requests where id = '${rq.id}'`)).rows[0].meeting_place;
  mp.startsWith('Gare de Nantes, 27 boulevard') && mp.includes('[numéro masqué]') ? ok('gare avec adresse acceptée, numéro masqué') : fail(`lieu : ${mp}`);
  const m = (await as(B, `insert into messages (request_id, author_id, body) values ('${rq.id}','${B}','mon insta @samir_92, mail samir(at)gmail.com') returning body`)).rows[0].body;
  m.includes('[pseudo masqué]') && m.includes('[e-mail masqué]') ? ok('contournements masqués dans le chat') : fail(`chat : ${m}`);
  await expectError('trajet déjà parti refusé', () => as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, departure_time)
               values ('${A}','Nantes','France','Oujda','Maroc', (now() at time zone 'Europe/Paris')::date, 'avion', '00:00')`).then(async (r) => {
    // à minuit et quelques, 00:00 n'est pas encore « passé de plus d'1 h » : on force l'échec du test seulement si l'heure de Paris dépasse 1 h
    const h = (await db.query(`select extract(hour from now() at time zone 'Europe/Paris')::int h`)).rows[0].h;
    if (h >= 1) return r; throw new Error('trop tôt pour tester');
  }));
}
if (has('securite')) {
  console.log('  — sécurité (audit du 04/12) —');
  await db.exec(`update trips set created_at = created_at - interval '3 days'`);
  await expectError('trajet antidaté refusé (colonne created_at interdite)', () => as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, created_at)
               values ('${A}','Lille','France','Tanger','Maroc', current_date + 30, 'avion', now() - interval '3 days')`));
  await expectError('statut de trajet forgé refusé', () => as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode, status)
               values ('${A}','Lille','France','Tanger','Maroc', current_date + 31, 'avion', 'complet')`));
  await expectError('vérification d’identité forgée refusée', () => as(C, `insert into identity_checks (user_id, id_photo_path, selfie_path, status)
               values ('${C}','${C}/a.jpg','${C}/b.jpg','validee')`));

  const mask = async (t) => (await db.query(`select private.mask_contacts($1) m`, [t])).rows[0].m;
  for (const t of ['06/12/34/56/78', '06,12,34,56,78', '０６ １２ ３４ ５６ ７８', '٠٦١٢٣٤٥٦٧٨', 'zéro six douze trente-quatre cinquante-six soixante-dix-huit']) {
    (await mask(t)).includes('[numéro masqué]') ? ok(`numéro masqué : ${t}`) : fail(`non masqué : ${t} → ${await mask(t)}`);
  }
  for (const t of ['snap: karim_s', 'insta karim.s75', 'telegram -> karim75']) {
    (await mask(t)).includes('[pseudo masqué]') ? ok(`pseudo masqué : ${t}`) : fail(`non masqué : ${t} → ${await mask(t)}`);
  }
  for (const t of ['Vérifiez votre compte : https://evil.example/login', 'allez sur papeles-verif.com/login']) {
    (await mask(t)).includes('[lien masqué]') ? ok(`lien masqué : ${t}`) : fail(`non masqué : ${t} → ${await mask(t)}`);
  }
  for (const t of ['RDV à 18h30 le 12/12/2026, 2 pages', 'Vol AF1234 le 12/05 à 14h', 'je vous écris sur whatsapp demain', 'Un acte, deux copies et trois photos']) {
    (await mask(t)) === t ? ok(`intact : ${t}`) : fail(`faux positif : ${t} → ${await mask(t)}`);
  }

  // Lieu de rendez-vous : le message du chat reprend le lieu filtré
  const t2 = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Rennes','France','Tlemcen','Algérie', current_date + 25, 'avion') returning id`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages, recipient_name) values ('${t2}','${B}','Procuration',1,'Nora')`);
  const r2 = (await as(B, `select id from my_requests where trip_id = '${t2}'`)).rows[0].id;
  await as(A, `select respond_request('${r2}', true)`);
  await as(B, `select propose_meeting('${r2}', 'Gare de Rennes, appelez le 06 12 34 56 78', ((current_date + 20) + time '18:00') at time zone 'Europe/Paris')`);
  const sys = (await as(A, `select body from messages where request_id = '${r2}' and is_system order by created_at desc limit 1`)).rows[0].body;
  !/06 12/.test(sys) && sys.includes('[numéro masqué]') ? ok('numéro du lieu masqué aussi dans le chat') : fail(`chat : ${sys}`);
  const nb = (await as(A, `select body from notifications where request_id = '${r2}' and kind = 'rdv_propose' order by created_at desc limit 1`)).rows[0]?.body ?? '';
  !/06 12/.test(nb) ? ok('numéro du lieu masqué dans la notification') : fail(`notification : ${nb}`);

  await db.query(`select private.notify('${A}', 'message', null, 'Test', 'Cliquez https://evil.example/x vite')`);
  const nl = (await db.query(`select body from notifications where user_id = '${A}' and title = 'Test'`)).rows[0].body;
  nl.includes('[lien masqué]') ? ok('liens masqués dans les notifications') : fail(`notification : ${nl}`);

  const secret = (await db.query(`select value from private.config where key = 'edge_secret'`)).rows[0].value;
  const okS = (await db.query(`select public.edge_secret_ok($1) a, public.edge_secret_ok('faux') b, public.edge_secret_ok(null) c`, [secret])).rows[0];
  okS.a === true && okS.b === false && okS.c === false ? ok('secret interne vérifié') : fail(JSON.stringify(okS));
  await expectError('un membre ne peut pas tester le secret', () => as(A, `select public.edge_secret_ok('x')`));

  // Signalements conservés après suppression du compte signalé
  const E = '55555555-5555-5555-5555-555555555555';
  await db.exec(`insert into auth.users values ('${E}','Eve@X.fr')`);
  await db.exec(`insert into reports (reporter_id, reported_id, reason) values ('${A}','${E}','faux_profil')`);
  await as(E, `select delete_my_account()`);
  const kept = (await db.query(`select reported_id, reported_email_hash from reports where reason = 'faux_profil' and reporter_id = '${A}'`)).rows;
  const del = (await db.query(`select reports from private.deleted_accounts`)).rows;
  kept.length === 1 && kept[0].reported_id === null && kept[0].reported_email_hash?.length === 64 && del[0]?.reports === 1
    ? ok('signalement conservé (anonymisé) après suppression du compte') : fail(JSON.stringify({ kept, del }));
}
if (has('preuve_remise')) {
  console.log('  — preuve de remise et suivi du destinataire —');
  await db.exec(`update trips set created_at = created_at - interval '3 days'; update requests set created_at = created_at - interval '3 days'`);
  const t3 = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Bordeaux','France','Agadir','Maroc', current_date + 12, 'avion') returning id`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages, recipient_name, final_city) values ('${t3}','${B}','Acte de mariage',1,'Malika','Agadir')`);
  const r3 = (await as(B, `select id from my_requests where trip_id = '${t3}'`)).rows[0].id;
  await expectError('le voyageur ne lit pas les codes dans la table', () => as(A, `select handover_code from requests where id = '${r3}'`));
  (await as(A, `select * from my_request_codes('${r3}')`)).rows.length === 0 ? ok('codes invisibles pour le voyageur') : fail('codes visibles par le voyageur');
  (await as(B, `select * from my_request_codes('${r3}')`)).rows.length === 0 ? ok('pas de code avant acceptation') : fail('code avant acceptation');
  await as(A, `select respond_request('${r3}', true)`);
  const codes = (await as(B, `select * from my_request_codes('${r3}')`)).rows[0];
  /^\d{6}$/.test(codes?.handover_code) && /^\d{6}$/.test(codes?.delivery_code) ? ok('l’expéditeur voit ses codes') : fail(JSON.stringify(codes));

  await as(A, `insert into storage.objects (bucket_id, name) values ('remises', '${r3}/contenu.jpg')`);
  await as(A, `insert into messages (request_id, author_id, photo_path) values ('${r3}','${A}','${r3}/contenu.jpg')`);
  const wrong = codes.handover_code === '000000' ? '111111' : '000000';
  const w1 = (await as(A, `select mark_handed_over('${r3}', '${wrong}') m`)).rows[0].m;
  /Code incorrect \(4 essais/.test(w1 ?? '') ? ok('mauvais code de remise refusé, essais restants indiqués') : fail(`réponse : ${w1}`);
  await expectError('l’expéditeur ne peut pas valider la remise', () => as(B, `select mark_handed_over('${r3}', '${codes.handover_code}')`));
  await as(A, `select mark_handed_over('${r3}', '${codes.handover_code.slice(0, 3)} ${codes.handover_code.slice(3)}')`);
  (await as(B, `select status from my_requests where id = '${r3}'`)).rows[0].status === 'remise' ? ok('remise validée avec le code (espaces tolérés)') : fail('remise non validée');

  // Page de suivi : accessible sans compte avec le lien, rien sans
  const anon = async (sql, params) => { await db.exec('set role anon'); try { return await db.query(sql, params); } finally { await db.exec('reset role'); } };
  const tr = (await anon(`select public.track_request($1) j`, [codes.track_token])).rows[0].j;
  tr?.status === 'remise' && tr.recipient_name === 'Malika' && tr.delivery_code === codes.delivery_code && !('handover_code' in tr)
    ? ok('page de suivi lisible sans compte, sans code de remise') : fail(JSON.stringify(tr));
  (await anon(`select public.track_request(gen_random_uuid()) j`)).rows[0].j === null ? ok('lien inconnu : rien') : fail('lien inconnu renvoie des données');
  (await anon(`select id from requests`).then((r) => r.rows.length, () => 0)) === 0 ? ok('un inconnu ne lit pas la table des demandes') : fail('table lisible sans compte');

  // Livraison par le code du destinataire
  const w2 = (await as(A, `select deliver_with_code('${r3}', '${codes.delivery_code === '123456' ? '654321' : '123456'}') m`)).rows[0].m;
  /Code incorrect/.test(w2 ?? '') ? ok('mauvais code de livraison refusé') : fail(`réponse : ${w2}`);
  await as(A, `select deliver_with_code('${r3}', '${codes.delivery_code}')`);
  const d3 = (await as(B, `select status, delivered_by from my_requests m join requests r using (id) where m.id = '${r3}'`).catch(async () =>
    ({ rows: (await db.query(`select status, delivered_by from requests where id = $1`, [r3])).rows }))).rows[0];
  d3.status === 'livree' && d3.delivered_by === 'code' ? ok('livraison validée par le code du destinataire') : fail(JSON.stringify(d3));
  (await anon(`select public.track_request($1) j`, [codes.track_token])).rows[0].j.delivery_code === null ? ok('code de livraison masqué une fois livré') : fail('code encore visible');

  // Confirmation par le destinataire lui-même
  const t4 = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Bordeaux','France','Rabat','Maroc', current_date + 13, 'avion') returning id`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${t4}','${B}','Diplôme',1)`);
  const r4 = (await as(B, `select id from my_requests where trip_id = '${t4}'`)).rows[0].id;
  await as(A, `select respond_request('${r4}', true)`);
  const c4 = (await as(B, `select * from my_request_codes('${r4}')`)).rows[0];
  await expectError('confirmation impossible avant la remise', () => anon(`select public.track_confirm($1)`, [c4.track_token]));
  await as(A, `insert into storage.objects (bucket_id, name) values ('remises', '${r4}/c.jpg')`);
  await as(A, `insert into messages (request_id, author_id, photo_path) values ('${r4}','${A}','${r4}/c.jpg')`);
  await as(A, `select mark_handed_over('${r4}', '${c4.handover_code}')`);
  await anon(`select public.track_confirm($1)`, [c4.track_token]);
  (await db.query(`select delivered_by from requests where id = $1`, [r4])).rows[0].delivered_by === 'destinataire'
    ? ok('le destinataire confirme la réception depuis la page de suivi') : fail('confirmation destinataire');

  // Essais limités
  const t5 = (await as(A, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${A}','Bordeaux','France','Fès','Maroc', current_date + 14, 'avion') returning id`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${t5}','${B}','Contrat',1)`);
  const r5 = (await as(B, `select id from my_requests where trip_id = '${t5}'`)).rows[0].id;
  await as(A, `select respond_request('${r5}', true)`);
  await as(A, `insert into storage.objects (bucket_id, name) values ('remises', '${r5}/c.jpg')`);
  await as(A, `insert into messages (request_id, author_id, photo_path) values ('${r5}','${A}','${r5}/c.jpg')`);
  const c5 = (await as(B, `select * from my_request_codes('${r5}')`)).rows[0];
  const bad = c5.handover_code === '999999' ? '888888' : '999999';
  for (let i = 0; i < 5; i++) await as(A, `select mark_handed_over('${r5}', '${bad}')`);
  const w6 = (await as(A, `select mark_handed_over('${r5}', '${c5.handover_code}') m`)).rows[0].m;
  /Trop d'essais/.test(w6 ?? '') ? ok('bloqué après 5 mauvais codes, même avec le bon') : fail(`6e essai : ${w6}`);

  // Tâches automatiques
  const t6 = (await as(C, `insert into trips (traveler_id, from_city, from_country, to_city, to_country, travel_date, mode)
               values ('${C}','Nice','France','Tunis','Tunisie', current_date + 3, 'avion') returning id`)).rows[0].id;
  await as(B, `insert into requests (trip_id, sender_id, description, pages) values ('${t6}','${B}','Acte',1)`);
  await db.exec(`update trips set travel_date = current_date - 1 where id = '${t6}'`);
  await db.query(`select private.scheduled_jobs()`);
  const exp = (await db.query(`select r.status, (select count(*)::int from notifications n where n.request_id = r.id and n.kind = 'demande_expiree') n,
                                      (select count(*)::int from notifications n where n.request_id = r.id and n.kind = 'demande_annulee') wrong
                                 from requests r where trip_id = $1`, [t6])).rows[0];
  exp.status === 'annulee' && exp.n === 1 && exp.wrong === 0 ? ok('demande expirée au départ, expéditeur prévenu') : fail(JSON.stringify(exp));

  await db.exec(`update requests set meeting_place = 'Gare de Bordeaux', meeting_at = now() + interval '1 hour', meeting_confirmed = true where id = '${r5}'`);
  await db.query(`select private.scheduled_jobs()`);
  await db.query(`select private.scheduled_jobs()`);
  const rem = (await db.query(`select count(*)::int c from notifications where request_id = $1 and kind = 'rappel_rdv'`, [r5])).rows[0].c;
  rem === 2 ? ok('rappel 2 h avant envoyé une seule fois aux deux') : fail(`rappels : ${rem}`);
}
