-- =====================================================================
-- Rafraîchissement instantané de la recherche pour tout le monde.
-- Quand un trajet est ajouté, modifié ou annulé, la base diffuse un simple
-- signal « trajets modifiés » (sans aucune donnée) sur le canal public
-- « trips ». Chaque app ouverte relance alors sa recherche, qui reste
-- filtrée par la vue trip_search (initiales uniquement).
-- =====================================================================

create function private.broadcast_trips_changed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'realtime' and p.proname = 'send') then
    execute 'select realtime.send($1, $2, $3, false)'
      using '{}'::jsonb, 'changed', 'trips';
  end if;
  return null;
end;
$$;

create trigger on_trips_changed_broadcast
  after insert or update or delete on public.trips
  for each statement execute function private.broadcast_trips_changed();

-- Un changement de badge « vérifié » se voit aussi dans les résultats de recherche
create trigger on_profile_verified_broadcast
  after update of verified on public.profiles
  for each statement execute function private.broadcast_trips_changed();

revoke execute on function private.broadcast_trips_changed() from public, anon, authenticated;
