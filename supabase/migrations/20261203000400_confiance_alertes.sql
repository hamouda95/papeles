-- =====================================================================
-- Confiance et alertes (réécriture du brouillon après les tests du 02/12)
-- 1. Avis après livraison (1 à 5 ★ + mot facultatif).
-- 2. Statistiques de membre PRÉCALCULÉES sur le profil (livraisons, note,
--    ancienneté) : la recherche ne recalcule plus rien ligne par ligne.
-- 3. Bloquer / signaler depuis une conversation, sans jamais exposer
--    d'identifiant ; le blocage annule les demandes en cours SANS prévenir
--    la personne bloquée (et sans message trompeur pour celle qui bloque).
-- 4. Alertes de trajet : « Prévenez-moi quand quelqu'un part vers Oran ».
--    Push à chaque trajet, mais au plus un e-mail d'alerte par 24 h.
-- =====================================================================

-- ---------- 2. Statistiques précalculées --------------------------------
alter table public.profiles
  add column deliveries   int not null default 0,
  add column rating_sum   int not null default 0,
  add column rating_count int not null default 0;
-- (non modifiables par les utilisateurs : seules first_name, last_name et
--  email_notifications le sont, cf. migrations précédentes)

-- Rattrapage des livraisons déjà faites
update public.profiles p
   set deliveries = (select count(*) from public.requests r join public.trips t on t.id = r.trip_id
                      where t.traveler_id = p.id and r.status = 'livree');

create function private.count_delivery()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'livree' and old.status is distinct from 'livree' then
    update public.profiles set deliveries = deliveries + 1
     where id = (select traveler_id from public.trips where id = new.trip_id);
  end if;
  return new;
end;
$$;
create trigger after_request_delivered
  after update of status on public.requests
  for each row execute function private.count_delivery();

-- ---------- 1. Avis ------------------------------------------------------
create table public.reviews (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  author_id  uuid not null references public.profiles (id) on delete cascade,
  target_id  uuid not null references public.profiles (id) on delete cascade,
  rating     int  not null check (rating between 1 and 5),
  comment    text check (char_length(comment) <= 280),
  created_at timestamptz not null default now(),
  unique (request_id, author_id),
  check (author_id <> target_id)
);
create index reviews_target_idx on public.reviews (target_id);
alter table public.reviews enable row level security;
create policy "avis : lecture par l'auteur ou la personne notée"
  on public.reviews for select to authenticated
  using (author_id = (select auth.uid()) or target_id = (select auth.uid()));
-- écriture uniquement via leave_review()

create function public.leave_review(p_request_id uuid, p_rating int, p_comment text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  r public.requests;
  traveler uuid;
  target uuid;
  clean text := nullif(trim(private.soften(left(p_comment, 280))), '');
begin
  select * into r from public.requests where id = p_request_id;
  select traveler_id into traveler from public.trips where id = r.trip_id;
  if r.id is null or r.status <> 'livree' or me not in (r.sender_id, traveler) then
    raise exception 'Un avis se laisse une fois le document arrivé';
  end if;
  if p_rating not between 1 and 5 then
    raise exception 'Note entre 1 et 5';
  end if;
  target := case when me = r.sender_id then traveler else r.sender_id end;

  begin
    insert into public.reviews (request_id, author_id, target_id, rating, comment)
    values (p_request_id, me, target, p_rating, clean);
  exception when unique_violation then
    raise exception 'Vous avez déjà laissé un avis pour ce document';
  end;
  update public.profiles set rating_sum = rating_sum + p_rating, rating_count = rating_count + 1 where id = target;

  perform private.notify(target, 'avis_recu', p_request_id,
    '⭐ Nouvel avis : ' || p_rating || '/5',
    coalesce('« ' || clean || ' »', 'Merci pour ce service rendu !'), false);
end;
$$;

-- ---------- 3. Blocage et signalement ------------------------------------
create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);
alter table public.blocks enable row level security;
create policy "blocage : lecture des siens"
  on public.blocks for select to authenticated using (blocker_id = (select auth.uid()));

create function private.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.blocks
                  where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;

