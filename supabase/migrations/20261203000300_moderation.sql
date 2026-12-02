-- =====================================================================
-- Modération discrète du contenu
-- 1. Les grossièretés (français, arabe, darija/tunisien en lettres latines
--    et chiffres) sont remplacées par « ••• » dans les messages, les
--    descriptions de demande et les notes de trajet. Rien n'est annoncé :
--    le texte arrive simplement adouci.
-- 2. Un prénom ou un nom grossier est refusé.
-- 3. Une demande qui décrit autre chose que des papiers (argent, bijoux,
--    médicaments, téléphone…) est refusée avec un message aimable.
-- La liste est dans un schéma privé, invisible depuis l'app.
-- =====================================================================

create table private.word_rules (
  word     text primary key,              -- en minuscules, sans accents
  kind     text not null check (kind in ('insulte', 'objet')),
  latin    boolean not null default true  -- true : mot entier (lettres latines/chiffres)
);

insert into private.word_rules (word, kind) values
  -- français
  ('connard', 'insulte'), ('connards', 'insulte'), ('connasse', 'insulte'), ('salope', 'insulte'),
  ('salopes', 'insulte'), ('salaud', 'insulte'), ('pute', 'insulte'), ('putes', 'insulte'),
  ('putain', 'insulte'), ('encule', 'insulte'), ('enculer', 'insulte'), ('encules', 'insulte'),
  ('fdp', 'insulte'), ('ntm', 'insulte'), ('nique', 'insulte'), ('niquer', 'insulte'),
  ('batard', 'insulte'), ('batards', 'insulte'), ('merde', 'insulte'), ('pd', 'insulte'),
  ('pede', 'insulte'), ('tapette', 'insulte'), ('bouffon', 'insulte'), ('abruti', 'insulte'),
  ('cretin', 'insulte'), ('debile', 'insulte'), ('gueule', 'insulte'), ('trouduc', 'insulte'),
  ('couille', 'insulte'), ('couilles', 'insulte'), ('bite', 'insulte'), ('chienne', 'insulte'),
  ('negro', 'insulte'), ('bougnoule', 'insulte'), ('youpin', 'insulte'), ('sale arabe', 'insulte'),
  -- darija / tunisien en « arabizi »
  ('zebi', 'insulte'), ('zeby', 'insulte'), ('zabour', 'insulte'), ('zok', 'insulte'), ('zokomek', 'insulte'),
  ('9a7ba', 'insulte'), ('qahba', 'insulte'), ('kahba', 'insulte'), ('9ahba', 'insulte'), ('qa7ba', 'insulte'),
  ('nayek', 'insulte'), ('nikomek', 'insulte'), ('nikmok', 'insulte'), ('mnayek', 'insulte'),
  ('mnayk', 'insulte'), ('manyouk', 'insulte'), ('3asba', 'insulte'), ('zamel', 'insulte'), ('zemel', 'insulte'),
  ('khra', 'insulte'), ('5ra', 'insulte'), ('tfou', 'insulte'), ('9lawi', 'insulte'), ('m9awed', 'insulte'),
  ('mkawed', 'insulte'), ('7mar', 'insulte'), ('hmar', 'insulte'), ('kelb', 'insulte'), ('weld el 9a7ba', 'insulte'),
  ('charmouta', 'insulte'), ('sharmouta', 'insulte'), ('ta7an', 'insulte'),
  -- objets refusés (seuls les papiers voyagent)
  ('argent', 'objet'), ('especes', 'objet'), ('cash', 'objet'), ('euros', 'objet'), ('dinars', 'objet'),
  ('dirhams', 'objet'), ('devises', 'objet'), ('cheque', 'objet'), ('cheques', 'objet'), ('carte bancaire', 'objet'),
  ('bijou', 'objet'), ('bijoux', 'objet'), ('collier', 'objet'), ('bague', 'objet'),
  ('medicament', 'objet'), ('medicaments', 'objet'), ('comprimes', 'objet'), ('pilules', 'objet'),
  ('drogue', 'objet'), ('cannabis', 'objet'), ('resine', 'objet'), ('telephone', 'objet'), ('smartphone', 'objet'),
  ('iphone', 'objet'), ('carte sim', 'objet'), ('ordinateur', 'objet'), ('tablette', 'objet'), ('cle usb', 'objet'),
  ('colis', 'objet'), ('cigarettes', 'objet'), ('tabac', 'objet'), ('alcool', 'objet'),
  ('arme', 'objet'), ('armes', 'objet'), ('parfum', 'objet'), ('vetements', 'objet'), ('lingot', 'objet');

