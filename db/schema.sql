-- Sathi schema (Supabase / Postgres). Source of truth for tables. Idempotent: safe to re-run.
-- A fresh Supabase project can be bootstrapped from this file alone — `clients` is created here,
-- and the ALTERs below only fill in columns an older database is missing.

-- ===== CLIENTS =====
create table if not exists clients (
  client_id text primary key,
  link_name text,
  business_name text not null,
  owner_name text,
  owner_email text,
  assistant_name text default 'Sathi',
  whatsapp text,
  services text,
  pricing text,
  location text,
  hours text,
  payment text,
  cancellation text,
  brain_dump text,
  plan text not null default 'growth' check (plan in ('trial','starter','growth','pro')),
  vertical text not null default 'generic' check (vertical in ('trekking','education','hotel','generic')),
  pin text,                                   -- legacy plain PIN column, holds '******'
  pin_hash text,
  active boolean not null default true,
  trial_ends_at timestamptz,
  next_payment_date date,
  monthly_reply_cap int not null default 1000,
  alert_channel text not null default 'email',
  alert_phone text,                         -- owner's mobile for SMS alerts (falls back to whatsapp)
  messenger_page_id text,                   -- Facebook Page id this client's Messenger bot answers on
  messenger_page_token text,                -- Page access token (secret; server-side only)
  telegram_chat_id text,
  website_url text,
  facebook_url text,
  created_at timestamptz not null default now()
);

create unique index if not exists clients_client_id_key on clients(client_id);  -- needed for foreign keys below
alter table clients add column if not exists vertical text not null default 'generic'
  check (vertical in ('trekking','education','hotel','generic'));
-- widen the check on databases created before the extra verticals shipped
alter table clients drop constraint if exists clients_vertical_check;
alter table clients add constraint clients_vertical_check check (vertical in ('trekking','education','hotel','generic'));
alter table clients add column if not exists owner_email text;
alter table clients add column if not exists alert_channel text not null default 'email'
  check (alert_channel in ('email','telegram','whatsapp','sms'));
alter table clients drop constraint if exists clients_alert_channel_check;
alter table clients add constraint clients_alert_channel_check check (alert_channel in ('email','telegram','whatsapp','sms'));
alter table clients add column if not exists alert_phone text;
alter table clients add column if not exists messenger_page_id text;
alter table clients add column if not exists messenger_page_token text;
create unique index if not exists clients_messenger_page_idx on clients(messenger_page_id) where messenger_page_id is not null;
alter table clients add column if not exists telegram_chat_id text;
alter table clients add column if not exists website_url text;
alter table clients add column if not exists facebook_url text;
alter table clients add column if not exists trial_ends_at timestamptz;
alter table clients add column if not exists next_payment_date date;
alter table clients add column if not exists monthly_reply_cap int not null default 1000;
alter table clients add column if not exists pin_hash text;               -- replaces plain `pin`
alter table clients alter column pin drop not null;                      -- legacy column; new rows store a placeholder
alter table clients add column if not exists created_at timestamptz not null default now();

-- ===== CONVERSATIONS =====
-- Databases created before the per-message model have an old conversations table
-- (customer_message / bot_reply / handoff, bigint id). It cannot be altered into the
-- shape below; it only ever held test rows, so drop it and let it be recreated.
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'conversations'
               and column_name = 'customer_message') then
    drop table conversations cascade;
  end if;
end $$;

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  client_id text not null references clients(client_id) on delete cascade,
  channel text not null default 'web' check (channel in ('web','messenger','instagram','whatsapp')),
  visitor_id text,                       -- browser id / PSID / phone
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index if not exists conversations_client_idx on conversations(client_id, last_message_at desc);

-- ===== MESSAGES =====
create table if not exists messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references conversations(id) on delete cascade,
  client_id text not null references clients(client_id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  input_tokens int, output_tokens int,
  cost_usd numeric(10,6),                -- what this reply actually cost; margin per client
  created_at timestamptz not null default now()
);
create index if not exists messages_conv_idx on messages(conversation_id, created_at);
create index if not exists messages_client_month_idx on messages(client_id, created_at);
alter table messages add column if not exists cost_usd numeric(10,6);

-- ===== LEADS =====
create table if not exists leads (
  id bigint generated always as identity primary key,
  client_id text not null references clients(client_id) on delete cascade,
  conversation_id uuid references conversations(id) on delete set null,
  name text, phone text, email text, country text,
  service text, preferred_dates text, group_size text, notes text,
  status text not null default 'new' check (status in ('new','contacted','won','lost')),
  alerted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists leads_client_idx on leads(client_id, created_at desc);
alter table leads add column if not exists conversation_id uuid references conversations(id) on delete set null;

-- ===== UNANSWERED QUESTIONS → LEARNED ANSWERS =====
create table if not exists faq_answers (
  id bigint generated always as identity primary key,
  client_id text not null references clients(client_id) on delete cascade,
  question text not null,
  answer text,                            -- null = waiting for owner
  times_asked int not null default 1,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);
create index if not exists faq_client_idx on faq_answers(client_id, answer);

-- ===== PAYMENTS =====
create table if not exists payments (
  id bigint generated always as identity primary key,
  client_id text not null references clients(client_id) on delete cascade,
  amount numeric(10,2) not null,
  currency text not null check (currency in ('NPR','USD')),
  method text not null check (method in ('fonepay','esewa','khalti','payoneer','bank','other')),
  period_start date not null, period_end date not null,
  reference text,
  created_at timestamptz not null default now()
);

-- ===== RECOVERY REQUESTS (used by admin page) =====
create table if not exists recovery_requests (
  id bigint generated always as identity primary key,
  phone_number text not null,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);
alter table recovery_requests add column if not exists resolved boolean not null default false;

-- ===== GRANTS =====
-- The server uses the service key for everything. Tables (re)created by this file need
-- explicit grants or Postgres raises "permission denied" even with RLS enabled.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- All access goes through the server with the service key. Lock tables from the public anon key:
alter table conversations enable row level security;
alter table messages enable row level security;
alter table leads enable row level security;
alter table faq_answers enable row level security;
alter table payments enable row level security;
alter table recovery_requests enable row level security;
alter table clients enable row level security;
