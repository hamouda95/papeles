/* eslint-disable @typescript-eslint/no-explicit-any */
// =====================================================================
// MODE DÉMO — faux client Supabase en mémoire (EXPO_PUBLIC_DEMO=1).
// Sert à prévisualiser l'app (web, captures d'écran) sans base de données.
// Il imite uniquement ce que l'app utilise, avec les mêmes règles métier
// que les fonctions SQL (initiales avant acceptation, photo obligatoire…).
// =====================================================================

type Row = Record<string, any>;
type Result = { data: any; error: { message: string; code?: string } | null };

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const iso = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const initials = (p: Row) => `${(p.first_name[0] ?? '').toUpperCase()}. ${(p.last_name[0] ?? '').toUpperCase()}.`;

const ME = 'me';

// ---------- Données fictives ----------
const db: Record<string, Row[]> = {
  profiles: [
    { id: ME, first_name: '', last_name: '', verified: false, deliveries: 0, rating_sum: 0, rating_count: 0, created_at: ago(60 * 24 * 3) },
    { id: 'u1', first_name: 'Amina', last_name: 'Benali', verified: true, deliveries: 14, rating_sum: 68, rating_count: 14, created_at: ago(60 * 24 * 420) },
    { id: 'u2', first_name: 'Karim', last_name: 'Saidi', verified: true, deliveries: 6, rating_sum: 29, rating_count: 6, created_at: ago(60 * 24 * 200) },
    { id: 'u3', first_name: 'Nadia', last_name: 'Ouali', verified: false, deliveries: 0, rating_sum: 0, rating_count: 0, created_at: ago(60 * 24 * 5) },
    { id: 'u4', first_name: 'Youssef', last_name: 'El Idrissi', verified: true, deliveries: 3, rating_sum: 14, rating_count: 3, created_at: ago(60 * 24 * 90) },
    { id: 'u5', first_name: 'Sami', last_name: 'Mansour', verified: true, deliveries: 9, rating_sum: 44, rating_count: 9, created_at: ago(60 * 24 * 300) },
    { id: 'u6', first_name: 'Leïla', last_name: 'Trabelsi', verified: false, deliveries: 1, rating_sum: 5, rating_count: 1, created_at: ago(60 * 24 * 40) },
  ],
  trips: [
    { id: 't1', departure_time: '09:40', traveler_id: 'u1', from_city: 'Paris', from_country: 'France', to_city: 'Alger', to_country: 'Algérie', travel_date: iso(3), mode: 'avion', flight_number: 'AH1005', capacity_pages: 10, notes: 'Remise possible à Orly le matin du départ.', status: 'ouvert' },
    { id: 't2', departure_time: '19:00', traveler_id: 'u2', from_city: 'Marseille', from_country: 'France', to_city: 'Alger', to_country: 'Algérie', travel_date: iso(6), mode: 'ferry', flight_number: null, capacity_pages: 20, notes: null, status: 'ouvert' },
    { id: 't3', departure_time: '14:15', traveler_id: 'u4', from_city: 'Paris', from_country: 'France', to_city: 'Casablanca', to_country: 'Maroc', travel_date: iso(4), mode: 'avion', flight_number: 'AT781', capacity_pages: 5, notes: 'Je peux récupérer vers Gare de Lyon.', status: 'ouvert' },
    { id: 't4', departure_time: '07:30', traveler_id: 'u3', from_city: 'Lyon', from_country: 'France', to_city: 'Oran', to_country: 'Algérie', travel_date: iso(9), mode: 'avion', flight_number: null, capacity_pages: 10, notes: null, status: 'ouvert' },
    { id: 't5', departure_time: '18:00', traveler_id: 'u6', from_city: 'Marseille', from_country: 'France', to_city: 'Tunis', to_country: 'Tunisie', travel_date: iso(12), mode: 'ferry', flight_number: null, capacity_pages: 15, notes: 'Départ du port de Marseille, rendez-vous possible la veille.', status: 'ouvert' },
    { id: 't6', departure_time: '06:00', traveler_id: 'u5', from_city: 'Lille', from_country: 'France', to_city: 'Tanger', to_country: 'Maroc', travel_date: iso(15), mode: 'voiture', flight_number: null, capacity_pages: 30, notes: null, status: 'ouvert' },
    { id: 't7', departure_time: '11:20', traveler_id: 'u1', from_city: 'Toulouse', from_country: 'France', to_city: 'Constantine', to_country: 'Algérie', travel_date: iso(21), mode: 'avion', flight_number: null, capacity_pages: 8, notes: null, status: 'ouvert' },
    { id: 't10', departure_time: '13:45', traveler_id: 'u6', from_city: 'Tunis', from_country: 'Tunisie', to_city: 'Paris', to_country: 'France', travel_date: iso(5), mode: 'avion', flight_number: null, capacity_pages: 10, notes: 'Retour de vacances, remise possible à Tunis-Carthage.', status: 'ouvert' },
    { id: 't11', departure_time: '20:00', traveler_id: 'u4', from_city: 'Tanger', from_country: 'Maroc', to_city: 'Marseille', to_country: 'France', travel_date: iso(8), mode: 'ferry', flight_number: null, capacity_pages: 20, notes: null, status: 'ouvert' },
    { id: 't9', departure_time: '10:00', traveler_id: 'u5', from_city: 'Lyon', from_country: 'France', to_city: 'Sfax', to_country: 'Tunisie', travel_date: iso(-9), mode: 'avion', flight_number: null, capacity_pages: 5, notes: null, status: 'ouvert' },
    { id: 't8', departure_time: '16:05', traveler_id: ME, from_city: 'Paris', from_country: 'France', to_city: 'Oran', to_country: 'Algérie', travel_date: iso(10), mode: 'avion', flight_number: 'AH1023', capacity_pages: 10, notes: null, status: 'ouvert' },
  ],
  requests: [
    { id: 'r1', trip_id: 't8', sender_id: 'u5', description: 'Acte de naissance pour ma mère', pages: 2, recipient_name: 'Fatiha (ma mère)', final_city: 'Oran', message: 'Elle peut venir à l’aéroport à votre arrivée.', status: 'en_attente', created_at: ago(40), updated_at: ago(40) },
    { id: 'r2', trip_id: 't2', sender_id: ME, description: 'Procuration signée + copie du livret de famille', pages: 4, status: 'acceptee', created_at: ago(60 * 26), updated_at: ago(60 * 20) },
    { id: 'r3', trip_id: 't3', sender_id: ME, description: 'Diplôme original pour une équivalence', pages: 1, status: 'en_attente', created_at: ago(90), updated_at: ago(90) },
    { id: 'r4', trip_id: 't9', sender_id: ME, description: 'Copie intégrale d’acte de mariage', pages: 2, status: 'livree', meeting_confirmed: true, meeting_place: 'Gare Part-Dieu, hall 1', meeting_at: ago(60 * 24 * 12), created_at: ago(60 * 24 * 14), updated_at: ago(60 * 24 * 8) },
  ],
  identity_checks: [],
  reviews: [],
  blocks: [],
  reports: [],
  trip_alerts: [
    { id: 'a1', user_id: ME, from_country: null, from_city: null, to_city: 'Tlemcen', to_country: 'Algérie', created_at: ago(60 * 24) },
  ],
  notifications: [
    { id: 'n0', user_id: ME, kind: 'message', request_id: 'r2', title: '💬 K. S.', body: 'Super, à demain alors 🙂', created_at: ago(35), read_at: null },
    { id: 'n1', user_id: ME, kind: 'demande_recue', request_id: 'r1', title: '📩 Nouvelle demande de S. M.', body: 'Acte de naissance pour ma mère (2 p.) · Paris → Oran', created_at: ago(40), read_at: null },
  ],
  messages: [
    { id: 'm1', request_id: 'r2', author_id: ME, body: 'Bonjour, merci d’avoir accepté ! Vous êtes à Marseille quand ?', photo_path: null, is_system: false, created_at: ago(60 * 19) },
    { id: 'm2', request_id: 'r2', author_id: 'u2', body: 'Bonjour ! J’y suis la veille du départ. Gare Saint-Charles, 18 h, ça vous va ?', photo_path: null, is_system: false, created_at: ago(60 * 18) },
    { id: 'm3', request_id: 'r2', author_id: ME, body: 'Parfait, je viendrai avec l’enveloppe ouverte comme prévu.', photo_path: null, is_system: false, created_at: ago(60 * 18 - 5) },
    { id: 'm4', request_id: 'r2', author_id: 'u2', body: 'Super, à demain alors 🙂', photo_path: null, is_system: false, created_at: ago(35) },
    { id: 'm5', request_id: 'r4', author_id: ME, body: 'Document bien arrivé. Merci !', photo_path: null, is_system: true, created_at: ago(60 * 24 * 8) },
  ],
};

