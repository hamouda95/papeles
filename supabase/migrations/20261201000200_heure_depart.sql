-- Heure de départ du trajet (facultative), affichée dans la recherche
alter table public.trips add column departure_time time;

-- La vue de recherche expose l'heure (colonne ajoutée en fin de vue)
create or replace view public.trip_search as
select t.id,
       t.from_city, t.from_country, t.to_city, t.to_country,
       t.travel_date, t.mode, t.capacity_pages, t.notes,
       p.initials  as traveler_initials,
       p.verified  as traveler_verified,
       (t.traveler_id = (select auth.uid())) as is_mine,
       t.departure_time
  from public.trips t
  join public.profiles p on p.id = t.traveler_id
 where t.status = 'ouvert'
   and t.travel_date >= current_date;
