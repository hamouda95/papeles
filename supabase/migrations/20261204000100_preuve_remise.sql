-- =====================================================================
-- Sprint 2 : preuve de remise et suivi par le destinataire
-- 1. Code de remise : l'expéditeur le montre au rendez-vous, le voyageur
--    le saisit (avec la photo du contenu) pour passer à « remis ».
-- 2. Code de livraison et lien de suivi pour le destinataire (sans compte) :
--    le voyageur saisit son code à l'arrivée, ou le destinataire confirme
--    lui-même la réception depuis la page de suivi.
-- 3. Signalement « document perdu ou non livré ».
-- 4. Tâches automatiques (toutes les 15 min) : demandes expirées au départ,
--    rappels de rendez-vous (veille et 2 h avant), relance « le document
--    est-il arrivé ? », purge de rattrapage des fichiers.
-- =====================================================================

create function private.new_code()
returns text language sql volatile set search_path = '' as $$
  select lpad((floor(random() * 1000000))::int::text, 6, '0');
$$;

alter table public.requests
  add column handover_code   text not null default private.new_code(),
  add column delivery_code   text not null default private.new_code(),
  add column track_token     uuid not null default gen_random_uuid(),
  add column delivered_by    text check (delivered_by in ('expediteur', 'code', 'destinataire')),
  add column delivered_at    timestamptz,
  add column reminder_1d_at  timestamptz,
  add column reminder_2h_at  timestamptz,
  add column delivery_nudge_at timestamptz;
create unique index requests_track_token_idx on public.requests (track_token);

-- Les codes ne se lisent jamais dans la table : seulement via my_request_codes()
-- (réservée à l'expéditeur) et la page de suivi (réservée au détenteur du lien).
revoke select on public.requests from authenticated;
grant select (id, trip_id, sender_id, description, pages, status, created_at, updated_at,
              meeting_place, meeting_at, meeting_proposed_by, meeting_confirmed,
              recipient_name, final_city, deliver_by, message, delivered_by, delivered_at)
  on public.requests to authenticated;

-- ---------- Codes : essais limités ---------------------------------------
create table private.code_attempts (
  request_id uuid not null,
  kind       text not null,
  at         timestamptz not null default now()
);
create index code_attempts_idx on private.code_attempts (request_id, kind, at);

-- Renvoie null si le code est bon, sinon le message à afficher. Ne lève pas
-- d'erreur pour un mauvais code : l'essai raté doit rester enregistré.
create function private.check_code(p_request_id uuid, p_kind text, p_given text, p_expected text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  failed int;
  left_ int;
begin
  select count(*) into failed from private.code_attempts
   where request_id = p_request_id and kind = p_kind and at > now() - interval '1 hour';
  if failed >= 5 then
    return 'Trop d''essais : réessayez dans une heure.';
  end if;
  if coalesce(regexp_replace(p_given, '\D', '', 'g'), '') = p_expected then
    return null;
  end if;
  insert into private.code_attempts (request_id, kind) values (p_request_id, p_kind);
  left_ := 4 - failed;
  return case when left_ = 0 then 'Code incorrect. Trop d''essais : réessayez dans une heure.'
              when left_ = 1 then 'Code incorrect (1 essai restant).'
              else 'Code incorrect (' || left_ || ' essais restants).' end;
end;
$$;

-- Expéditeur : son code de remise, le code et le lien de suivi du destinataire
create function public.my_request_codes(p_request_id uuid)
returns table (handover_code text, delivery_code text, track_token uuid)
language sql stable security definer set search_path = '' as $$
  select r.handover_code, r.delivery_code, r.track_token
    from public.requests r
   where r.id = p_request_id and r.sender_id = (select auth.uid())
     and r.status in ('acceptee', 'remise');
$$;

-- ---------- 1. Remise avec le code de l'expéditeur -----------------------
drop function public.mark_handed_over(uuid);
-- Renvoie null si la remise est validée, sinon le message (mauvais code)
create function public.mark_handed_over(p_request_id uuid, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_traveler uuid;
  v_code text;
  v_err text;
begin
  select t.traveler_id, r.handover_code into v_traveler, v_code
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
  v_err := private.check_code(p_request_id, 'remise', p_code, v_code);
  if v_err is not null then return v_err; end if;

  update public.requests set status = 'remise', updated_at = now() where id = p_request_id;
  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, v_traveler, 'Le voyageur a récupéré le document (code de remise vérifié).', true);
  return null;
end;
$$;

-- ---------- 2. Livraison -------------------------------------------------
-- a) l'expéditeur confirme (il a eu le destinataire au téléphone, par exemple)
create or replace function public.mark_delivered(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.requests
     set status = 'livree', delivered_by = 'expediteur', delivered_at = now(), updated_at = now()
   where id = p_request_id
     and sender_id = (select auth.uid())
     and status = 'remise';
  if not found then
    raise exception 'Action impossible sur cette demande';
  end if;
  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, (select auth.uid()), 'Document bien arrivé. Merci !', true);
end;
$$;

-- b) le voyageur saisit le code que lui donne le destinataire
create function public.deliver_with_code(p_request_id uuid, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_traveler uuid;
  v_sender uuid;
  v_code text;
  v_err text;
begin
  select t.traveler_id, r.sender_id, r.delivery_code into v_traveler, v_sender, v_code
    from public.requests r join public.trips t on t.id = r.trip_id
   where r.id = p_request_id and r.status = 'remise';
  if v_traveler is null or v_traveler <> (select auth.uid()) then
    raise exception 'Action impossible sur cette demande';
  end if;
  v_err := private.check_code(p_request_id, 'livraison', p_code, v_code);
  if v_err is not null then return v_err; end if;

  update public.requests
     set status = 'livree', delivered_by = 'code', delivered_at = now(), updated_at = now()
   where id = p_request_id;
  insert into public.messages (request_id, author_id, body, is_system)
  values (p_request_id, v_traveler, 'Document remis au destinataire (code de livraison vérifié).', true);
  perform private.notify(v_sender, 'document_livre', p_request_id,
    '🎉 Document arrivé', 'Le voyageur a remis le document au destinataire, qui a donné son code.');
  return null;
end;
$$;

-- c) page de suivi du destinataire (sans compte, avec le lien secret)
create function public.track_request(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'status', r.status,
    'from_city', t.from_city, 'to_city', t.to_city, 'travel_date', t.travel_date, 'mode', t.mode,
    'recipient_name', r.recipient_name, 'final_city', r.final_city,
    'description', r.description, 'pages', r.pages,
    'traveler', tp.initials,
    'delivery_code', case when r.status in ('acceptee', 'remise') then r.delivery_code end,
    'delivered_at', r.delivered_at, 'delivered_by', r.delivered_by)
    from public.requests r
    join public.trips t on t.id = r.trip_id
    join public.profiles tp on tp.id = t.traveler_id
   where r.track_token = p_token
     and r.status in ('acceptee', 'remise', 'livree');
