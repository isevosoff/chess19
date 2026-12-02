-- Выполнить целиком в Supabase: SQL Editor -> New query -> Run

-- ===== Профили =====
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  full_name text not null default '',
  rating int,
  city text not null default '',
  about text not null default '',
  role text not null default 'player' check (role in ('player', 'admin')),
  created_at timestamptz not null default now()
);

-- ===== Турниры =====
create table tournaments (
  id bigint generated always as identity primary key,
  name text not null,
  start_date date,
  status text not null default 'upcoming' check (status in ('upcoming', 'ongoing', 'finished')),
  rounds_total int not null default 5,
  created_at timestamptz not null default now()
);

-- ===== Участники турнира =====
-- profile_id может быть пустым: игрока можно добавить просто по имени
create table tournament_players (
  id bigint generated always as identity primary key,
  tournament_id bigint not null references tournaments(id) on delete cascade,
  profile_id uuid references profiles(id) on delete set null,
  name text not null,
  rating int
);

-- ===== Партии =====
-- black_id = null означает свободный тур (bye), белому засчитывается 1 очко
-- result: '1-0', '0-1', '1/2-1/2' или null (ещё не сыграна)
create table games (
  id bigint generated always as identity primary key,
  tournament_id bigint not null references tournaments(id) on delete cascade,
  round int not null,
  board int not null default 1,
  white_id bigint not null references tournament_players(id) on delete cascade,
  black_id bigint references tournament_players(id) on delete cascade,
  result text check (result in ('1-0', '0-1', '1/2-1/2'))
);

create index on tournament_players (tournament_id);
create index on games (tournament_id, round);

-- ===== Вспомогательные функции =====
create function my_role() returns text
language sql security definer stable set search_path = public as $$
  select role from profiles where id = auth.uid()
$$;

create function is_admin() returns boolean
language sql security definer stable set search_path = public as $$
  select coalesce((select role = 'admin' from profiles where id = auth.uid()), false)
$$;

-- При создании пользователя автоматически создаётся профиль (логин = часть email до @)
create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username) values (new.id, split_part(new.email, '@', 1));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ===== Права доступа (RLS) =====
alter table profiles enable row level security;
alter table tournaments enable row level security;
alter table tournament_players enable row level security;
alter table games enable row level security;

-- Профили публичные; менять можно только свой и нельзя менять себе роль
create policy "profiles read" on profiles for select using (true);
create policy "profiles update own" on profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = my_role());

-- Турниры, участники и партии: читают все, пишет только админ
create policy "tournaments read" on tournaments for select using (true);
create policy "tournaments admin" on tournaments for all using (is_admin()) with check (is_admin());

create policy "tp read" on tournament_players for select using (true);
create policy "tp admin" on tournament_players for all using (is_admin()) with check (is_admin());

create policy "games read" on games for select using (true);
create policy "games admin" on games for all using (is_admin()) with check (is_admin());