-- L'autre participant d'une demande (jamais d'identifiant exposé à l'app)
create function private.counterpart(p_request_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select case when r.sender_id = (select auth.uid()) then t.traveler_id
              when t.traveler_id = (select auth.uid()) then r.sender_id end
    from public.requests r join public.trips t on t.id = r.trip_id
   where r.id = p_request_id;
$$;

create function public.block_user(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  other uuid := private.counterpart(p_request_id);
begin
  if other is null then raise exception 'Action impossible'; end if;
  if exists (select 1 from public.requests r join public.trips t on t.id = r.trip_id
              where r.status = 'remise'
                and ((r.sender_id = me and t.traveler_id = other) or (r.sender_id = other and t.traveler_id = me))) then
    raise exception 'Un document est en cours de transport entre vous : écrivez-nous plutôt (Profil › Un problème ?)';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (me, other) on conflict do nothing;
  -- Demandes en cours annulées, sans notification (la personne bloquée n'est pas prévenue)
  perform set_config('papeles.silent', 'on', true);
  update public.requests r set status = 'annulee', updated_at = now()
    from public.trips t
   where t.id = r.trip_id and r.status in ('en_attente', 'acceptee')
     and ((r.sender_id = me and t.traveler_id = other) or (r.sender_id = other and t.traveler_id = me));
  perform set_config('papeles.silent', '', true);
end;
$$;

create function public.unblock_user(p_request_id uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.blocks where blocker_id = (select auth.uid()) and blocked_id = private.counterpart(p_request_id);
$$;

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid not null references public.profiles (id) on delete cascade,
  request_id  uuid references public.requests (id) on delete set null,
  reason      text not null check (reason in ('comportement', 'contenu_suspect', 'faux_profil', 'spam', 'autre')),
  details     text check (char_length(details) <= 1000),
  status      text not null default 'nouveau' check (status in ('nouveau', 'traite')),
  created_at  timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy "signalement : lecture des siens"
  on public.reports for select to authenticated using (reporter_id = (select auth.uid()));

create function public.report_user(p_request_id uuid, p_reason text, p_details text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  other uuid := private.counterpart(p_request_id);
begin
  if other is null then raise exception 'Action impossible'; end if;
  if (select count(*) from public.reports where reporter_id = (select auth.uid())
       and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'Vous avez déjà fait plusieurs signalements aujourd''hui : écrivez-nous directement';
  end if;
  insert into public.reports (reporter_id, reported_id, request_id, reason, details)
  values ((select auth.uid()), other, p_request_id, p_reason, nullif(trim(left(p_details, 1000)), ''));
end;
$$;

-- Notifications de demande : rien pendant un blocage (papeles.silent)
create or replace function private.notify(p_user uuid, p_kind text, p_request uuid, p_title text, p_body text,
                                          p_email boolean default true)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('papeles.silent', true) = 'on' then return; end if;
  insert into public.notifications (user_id, kind, request_id, title, body, send_email)
  values (p_user, p_kind, p_request, p_title, p_body, p_email);
end;
$$;

-- Le blocage empêche les nouvelles demandes et les messages
create or replace function private.can_request_trip(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips t
                 join public.profiles p on p.id = (select auth.uid())
                 where t.id = p_trip_id
                   and t.status = 'ouvert'
                   and t.travel_date >= current_date
                   and t.traveler_id <> (select auth.uid())
                   and p.first_name <> ''
                   and not private.is_blocked(t.traveler_id, (select auth.uid())));
$$;

create or replace function private.can_write_request(p_request_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.requests r
    join public.trips t on t.id = r.trip_id
    where r.id = p_request_id
      and r.status in ('acceptee', 'remise')
      and (r.sender_id = (select auth.uid()) or t.traveler_id = (select auth.uid()))
      and not private.is_blocked(r.sender_id, t.traveler_id)
  );
$$;

-- ---------- 4. Alertes de trajet -----------------------------------------
create table public.trip_alerts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  from_city  text check (char_length(from_city) <= 60),   -- null = toutes les villes de départ
  to_city    text check (char_length(to_city) <= 60),     -- null = tout le pays
  to_country text not null check (to_country in ('Algérie', 'Maroc', 'Tunisie')),
  created_at timestamptz not null default now(),
  unique nulls not distinct (user_id, from_city, to_city, to_country)
);
create index trip_alerts_match_idx on public.trip_alerts (to_country, to_city);
alter table public.trip_alerts enable row level security;

create function private.my_alert_count()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.trip_alerts where user_id = (select auth.uid());
$$;

create policy "alerte : lecture des siennes"
  on public.trip_alerts for select to authenticated using (user_id = (select auth.uid()));
create policy "alerte : création (10 max)"
  on public.trip_alerts for insert to authenticated
  with check (user_id = (select auth.uid()) and private.my_alert_count() < 10);
create policy "alerte : suppression des siennes"
  on public.trip_alerts for delete to authenticated using (user_id = (select auth.uid()));
revoke update on public.trip_alerts from authenticated;

create function private.on_trip_created_alerts()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  a record;
  who text;
  recent boolean;
begin
  select initials into who from public.profiles where id = new.traveler_id;
  for a in
    select distinct user_id from public.trip_alerts
     where to_country = new.to_country
       and (to_city is null or to_city = new.to_city)
       and (from_city is null or from_city = new.from_city)
       and user_id <> new.traveler_id
       and not private.is_blocked(user_id, new.traveler_id)
  loop
    -- au plus un e-mail d'alerte par 24 h et par personne (la push, elle, part à chaque fois)
    select exists (select 1 from public.notifications n
                    where n.user_id = a.user_id and n.kind = 'alerte_trajet' and n.send_email
                      and n.created_at > now() - interval '24 hours') into recent;
    perform private.notify(a.user_id, 'alerte_trajet', null,
      '🔔 Un voyageur part vers ' || new.to_city,
      who || ' · ' || new.from_city || ' → ' || new.to_city || ', le ' || to_char(new.travel_date, 'DD/MM')
        || coalesce(' à ' || to_char(new.departure_time, 'HH24"h"MI'), '')
        || '. Demandez-lui de porter votre document !', not recent);
  end loop;
  return new;
end;
$$;

create trigger on_trip_created_alerts
  after insert on public.trips
  for each row when (new.status = 'ouvert')
  execute function private.on_trip_created_alerts();

-- ---------- Vues enrichies (colonnes ajoutées en fin de vue) ------------
create or replace view public.trip_search as
select t.id,
       t.from_city, t.from_country, t.to_city, t.to_country,
       t.travel_date, t.mode, t.capacity_pages, t.notes,
       p.initials  as traveler_initials,
       p.verified  as traveler_verified,
       (t.traveler_id = (select auth.uid())) as is_mine,
       t.departure_time,
       case when p.rating_count > 0 then round(p.rating_sum::numeric / p.rating_count, 1) end as traveler_rating,
       p.rating_count as traveler_reviews,
       p.deliveries   as traveler_deliveries,
       p.created_at   as traveler_since
  from public.trips t
  join public.profiles p on p.id = t.traveler_id
 where t.status = 'ouvert'
   and t.travel_date >= current_date
   and not private.is_blocked(t.traveler_id, (select auth.uid()));

create or replace view public.my_requests as
select r.id, r.trip_id, r.description, r.pages, r.status, r.created_at, r.updated_at,
       case when r.sender_id = (select auth.uid()) then 'envoyee' else 'recue' end as direction,
       t.from_city, t.to_city, t.travel_date, t.mode,
       case when r.meeting_confirmed or r.status in ('remise', 'livree')
            then cp.first_name || ' ' || upper(left(cp.last_name, 1)) || '.'
            else cp.initials end as counterpart_name,
       cp.verified as counterpart_verified,
       r.meeting_place,
       r.meeting_at,
       (r.meeting_proposed_by = (select auth.uid())) as meeting_proposed_by_me,
       r.meeting_confirmed,
       t.departure_time,
       t.status as trip_status,
       case when cp.rating_count > 0 then round(cp.rating_sum::numeric / cp.rating_count, 1) end as counterpart_rating,
       cp.rating_count as counterpart_reviews,
       cp.deliveries   as counterpart_deliveries,
       (select v.rating from public.reviews v where v.request_id = r.id and v.author_id = (select auth.uid())) as my_review_rating,
       exists (select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = cp.id) as counterpart_blocked,
       (select max(m.created_at) from public.messages m where m.request_id = r.id) as last_message_at,
       (select count(*)::int from public.notifications n
         where n.user_id = (select auth.uid()) and n.request_id = r.id and n.kind = 'message' and n.read_at is null) as unread_count,
       (select left(coalesce(m.body, case when m.photo_path is not null or m.photo_deleted_at is not null then '📷 Photo'
                                          when m.attachment_type = 'audio' then '🎤 Message vocal'
                                          when m.attachment_type = 'pdf' then '📄 ' || coalesce(m.attachment_name, 'PDF') end), 90)
          from public.messages m where m.request_id = r.id order by m.created_at desc limit 1) as last_message
  from public.requests r
  join public.trips t on t.id = r.trip_id
  join public.profiles cp
    on cp.id = case when r.sender_id = (select auth.uid()) then t.traveler_id else r.sender_id end
 where r.sender_id = (select auth.uid())
    or t.traveler_id = (select auth.uid());

-- Mes statistiques (Profil)
create function public.my_stats(out rating numeric, out reviews int, out deliveries int, out member_since timestamptz)
language sql stable security definer set search_path = '' as $$
  select case when rating_count > 0 then round(rating_sum::numeric / rating_count, 1) end,
         rating_count, deliveries, created_at
    from public.profiles where id = (select auth.uid());
$$;

-- Index pour la boîte de messages (dernier message / non-lus par demande)
create index if not exists messages_request_created_idx on public.messages (request_id, created_at desc);
create index if not exists notifications_unread_request_idx on public.notifications (user_id, request_id) where read_at is null;

-- ---------- Droits ---------------------------------------------------------
revoke execute on function public.leave_review(uuid, int, text), public.block_user(uuid), public.unblock_user(uuid),
  public.report_user(uuid, text, text), public.my_stats() from public, anon;
grant execute on function public.leave_review(uuid, int, text), public.block_user(uuid), public.unblock_user(uuid),
  public.report_user(uuid, text, text), public.my_stats() to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_blocked(uuid, uuid), private.my_alert_count(), private.can_request_trip(uuid),
  private.can_write_request(uuid) to authenticated;
revoke execute on function private.count_delivery(), private.on_trip_created_alerts(), private.counterpart(uuid),
  private.notify(uuid, text, uuid, text, text, boolean) from authenticated;