// ---------- Vues (mêmes règles que le SQL) ----------
const profile = (id: string) => db.profiles.find((p) => p.id === id)!;
const ratingOf = (p: Row) => (p.rating_count > 0 ? Math.round((p.rating_sum / p.rating_count) * 10) / 10 : null);
const isBlocked = (other: string) => db.blocks.some((b) => (b.blocker_id === ME && b.blocked_id === other) || (b.blocked_id === ME && b.blocker_id === other));
function preview(m: Row | undefined) {
  if (!m) return null;
  if (m.body) return m.body.slice(0, 90);
  if (m.photo_path || m.photo_deleted_at) return '📷 Photo';
  if (m.attachment_type === 'audio') return '🎤 Message vocal';
  if (m.attachment_type === 'pdf') return `📄 ${m.attachment_name ?? 'PDF'}`;
  return null;
}

const ACTIVE = ['en_attente', 'acceptee', 'remise'];

// Démo : la vraie base refuse aussi argent, médicaments, etc. (modération)
const FORBIDDEN = /(esp[eè]ces|euros?\b|€|argent|m[ée]dicament|bijou|cigarette|drogue)/i;
const PRICE = /\d+\s*(€|eur\b|euros?\b|dinars?\b|dh\b|dirhams?\b|fcfa\b|balles\b)|€\s*\d/i;
const HOME = /(chez\s+(moi|nous|lui|elle|eux)|domicile|mon\s+(appart|appartement|immeuble|logement)|ma\s+(maison|résidence|villa))/i;
// Comme la vraie base : numéros, e-mails (même « at … dot com ») et pseudos masqués
function maskContacts(t: string) {
  return t
    .replace(/(\+|00)?\d[\d .\-()]{6,}\d/g, '[numéro masqué]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-mail masqué]')
    .replace(/[A-Za-z0-9._-]+\s*(\(at\)|\[at\]|\sat\s|\sarobase\s)\s*[A-Za-z0-9-]+\s*(\.|\sdot\s|\spoint\s)\s*[A-Za-z]{2,}/gi, '[e-mail masqué]')
    .replace(/(^|\s)@[A-Za-z0-9._]{3,}/g, '$1[pseudo masqué]');
}

