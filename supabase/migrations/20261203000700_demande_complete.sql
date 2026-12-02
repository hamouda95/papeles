-- =====================================================================
-- Sprint A (tests utilisateurs du 02/12)
-- 1. Demande complète : qui récupère à l'arrivée, ville finale, date limite,
--    message au voyageur (jusqu'ici tout finissait dans « Quel document ? »).
-- 2. La recherche sait si j'ai déjà une demande en cours sur un trajet,
--    pour afficher « Demande envoyée » au lieu d'une erreur après saisie.
-- =====================================================================

alter table public.requests
  add column recipient_name text check (char_length(recipient_name) <= 60),
  add column final_city     text check (char_length(final_city) <= 60),
  add column deliver_by     date,
  add column message        text check (char_length(message) <= 500);

grant insert (recipient_name, final_city, deliver_by, message) on public.requests to authenticated;

-- Modération étendue aux nouveaux champs + date limite non passée
create or replace function private.moderate_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.mentions_forbidden_item(new.description) or private.mentions_forbidden_item(new.message) then
    raise exception 'Papeles transporte uniquement des documents papier (actes, procurations, diplômes, dossiers…).';
  end if;
  if tg_op = 'INSERT' and new.deliver_by is not null and new.deliver_by < current_date then
    raise exception 'La date limite est déjà passée.';
  end if;
  new.description    := private.soften(new.description);
  new.message        := nullif(trim(private.soften(new.message)), '');
  new.recipient_name := nullif(trim(private.soften(new.recipient_name)), '');
  new.final_city     := nullif(trim(private.soften(new.final_city)), '');
  return new;
end;
$$;
drop trigger before_request_moderate on public.requests;
create trigger before_request_moderate
  before insert or update of description, message, recipient_name, final_city on public.requests
  for each row execute function private.moderate_request();

-- Recherche : statut de MA demande en cours sur chaque trajet (null = aucune)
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
       p.created_at   as traveler_since,
       (select r.status from public.requests r
         where r.trip_id = t.id and r.sender_id = (select auth.uid())
           and r.status in ('en_attente', 'acceptee', 'remise')
         limit 1) as my_request_status
  from public.trips t
  join public.profiles p on p.id = t.traveler_id
 where t.status = 'ouvert'
   and t.travel_date >= current_date
   and not private.is_blocked(t.traveler_id, (select auth.uid()));

-- Mes demandes : les nouveaux champs, visibles des deux participants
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
          from public.messages m where m.request_id = r.id order by m.created_at desc limit 1) as last_message,
       r.recipient_name,
       r.final_city,
       r.deliver_by,
       r.message,
       cp.created_at as counterpart_since
  from public.requests r
  join public.trips t on t.id = r.trip_id
  join public.profiles cp
    on cp.id = case when r.sender_id = (select auth.uid()) then t.traveler_id else r.sender_id end
 where r.sender_id = (select auth.uid())
    or t.traveler_id = (select auth.uid());
