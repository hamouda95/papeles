-- =====================================================================
-- Sprint 1 sécurité (audit du 04/12)
-- 1. Colonnes autorisées à l'écriture : trajets, alertes, vérifications
--    (on ne peut plus antidater un trajet ni forger son statut).
-- 2. Lieu de rendez-vous : le message du chat reprend le lieu filtré.
-- 3. Filtre des coordonnées renforcé (chiffres arabes ou pleine largeur,
--    « 06/12/34/56/78 », nombres en lettres, pseudos snap/insta…, liens).
-- 4. Liens masqués dans toutes les notifications (anti-hameçonnage).
-- 5. Appels aux fonctions notify et purge signés par un secret interne.
-- 6. Canal temps réel « trips » privé : seule la base peut y émettre.
-- 7. Signalements conservés quand un compte est supprimé.
-- =====================================================================

-- ---------- 1. Colonnes autorisées ---------------------------------------
revoke insert on public.trips from authenticated;
grant insert (traveler_id, from_city, from_country, to_city, to_country, travel_date, departure_time,
              mode, flight_number, capacity_pages, notes) on public.trips to authenticated;

revoke insert on public.trip_alerts from authenticated;
grant insert (user_id, from_city, from_country, to_city, to_country) on public.trip_alerts to authenticated;

revoke insert on public.identity_checks from authenticated;
grant insert (user_id, id_photo_path, selfie_path) on public.identity_checks to authenticated;

-- Par sécurité, la limite de débit compte aussi sur l'heure réelle d'insertion
create or replace function private.force_created_now()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.created_at := now();
  return new;
end;
$$;
create trigger trips_created_now before insert on public.trips
  for each row execute function private.force_created_now();
create trigger trip_alerts_created_now before insert on public.trip_alerts
  for each row execute function private.force_created_now();
create trigger identity_checks_created_now before insert on public.identity_checks
  for each row execute function private.force_created_now();

-- ---------- 3. Filtre des coordonnées ------------------------------------
-- Ramène les écritures détournées à une forme simple avant les recherches
create function private.normalize_for_filter(p text)
returns text language sql immutable set search_path = '' as $$
  select translate(normalize(p, NFKC),
    '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
    '01234567890123456789');
$$;

