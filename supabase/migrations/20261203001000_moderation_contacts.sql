-- =====================================================================
-- Second test utilisateurs (03/12) : failles de modération
-- 1. Lieu de rendez-vous : insultes adoucies, coordonnées masquées,
--    domicile refusé (« chez moi », « domicile », adresse « 12 rue … »).
-- 2. Mot du trajet et mot au voyageur : coordonnées masquées, prix refusés.
-- 3. Chat : contournements courants masqués (« at gmail dot com », @pseudo).
-- 4. Trajet déjà parti refusé (aujourd'hui, heure passée).
-- =====================================================================

-- Masque numéros, e-mails (même écrits « at … dot com ») et pseudos de réseaux
create function private.mask_contacts(p text)
returns text language sql immutable set search_path = '' as $$
  select case when p is null then null else
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(p,
            '(\+|00)?\d[\d .\-()]{6,}\d', '[numéro masqué]', 'g'),
          '[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}', '[e-mail masqué]', 'g'),
        '[A-Za-z0-9._\-]+\s*(\(at\)|\[at\]|\sat\s|\sarobase\s)\s*[A-Za-z0-9\-]+\s*(\.|\sdot\s|\spoint\s)\s*[A-Za-z]{2,}', '[e-mail masqué]', 'gi'),
      '(^|\s)@[A-Za-z0-9._]{3,}', '\1[pseudo masqué]', 'g')
  end;
$$;

-- Un prix, une rémunération : interdit (service bénévole)
create function private.mentions_price(p text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p ~* '\d+\s*(€|eur\M|euros?\M|dinars?\M|dzd\M|tnd\M|dh\M|dirhams?\M|fcfa\M|cfa\M|balles\M)|€\s*\d', false);
$$;

-- Lieu de rendez-vous qui ressemble à un domicile
create function private.looks_like_home(p text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    p ~* '(chez\s+(moi|nous|lui|elle|eux)|domicile|mon\s+(appart|appartement|immeuble|logement|bâtiment|batiment)|ma\s+(maison|résidence|residence|villa))'
    or (p ~* '\m\d+\s*(bis|ter)?\s*,?\s*(rue|avenue|av\.?|bd|boulevard|impasse|allée|allee|chemin|cité|cite|lotissement|résidence|residence)\M'
        and p !~* '(gare|aéroport|aeroport|terminal|port\M|station|café|cafe|restaurant|centre commercial|mairie|poste|hall|place\M|parking|hôtel|hotel)'),
    false);
$$;

-- ---------- 1. Lieu de rendez-vous ----------------------------------------
create function private.moderate_meeting()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.meeting_place is not null and new.meeting_place is distinct from old.meeting_place then
    if private.looks_like_home(new.meeting_place) then
      raise exception 'Le rendez-vous se fait dans un lieu public (gare, aéroport, port, café…), jamais à un domicile ni à une adresse personnelle.';
    end if;
    new.meeting_place := private.mask_contacts(private.soften(new.meeting_place));
  end if;
  return new;
end;
$$;
create trigger before_meeting_moderate
  before update of meeting_place on public.requests
  for each row execute function private.moderate_meeting();

-- ---------- 2. Mot du trajet, mot au voyageur ------------------------------
create or replace function private.moderate_trip()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.mentions_price(new.notes) then
    raise exception 'Papeles est gratuit : pas de prix ni de rémunération dans votre message.';
  end if;
  new.notes := private.mask_contacts(private.soften(new.notes));
  return new;
end;
$$;

create or replace function private.moderate_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.mentions_forbidden_item(new.description) or private.mentions_forbidden_item(new.message) then
    raise exception 'Papeles transporte uniquement des documents papier (actes, procurations, diplômes, dossiers…).';
  end if;
  if private.mentions_price(new.description) or private.mentions_price(new.message) then
    raise exception 'Papeles est gratuit : pas de prix ni de rémunération dans votre message.';
  end if;
  if tg_op = 'INSERT' and new.deliver_by is not null and new.deliver_by < current_date then
    raise exception 'La date limite est déjà passée.';
  end if;
  new.description    := private.mask_contacts(private.soften(new.description));
  new.message        := nullif(trim(private.mask_contacts(private.soften(new.message))), '');
  new.recipient_name := nullif(trim(private.mask_contacts(private.soften(new.recipient_name))), '');
  new.final_city     := nullif(trim(private.mask_contacts(private.soften(new.final_city))), '');
  return new;
end;
$$;

-- ---------- 3. Chat ----------------------------------------------------------
create or replace function private.moderate_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  confirmed boolean;
begin
  if new.is_system then return new; end if;
  new.body := private.soften(new.body);
  select meeting_confirmed into confirmed from public.requests where id = new.request_id;
  if new.body is not null and not coalesce(confirmed, false) then
    new.body := private.mask_contacts(new.body);
  end if;
  return new;
end;
$$;

-- ---------- 4. Trajet déjà parti --------------------------------------------
-- Heure de Paris, avec 1 h de marge (fuseaux du Maghreb et d'Afrique de l'Ouest)
create function private.check_trip_not_departed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.travel_date = (now() at time zone 'Europe/Paris')::date
     and new.departure_time is not null
     and new.departure_time < ((now() at time zone 'Europe/Paris') - interval '1 hour')::time then
    raise exception 'Ce départ est déjà passé : vérifiez la date et l''heure.';
  end if;
  return new;
end;
$$;
create trigger before_trip_not_departed
  before insert on public.trips
  for each row execute function private.check_trip_not_departed();

revoke execute on function private.mask_contacts(text), private.mentions_price(text), private.looks_like_home(text),
  private.moderate_meeting(), private.check_trip_not_departed() from public, anon, authenticated;