function tripSearch(): Row[] {
  const today = iso(0);
  return db.trips
    .filter((t) => t.status === 'ouvert' && t.travel_date >= today && !isBlocked(t.traveler_id))
    .map((t) => {
      const p = profile(t.traveler_id);
      const { traveler_id, flight_number, status, ...rest } = t;
      return {
        ...rest, traveler_initials: initials(p), traveler_verified: p.verified, is_mine: traveler_id === ME,
        traveler_rating: ratingOf(p), traveler_reviews: p.rating_count, traveler_deliveries: p.deliveries, traveler_since: p.created_at,
        my_request_status: db.requests.find((r) => r.trip_id === rest.id && r.sender_id === ME && ACTIVE.includes(r.status))?.status ?? null,
      };
    });
}

function myRequests(): Row[] {
  return db.requests.flatMap((r) => {
    const t = db.trips.find((x) => x.id === r.trip_id)!;
    if (r.sender_id !== ME && t.traveler_id !== ME) return [];
    const cp = profile(r.sender_id === ME ? t.traveler_id : r.sender_id);
    const last = db.messages.filter((m) => m.request_id === r.id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
    // Prénom seulement une fois le rendez-vous confirmé (comme la vraie base)
    const revealed = !!r.meeting_confirmed || ['remise', 'livree'].includes(r.status);
    return [{
      id: r.id, trip_id: r.trip_id, description: r.description, pages: r.pages, status: r.status,
      created_at: r.created_at, updated_at: r.updated_at,
      direction: r.sender_id === ME ? 'envoyee' : 'recue',
      from_city: t.from_city, to_city: t.to_city, travel_date: t.travel_date, mode: t.mode,
      counterpart_name: revealed ? `${cp.first_name} ${cp.last_name[0]}.` : initials(cp),
      counterpart_verified: cp.verified,
      meeting_place: r.meeting_place ?? null,
      meeting_at: r.meeting_at ?? null,
      meeting_proposed_by_me: r.meeting_proposed_by ? r.meeting_proposed_by === ME : null,
      meeting_confirmed: !!r.meeting_confirmed,
      departure_time: t.departure_time ?? null,
      trip_status: t.status,
      counterpart_rating: ratingOf(cp),
      counterpart_reviews: cp.rating_count,
      counterpart_deliveries: cp.deliveries,
      my_review_rating: db.reviews.find((v) => v.request_id === r.id && v.author_id === ME)?.rating ?? null,
      counterpart_blocked: db.blocks.some((b) => b.blocker_id === ME && b.blocked_id === cp.id),
      last_message_at: last?.created_at ?? null,
      last_message: preview(last),
      unread_count: db.notifications.filter((n) => n.user_id === ME && n.request_id === r.id && n.kind === 'message' && !n.read_at).length,
      recipient_name: r.recipient_name ?? null,
      final_city: r.final_city ?? null,
      deliver_by: r.deliver_by ?? null,
      message: r.message ?? null,
      counterpart_since: cp.created_at,
    }];
  });
}

function source(table: string): Row[] {
  if (table === 'trip_search') return tripSearch();
  if (table === 'my_requests') return myRequests();
  if (table === 'profiles') return db.profiles.filter((p) => p.id === ME).map((p) => ({ ...p, initials: initials(p) }));
  if (table === 'trips') return db.trips.filter((t) => t.traveler_id === ME);
  if (table === 'messages') return db.messages;
  if (table === 'notifications') return db.notifications.filter((n) => n.user_id === ME);
  if (table === 'identity_checks') return db.identity_checks.filter((c) => c.user_id === ME);
  if (table === 'trip_alerts') return db.trip_alerts.filter((a) => a.user_id === ME);
  return db[table] ?? [];
}

// ---------- Temps réel simulé ----------
type Listener = { event?: string; table?: string; filter?: string; cb: (payload: { new: Row }) => void };
const listeners = new Set<Listener>();
function emit(table: string, row: Row, event = 'INSERT') {
  for (const l of listeners) {
    if (l.table !== table) continue;
    if (l.event && l.event !== '*' && l.event !== event) continue;
    const m = l.filter?.match(/^(\w+)=eq\.(.+)$/);
    if (!m || String(row[m[1]]) === m[2]) l.cb({ new: row });
  }
}

// Notification simulée (comme celles que crée la vraie base)
function pushNotification(kind: string, requestId: string | null, title: string, body: string) {
  const n = { id: uid(), user_id: ME, kind, request_id: requestId, title, body, created_at: new Date().toISOString(), read_at: null };
  db.notifications.push(n);
  emit('notifications', n);
}

// Réponses cohérentes avec le rôle de celui qui répond
const AUTO_REPLIES = {
  voyageur: ['D’accord, c’est noté.', 'Pas de souci, à bientôt !', 'Merci, je vous préviens dès que je suis arrivé.'],
  expediteur: ['D’accord, c’est noté.', 'Pas de souci, à bientôt !', 'Merci beaucoup, j’y serai à l’heure.'],
};

function addMessage(row: Row) {
  db.messages.push(row);
  emit('messages', row);
  // Petite touche démo : l'autre personne répond quelques secondes après.
  if (!row.is_system && row.author_id === ME) {
    const r = db.requests.find((x) => x.id === row.request_id)!;
    const t = db.trips.find((x) => x.id === r.trip_id)!;
    const other = r.sender_id === ME ? t.traveler_id : r.sender_id;
    setTimeout(() => {
      const reply = {
        id: uid(), request_id: row.request_id, author_id: other, photo_path: null, is_system: false,
        body: (() => {
          const list = other === t.traveler_id ? AUTO_REPLIES.voyageur : AUTO_REPLIES.expediteur;
          return list[Math.floor(Math.random() * list.length)];
        })(),
        created_at: new Date().toISOString(),
      };
      db.messages.push(reply);
      emit('messages', reply);
      const revealed = !!r.meeting_confirmed || ['remise', 'livree'].includes(r.status);
      const name = revealed ? `${profile(other).first_name} ${profile(other).last_name[0]}.` : initials(profile(other));
      pushNotification('message', row.request_id, `💬 ${name}`, reply.body);
    }, 2500);
  }
}

// ---------- Constructeur de requêtes ----------
class Query implements PromiseLike<Result> {
  private filters: ((r: Row) => boolean)[] = [];
  private sort?: { col: string; asc: boolean };
  private max?: number;
  private one = false;
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: Row = {};

  constructor(private table: string) {}

  select() { return this; }
  eq(col: string, v: any) { this.filters.push((r) => r[col] === v); return this; }
  neq(col: string, v: any) { this.filters.push((r) => r[col] !== v); return this; }
  gte(col: string, v: any) { this.filters.push((r) => r[col] >= v); return this; }
  lte(col: string, v: any) { this.filters.push((r) => r[col] <= v); return this; }
  in(col: string, vs: any[]) { this.filters.push((r) => vs.includes(r[col])); return this; }
  delete() { this.op = 'delete'; return this; }
  maybeSingle() { this.one = true; this.maybe = true; return this; }
  is(col: string, v: any) { this.filters.push((r) => (r[col] ?? null) === v); return this; }
  order(col: string, opts?: { ascending?: boolean }) { this.sort = { col, asc: opts?.ascending !== false }; return this; }
  limit(n: number) { this.max = n; return this; }
  single() { this.one = true; return this; }
  private maybe = false;
  insert(row: Row) { this.op = 'insert'; this.payload = row; return this; }
  update(fields: Row) { this.op = 'update'; this.payload = fields; return this; }

  private run(): Result {
    if (this.op === 'insert') return this.runInsert();
    if (this.op === 'delete') {
      const target = db[this.table] ?? [];
      db[this.table] = target.filter((x: Row) => !this.filters.every((f) => f(x)));
      return { data: null, error: null };
    }
    if (this.op === 'update') {
      const target = db[this.table];
      const mine = source(this.table).map((r) => r.id);
      for (const r of target.filter((x) => mine.includes(x.id) && this.filters.every((f) => f(x)))) {
        Object.assign(r, this.payload);
        if (this.table === 'trips' && this.payload.status === 'annule') {
          for (const q of db.requests.filter((q) => q.trip_id === r.id && ['en_attente', 'acceptee'].includes(q.status))) {
            q.status = 'annulee';
          }
        }
      }
      return { data: null, error: null };
    }
    let rows = source(this.table).filter((r) => this.filters.every((f) => f(r)));
    if (this.sort) {
      const { col, asc } = this.sort;
      rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1));
    }
    if (this.max) rows = rows.slice(0, this.max);
    rows = rows.map((r) => ({ ...r }));
    if (this.one) return rows[0] ? { data: rows[0], error: null } : { data: null, error: this.maybe ? null : { message: 'Introuvable' } };
    return { data: rows, error: null };
  }

  private runInsert(): Result {
    const now = new Date().toISOString();
    if (this.table === 'trips') {
      const p = this.payload;
      if (p.notes && PRICE.test(p.notes)) return { data: null, error: { message: 'Papeles est gratuit : pas de prix ni de rémunération dans votre message.' } };
      if (p.notes) p.notes = maskContacts(p.notes);
      if (db.trips.some((t) => t.traveler_id === ME && t.status !== 'annule' && t.from_city === p.from_city && t.to_city === p.to_city && t.travel_date === p.travel_date)) {
        return { data: null, error: { message: 'Doublon', code: '23505' } };
      }
      const row = { id: uid(), status: 'ouvert', departure_time: null, ...this.payload, traveler_id: ME };
      db.trips.push(row);
      return { data: row, error: null };
    }
    if (this.table === 'requests') {
      if (db.requests.some((r) => r.trip_id === this.payload.trip_id && r.sender_id === ME && ACTIVE.includes(r.status))) {
        return { data: null, error: { message: 'Doublon', code: '23505' } };
      }
      if (PRICE.test(`${this.payload.description ?? ''} ${this.payload.message ?? ''}`)) {
        return { data: null, error: { message: 'Papeles est gratuit : pas de prix ni de rémunération dans votre message.' } };
      }
      if (this.payload.message) this.payload.message = maskContacts(this.payload.message);
      if (FORBIDDEN.test(`${this.payload.description ?? ''} ${this.payload.message ?? ''}`)) {
        return { data: null, error: { message: 'Papeles transporte uniquement des documents papier (actes, procurations, diplômes, dossiers…).' } };
      }
      const row: Row = { id: uid(), status: 'en_attente', created_at: now, updated_at: now, ...this.payload, sender_id: ME };
      db.requests.push(row);
      // Démo : le voyageur accepte tout seul au bout de quelques secondes.
      setTimeout(() => {
        if (row.status !== 'en_attente') return;
        row.status = 'acceptee';
        row.updated_at = new Date().toISOString();
        const t = db.trips.find((x) => x.id === row.trip_id)!;
        const p = profile(t.traveler_id);
        pushNotification('demande_acceptee', row.id, `✅ ${initials(p)} accepte votre demande`, `Fixez le lieu de rendez-vous dans la conversation. ${t.from_city} → ${t.to_city}`);
      }, 6000);
      return { data: row, error: null };
    }
    if (this.table === 'messages') {
      const row: Row = { id: uid(), is_system: false, body: null, photo_path: null, created_at: now, ...this.payload, author_id: ME };
      // Comme la vraie base : coordonnées masquées avant le rendez-vous confirmé
      const req = db.requests.find((x) => x.id === row.request_id);
      if (row.body && !req?.meeting_confirmed) {
        row.body = maskContacts(row.body);
      }
      addMessage(row);
      return { data: { ...row }, error: null };
    }
    if (this.table === 'trip_alerts') {
      const mine = db.trip_alerts.filter((a) => a.user_id === ME);
      const p: Row = { from_country: null, from_city: null, to_city: null, ...this.payload };
      if (mine.length >= 10) return { data: null, error: { message: 'new row violates row-level security policy' } };
      if (mine.some((a) => a.from_country === p.from_country && a.from_city === p.from_city && a.to_city === p.to_city && a.to_country === p.to_country)) {
        return { data: null, error: { message: 'Doublon', code: '23505' } };
      }
      const row = { id: uid(), created_at: now, ...p, user_id: ME };
      db.trip_alerts.push(row);
      return { data: row, error: null };
    }
    if (this.table === 'identity_checks') {
      if (profile(ME).verified || db.identity_checks.some((c) => c.user_id === ME && c.status === 'en_attente')) {
        return { data: null, error: { message: 'Une vérification est déjà en cours ou faite' } };
      }
      const row = { id: uid(), status: 'en_attente', reason: null, created_at: now, ...this.payload, user_id: ME };
      db.identity_checks.push(row);
      // Démo : « l'équipe » valide au bout de quelques secondes.
      setTimeout(() => {
        row.status = 'validee';
        profile(ME).verified = true;
      }, 6000);
      return { data: row, error: null };
    }
    return { data: null, error: { message: 'Table inconnue' } };
  }

  then<A = Result, B = never>(ok?: ((v: Result) => A | PromiseLike<A>) | null, ko?: ((e: any) => B | PromiseLike<B>) | null) {
    return new Promise<Result>((resolve) => setTimeout(() => resolve(this.run()), 180)).then(ok, ko);
  }
}