create or replace function private.mask_contacts(p text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  s text;
  nums constant text := '(z[ée]ro|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|treize|quatorze|quinze|seize|vingt|trente|quarante|cinquante|soixante|cent)';
begin
  if p is null then return null; end if;
  s := private.normalize_for_filter(p);
  -- e-mails, puis liens
  s := regexp_replace(s, '[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}', '[e-mail masqué]', 'g');
  s := regexp_replace(s, '[A-Za-z0-9._\-]+\s*(\(at\)|\[at\]|\sat\s|\sarobase\s)\s*[A-Za-z0-9\-]+\s*(\.|\sdot\s|\spoint\s)\s*[A-Za-z]{2,}', '[e-mail masqué]', 'gi');
  s := regexp_replace(s, '(https?://|www\.)\S+', '[lien masqué]', 'gi');
  s := regexp_replace(s, '\m[A-Za-z0-9\-]{2,}\.(com|fr|net|org|io|me|ly|app|link|dz|ma|tn|sn|ci|ml|be|es|info|biz|xyz|site|online|shop|store|page|gl|gd|to|co)(/\S*)?\M', '[lien masqué]', 'gi');
  -- numéros : chiffres séparés par espaces, points, tirets, parenthèses…
  s := regexp_replace(s, '(\+|00)?\d[\d .\-()]{6,}\d', '[numéro masqué]', 'g');
  -- … ou par paires « 06/12/34/56/78 », « 06,12,34,56,78 », « 06_12_… »
  s := regexp_replace(s, '\d{2}(\s?[/,_;:]\s?\d{2}){3,}', '[numéro masqué]', 'g');
  -- … ou écrits en lettres : six nombres ou plus à la suite
  s := regexp_replace(s, '\m' || nums || '\M([\s,.\-]+(et[\s\-]+)?' || nums || '\M){5,}', '[numéro masqué]', 'gi');
  -- pseudos : @pseudo, « snap: pseudo », « insta karim.s75 »…
  s := regexp_replace(s, '(^|\s)@[A-Za-z0-9._]{3,}', '\1[pseudo masqué]', 'g');
  s := regexp_replace(s, '\m(snap(chat)?|insta(gram)?|ig|tiktok|tik tok|telegram|tg|fb|facebook|messenger|whats?app|wa|signal|viber|imo|discord)\s*(:|=|->|→)\s*\S{3,}', '[pseudo masqué]', 'gi');
  s := regexp_replace(s, '\m(snap(chat)?|insta(gram)?|tiktok|telegram|facebook|messenger|discord)\s+@?[A-Za-z0-9]*[._0-9][A-Za-z0-9._]*', '[pseudo masqué]', 'gi');
  -- rien n'a été masqué : on rend le texte tel que saisi (sans normalisation)
  if position('masqué]' in s) = 0 then return p; end if;
  return s;
end;
$$;

-- Liens seuls (notifications, e-mails) : même après le rendez-vous
create function private.mask_links(p text)
returns text language sql immutable set search_path = '' as $$
  select case when p is null then null else
    regexp_replace(
      regexp_replace(p, '(https?://|www\.)\S+', '[lien masqué]', 'gi'),
      '\m[A-Za-z0-9\-]{2,}\.(com|fr|net|org|io|me|ly|app|link|dz|ma|tn|sn|ci|ml|be|es|info|biz|xyz|site|online|shop|store|page|gl|gd|to|co)(/\S*)?\M', '[lien masqué]', 'gi')
  end;
$$;

-- ---------- 4. Notifications sans lien -----------------------------------
create or replace function private.notify(p_user uuid, p_kind text, p_request uuid, p_title text, p_body text,
                                          p_email boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('papeles.silent', true) = 'on' then return; end if;
  insert into public.notifications (user_id, kind, request_id, title, body, send_email)
  values (p_user, p_kind, p_request, private.mask_links(p_title), private.mask_links(p_body), p_email);
end;
$$;

-- ---------- 2. Lieu de rendez-vous filtré dans le chat -------------------
create or replace function public.propose_meeting(p_request_id uuid, p_place text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_place text;
begin
  if not private.is_request_participant(p_request_id) then
    raise exception 'Action impossible sur cette demande';
  end if;
  if p_at < now() then
    raise exception 'Choisissez une date à venir';
  end if;
  if p_at > private.meeting_deadline(p_request_id) then
    raise exception 'Le rendez-vous doit avoir lieu au moins 2 h avant le départ';
  end if;
  if (select count(*) from public.messages
       where request_id = p_request_id and is_system and body like '📍%'
         and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Trop de propositions en peu de temps : réessayez dans un moment';
  end if;

  update public.requests
     set meeting_place = trim(p_place), meeting_at = p_at,
         meeting_proposed_by = (select auth.uid()), meeting_confirmed = false, updated_at = now()
   where id = p_request_id and status = 'acceptee'
  returning meeting_place into v_place;   -- lieu tel qu'enregistré, après modération
  if not found then
    raise exception 'Le rendez-vous se fixe une fois la demande acceptée';
  end if;

  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, (select auth.uid()),
          '📍 Rendez-vous proposé : ' || v_place || ', le '
          || to_char(p_at at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI'), true);
end;
$$;

-- ---------- 5. Appels internes signés -----------------------------------
-- Secret aléatoire créé ici, jamais affiché : la base l'envoie en en-tête,
-- les fonctions notify et purge le vérifient via edge_secret_ok().
insert into private.config (key, value)
values ('edge_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

create function private.call_edge(p_url_key text, p_body jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  url text;
  secret text;
begin
  select value into url from private.config where key = p_url_key;
  select value into secret from private.config where key = 'edge_secret';
  if url is null or not exists (select 1 from pg_namespace where nspname = 'net') then
    return; -- envoi non configuré (ex. tests locaux)
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using url, p_body, jsonb_build_object('Content-Type', 'application/json', 'x-papeles-secret', secret);
end;
$$;

create function public.edge_secret_ok(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p_secret = (select value from private.config where key = 'edge_secret'), false);
$$;
revoke execute on function public.edge_secret_ok(text) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.edge_secret_ok(text) to service_role;
  end if;
end;
$$;

create or replace function private.dispatch_notification_email()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.call_edge('notify_url', jsonb_build_object('id', new.id));
  return new;
end;
$$;

create or replace function private.purge_attachments_on_delivery()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.status = 'livree' and old.status is distinct from 'livree')
     or (new.status = 'annulee' and old.status in ('acceptee', 'remise')) then
    perform private.call_edge('purge_url', jsonb_build_object('request_id', new.id));
  end if;
  return new;
end;
$$;

create or replace function private.purge_identity_on_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('validee', 'refusee') and old.status = 'en_attente' then
    perform private.call_edge('purge_url', jsonb_build_object('identity_check_id', new.id));
  end if;
  return new;
end;
$$;

-- ---------- 7. Signalements conservés après suppression d'un compte ------
alter table public.reports alter column reporter_id drop not null;
alter table public.reports alter column reported_id drop not null;
alter table public.reports drop constraint reports_reporter_id_fkey;
alter table public.reports drop constraint reports_reported_id_fkey;
alter table public.reports add constraint reports_reporter_id_fkey
  foreign key (reporter_id) references public.profiles (id) on delete set null;
alter table public.reports add constraint reports_reported_id_fkey
  foreign key (reported_id) references public.profiles (id) on delete set null;
alter table public.reports add column reported_email_hash text;

-- Comptes supprimés qui avaient été signalés : empreinte de l'e-mail (pas l'e-mail),
-- pour reconnaître une réinscription avec la même adresse.
create table private.deleted_accounts (
  email_hash text primary key,
  reports    int not null,
  deleted_at timestamptz not null default now()
);

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  v_hash text;
  v_reports int;
begin
  if me is null then raise exception 'Action impossible'; end if;
  if exists (select 1 from public.requests r join public.trips t on t.id = r.trip_id
              where r.status in ('acceptee', 'remise') and (r.sender_id = me or t.traveler_id = me)) then
    raise exception 'Un document est en cours avec vous : terminez ou annulez cet échange avant de supprimer votre compte.';
  end if;
  update public.trips set status = 'annule' where traveler_id = me and status in ('ouvert', 'complet');
  update public.requests set status = 'annulee', updated_at = now() where sender_id = me and status = 'en_attente';

  select encode(sha256(convert_to(lower(email), 'UTF8')), 'hex') into v_hash from auth.users where id = me;
  select count(*) into v_reports from public.reports where reported_id = me;
  if v_reports > 0 and v_hash is not null then
    update public.reports set reported_email_hash = v_hash where reported_id = me;
    insert into private.deleted_accounts (email_hash, reports) values (v_hash, v_reports)
    on conflict (email_hash) do update set reports = private.deleted_accounts.reports + excluded.reports,
                                           deleted_at = now();
  end if;

  -- Fichiers de vérification d'identité encore présents
  perform private.call_edge('purge_url', jsonb_build_object('user_id', me));

  delete from auth.users where id = me;
end;
$$;

-- ---------- 6. Canal temps réel privé ------------------------------------
create or replace function private.broadcast_trips_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'realtime' and p.proname = 'send') then
    execute 'select realtime.send($1, $2, $3, true)'
      using '{}'::jsonb, 'changed', 'trips';
  end if;
  return null;
end;
$$;

do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'realtime' and tablename = 'messages') then
    -- Lecture seule pour les membres connectés ; aucune politique d'écriture :
    -- personne d'autre que la base ne peut émettre sur ce canal.
    execute $p$create policy "trajets : signal en lecture pour les membres"
      on realtime.messages for select to authenticated
      using (realtime.topic() = 'trips' and extension = 'broadcast')$p$;
  end if;
end;
$$;

revoke execute on function private.force_created_now(), private.normalize_for_filter(text), private.mask_contacts(text),
  private.mask_links(text), private.call_edge(text, jsonb) from public, anon, authenticated;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
