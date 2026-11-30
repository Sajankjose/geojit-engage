begin;

create or replace function engage_private.event_visible(e public.events) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from engage_private.me() s where s.org_id=e.org_id and (
 s.role in ('marketing','admin') or (s.role='compliance' and e.status='Compliance review') or (s.role='branch' and s.branch_id=e.branch_id)
 or (s.role='regional' and exists(select from public.engage_branches b where b.id=e.branch_id and b.region=s.region))
 or (s.role='event_staff' and exists(select from public.engage_event_staff a where a.event_id=e.id and a.staff_id=s.id))))
$$;

create or replace function public.engage_review(eid uuid, decision text, note text) returns void
language plpgsql security definer set search_path='' as $$
declare s public.engage_staff := engage_private.me(); e public.events;
begin
 select * into e from public.events where id=eid for update;
 if not engage_private.event_visible(e) or not coalesce(((s.role='regional' and e.status='Regional review')
 or (s.role='compliance' and e.status='Compliance review') or (s.role in ('marketing','admin') and e.status='Head Office review') or (s.role='branch' and e.status='Changes requested' and decision='resubmit')),false)
 then raise exception 'Review unavailable'; end if;
 if decision='return' and nullif(trim(note),'') is not null then e.status:='Changes requested';
 elsif decision='approve' and s.role='regional' then e.status:='Compliance review';
 elsif decision='approve' and s.role='compliance' then e.status:='Head Office review';
 elsif decision='approve' and s.role in ('marketing','admin') then e.status:='Published';
 elsif decision='resubmit' and s.role='branch' and nullif(trim(note),'') is not null then e.status:='Regional review';
 else raise exception 'Invalid decision or missing note'; end if;
 update public.events set status=e.status,review_note=note where id=eid;
end $$;

create or replace function public.engage_report() returns table(event_id uuid,registrations bigint,attendance bigint) language sql stable security definer set search_path='' as $$
 select e.id,count(r.id),count(r.checked_in_at) from public.events e left join public.registrations r on r.event_id=e.id
 where (engage_private.me()).role in ('marketing','regional','admin') and engage_private.event_visible(e) group by e.id
$$;

create or replace function public.engage_branch_people() returns table(id uuid,name text,event_name text)
language sql stable security definer set search_path='' as $$
 select r.id,r.name,e.name from public.registrations r join public.events e on e.id=r.event_id
 where (engage_private.me()).role in ('branch','admin') and engage_private.event_visible(e)
$$;

create or replace function public.engage_attendance(eid uuid) returns table(id uuid,name text,checked_in_at timestamptz)
language sql stable security definer set search_path='' as $$
 select r.id,r.name,r.checked_in_at from public.registrations r join public.events e on e.id=r.event_id
 where e.id=eid and (engage_private.me()).role in ('event_staff','admin') and engage_private.event_visible(e) order by r.name
$$;

