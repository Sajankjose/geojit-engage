-- Apply after schema.sql. One staff identity has one organisational role.
create table public.engage_branches (
 id uuid primary key default gen_random_uuid(), org_id uuid not null references public.organizations,
 name text not null, region text not null, unique(org_id,name), unique(org_id,id)
);
create table public.engage_staff (
 id uuid primary key default gen_random_uuid(), user_id uuid unique references auth.users on delete set null,
 org_id uuid not null references public.organizations, email text unique not null check(email=lower(trim(email))),
 role text not null check(role in ('branch','regional','marketing','event_staff','rm','admin','compliance')),
 branch_id uuid, region text, active boolean not null default true,
 foreign key(org_id,branch_id) references public.engage_branches(org_id,id),
 check(role <> 'branch' or branch_id is not null), check(role <> 'regional' or nullif(trim(region),'') is not null)
);
alter table public.events add column branch_id uuid,
 add foreign key(org_id,branch_id) references public.engage_branches(org_id,id);
create table public.engage_event_staff (
 event_id uuid references public.events on delete cascade, staff_id uuid references public.engage_staff on delete cascade,
 primary key(event_id,staff_id)
);
create table public.engage_templates (
 id uuid primary key default gen_random_uuid(), org_id uuid not null references public.organizations,
 name text not null, unique(org_id,name)
);
alter table public.engage_branches enable row level security;
alter table public.engage_staff enable row level security;
alter table public.engage_event_staff enable row level security;
alter table public.engage_templates enable row level security;

-- Bind an approved address once, using the confirmed address held by Auth.
create function public.engage_claim() returns void language sql security definer set search_path='' as $$
 update public.engage_staff s set user_id=auth.uid() from auth.users u
 where u.id=auth.uid() and u.email_confirmed_at is not null and s.email=lower(u.email)
 and s.active and s.user_id is null
$$;
create schema if not exists engage_private;
create function engage_private.me() returns public.engage_staff language sql stable security definer set search_path='' as $$
 select s from public.engage_staff s where user_id=auth.uid() and active
$$;
create function engage_private.event_visible(e public.events) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from engage_private.me() s where s.org_id=e.org_id and (
 s.role='marketing' or (s.role='compliance' and e.status='Compliance review') or (s.role='branch' and s.branch_id=e.branch_id)
 or (s.role='regional' and exists(select from public.engage_branches b where b.id=e.branch_id and b.region=s.region))
 or (s.role='event_staff' and exists(select from public.engage_event_staff a where a.event_id=e.id and a.staff_id=s.id))))
$$;
grant usage on schema engage_private to authenticated;
create policy staff_read on public.engage_staff for select to authenticated using
 (user_id=auth.uid() or (org_id=(engage_private.me()).org_id and (engage_private.me()).role='admin'));
create policy branch_read on public.engage_branches for select to authenticated using
 (org_id=(engage_private.me()).org_id);
create policy events_read on public.events for select to authenticated using(engage_private.event_visible(events));
create policy template_read on public.engage_templates for select to authenticated using(org_id=(engage_private.me()).org_id);
create policy template_manage on public.engage_templates for all to authenticated using
 (org_id=(engage_private.me()).org_id and (engage_private.me()).role='marketing')
 with check(org_id=(engage_private.me()).org_id and (engage_private.me()).role='marketing');
-- All writes to operational records go through narrowly scoped functions.
revoke all on public.engage_staff, public.engage_branches, public.engage_event_staff, public.engage_templates,
 public.events,public.registrations,public.assistance_requests from public,anon,authenticated;
grant select on public.engage_staff,public.engage_branches,public.events,public.engage_templates to authenticated;
grant insert(name,org_id),delete on public.engage_templates to authenticated;

