-- Maya AI Supabase schema (run in Supabase SQL editor)
create table if not exists profiles(id uuid primary key, email text unique, role text default 'learner', xp int default 0, streak int default 0, created_at timestamptz default now());
create table if not exists progress(id bigint generated always as identity primary key, user_email text, mode text, topic text, level int default 1, updated_at timestamptz default now());
create table if not exists pilots(id bigint generated always as identity primary key, org text, contact_email text, seats int, status text default 'lead', created_at timestamptz default now());
alter table profiles enable row level security;
alter table progress enable row level security;
alter table pilots enable row level security;