$$;

create function public.track_confirm(p_token uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.requests;
begin
  select * into r from public.requests where track_token = p_token;
  if r.id is null or r.status <> 'remise' then
    raise exception 'Ce document ne peut pas être confirmé pour l''instant.';
  end if;
  update public.requests
     set status = 'livree', delivered_by = 'destinataire', delivered_at = now(), updated_at = now()
   where id = r.id;
  insert into public.messages (request_id, author_id, body, is_system)
  values (r.id, r.sender_id, 'Le destinataire a confirmé la réception du document.', true);
  perform private.notify(r.sender_id, 'document_livre', r.id,
    '🎉 Document arrivé', coalesce(r.recipient_name, 'Le destinataire') || ' a confirmé la réception.');
  return public.track_request(p_token);
end;
$$;

-- ---------- 3. Document perdu ou non livré --------------------------------
alter table public.reports drop constraint reports_reason_check;
alter table public.reports add constraint reports_reason_check
  check (reason in ('comportement', 'contenu_suspect', 'faux_profil', 'spam', 'document_perdu', 'autre'));

-- ---------- 4. Tâches automatiques ---------------------------------------
create function private.scheduled_jobs()
returns void language plpgsql security definer set search_path = '' as $$
declare
  rec record;
  today date := (now() at time zone 'Europe/Paris')::date;
begin
  -- a) Demandes restées sans réponse au départ du voyageur
  for rec in
    select r.id, r.sender_id, t.from_city, t.to_city
      from public.requests r join public.trips t on t.id = r.trip_id
     where r.status = 'en_attente' and t.travel_date < today
     limit 200
  loop
    perform set_config('papeles.silent', 'on', true);
    update public.requests set status = 'annulee', updated_at = now() where id = rec.id;
    perform set_config('papeles.silent', 'off', true);
    perform private.notify(rec.sender_id, 'demande_expiree', rec.id, 'Demande expirée',
      'Le voyageur ' || rec.from_city || ' → ' || rec.to_city
      || ' est parti sans répondre. Cherchez un autre voyageur ou créez une alerte.');
  end loop;

  -- b) Rappel la veille du rendez-vous
  for rec in
    select r.id, r.sender_id, t.traveler_id, r.meeting_place, r.meeting_at
      from public.requests r join public.trips t on t.id = r.trip_id
     where r.status = 'acceptee' and r.meeting_confirmed and r.reminder_1d_at is null
       and r.meeting_at between now() + interval '18 hours' and now() + interval '30 hours'
  loop
    update public.requests set reminder_1d_at = now() where id = rec.id;
    perform private.notify(u, 'rappel_rdv', rec.id, 'Rendez-vous demain',
      rec.meeting_place || ', ' || to_char(rec.meeting_at at time zone 'Europe/Paris', 'DD/MM à HH24"h"MI')
      || '. Enveloppe ouverte, lieu public.', false)
      from unnest(array[rec.sender_id, rec.traveler_id]) as u;
  end loop;

  -- c) Rappel 2 h avant
  for rec in
    select r.id, r.sender_id, t.traveler_id, r.meeting_place, r.meeting_at
      from public.requests r join public.trips t on t.id = r.trip_id
     where r.status = 'acceptee' and r.meeting_confirmed and r.reminder_2h_at is null
       and r.meeting_at between now() and now() + interval '2 hours 15 minutes'
  loop
    update public.requests set reminder_2h_at = now() where id = rec.id;
    perform private.notify(rec.sender_id, 'rappel_rdv', rec.id, 'Rendez-vous dans 2 h',
      rec.meeting_place || '. Pensez à votre code de remise : il est dans la conversation.', false);
    perform private.notify(rec.traveler_id, 'rappel_rdv', rec.id, 'Rendez-vous dans 2 h',
      rec.meeting_place || '. Vérifiez l''enveloppe ouverte, photographiez le contenu, puis saisissez le code de l''expéditeur.', false);
  end loop;

  -- d) Document en route depuis 3 jours après le voyage : « est-il arrivé ? »
  for rec in
    select r.id, r.sender_id, t.traveler_id
      from public.requests r join public.trips t on t.id = r.trip_id
     where r.status = 'remise' and r.delivery_nudge_at is null and t.travel_date < today - 3
  loop
    update public.requests set delivery_nudge_at = now() where id = rec.id;
    perform private.notify(rec.sender_id, 'relance_livraison', rec.id, 'Le document est-il arrivé ?',
      'Confirmez la réception dans la conversation. S''il y a un problème, signalez-le depuis le menu ⋯.');
    perform private.notify(rec.traveler_id, 'relance_livraison', rec.id, 'Document remis ?',
      'Saisissez le code du destinataire dans la conversation quand vous lui remettez l''enveloppe.');
  end loop;

  -- e) Purge de rattrapage : fichiers restés après un échec
  for rec in
    select c.id from public.identity_checks c
     where c.status in ('validee', 'refusee') and c.files_deleted_at is null
       and coalesce(c.reviewed_at, c.created_at) < now() - interval '1 hour'
     limit 20
  loop
    perform private.call_edge('purge_url', jsonb_build_object('identity_check_id', rec.id));
  end loop;
  for rec in
    select distinct r.id from public.requests r join public.messages m on m.request_id = r.id
     where r.status in ('livree', 'annulee') and r.updated_at < now() - interval '1 hour'
       and (m.attachment_path is not null or m.photo_path is not null)
     limit 20
  loop
    perform private.call_edge('purge_url', jsonb_build_object('request_id', rec.id));
  end loop;
end;
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('papeles-taches', '*/15 * * * *', 'select private.scheduled_jobs()');
  end if;
end;
$$;

-- ---------- Droits --------------------------------------------------------
-- new_code() sert de valeur par défaut à l'insertion d'une demande : exécutable par les membres
revoke execute on function private.new_code() from public, anon;
grant execute on function private.new_code() to authenticated;
revoke execute on function private.check_code(uuid, text, text, text), private.scheduled_jobs()
  from public, anon, authenticated;
revoke execute on function public.my_request_codes(uuid), public.mark_handed_over(uuid, text),
  public.deliver_with_code(uuid, text), public.track_request(uuid), public.track_confirm(uuid) from public;
grant execute on function public.my_request_codes(uuid), public.mark_handed_over(uuid, text),
  public.deliver_with_code(uuid, text) to authenticated;
grant execute on function public.track_request(uuid), public.track_confirm(uuid) to anon, authenticated;
