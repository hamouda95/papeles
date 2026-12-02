-- =====================================================================
-- Écritures sûres (suite aux tests du 02/12)
-- 1. À la création d'une demande ou d'un message, seules les colonnes
--    utiles sont acceptées (plus de rendez-vous « confirmé » forgé, ni de
--    date de message antidatée) ; une demande ne dépasse pas la capacité.
-- 2. On peut redemander un trajet après une annulation ou un refus.
-- 3. Trajets : plus de suppression ; seuls statut, notes, capacité et
--    heure sont modifiables. Annuler un trajet annule ses demandes et
--    prévient les expéditeurs ; impossible si un document est déjà remis.
-- 4. Rendez-vous : jamais après le départ (moins 2 h) ; on ne confirme
--    que la proposition qu'on a vue.
-- 5. Le badge « vérifié » disparaît si le nom change ; noms ≤ 50 caractères.
-- 6. La remise exige une vraie photo déposée dans le stockage.
-- =====================================================================

-- ---------- 1. Colonnes autorisées à la création --------------------
revoke insert on public.requests from authenticated;
grant insert (trip_id, sender_id, description, pages) on public.requests to authenticated;

revoke insert on public.messages from authenticated;
grant insert (request_id, author_id, body, photo_path, attachment_path, attachment_type,
              attachment_name, attachment_size, attachment_duration_ms) on public.messages to authenticated;

create function private.check_request_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  cap int;
begin
  select capacity_pages into cap from public.trips where id = new.trip_id;
  if cap is not null and new.pages > cap then
    raise exception 'Ce voyageur prend au maximum % pages', cap;
  end if;
  return new;
end;
$$;

create trigger before_request_insert
  before insert on public.requests
  for each row execute function private.check_request_insert();

-- ---------- 2. Redemander après annulation / refus -------------------
alter table public.requests drop constraint if exists requests_trip_id_sender_id_key;
create unique index requests_one_active_per_trip
  on public.requests (trip_id, sender_id)
  where status in ('en_attente', 'acceptee', 'remise');

-- ---------- 3. Trajets protégés ---------------------------------------
drop policy "trajet : le voyageur gère ses trajets" on public.trips;

create policy "trajet : lecture de ses trajets"
  on public.trips for select to authenticated
  using (traveler_id = (select auth.uid()));

create policy "trajet : création de ses trajets"
  on public.trips for insert to authenticated
  with check (traveler_id = (select auth.uid()) and travel_date >= current_date);

create policy "trajet : modification de ses trajets"
  on public.trips for update to authenticated
  using (traveler_id = (select auth.uid()))
  with check (traveler_id = (select auth.uid()));

revoke update, delete on public.trips from authenticated;
grant update (status, notes, capacity_pages, departure_time) on public.trips to authenticated;

create function private.guard_trip_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'annule' and new.status <> 'annule' then
    raise exception 'Un trajet annulé ne peut pas être rouvert : publiez-en un nouveau';
  end if;
  if new.status = 'annule' and old.status <> 'annule'
     and exists (select 1 from public.requests where trip_id = new.id and status = 'remise') then
    raise exception 'Vous avez un document en main : remettez-le ou contactez l''expéditeur avant d''annuler';
  end if;
  return new;
end;
$$;

create trigger before_trip_update
  before update on public.trips
  for each row execute function private.guard_trip_update();

