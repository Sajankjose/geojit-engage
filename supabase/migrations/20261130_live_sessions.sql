begin;
create table engage_private.sessions (
 event_id uuid primary key references public.events on delete cascade,
 invitation uuid unique not null default gen_random_uuid(), projector uuid unique not null default gen_random_uuid(),
 active text, registration_open boolean not null default true
);
create table engage_private.tickets (
 token uuid primary key default gen_random_uuid(), registration_id uuid unique not null references public.registrations on delete cascade
);
create table engage_private.questions (
 id uuid primary key default gen_random_uuid(), registration_id uuid not null references public.registrations on delete cascade,
 question text not null, approved boolean not null default false
);
create table engage_private.session_log (
 event_id uuid not null references public.events on delete cascade, actor uuid, action text not null, at timestamptz not null default now()
);
revoke all on engage_private.sessions,engage_private.tickets,engage_private.questions,engage_private.session_log from public,anon,authenticated;
create function engage_private.session_manager(eid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.events e join engage_private.me() s on s.org_id=e.org_id
 where e.id=eid and (s.role in ('admin','marketing') or (s.role='event_staff' and engage_private.event_visible(e))))
$$;
create function public.engage_session_manage(eid uuid, command text default 'view', value text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare e public.events; s engage_private.sessions; target text;
begin
 if not engage_private.session_manager(eid) then raise exception 'Event access required'; end if;
 select * into strict e from public.events where id=eid for update;
 if e.status not in ('Published','Live','Completed','Follow-up','Archived','Cancelled') then raise exception 'Event publication required'; end if;
 insert into engage_private.sessions(event_id) values(eid) on conflict do nothing;
 if command in ('start','complete','follow-up','archive','cancel') then
 target:=case when command='start' and e.status='Published' then 'Live' when command='complete' and e.status='Live' then 'Completed'
 when command='follow-up' and e.status='Completed' then 'Follow-up' when command='archive' and e.status='Follow-up' then 'Archived'
 when command='cancel' and e.status in ('Published','Live') and (engage_private.me()).role in ('admin','marketing') then 'Cancelled' end;
 if target is null then raise exception 'Event status has changed'; end if;
 update public.events set status=target where id=eid;
 if target in ('Cancelled','Completed') then update public.communication_outbox set status='suppressed' where event_id=eid and trigger_name='Event reminder' and status='pending'; end if;
 update engage_private.sessions set active=null where event_id=eid;
 elsif command='activity' and e.status='Live' and value in ('','Live poll','Quiz','FFT Quick Check','Service discovery','Q&A') then
 update engage_private.sessions set active=nullif(value,'') where event_id=eid;
 elsif command in ('open','close') and e.status in ('Published','Live') then
 update engage_private.sessions set registration_open=(command='open') where event_id=eid;
 elsif command='moderate' then
 update engage_private.questions q set approved=true from public.registrations r where q.id=value::uuid and r.id=q.registration_id and r.event_id=eid;
 if not found then raise exception 'Question unavailable'; end if;
 elsif command='reschedule' and e.status='Published' and (engage_private.me()).role in ('admin','marketing') then
 update public.events set starts_at=value::timestamptz where id=eid;
 elsif command<>'view' or command is null then raise exception 'Action unavailable'; end if;
 if command<>'view' then insert into engage_private.session_log values(eid,auth.uid(),command,now()); end if;
 select * into s from engage_private.sessions where event_id=eid;
 return to_jsonb(s)||jsonb_build_object('status',coalesce(target,e.status),'questions',coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'text',q.question)) from engage_private.questions q join public.registrations r on r.id=q.registration_id where r.event_id=eid and not q.approved),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(to_jsonb(l) order by l.at desc) from (select action,at from engage_private.session_log where event_id=eid order by at desc limit 30) l),'[]'::jsonb));