create function public.engage_submit(title text, kind text, venue_name text, start_time timestamptz) returns uuid
language plpgsql security definer set search_path='' as $$
declare s public.engage_staff := engage_private.me(); eid uuid;
begin
 if s.role is distinct from 'branch' or nullif(trim(title),'') is null or start_time is null then raise exception 'Branch assignment and event details required'; end if;
 insert into public.events(org_id,branch_id,name,archetype,venue,starts_at,status) values(s.org_id,s.branch_id,trim(title),kind,venue_name,start_time,'Regional review') returning id into eid;
 return eid;
end $$;
alter table public.events add column review_note text;
create function public.engage_review(eid uuid, decision text, note text) returns void
language plpgsql security definer set search_path='' as $$
declare s public.engage_staff := engage_private.me(); e public.events;
begin
 select * into e from public.events where id=eid for update;
 if not engage_private.event_visible(e) or not coalesce(((s.role='regional' and e.status='Regional review')
 or (s.role='compliance' and e.status='Compliance review') or (s.role='marketing' and e.status='Head Office review') or (s.role='branch' and e.status='Changes requested' and decision='resubmit')),false)
 then raise exception 'Review unavailable'; end if;
 if decision='return' and nullif(trim(note),'') is not null then e.status:='Changes requested';
 elsif decision='approve' and s.role='regional' then e.status:='Compliance review';
 elsif decision='approve' and s.role='compliance' then e.status:='Head Office review';
 elsif decision='approve' and s.role='marketing' then e.status:='Published';
 elsif decision='resubmit' and s.role='branch' and nullif(trim(note),'') is not null then e.status:='Regional review';
 else raise exception 'Invalid decision or missing note'; end if;
 update public.events set status=e.status,review_note=note where id=eid;
