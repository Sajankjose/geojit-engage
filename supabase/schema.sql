-- Initial schema only. Run in a new Supabase project; review before production.
create table public.organizations (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz default now());
create table public.memberships (org_id uuid references public.organizations on delete cascade, user_id uuid references auth.users on delete cascade, role text not null check(role in ('admin','organizer','presenter','support','lead_manager')), primary key(org_id,user_id));
create table public.events (id uuid primary key default gen_random_uuid(), org_id uuid not null references public.organizations on delete cascade, name text not null, archetype text not null, audience text, experience_level text check(experience_level in ('Essential','Interactive','Immersive')), format text, starts_at timestamptz, timezone text, venue text, capacity integer check(capacity>0), status text default 'Draft', modules jsonb default '[]', active_activity text, created_at timestamptz default now());
create table public.registrations (id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events on delete cascade, user_id uuid references auth.users, name text not null, email text not null, interest text, event_consent_at timestamptz, checked_in_at timestamptz, unique(event_id,email));
create table public.activities (id uuid primary key default gen_random_uuid(), event_id uuid not null references public.events on delete cascade, kind text not null, config jsonb default '{}', state text default 'draft');
create table public.responses (id uuid primary key default gen_random_uuid(), activity_id uuid not null references public.activities on delete cascade, registration_id uuid not null references public.registrations on delete cascade, answer jsonb not null, unique(activity_id,registration_id));
create table public.assistance_requests (id uuid primary key default gen_random_uuid(), registration_id uuid not null references public.registrations on delete cascade, topic text not null, consent_at timestamptz not null, assigned_to uuid references auth.users, status text default 'New');
create table public.feedback (id uuid primary key default gen_random_uuid(), registration_id uuid not null references public.registrations on delete cascade, rating integer check(rating between 1 and 5), comment text);
create table public.communication_outbox (id uuid primary key default gen_random_uuid(), event_id uuid references public.events on delete cascade, registration_id uuid references public.registrations on delete cascade, trigger_name text not null, status text default 'pending', created_at timestamptz default now());
-- Deny client access by default. Add tested, role- and event-scoped policies before connecting the frontend.
alter table public.organizations enable row level security;
alter table public.memberships enable row level security;
alter table public.events enable row level security;
alter table public.registrations enable row level security;
alter table public.activities enable row level security;
alter table public.responses enable row level security;
alter table public.assistance_requests enable row level security;
alter table public.feedback enable row level security;
alter table public.communication_outbox enable row level security;
