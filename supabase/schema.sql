-- VanFit — schema do Supabase
-- Cole este arquivo inteiro no SQL Editor do seu projeto Supabase e clique em Run.
-- Todas as tabelas têm Row Level Security: cada conta só acessa os próprios dados.
-- Pode rodar de novo sem perder nada: ele só adiciona o que falta
-- (cardio em minutos, bloqueio de refeição, 1 grupo de treino por dia e objetivo).

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  sex text check (sex in ('homem', 'mulher')),
  age int,
  height_cm numeric,
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.measurement_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  neck_cm numeric, waist_cm numeric, abdomen_cm numeric, hip_cm numeric,
  arm_relaxed_cm numeric, arm_flexed_cm numeric, thigh_cm numeric,
  calf_cm numeric, chest_cm numeric,
  created_at timestamptz not null default now()
);

create table if not exists public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  kg numeric not null,
  created_at timestamptz not null default now()
);

create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  category text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null
);

create table if not exists public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  load_kg numeric not null default 0,
  reps int not null default 0
);

create table if not exists public.meal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  meal text not null check (meal in ('cafe', 'almoco', 'janta')),
  food_name text not null,
  grams numeric not null,
  kcal numeric not null default 0,
  protein_g numeric not null default 0,
  fat_g numeric not null default 0,
  carbs_g numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.custom_foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  kcal numeric not null default 0,
  protein_g numeric not null default 0,
  fat_g numeric not null default 0,
  carbs_g numeric not null default 0,
  created_at timestamptz not null default now()
);

-- Atualização 2026-12-26 (mesmas regras do VanFit oficial):
-- cardio em minutos, nome/observações do treino e refeição bloqueada.
alter table public.profiles
  add column if not exists goal text not null default 'manter'
  check (goal in ('perder', 'manter', 'ganhar'));
alter table public.workouts add column if not exists title text;
alter table public.workouts add column if not exists notes text;
alter table public.workout_exercises
  add column if not exists duration_minutes numeric
  check (duration_minutes is null or (duration_minutes >= 1 and duration_minutes <= 1440));

create table if not exists public.meal_locks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  meal text not null check (meal in ('cafe', 'almoco', 'janta')),
  created_at timestamptz not null default now(),
  unique (user_id, date, meal)
);

-- Um grupo de treino só pode ser registrado uma vez por dia.
-- Se já existirem registros duplicados antigos, o índice não é criado
-- (nada é apagado) e o app continua bloqueando pela tela.
do $$
begin
  create unique index if not exists workouts_one_group_per_day
    on public.workouts (user_id, date, category);
exception when others then
  raise notice 'Índice de 1 grupo por dia não criado (provavelmente já há duplicados antigos): %', sqlerrm;
end $$;

-- Refeição bloqueada não aceita alimento novo naquele dia
-- (apagar para corrigir continua possível).
create or replace function public.vanfit_block_locked_meal()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from public.meal_locks
    where user_id = new.user_id and date = new.date and meal = new.meal
  ) and not exists (
    select 1 from public.meal_entries where id = new.id
  ) then
    raise exception 'Esta refeição já foi concluída e está bloqueada nesse dia.';
  end if;
  return new;
end;
$$;

drop trigger if exists vanfit_block_locked_meal on public.meal_entries;
create trigger vanfit_block_locked_meal
  before insert on public.meal_entries
  for each row execute function public.vanfit_block_locked_meal();

alter table public.profiles enable row level security;
alter table public.measurement_logs enable row level security;
alter table public.weight_logs enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sets enable row level security;
alter table public.meal_entries enable row level security;
alter table public.meal_locks enable row level security;
alter table public.custom_foods enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare t text;
begin
  foreach t in array array[
    'measurement_logs','weight_logs','workouts','workout_exercises',
    'workout_sets','meal_entries','meal_locks','custom_foods'
  ] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format(
      'create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;
