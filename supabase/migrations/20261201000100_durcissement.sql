-- =====================================================================
-- Durcissement suite au conseiller de sécurité Supabase
-- 1. Les fonctions d'aide utilisées par les règles RLS passent dans un
--    schéma « private », non exposé par l'API (plus appelables en /rpc).
-- 2. Les fonctions de trigger ne sont plus exécutables par les clients.
-- (Les vues trip_search / my_requests restent volontairement « security
--  definer » : elles filtrent elles-mêmes sur auth.uid() et n'exposent
--  que les initiales — voir les tests supabase/tests/rls.test.mjs.)
-- =====================================================================

create schema if not exists private;
grant usage on schema private to authenticated;

-- Les règles RLS référencent les fonctions par identifiant interne :
-- les déplacer de schéma ne casse pas les policies existantes.
alter function public.is_trip_owner(uuid) set schema private;
alter function public.can_request_trip(uuid) set schema private;
alter function public.is_request_participant(uuid) set schema private;

revoke execute on function private.is_trip_owner(uuid), private.can_request_trip(uuid),
  private.is_request_participant(uuid) from public, anon;
grant execute on function private.is_trip_owner(uuid), private.can_request_trip(uuid),
  private.is_request_participant(uuid) to authenticated;

-- Fonctions de trigger : jamais appelées directement
revoke execute on function public.handle_new_user(), public.apply_identity_decision() from public, anon, authenticated;

-- Les deux RPC de rendez-vous appelaient la fonction d'aide par son nom : on les met à jour.
create or replace function public.propose_meeting(p_request_id uuid, p_place text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_request_participant(p_request_id) then
    raise exception 'Action impossible sur cette demande';
  end if;
  if p_at < now() then
    raise exception 'Choisissez une date à venir';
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

create or replace function public.confirm_meeting(p_request_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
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