// ---------- RPC ----------
const DEMO_HANDOVER = '482913';
const DEMO_DELIVERY = '205118';

function rpc(name: string, args: Row): Promise<Result> {
  const fail = (message: string) => ({ data: null, error: { message } });
  const res = (() => {
    if (name === 'member_card') {
      const r = db.requests.find((x) => x.id === args.p_request_id);
      if (!r) return { data: null, error: { message: 'Action impossible' } };
      const t = db.trips.find((x) => x.id === r.trip_id)!;
      const p = profile(r.sender_id === ME ? t.traveler_id : r.sender_id);
      const revealed = !!r.meeting_confirmed || ['remise', 'livree'].includes(r.status);
      const samples = ['Très ponctuel, document arrivé en parfait état.', 'Sérieux et rassurant, je recommande.', null, 'Merci encore pour le service !'];
      return {
        data: [{
          name: revealed ? `${p.first_name} ${p.last_name[0]}.` : initials(p), verified: p.verified, member_since: p.created_at,
          rating: ratingOf(p), reviews: p.rating_count, deliveries: p.deliveries,
          sent: db.requests.filter((q) => q.sender_id === p.id && q.status === 'livree').length,
          recent_reviews: Array.from({ length: Math.min(3, p.rating_count) }, (_, i) => ({
            rating: i === 1 && p.rating_sum / p.rating_count < 4.8 ? 4 : 5, comment: samples[i % samples.length], at: ago(60 * 24 * (20 + i * 35)),
          })),
        }],
        error: null,
      };
    }
    if (name === 'my_request_codes') {
      const q = db.requests.find((x) => x.id === args.p_request_id);
      if (!q || q.sender_id !== ME || !['acceptee', 'remise'].includes(q.status)) return { data: [], error: null };
      return { data: [{ handover_code: DEMO_HANDOVER, delivery_code: DEMO_DELIVERY, track_token: q.id }], error: null };
    }
    if (name === 'my_stats') {
      const p = profile(ME);
      return { data: [{ rating: ratingOf(p), reviews: p.rating_count, deliveries: p.deliveries, member_since: p.created_at }], error: null };
    }
    const r = db.requests.find((x) => x.id === args.p_request_id);
    if (!r) return fail('Demande introuvable');
    const t = db.trips.find((x) => x.id === r.trip_id)!;
    const now = new Date().toISOString();
    const system = (body: string) =>
      addMessage({ id: uid(), request_id: r.id, author_id: ME, body, photo_path: null, is_system: true, created_at: now });

    switch (name) {
      case 'respond_request':
        if (t.traveler_id !== ME || r.status !== 'en_attente') return fail('Demande introuvable ou déjà traitée');
        r.status = args.p_accept ? 'acceptee' : 'refusee';
        break;
      case 'cancel_request':
        if (r.sender_id !== ME || !['en_attente', 'acceptee'].includes(r.status)) return fail('Demande non annulable');
        r.status = 'annulee';
        break;
      case 'mark_handed_over':
        if (t.traveler_id !== ME || r.status !== 'acceptee') return fail('Action impossible sur cette demande');
        if (!db.messages.some((m) => m.request_id === r.id && m.author_id === ME && m.photo_path)) {
          return fail("Envoyez d'abord la photo du contenu de l'enveloppe");
        }
        // Démo : le code de remise de l'expéditeur est toujours 482913
        if (String(args.p_code ?? '').replace(/\D/g, '') !== DEMO_HANDOVER) return { data: 'Code incorrect (démo : 482913).', error: null };
        r.status = 'remise';
        system('Le voyageur a récupéré le document (code de remise vérifié).');
        break;
      case 'deliver_with_code':
        if (t.traveler_id !== ME || r.status !== 'remise') return fail('Action impossible sur cette demande');
        if (String(args.p_code ?? '').replace(/\D/g, '') !== DEMO_DELIVERY) return { data: 'Code incorrect (démo : 205118).', error: null };
        r.status = 'livree';
        system('Document remis au destinataire (code de livraison vérifié).');
        break;
      case 'mark_delivered':
        if (r.sender_id !== ME || r.status !== 'remise') return fail('Action impossible sur cette demande');
        r.status = 'livree';
        system('Document bien arrivé. Merci !');
        // Démo : comme la vraie fonction « purge », les vocaux et PDF sont supprimés
        for (const m of db.messages.filter((x) => x.request_id === r.id && x.attachment_type && !x.attachment_deleted_at)) {
          m.attachment_path = null;
          m.attachment_deleted_at = now;
          emit('messages', { ...m }, 'UPDATE');
        }
        break;
      case 'propose_meeting': {
        if (r.status !== 'acceptee') return fail('Le rendez-vous se fixe une fois la demande acceptée');
        if (new Date(args.p_at).getTime() < Date.now()) return fail('Choisissez une date à venir');
        if (HOME.test(args.p_place)) return fail('Le rendez-vous se fait dans un lieu public (gare, aéroport, port, café…), jamais à un domicile ni à une adresse personnelle.');
        Object.assign(r, { meeting_place: maskContacts(args.p_place.trim()), meeting_at: args.p_at, meeting_proposed_by: ME, meeting_confirmed: false });
        const d = new Date(args.p_at);
        const when = `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`;
        system(`📍 Rendez-vous proposé : ${r.meeting_place}, le ${when}`);
        // Démo : l'autre personne confirme quelques secondes plus tard.
        const other = r.sender_id === ME ? t.traveler_id : r.sender_id;
        const proposedAt = r.meeting_at;
        setTimeout(() => {
          if (r.meeting_at !== proposedAt || r.meeting_confirmed) return;
          r.meeting_confirmed = true;
          addMessage({ id: uid(), request_id: r.id, author_id: other, body: '✅ Rendez-vous confirmé.', photo_path: null, is_system: true, created_at: new Date().toISOString() });
        }, 4000);
        break;
      }
      case 'confirm_meeting':
        if (!r.meeting_place || r.meeting_confirmed || r.meeting_proposed_by === ME) return fail('Rien à confirmer');
        r.meeting_confirmed = true;
        system('✅ Rendez-vous confirmé.');
        break;
      case 'leave_review': {
        if (r.status !== 'livree') return fail('Un avis se laisse une fois le document arrivé');
        if (db.reviews.some((v) => v.request_id === r.id && v.author_id === ME)) return fail('Vous avez déjà laissé un avis');
        db.reviews.push({ id: uid(), request_id: r.id, author_id: ME, rating: args.p_rating, comment: args.p_comment ?? null, created_at: now });
        const target = profile(r.sender_id === ME ? t.traveler_id : r.sender_id);
        target.rating_sum += args.p_rating;
        target.rating_count += 1;
        return { data: null, error: null };
      }
      case 'block_user': {
        const other = r.sender_id === ME ? t.traveler_id : r.sender_id;
        if (r.status === 'remise') return fail('Impossible de bloquer pendant que le document voyage. Signalez plutôt le problème.');
        if (!db.blocks.some((b) => b.blocker_id === ME && b.blocked_id === other)) db.blocks.push({ blocker_id: ME, blocked_id: other });
        for (const q of db.requests) {
          const qt = db.trips.find((x) => x.id === q.trip_id)!;
          const pair = [q.sender_id, qt.traveler_id];
          if (pair.includes(ME) && pair.includes(other) && ['en_attente', 'acceptee'].includes(q.status)) q.status = 'annulee';
        }
        return { data: null, error: null };
      }
      case 'unblock_user': {
        const other = r.sender_id === ME ? t.traveler_id : r.sender_id;
        db.blocks = db.blocks.filter((b) => !(b.blocker_id === ME && b.blocked_id === other));
        return { data: null, error: null };
      }
      case 'report_user':
        db.reports.push({ id: uid(), request_id: r.id, reason: args.p_reason, details: args.p_details ?? null, created_at: now });
        return { data: null, error: null };
      default:
        return fail('Fonction inconnue');
    }
    r.updated_at = now;
    return { data: null, error: null };
  })();
  return new Promise((resolve) => setTimeout(() => resolve(res), 200));
}

