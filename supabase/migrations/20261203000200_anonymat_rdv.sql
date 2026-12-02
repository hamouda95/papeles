-- =====================================================================
-- Anonymat jusqu'au rendez-vous (demande du 02/12)
-- Papeles ne demande ni photo ni sexe. Pour qu'on choisisse sur le trajet
-- et pas sur la personne, chacun ne voit que les initiales de l'autre
-- (« K. S. ») jusqu'à ce que le rendez-vous soit confirmé ; le prénom
-- n'apparaît qu'à ce moment-là, pour se retrouver sur place.
-- (Avant : le prénom apparaissait dès l'acceptation de la demande.)
-- =====================================================================

-- Vue des demandes : prénom seulement une fois le rendez-vous confirmé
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
       t.status as trip_status
  from public.requests r
  join public.trips t on t.id = r.trip_id
  join public.profiles cp
    on cp.id = case when r.sender_id = (select auth.uid()) then t.traveler_id else r.sender_id end
 where r.sender_id = (select auth.uid())
    or t.traveler_id = (select auth.uid());

-- Notification « demande acceptée » : initiales du voyageur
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
          '✅ ' || private.display_name(t.traveler_id, false) || ' accepte votre demande',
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

-- Notifications de message : initiales tant que le rendez-vous n'est pas confirmé
create or replace function private.on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
  traveler uuid;
  recipient uuid;
  recent boolean;
  preview text;
begin
  select * into r from public.requests where id = new.request_id;
  select traveler_id into traveler from public.trips where id = r.trip_id;
  recipient := case when new.author_id = r.sender_id then traveler else r.sender_id end;

  if new.is_system then
    if new.body like '📍%' then
      select exists (
        select 1 from public.notifications n
         where n.user_id = recipient and n.request_id = r.id and n.kind = 'rdv_propose'
           and n.send_email and n.created_at > now() - interval '30 minutes'
      ) into recent;
      perform private.notify(recipient, 'rdv_propose', r.id, '📍 Rendez-vous proposé', substr(new.body, 3), not recent);
    elsif new.body like '✅ Rendez-vous%' then
      perform private.notify(recipient, 'rdv_confirme', r.id, '✅ Rendez-vous confirmé', 'Retrouvez les détails dans la conversation.');
    end if;
    return new;
  end if;

  preview := case
    when new.attachment_type = 'audio' then '🎤 Message vocal'
    when new.attachment_type = 'pdf' then '📄 ' || coalesce(new.attachment_name, 'Document PDF')
    when new.photo_path is not null and new.body is null then '📷 Photo'
    else left(new.body, 140)
  end;

  -- Un e-mail au plus toutes les 30 min par conversation, que les messages soient lus ou non
  select exists (
    select 1 from public.notifications n
     where n.user_id = recipient and n.request_id = r.id and n.kind = 'message'
       and n.send_email and n.created_at > now() - interval '30 minutes'
  ) into recent;

  perform private.notify(recipient, 'message', r.id,
    '💬 ' || private.display_name(new.author_id, r.meeting_confirmed or r.status in ('remise', 'livree')), preview, not recent);
  return new;
end;
$$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function private.on_request_change(), private.on_message() from authenticated;
