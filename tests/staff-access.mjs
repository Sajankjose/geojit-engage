import {
  PGlite
} from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite(),
  sql = s => db.exec(s),
  q = async s => (await db.query(s)).rows;
await sql("create role anon;create role authenticated;create schema auth;grant usage on schema auth to authenticated;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$");
for (const p of ['supabase/schema.sql', 'supabase/migrations/20261130_staff_access.sql', 'supabase/migrations/20261130_admin_workspace.sql']) await sql(fs.readFileSync(p, 'utf8'));
const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12, '0');
await sql(`insert into public.organizations(id,name) values('${id(1)}','G');insert into engage_branches values('${id(2)}','${id(1)}','Kochi','South'),('${id(3)}','${id(1)}','Delhi','North');`);
for (const [i, role] of ['admin', 'branch', 'regional', 'marketing', 'event_staff', 'rm', 'branch', 'compliance', 'rm'].entries()) {
  await sql(`insert into auth.users values('${id(i+10)}','u${i}@example.com',now());insert into engage_staff(id,org_id,email,role,branch_id,region) values('${id(i+20)}','${id(1)}','u${i}@example.com','${role}',${role==='branch'?"'"+id(i===1?2:3)+"'":"null"},${role==='regional'?"'South'":"null"});`);
}
const login = async i => {
  await sql(`reset role;set role authenticated;set request.jwt.claim.sub='${id(i+10)}';select engage_claim();`);
};
await login(1);
const eid = (await q("select engage_submit('IAP','General IAP','Kochi',now()) as id"))[0].id;
await login(6);
assert.equal((await q("select * from events")).length, 0);
await assert.rejects(() => sql(`select engage_review('${eid}','approve','')`));
await login(2);
await sql(`select engage_review('${eid}','approve','ok')`);
await login(3);
await assert.rejects(() => sql(`select engage_review('${eid}','approve','ok')`));
await login(7);
await sql(`select engage_review('${eid}','approve','ok')`);
await login(3);
await sql(`select engage_review('${eid}','approve','ok')`);
assert.equal((await q('select status from events'))[0].status, 'Published');
await login(4);
assert.equal((await q('select * from events')).length, 0);
await login(0);
await sql(`select engage_assign_event('${eid}','${id(24)}',true)`);
await login(4);
await sql(`select engage_walkin('${eid}','Tester','test@example.com',true)`);
const rid = (await q(`select * from engage_attendance('${eid}')`))[0].id;
await sql(`select engage_checkin('${rid}')`);
await assert.rejects(() => q('select * from registrations'));
await login(5);
await login(1);
await sql(`select engage_request_help('${rid}','u5@example.com','test',true)`);
await login(5);
const lead = (await q('select * from engage_followups()'))[0];
await sql(`select engage_outcome('${lead.id}','Contacted','Done')`);
await login(8);
assert.equal((await q('select * from engage_followups()')).length, 0);
await assert.rejects(() => sql(`select engage_outcome('${lead.id}','Closed','')`));
await login(0);
await sql("select engage_set_access('u4@example.com','event_staff',null,null,false)");
await login(4);
assert.equal((await q('select * from events')).length, 0);
await assert.rejects(() => sql(`select engage_checkin('${rid}')`));
await sql("reset role;set role anon");
await assert.rejects(() => sql("select engage_claim()"));
console.log('PASS migration, claim, branch isolation, gated reviews, staff assignment, attendance, RM isolation, revocation and anonymous permissions');
await login(0);
const sample = (await q(`select engage_admin_submit('${id(2)}','Admin event','IAP','Kochi',now()) as id`))[0].id;
await sql(`select engage_save_work('${sample}','budget',0,'{"expenses":[]}')`);
await assert.rejects(()=>sql(`select engage_save_work('${sample}','budget',0,'{}')`));
assert.equal((await q(`select * from engage_event_work('${sample}')`))[0].revision,1);
await assert.rejects(()=>sql(`select engage_review('${sample}','approve','skip regional review')`));
await sql("reset role");
await sql(`insert into organizations(id,name) values('${id(50)}','Other'); insert into events(id,org_id,name,archetype) values('${id(51)}','${id(50)}','Private','General')`);
await login(0);
assert.equal((await q(`select * from events where id='${id(51)}'`)).length,0);
await assert.rejects(()=>sql(`select engage_save_work('${id(51)}','budget',0,'{}')`));
await login(1);
await assert.rejects(()=>sql(`select engage_save_work('${sample}','budget',1,'{}')`));
assert.equal((await q(`select * from engage_event_work('${sample}')`)).length,0);
console.log('PASS admin creation, financial record revisions, review stages and organisation boundaries');
await db.close();