end $$;
create function public.engage_session_page(link uuid, ticket uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s engage_private.sessions; e public.events; r public.registrations; display boolean; result jsonb; breakdown jsonb;
begin
 select * into s from engage_private.sessions where invitation=link or projector=link;
 if not found then raise exception 'Event link unavailable'; end if;
 select * into e from public.events where id=s.event_id;
 if e.status not in ('Published','Live','Completed','Follow-up','Archived','Cancelled') then raise exception 'Event unavailable'; end if;
 display:=s.projector=link;
 result:=jsonb_build_object('display',display,'name',e.name,'venue',e.venue,'starts',e.starts_at,'status',e.status,'active',s.active,'open',s.registration_open and e.status in ('Published','Live'));
 if e.status='Live' then result:=result||jsonb_build_object('questions',coalesce((select jsonb_agg(q.question) from engage_private.questions q join public.registrations p on p.id=q.registration_id where q.approved and p.event_id=e.id),'[]'::jsonb)); end if;
 if display then
 select case when sum(n)>=5 and min(n)>=3 then jsonb_object_agg(answer,n) else '{}'::jsonb end into breakdown from
 (select x.answer#>>'{}' answer,count(*) n from public.responses x join public.activities a on a.id=x.activity_id where a.event_id=e.id and a.kind=s.active group by x.answer) t;
 return result||jsonb_build_object('registered',(select count(*) from public.registrations where event_id=e.id),'attended',(select count(checked_in_at) from public.registrations where event_id=e.id),'results',breakdown);
 end if;
 select p.* into r from public.registrations p join engage_private.tickets t on t.registration_id=p.id where p.event_id=e.id and t.token=ticket;
 if found then result:=result||jsonb_build_object('registered',true,'checked',r.checked_in_at is not null,'answered',exists(select from public.responses x join public.activities a on a.id=x.activity_id where x.registration_id=r.id and a.kind=s.active and a.event_id=e.id),'feedback',exists(select from public.feedback where registration_id=r.id),'requested',exists(select from public.assistance_requests where registration_id=r.id and status not in ('Closed','Withdrawn'))); end if;
 return result;
end $$;
create function public.engage_session_register(link uuid, attendee text, address text, consent boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare e public.events; rid uuid; token_id uuid;
begin
 select ev.* into e from public.events ev join engage_private.sessions s on s.event_id=ev.id where s.invitation=link for update of ev;
 if e.id is null or e.status not in ('Published','Live') or not exists(select from engage_private.sessions where event_id=e.id and registration_open) or consent is not true or coalesce(length(trim(attendee)),0) not between 1 and 160 or length(address)>254 or coalesce(address,'') !~ '^[^ @]+@[^ @]+[.][^ @]+$' then raise exception 'Registration unavailable or incomplete'; end if;
 if e.capacity is not null and (select count(*) from public.registrations where event_id=e.id)>=e.capacity then raise exception 'Registration is full'; end if;
 insert into public.registrations(event_id,name,email,event_consent_at) values(e.id,trim(attendee),lower(trim(address)),now()) returning id into rid;
 insert into public.communication_outbox(event_id,registration_id,trigger_name) values(e.id,rid,'Registration confirmation'),(e.id,rid,'Event reminder');
 insert into engage_private.tickets(registration_id) values(rid) returning token into token_id;
 return token_id;
end $$;
create function public.engage_session_action(link uuid,ticket uuid,command text,value text,activity text default '') returns void language plpgsql security definer set search_path='' as $$
declare e public.events; r public.registrations; active_kind text; aid uuid;
begin
 select ev.* into e from public.events ev join engage_private.sessions s on s.event_id=ev.id where s.invitation=link for update of ev;
 select p.* into r from public.registrations p join engage_private.tickets t on t.registration_id=p.id where t.token=ticket and p.event_id=e.id for update of p;
 if r.id is null then raise exception 'Registration required'; end if;
 select active into active_kind from engage_private.sessions where event_id=e.id;
 if command='withdraw' then update public.assistance_requests set status='Withdrawn' where registration_id=r.id and status not in ('Closed','Withdrawn');
 elsif e.status in ('Cancelled','Archived') then raise exception 'Event closed';
 elsif command='checkin' and e.status in ('Published','Live') then update public.registrations set checked_in_at=coalesce(checked_in_at,now()) where id=r.id;
 elsif command='help' and length(trim(value)) between 1 and 500 and not exists(select from public.assistance_requests where registration_id=r.id and status not in ('Closed','Withdrawn')) then
 insert into public.assistance_requests(registration_id,topic,consent_at) values(r.id,value,now());
 elsif command='feedback' and r.checked_in_at is not null and value in ('1','2','3','4','5') and not exists(select from public.feedback where registration_id=r.id) then
 insert into public.feedback(registration_id,rating) values(r.id,value::int);
 elsif command='question' and e.status='Live' and r.checked_in_at is not null and length(trim(value)) between 1 and 500 then
 insert into engage_private.questions(registration_id,question) values(r.id,trim(value));
 elsif command='answer' and e.status='Live' and r.checked_in_at is not null and active_kind=activity and
 ((activity='Live poll' and value in ('Getting started','Some confidence','Very confident')) or
 (activity='Quiz' and value in ('A price history','A guaranteed return')) or (activity in ('FFT Quick Check','Service discovery') and value='Completed')) then
 select id into aid from public.activities where event_id=e.id and kind=activity limit 1;
 if aid is null then insert into public.activities(event_id,kind) values(e.id,activity) returning id into aid; end if;
 insert into public.responses(activity_id,registration_id,answer) values(aid,r.id,to_jsonb(value)) on conflict do nothing;
 else raise exception 'Action unavailable. Refresh the event.'; end if;
end $$;
revoke all on function engage_private.session_manager(uuid),public.engage_session_manage(uuid,text,text),public.engage_session_page(uuid,uuid),public.engage_session_register(uuid,text,text,boolean),public.engage_session_action(uuid,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.engage_session_manage(uuid,text,text) to authenticated;
grant execute on function public.engage_session_page(uuid,uuid),public.engage_session_register(uuid,text,text,boolean),public.engage_session_action(uuid,uuid,text,text,text) to anon,authenticated;
create or replace function public.engage_walkin(eid uuid, attendee_name text, address text, consent boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if consent is not true or nullif(trim(attendee_name),'') is null or address !~ '^[^ @]+@[^ @]+[.][^ @]+$'
 or (engage_private.me()) .role not in ('event_staff','admin') or not exists(select from public.events e where e.id=eid and e.status in ('Published','Live') and engage_private.event_visible(e))
 then raise exception 'Published event, contact details and consent required'; end if;
 insert into public.registrations(event_id,name,email,event_consent_at,checked_in_at)
 values(eid,trim(attendee_name),lower(trim(address)),now(),now());
end $$;
create or replace function public.engage_outcome(request_id uuid, next_status text, call_note text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if next_status not in ('New','Contacted','Closed') or next_status is null then raise exception 'Invalid status'; end if;
 update public.assistance_requests a set status=next_status,outcome=call_note from public.registrations r,public.events e,engage_private.me() s
 where a.status <> 'Withdrawn' and a.id=request_id and (s.role='admin' or (s.role='rm' and a.assigned_to=s.user_id)) and a.registration_id=r.id and r.event_id=e.id and s.org_id=e.org_id;
 if not found then raise exception 'Request unavailable'; end if;
end $$;
create function public.engage_route_request(request_id uuid, rm_email text) returns void language plpgsql security definer set search_path='' as $$
declare me public.engage_staff:=engage_private.me(); owner_id uuid;
begin
 if me.role is distinct from 'admin' then raise exception 'Admin required'; end if;
 select user_id into owner_id from public.engage_staff where org_id=me.org_id and role='rm' and active and email=lower(trim(rm_email));
 if owner_id is null then raise exception 'Choose an active RM who has signed in'; end if;
 update public.assistance_requests a set assigned_to=owner_id from public.registrations r, public.events e
 where a.id=request_id and a.registration_id=r.id and r.event_id=e.id and e.org_id=me.org_id and a.status not in ('Closed','Withdrawn');
 if not found then raise exception 'Request unavailable'; end if;
end $$;
revoke all on function public.engage_route_request(uuid,text) from public,anon;
grant execute on function public.engage_route_request(uuid,text) to authenticated;
create function public.engage_session_report() returns table(event_id uuid,participants bigint,feedback_count bigint,average_rating numeric,requests bigint,queued bigint)
language sql stable security definer set search_path='' as $$
 select e.id,(select count(distinct x.registration_id) from public.responses x join public.activities a on a.id=x.activity_id where a.event_id=e.id),
 (select count(*) from public.feedback f join public.registrations r on r.id=f.registration_id where r.event_id=e.id),
 (select round(avg(f.rating),1) from public.feedback f join public.registrations r on r.id=f.registration_id where r.event_id=e.id),
 (select count(*) from public.assistance_requests a join public.registrations r on r.id=a.registration_id where r.event_id=e.id and a.status<>'Withdrawn'),
 (select count(*) from public.communication_outbox o where o.event_id=e.id and o.status='pending')
 from public.events e join engage_private.me() s on s.org_id=e.org_id where s.role in ('admin','marketing','regional') and engage_private.event_visible(e)
$$;
revoke all on function public.engage_session_report() from public,anon;
grant execute on function public.engage_session_report() to authenticated;
commit;