// ---------- Auth ----------
let session: any = null;
const authListeners = new Set<(event: string, s: any) => void>();
const setSession = (s: any, event: string) => {
  session = s;
  for (const cb of authListeners) cb(event, s);
};

// ---------- Stockage ----------
const photos = new Map<string, string>();

export function createDemoClient(): any {
  return {
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: (cb: (event: string, s: any) => void) => {
        authListeners.add(cb);
        return { data: { subscription: { unsubscribe: () => authListeners.delete(cb) } } };
      },
      signInWithOtp: async () => ({ data: {}, error: null }),
      // « Continuer avec Google » en démo : connexion immédiate avec un compte Gmail fictif
      signInWithOAuth: async () => {
        setTimeout(() => setSession({ user: { id: ME, email: 'vous@gmail.com' } }, 'SIGNED_IN'), 400);
        return { data: { url: null }, error: null };
      },
      verifyOtp: async ({ email, token }: { email: string; token: string }) => {
        if (!/^\d{6,8}$/.test(token)) return { data: null, error: { message: 'Code invalide' } };
        setSession({ user: { id: ME, email } }, 'SIGNED_IN');
        return { data: { session }, error: null };
      },
      signOut: async () => {
        setSession(null, 'SIGNED_OUT');
        return { error: null };
      },
      startAutoRefresh: () => {},
      stopAutoRefresh: () => {},
    },
    from: (table: string) => new Query(table),
    rpc,
    channel: () => {
      const mine: Listener[] = [];
      const ch = {
        on: (_t: string, opts: { event?: string; table?: string; filter?: string }, cb: Listener['cb']) => {
          mine.push({ event: opts.event, table: opts.table, filter: opts.filter, cb });
          return ch;
        },
        subscribe: () => {
          mine.forEach((l) => listeners.add(l));
          (ch as any)._ls = mine;
          return ch;
        },
      };
      return ch;
    },
    removeChannel: (ch: any) => {
      (ch?._ls ?? []).forEach((l: Listener) => listeners.delete(l));
    },
    storage: {
      from: () => ({
        upload: async (path: string, bytes: ArrayBuffer) => {
          photos.set(path, URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })));
          return { data: { path }, error: null };
        },
        createSignedUrl: async (path: string) => ({ data: { signedUrl: photos.get(path) ?? null }, error: null }),
      }),
    },
  };
}