-- Trajet annulé : ses demandes actives sont annulées (l'expéditeur est prévenu)
create function private.on_trip_cancelled()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'annule' and old.status <> 'annule' then
    perform set_config('papeles.cancelled_by_trip', 'on', true);
    update public.requests
       set status = 'annulee', updated_at = now()
     where trip_id = new.id and status in ('en_attente', 'acceptee');
    perform set_config('papeles.cancelled_by_trip', '', true);
  end if;
  return new;
end;
$$;

create trigger after_trip_cancelled
  after update of status on public.trips
  for each row execute function private.on_trip_cancelled();

-- Notifications de demande : une annulation venant du trajet prévient l'expéditeur
create or replace function private.on_request_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  t public.trips;
  route text;
begin
  select * into t from public.trips where id = new.trip_id;
  route := t.from_city || ' → ' || t.to_city || ', le ' || to_char(t.travel_date, 'DD/MM');

  if tg_op = 'INSERT' then
    perform private.notify(t.traveler_id, 'demande_recue', new.id,
      '📩 Nouvelle demande de ' || private.display_name(new.sender_id, false),
      new.description || ' (' || new.pages || ' p.) · ' || route);
    return new;
  end if;

  if new.status is distinct from old.status then
    case new.status
      when 'acceptee' then
        perform private.notify(new.sender_id, 'demande_acceptee', new.id,
          '✅ ' || private.display_name(t.traveler_id, true) || ' accepte votre demande',
          'Fixez le lieu de rendez-vous dans la conversation. ' || route);
      when 'refusee' then
        perform private.notify(new.sender_id, 'demande_refusee', new.id,
          'Demande non retenue',
          'Le voyageur ne peut pas prendre votre document pour le trajet ' || route || '. Cherchez un autre voyageur.');
      when 'annulee' then
        if current_setting('papeles.cancelled_by_trip', true) = 'on' then
          perform private.notify(new.sender_id, 'trajet_annule', new.id,
            'Trajet annulé', 'Le voyageur a annulé son trajet ' || route
            || '. Votre demande est annulée : cherchez un autre voyageur.');
        else
          perform private.notify(t.traveler_id, 'demande_annulee', new.id,
            'Demande annulée', 'L''expéditeur a annulé sa demande pour le trajet ' || route || '.');
        end if;
      when 'remise' then
        perform private.notify(new.sender_id, 'document_remis', new.id,
          '📦 Document récupéré', 'Le voyageur a votre document. Bon voyage à lui ! ' || route);
      when 'livree' then
        perform private.notify(t.traveler_id, 'document_livre', new.id,
          '🎉 Livraison confirmée', 'Le document est bien arrivé. Merci pour ce service rendu !');
      else null;
    end case;
  end if;
  return new;
end;
$$;

-- ---------- 4. Rendez-vous ---------------------------------------------
-- Heure limite = départ moins 2 h (heure de Paris) ; sans heure : fin de la veille
create function private.meeting_deadline(p_request_id uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case
    when t.departure_time is not null
      then ((t.travel_date + t.departure_time) at time zone 'Europe/Paris') - interval '2 hours'
    else ((t.travel_date + time '23:59') at time zone 'Europe/Paris')
  end
  from public.requests r join public.trips t on t.id = r.trip_id
  where r.id = p_request_id;
$$;

create or replace function public.propose_meeting(p_request_id uuid, p_place text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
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
   where id = p_request_id and status = 'acceptee';
  if not found then
    raise exception 'Le rendez-vous se fixe une fois la demande acceptée';
  end if;

  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, (select auth.uid()),
          '📍 Rendez-vous proposé : ' || trim(p_place) || ', le '
          || to_char(p_at at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI'), true);
end;
$$;

-- On ne confirme que la proposition affichée (si elle a changé entre-temps : erreur)
drop function public.confirm_meeting(uuid);
create function public.confirm_meeting(p_request_id uuid, p_expected_at timestamptz default null,
                                       p_expected_place text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_expected_at is not null and exists (
       select 1 from public.requests
        where id = p_request_id
          and (meeting_at is distinct from p_expected_at
               or (p_expected_place is not null and meeting_place is distinct from trim(p_expected_place)))) then
    raise exception 'La proposition vient de changer : vérifiez le nouveau lieu ou la nouvelle heure';
  end if;

  update public.requests
     set meeting_confirmed = true, updated_at = now()
   where id = p_request_id
     and status = 'acceptee'
     and meeting_place is not null
     and meeting_confirmed = false
     and meeting_proposed_by <> (select auth.uid())
     and private.is_request_participant(p_request_id);
  if not found then
    raise exception 'Rien à confirmer';
  end if;

  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, (select auth.uid()), '✅ Rendez-vous confirmé.', true);
end;
$$;

revoke execute on function public.confirm_meeting(uuid, timestamptz, text) from public, anon;
grant execute on function public.confirm_meeting(uuid, timestamptz, text) to authenticated;

-- ---------- 5. Badge vérifié et noms -----------------------------------
alter table public.profiles
  add constraint profiles_first_name_len check (char_length(first_name) <= 50),
  add constraint profiles_last_name_len check (char_length(last_name) <= 50);

create function private.reset_verified_on_rename()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.verified and (new.first_name is distinct from old.first_name
                       or new.last_name is distinct from old.last_name) then
    new.verified := false;
  end if;
  return new;
end;
$$;

create trigger before_profile_rename
  before update of first_name, last_name on public.profiles
  for each row execute function private.reset_verified_on_rename();

-- ---------- 6. Remise : la photo doit exister dans le stockage ---------
create or replace function public.mark_handed_over(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_traveler uuid;
begin
  select t.traveler_id into v_traveler
    from public.requests r join public.trips t on t.id = r.trip_id
   where r.id = p_request_id and r.status = 'acceptee';

  if v_traveler is null or v_traveler <> (select auth.uid()) then
    raise exception 'Action impossible sur cette demande';
  end if;
  if not exists (select 1 from public.messages m
                   join storage.objects o on o.bucket_id = 'remises' and o.name = m.photo_path
                  where m.request_id = p_request_id
                    and m.author_id = v_traveler) then
    raise exception 'Envoyez d''abord la photo du contenu de l''enveloppe';
  end if;

  update public.requests set status = 'remise', updated_at = now() where id = p_request_id;
  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, v_traveler, 'Le voyageur a récupéré le document.', true);
end;
$$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function private.check_request_insert(), private.guard_trip_update(),
  private.on_trip_cancelled(), private.reset_verified_on_rename() from authenticated;

-- ---------- 7. Vue des demandes : heure de départ et état du trajet ----
-- (pour proposer des créneaux de rendez-vous avant le départ, et afficher un trajet annulé)
create or replace view public.my_requests as
select r.id, r.trip_id, r.description, r.pages, r.status, r.created_at, r.updated_at,
       case when r.sender_id = (select auth.uid()) then 'envoyee' else 'recue' end as direction,
       t.from_city, t.to_city, t.travel_date, t.mode,
       case when r.status in ('acceptee', 'remise', 'livree')
            then cp.first_name || ' ' || upper(left(cp.last_name, 1)) || '.'
            else cp.initials end as counterpart_name,
       cp.verified as counterpart_verified,
       r.meeting_place,
       r.meeting_at,
       (r.meeting_proposed_by = (select auth.uid())) as meeting_proposed_by_me,
       r.meeting_confirmed,
       t.departure_time,
       t.status as trip_status
  from public.requests r
  join public.trips t on t.id = r.trip_id
  join public.profiles cp
    on cp.id = case when r.sender_id = (select auth.uid()) then t.traveler_id else r.sender_id end
 where r.sender_id = (select auth.uid())
    or t.traveler_id = (select auth.uid());
