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
`);
await db.exec(readFileSync(process.argv[2], 'utf8'));
ok('migration appliquée');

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
