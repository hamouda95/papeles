-- =====================================================================
-- Toute l'Europe et toute l'Afrique : les alertes ne sont plus limitées à
-- la France et au Maghreb. La liste des pays vit dans l'app (geo.ts) ;
-- la base garde seulement des garde-fous simples.
-- =====================================================================
alter table public.trip_alerts drop constraint trip_alerts_to_country_check;
alter table public.trip_alerts drop constraint trip_alerts_from_country_check;
alter table public.trip_alerts drop constraint trip_alerts_one_side_france;

alter table public.trip_alerts add constraint trip_alerts_to_country_check
  check (char_length(to_country) between 2 and 60);
alter table public.trip_alerts add constraint trip_alerts_from_country_check
  check (from_country is null or char_length(from_country) between 2 and 60);
-- une alerte relie deux pays différents
alter table public.trip_alerts add constraint trip_alerts_two_countries
  check (from_country is null or from_country <> to_country);