create or replace function public.engage_checkin(rid uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.registrations r set checked_in_at=coalesce(r.checked_in_at,now()) from public.events e
 where r.id=rid and r.event_id=e.id and (engage_private.me()).role in ('event_staff','admin') and engage_private.event_visible(e);
 if not found then raise exception 'Registration unavailable'; end if;
end $$;

create or replace function public.engage_walkin(eid uuid, attendee_name text, address text, consent boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if consent is not true or nullif(trim(attendee_name),'') is null or address !~ '^[^ @]+@[^ @]+[.][^ @]+$'
 or (engage_private.me()) .role not in ('event_staff','admin') or not exists(select from public.events e where e.id=eid and e.status='Published' and engage_private.event_visible(e))
 then raise exception 'Published event, contact details and consent required'; end if;
 insert into public.registrations(event_id,name,email,event_consent_at,checked_in_at)
 values(eid,trim(attendee_name),lower(trim(address)),now(),now());
end $$;

create or replace function public.engage_followups() returns table(id uuid,name text,email text,topic text,status text,outcome text)
language sql stable security definer set search_path='' as $$
 select a.id,r.name,r.email,a.topic,a.status,a.outcome from public.assistance_requests a
 join public.registrations r on r.id=a.registration_id join public.events e on e.id=r.event_id
 join engage_private.me() s on s.org_id=e.org_id where (s.role='admin' or (s.role='rm' and a.assigned_to=s.user_id))
$$;

create or replace function public.engage_outcome(request_id uuid, next_status text, call_note text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if next_status not in ('New','Contacted','Closed') or next_status is null then raise exception 'Invalid status'; end if;
 update public.assistance_requests a set status=next_status,outcome=call_note from public.registrations r,public.events e,engage_private.me() s
 where a.id=request_id and (s.role='admin' or (s.role='rm' and a.assigned_to=s.user_id)) and a.registration_id=r.id and r.event_id=e.id and s.org_id=e.org_id;
 if not found then raise exception 'Request unavailable'; end if;
end $$;

create policy admin_templates on public.engage_templates for all to authenticated using ((engage_private.me()).role='admin' and org_id=(engage_private.me()).org_id) with check ((engage_private.me()).role='admin' and org_id=(engage_private.me()).org_id);

create policy admin_campaigns on public.engage_campaigns for all to authenticated using ((engage_private.me()).role='admin' and exists(select from public.events e where e.id=event_id and e.org_id=(engage_private.me()).org_id)) with check ((engage_private.me()).role='admin' and exists(select from public.events e where e.id=event_id and e.org_id=(engage_private.me()).org_id));

create function public.engage_admin_submit(branch uuid,title text,kind text,venue_name text,start_time timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare s public.engage_staff := engage_private.me(); eid uuid;
begin
 if s.role is distinct from 'admin' or not exists(select from public.engage_branches where id=branch and org_id=s.org_id)
 or nullif(trim(title),'') is null or start_time is null then raise exception 'Choose a branch and complete event details'; end if;
 insert into public.events(org_id,branch_id,name,archetype,venue,starts_at,status)
 values(s.org_id,branch,trim(title),kind,venue_name,start_time,'Regional review') returning id into eid;
 return eid;
end $$;
-- Keep supplier costs and working artwork private to organisation admins.
create table engage_private.event_work (
 event_id uuid references public.events on delete cascade, item text not null,
 revision integer not null, payload jsonb not null, primary key(event_id,item)
);
create function public.engage_event_work(eid uuid) returns table(item text,revision integer,payload jsonb)
language sql stable security definer set search_path='' as $$
 select w.item,w.revision,w.payload from engage_private.event_work w join public.events e on e.id=w.event_id
 join engage_private.me() s on s.org_id=e.org_id where e.id=eid and s.role='admin'
$$;
create function public.engage_save_work(eid uuid,kind text,expected integer,content jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.events e join engage_private.me() s on s.org_id=e.org_id where s.role='admin' and e.id=eid)
 or kind not in ('budget','banner','invite','leaflet','standee') or jsonb_typeof(content) is distinct from 'object'
 then raise exception 'Event resource unavailable'; end if;
 if expected=0 then
 insert into engage_private.event_work values(eid,kind,1,content) on conflict do nothing;
 else
 update engage_private.event_work set payload=content, revision=revision+1 where event_id=eid and item=kind and revision=expected;
 end if;
 if not found then raise exception 'Another admin saved changes. Refresh before editing again'; end if;
end $$;
revoke all on engage_private.event_work from public,anon,authenticated;
revoke all on function public.engage_admin_submit(uuid,text,text,text,timestamptz),public.engage_event_work(uuid),public.engage_save_work(uuid,text,integer,jsonb) from public,anon;
grant execute on function public.engage_admin_submit(uuid,text,text,text,timestamptz),public.engage_event_work(uuid),public.engage_save_work(uuid,text,integer,jsonb) to authenticated;
commit;
