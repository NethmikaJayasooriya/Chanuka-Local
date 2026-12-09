-- ============================================================
-- Dedicated Sri Lanka (.lk) LKR live pricing & titles tables.
-- Keeps shared .com tables (service_prices, delivery_options,
-- bundle_discounts) completely isolated and untouched.
-- ============================================================

create table if not exists public.lk_tier_options (
  id          text primary key,
  name        text not null,
  description text not null,
  sort        integer not null default 0,
  updated_at  timestamptz not null default now()
);

create table if not exists public.lk_level_options (
  id         text primary key,
  name       text not null,
  hint       text not null,
  eyebrow    text not null,
  pack_name  text not null,
  sort       integer not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.lk_service_options (
  id             text primary key,
  name           text not null,
  short_name     text not null,
  packages_label text not null,
  blurb          text not null,
  sort           integer not null default 0,
  updated_at     timestamptz not null default now()
);

create table if not exists public.lk_service_prices (
  tier_id    text not null,
  service_id text not null,
  level_id   text not null,
  price_lkr  integer not null check (price_lkr >= 0),
  updated_at timestamptz not null default now(),
  primary key (tier_id, service_id, level_id)
);

create table if not exists public.lk_delivery_options (
  id            text primary key,
  name          text not null,
  window_label  text not null,
  surcharge_pct numeric not null check (surcharge_pct >= 0),
  sort          integer not null default 0,
  updated_at    timestamptz not null default now()
);

create table if not exists public.lk_bundle_discounts (
  service_count integer primary key check (service_count between 1 and 10),
  discount_pct  numeric not null check (discount_pct >= 0 and discount_pct < 1),
  updated_at    timestamptz not null default now()
);

alter table public.lk_tier_options     enable row level security;
alter table public.lk_level_options    enable row level security;
alter table public.lk_service_options  enable row level security;
alter table public.lk_service_prices   enable row level security;
alter table public.lk_delivery_options enable row level security;
alter table public.lk_bundle_discounts enable row level security;

drop policy if exists "lk tiers read" on public.lk_tier_options;
create policy "lk tiers read" on public.lk_tier_options
  for select using (true);

drop policy if exists "lk levels read" on public.lk_level_options;
create policy "lk levels read" on public.lk_level_options
  for select using (true);

drop policy if exists "lk services read" on public.lk_service_options;
create policy "lk services read" on public.lk_service_options
  for select using (true);

drop policy if exists "lk prices read" on public.lk_service_prices;
create policy "lk prices read" on public.lk_service_prices
  for select using (true);

drop policy if exists "lk delivery read" on public.lk_delivery_options;
create policy "lk delivery read" on public.lk_delivery_options
  for select using (true);

drop policy if exists "lk bundles read" on public.lk_bundle_discounts;
create policy "lk bundles read" on public.lk_bundle_discounts
  for select using (true);

insert into public.lk_tier_options (id, name, description, sort) values
  ('essential', 'Essential', 'Team-crafted under Chanuka’s supervision. Quality-checked by Chanuka.', 1),
  ('signature', 'Signature', 'Personally crafted by Chanuka Jeewantha. Industry + country positioning and 30-day support.', 2)
on conflict (id) do update
  set name = excluded.name,
      description = excluded.description,
      sort = excluded.sort;

insert into public.lk_level_options (id, name, hint, eyebrow, pack_name, sort) values
  ('under-2', 'Student / Fresh Graduate', 'Students / Fresh Graduates · Less than 1 year', 'LESS THAN 1 YEAR', 'Starter Pack', 1),
  ('3-to-9',  'Professional',             'Professionals · 1-9 years',                   '1–9 YEARS',         'Career Pack',  2),
  ('over-10', 'Executive',                'Executives · More than 9 years',              'MORE THAN 9 YEARS', 'Executive Pack', 3)
on conflict (id) do update
  set name = excluded.name,
      hint = excluded.hint,
      eyebrow = excluded.eyebrow,
      pack_name = excluded.pack_name,
      sort = excluded.sort;

insert into public.lk_service_options (id, name, short_name, packages_label, blurb, sort) values
  ('cv',           'ATS CV Writing',               'ATS CV',         'Professional CV',               'Achievement-led CV writing with readable formatting and relevant language for your target role.', 1),
  ('linkedin',     'LinkedIn Optimization',        'LinkedIn',       'LinkedIn Optimization',         'Complete profile makeover (headline, about, skills) for maximum search visibility.',               2),
  ('cover-letter', 'Cover Letter Writing',         'Cover Letter',   'Cover Letter Writing',          'Role-specific, persuasive pitch letter highlighting your value proposition.',                     3),
  ('foreign-cv',   'Foreign Job CV',               'Foreign Job CV', 'Foreign Job CV',                'Country-targeted CV for the Gulf/Middle East, UK, Australia, Canada, Europe and remote roles.',  4),
  ('cv-review',    'CV Review',                    'CV Review',      'CV Review',                     'A focused assessment of your existing CV, with practical improvement recommendations.',           5),
  ('consultation', '1-Hour Strategy Consultation', 'Consultation',   '1-Hour Strategy Consultation',  'Direct 1-on-1 career strategy & interview consultation session with Chanuka.',                    6)
on conflict (id) do update
  set name = excluded.name,
      short_name = excluded.short_name,
      packages_label = excluded.packages_label,
      blurb = excluded.blurb,
      sort = excluded.sort;

-- Seed with current published Sri Lanka (.lk) Essential & Signature LKR prices
insert into public.lk_service_prices (tier_id, service_id, level_id, price_lkr) values
  ('essential', 'cv',           'under-2', 3950),
  ('essential', 'cv',           '3-to-9',  5950),
  ('essential', 'cv',           'over-10', 9950),
  ('essential', 'linkedin',     'under-2', 3950),
  ('essential', 'linkedin',     '3-to-9',  5950),
  ('essential', 'linkedin',     'over-10', 9950),
  ('essential', 'cover-letter', 'under-2', 2950),
  ('essential', 'cover-letter', '3-to-9',  3950),
  ('essential', 'cover-letter', 'over-10', 5950),
  ('essential', 'foreign-cv',   'under-2', 4950),
  ('essential', 'foreign-cv',   '3-to-9',  7450),
  ('essential', 'foreign-cv',   'over-10', 10950),
  ('essential', 'cv-review',    'under-2', 1490),
  ('essential', 'cv-review',    '3-to-9',  1990),
  ('essential', 'cv-review',    'over-10', 2490),
  ('essential', 'consultation', 'under-2', 7500),
  ('essential', 'consultation', '3-to-9',  15000),
  ('essential', 'consultation', 'over-10', 27500),

  ('signature', 'cv',           'under-2', 7500),
  ('signature', 'cv',           '3-to-9',  13500),
  ('signature', 'cv',           'over-10', 19500),
  ('signature', 'linkedin',     'under-2', 7500),
  ('signature', 'linkedin',     '3-to-9',  13500),
  ('signature', 'linkedin',     'over-10', 19500),
  ('signature', 'cover-letter', 'under-2', 5500),
  ('signature', 'cover-letter', '3-to-9',  8500),
  ('signature', 'cover-letter', 'over-10', 13500),
  ('signature', 'foreign-cv',   'under-2', 12500),
  ('signature', 'foreign-cv',   '3-to-9',  17500),
  ('signature', 'foreign-cv',   'over-10', 28500),
  ('signature', 'cv-review',    'under-2', 2500),
  ('signature', 'cv-review',    '3-to-9',  3500),
  ('signature', 'cv-review',    'over-10', 4500),
  ('signature', 'consultation', 'under-2', 7500),
  ('signature', 'consultation', '3-to-9',  15000),
  ('signature', 'consultation', 'over-10', 27500)
on conflict (tier_id, service_id, level_id) do update
  set price_lkr = excluded.price_lkr;

insert into public.lk_delivery_options (id, name, window_label, surcharge_pct, sort) values
  ('normal', 'Standard',            '5 to 7 days',     0,   1),
  ('fast',   'Priority Express',    '1 to 3 days',     0.2, 2),
  ('ultra',  'VIP 24-Hour Express', 'Within 24 hours', 0.3, 3)
on conflict (id) do update
  set name = excluded.name,
      window_label = excluded.window_label,
      surcharge_pct = excluded.surcharge_pct,
      sort = excluded.sort;

insert into public.lk_bundle_discounts (service_count, discount_pct) values
  (1, 0),
  (2, 0),
  (3, 0),
  (4, 0),
  (5, 0)
on conflict (service_count) do update
  set discount_pct = excluded.discount_pct;
