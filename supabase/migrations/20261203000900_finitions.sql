-- =====================================================================
-- Sprint C (finitions) : un même trajet ne peut pas être publié deux fois
-- (même voyageur, même départ, même arrivée, même date), sauf s'il a été annulé.
-- =====================================================================
create unique index trips_no_duplicate
  on public.trips (traveler_id, from_city, to_city, travel_date)
  where status <> 'annule';