end $$;
create function public.engage_attendance(eid uuid) returns table(id uuid,name text,checked_in_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.name,r.checked_in_at from public.registrations r join public.events e on e.id=r.event_id
 where e.id=eid and (engage_private.me()).role='event_staff' and engage_private.event_visible(e) order by r.name
$$;
create function public.engage_checkin(rid uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.registrations r set checked_in_at=coalesce(r.checked_in_at,now()) from public.events e
 where r.id=rid and r.event_id=e.id and (engage_private.me()).role='event_staff' and engage_private.event_visible(e);
 if not found then raise exception 'Registration unavailable'; end if;
end $$;
alter table public.assistance_requests add column outcome text;
create function public.engage_followups() returns table(id uuid,name text,email text,topic text,status text,outcome text)
language sql stable security definer set search_path='' as $$
 select a.id,r.name,r.email,a.topic,a.status,a.outcome from public.assistance_requests a
 join public.registrations r on r.id=a.registration_id join public.events e on e.id=r.event_id
 join engage_private.me() s on s.org_id=e.org_id where s.role='rm' and a.assigned_to=s.user_id
$$;
create function public.engage_outcome(request_id uuid, next_status text, call_note text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if next_status not in ('New','Contacted','Closed') or next_status is null then raise exception 'Invalid status'; end if;
 update public.assistance_requests a set status=next_status,outcome=call_note from public.registrations r,public.events e,engage_private.me() s
 where a.id=request_id and a.assigned_to=s.user_id and s.role='rm' and a.registration_id=r.id and r.event_id=e.id and s.org_id=e.org_id;
 if not found then raise exception 'Request unavailable'; end if;
end $$;

create function public.engage_set_access(address text, staff_role text, branch uuid, region_name text, enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare s public.engage_staff := engage_private.me(); target public.engage_staff;
begin
 if s.role is distinct from 'admin' then raise exception 'Admin access required'; end if;
 address:=lower(trim(address));
 if address=s.email or address !~ '^[^ @]+@[^ @]+\.[^ @]+$' then raise exception 'Choose another valid staff email'; end if;
 insert into public.engage_staff(org_id,email,role,branch_id,region,active)
 values(s.org_id,address,staff_role,branch,region_name,enabled) on conflict(email) do update
 set role=excluded.role,branch_id=excluded.branch_id,region=excluded.region,active=excluded.active
 where engage_staff.org_id=s.org_id returning * into target;
 if not found then raise exception 'Address unavailable'; end if;
 if staff_role <> 'event_staff' or not enabled then delete from public.engage_event_staff where staff_id=target.id; end if;
end $$;
create function public.engage_admin_events() returns table(id uuid,name text) language sql stable security definer set search_path='' as $$
 select e.id,e.name from public.events e join engage_private.me() s on s.org_id=e.org_id where s.role='admin' order by e.name
$$;
create function public.engage_assign_event(eid uuid, staff uuid, assigned boolean) returns void language plpgsql security definer set search_path='' as $$
declare s public.engage_staff := engage_private.me();
begin
 if s.role is distinct from 'admin' or not exists(select from public.events where id=eid and org_id=s.org_id)
 or not exists(select from public.engage_staff where id=staff and role='event_staff' and active and org_id=s.org_id)
 then raise exception 'Assignment unavailable'; end if;
 if assigned then insert into public.engage_event_staff values(eid,staff) on conflict do nothing;
 else delete from public.engage_event_staff where event_id=eid and staff_id=staff; end if;
end $$;
create function public.engage_report() returns table(event_id uuid,registrations bigint,attendance bigint) language sql stable security definer set search_path='' as $$
 select e.id,count(r.id),count(r.checked_in_at) from public.events e left join public.registrations r on r.event_id=e.id
 where (engage_private.me()).role in ('marketing','regional') and engage_private.event_visible(e) group by e.id
$$;
create function public.engage_walkin(eid uuid, attendee_name text, address text, consent boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if consent is not true or nullif(trim(attendee_name),'') is null or address !~ '^[^ @]+@[^ @]+[.][^ @]+$'
 or (engage_private.me()).role is distinct from 'event_staff' or not exists(select from public.events e where e.id=eid and e.status='Published' and engage_private.event_visible(e))
 then raise exception 'Published event, contact details and consent required'; end if;
 insert into public.registrations(event_id,name,email,event_consent_at,checked_in_at)
 values(eid,trim(attendee_name),lower(trim(address)),now(),now());
end $$;
create function public.engage_branch_people() returns table(id uuid,name text,event_name text)
language sql stable security definer set search_path='' as $$
 select r.id,r.name,e.name from public.registrations r join public.events e on e.id=r.event_id
 where (engage_private.me()).role='branch' and engage_private.event_visible(e)
$$;
create function public.engage_request_help(rid uuid, rm_email text, subject text, consent boolean) returns void
language plpgsql security definer set search_path='' as $$
declare owner_id uuid;
begin
 if consent is not true or nullif(trim(subject),'') is null or not exists(select from public.engage_branch_people() where id=rid)
 then raise exception 'Assigned participant and contact consent required'; end if;
 select user_id into owner_id from public.engage_staff where role='rm' and active and org_id=(engage_private.me()).org_id and email=lower(trim(rm_email));
 if owner_id is null then raise exception 'Choose an active RM who has signed in'; end if;
 insert into public.assistance_requests(registration_id,topic,consent_at,assigned_to) values(rid,subject,now(),owner_id);
end $$;
create table public.engage_campaigns (
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events on delete cascade,
 title text not null,channel text not null check(channel in ('Email','SMS','WhatsApp')), scheduled_for timestamptz not null
);
alter table public.engage_campaigns enable row level security;
revoke all on public.engage_campaigns from public,anon,authenticated;
grant select, insert(title,event_id,channel,scheduled_for), delete on public.engage_campaigns to authenticated;
create policy marketing_campaigns on public.engage_campaigns for all to authenticated using
 ((engage_private.me()).role='marketing' and exists(select from public.events e where e.id=event_id))
 with check ((engage_private.me()).role='marketing' and exists(select from public.events e where e.id=event_id));
do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='public' and left(p.proname,7)='engage_') or n.nspname='engage_private'
 loop execute format('revoke all on function %s from public,anon',f);
 execute format('grant execute on function %s to authenticated',f); end loop;
end $$;
