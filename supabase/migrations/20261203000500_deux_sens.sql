-- =====================================================================
-- Les deux sens : France -> Maghreb ET Maghreb -> France.
-- Les trajets acceptaient déjà n'importe quel pays ; seules les alertes
-- étaient limitées aux arrivées au Maghreb.
-- =====================================================================

-- Alertes : pays de départ facultatif (« depuis la Tunisie vers la France »),
-- et la France devient une destination possible.
alter table public.trip_alerts
  add column from_country text check (from_country in ('France', 'Algérie', 'Maroc', 'Tunisie'));

alter table public.trip_alerts drop constraint trip_alerts_to_country_check;
alter table public.trip_alerts add constraint trip_alerts_to_country_check
  check (to_country in ('France', 'Algérie', 'Maroc', 'Tunisie'));

-- Une alerte relie toujours la France et le Maghreb
alter table public.trip_alerts add constraint trip_alerts_one_side_france
  check (from_country is null or (from_country = 'France') <> (to_country = 'France'));

alter table public.trip_alerts drop constraint trip_alerts_user_id_from_city_to_city_to_country_key;
alter table public.trip_alerts add constraint trip_alerts_unique
  unique nulls not distinct (user_id, from_country, from_city, to_city, to_country);

create or replace function private.on_trip_created_alerts()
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
       and (from_country is null or from_country = new.from_country)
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
revoke execute on function private.on_trip_created_alerts() from public, anon, authenticated;