insert into private.word_rules (word, kind, latin) values
  -- arabe (sous-chaîne : l'écriture arabe n'a pas de limite de mot fiable ici)
  -- (mots choisis pour ne toucher ni prénoms ni mots courants : pas de « زبي », qui est dans « زبيدة »)
  ('قحبة', 'insulte', false), ('قحاب', 'insulte', false), ('منيوك', 'insulte', false), ('نيكمك', 'insulte', false),
  ('شرموطة', 'insulte', false), ('زامل', 'insulte', false), ('يلعن', 'insulte', false), ('ولد الكلب', 'insulte', false),
  ('يا كلب', 'insulte', false), ('يا حمار', 'insulte', false);

-- Mot → motif tolérant aux accents (« batard » trouve aussi « bâtard », « BÂTARD »)
create function private.word_pattern(w text)
returns text language sql immutable set search_path = '' as $$
  select replace(replace(replace(replace(replace(replace(replace(
    regexp_replace(w, '([.*+?^${}()|\[\]\\])', '\\\1', 'g'),
    'a', '[aàâäáã]'), 'e', '[eéèêë]'), 'i', '[iîïí]'), 'o', '[oôöó]'), 'u', '[uùûüú]'), 'c', '[cç]'), ' ', '\s+');
$$;

create function private.rules_pattern(p_kind text, p_latin boolean)
returns text language sql stable security definer set search_path = '' as $$
  select string_agg(private.word_pattern(word), '|' order by length(word) desc)
    from private.word_rules where kind = p_kind and latin = p_latin;
$$;

-- Remplace les grossièretés par « ••• »
create function private.soften(p text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  latin text := private.rules_pattern('insulte', true);
  arabic text := private.rules_pattern('insulte', false);
  out text := p;
begin
  if p is null or p = '' then return p; end if;
  if latin is not null then
    out := regexp_replace(out, '(^|[^[:alnum:]])(' || latin || ')(?=$|[^[:alnum:]])', '\1•••', 'gi');
  end if;
  if arabic is not null then
    out := regexp_replace(out, '(' || arabic || ')', '•••', 'g');
  end if;
  return out;
end;
$$;

-- Vrai si le texte parle d'un objet refusé
create function private.mentions_forbidden_item(p text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(p ~* ('(^|[^[:alnum:]])(' || private.rules_pattern('objet', true) || ')($|[^[:alnum:]])'), false);
$$;

-- ---------- Déclencheurs -------------------------------------------------
create function private.moderate_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.is_system then new.body := private.soften(new.body); end if;
  return new;
end;
$$;
create trigger before_message_moderate
  before insert or update of body on public.messages
  for each row execute function private.moderate_message();

create function private.moderate_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.mentions_forbidden_item(new.description) then
    raise exception 'Papeles transporte uniquement des documents papier (actes, procurations, diplômes, dossiers…).';
  end if;
  new.description := private.soften(new.description);
  return new;
end;
$$;
create trigger before_request_moderate
  before insert or update of description on public.requests
  for each row execute function private.moderate_request();

create function private.moderate_trip()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.notes := private.soften(new.notes);
  return new;
end;
$$;
create trigger before_trip_moderate
  before insert or update of notes on public.trips
  for each row execute function private.moderate_trip();

create function private.moderate_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.soften(new.first_name) is distinct from new.first_name
     or private.soften(new.last_name) is distinct from new.last_name then
    raise exception 'Ce prénom ou ce nom n''est pas accepté.';
  end if;
  return new;
end;
$$;
create trigger before_profile_moderate
  before insert or update of first_name, last_name on public.profiles
  for each row execute function private.moderate_profile();

revoke all on private.word_rules from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon;
revoke execute on function private.soften(text), private.mentions_forbidden_item(text), private.rules_pattern(text, boolean),
  private.word_pattern(text), private.moderate_message(), private.moderate_request(), private.moderate_trip(),
  private.moderate_profile() from authenticated;
