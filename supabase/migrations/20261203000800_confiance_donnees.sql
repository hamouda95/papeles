-- =====================================================================
-- Sprint B (tests utilisateurs du 02/12) : confiance et données
-- 1. Fiche membre consultable avant d'accepter (avis écrits, ancienneté).
-- 2. Coordonnées masquées dans les messages tant que le rendez-vous
--    n'est pas confirmé (numéros de téléphone, e-mails).
-- 3. Pièce d'identité et selfie supprimés dès la décision (RGPD).
-- 4. Suppression de son compte depuis l'app.
-- =====================================================================

-- ---------- 1. Fiche membre --------------------------------------------
-- Visible seulement des deux participants d'une demande, avec la même règle
-- d'anonymat que le reste de l'app (initiales avant le rendez-vous confirmé).
create function public.member_card(p_request_id uuid)
returns table (name text, verified boolean, member_since timestamptz, rating numeric, reviews int,
               deliveries int, sent int, recent_reviews jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  other uuid := private.counterpart(p_request_id);
  revealed boolean;
begin
  if other is null then raise exception 'Action impossible'; end if;
  select r.meeting_confirmed or r.status in ('remise', 'livree') into revealed
    from public.requests r where r.id = p_request_id;
  return query
  select case when revealed then p.first_name || ' ' || upper(left(p.last_name, 1)) || '.' else p.initials end,
         p.verified,
         p.created_at,
         case when p.rating_count > 0 then round(p.rating_sum::numeric / p.rating_count, 1) end,
         p.rating_count,
         p.deliveries,
         (select count(*)::int from public.requests q where q.sender_id = p.id and q.status = 'livree'),
         coalesce((select jsonb_agg(jsonb_build_object('rating', v.rating, 'comment', v.comment, 'at', v.created_at)
                                    order by v.created_at desc)
                     from (select * from public.reviews where target_id = p.id
                            order by created_at desc limit 5) v), '[]'::jsonb)
    from public.profiles p where p.id = other;
end;
$$;

-- ---------- 2. Coordonnées masquées avant le rendez-vous ---------------
create or replace function private.moderate_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  confirmed boolean;
begin
  if new.is_system then return new; end if;
  new.body := private.soften(new.body);
  select meeting_confirmed into confirmed from public.requests where id = new.request_id;
  if new.body is not null and not coalesce(confirmed, false) then
    -- 8 chiffres ou plus, avec espaces, points, tirets ou indicatif (+33, 00213…)
    new.body := regexp_replace(new.body, '(\+|00)?\d[\d .\-()]{6,}\d', '[numéro masqué]', 'g');
    new.body := regexp_replace(new.body, '[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}', '[e-mail masqué]', 'g');
  end if;
  return new;
end;
$$;

-- ---------- 3. Pièce d'identité supprimée après la décision ------------
alter table public.identity_checks add column files_deleted_at timestamptz;

create function private.purge_identity_on_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  url text;
begin
  if new.status in ('validee', 'refusee') and old.status = 'en_attente' then
    select value into url from private.config where key = 'purge_url';
    if url is not null and exists (select 1 from pg_namespace where nspname = 'net') then
      execute 'select net.http_post(url := $1, body := $2, headers := $3)'
        using url, jsonb_build_object('identity_check_id', new.id), '{"Content-Type": "application/json"}'::jsonb;
    end if;
  end if;
  return new;
end;
$$;
create trigger on_identity_decision_purge
  after update of status on public.identity_checks
  for each row execute function private.purge_identity_on_decision();

-- ---------- 4. Suppression du compte -----------------------------------
-- Refusée tant qu'un document est confié (demande acceptée ou remise) :
-- on ne laisse personne sans nouvelles d'un papier en cours de route.
-- Sinon : trajets ouverts annulés (les expéditeurs sont prévenus), demandes
-- en attente annulées, puis le compte et tout ce qui en dépend sont effacés.
create function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  url text;
begin
  if me is null then raise exception 'Action impossible'; end if;
  if exists (select 1 from public.requests r join public.trips t on t.id = r.trip_id
              where r.status in ('acceptee', 'remise') and (r.sender_id = me or t.traveler_id = me)) then
    raise exception 'Un document est en cours avec vous : terminez ou annulez cet échange avant de supprimer votre compte.';
  end if;
  update public.trips set status = 'annule' where traveler_id = me and status in ('ouvert', 'complet');
  update public.requests set status = 'annulee', updated_at = now() where sender_id = me and status = 'en_attente';

  -- Fichiers de vérification d'identité encore présents
  select value into url from private.config where key = 'purge_url';
  if url is not null and exists (select 1 from pg_namespace where nspname = 'net') then
    execute 'select net.http_post(url := $1, body := $2, headers := $3)'
      using url, jsonb_build_object('user_id', me), '{"Content-Type": "application/json"}'::jsonb;
  end if;

  delete from auth.users where id = me;
end;
$$;

revoke execute on function public.member_card(uuid), public.delete_my_account() from public, anon;
grant execute on function public.member_card(uuid), public.delete_my_account() to authenticated;
revoke execute on function private.purge_identity_on_decision() from public, anon, authenticated;
