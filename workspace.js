import {consoleView} from './live-session.js';
import {budgetView, updateBudget} from './budget.js';
import {collateralPage, drawProof, formats} from './collaterals.js';
import {metric} from './ui.js';
import {
  supabaseUrl,
  publishableKey
} from './config.js';
import {
  esc,
  field,
  panel,
  badge
} from './ui.js';

const $ = selector => document.querySelector(selector);
document.body.classList.add('staff-workspace');
const root = $('#app');
const note = $('#notice');
const labels = {
  branch: 'Branch coordinator',
  regional: 'Regional manager',
  marketing: 'Marketing / Head Office',
  event_staff: 'Event staff',
  rm: 'Relationship manager',
  admin: 'Platform admin',
  compliance: 'Compliance reviewer'
};
for (const selector of ['label[for=role]', '#role', '#scope-label', '#scope', '#new']) $(selector).hidden = true;
$('footer').textContent = 'Geojit Engage · Staff workspace';
$('#context').textContent = 'Geojit Engage';
const key = 'engage.auth.' + supabaseUrl;
let session, profile, email, viewVersion = 0;
let events = [],
  branches = [],
  staff = [];
const options = (items, value = 'id', label = 'name') => items.map(x => '<option value="' + esc(x[value]) + '">' + esc(x[label]) + '</option>').join('');
const select = (label, name, items) => '<label>' + esc(label) + '<select required name="' + name + '">' + items + '</select></label>';
const form = (action, body, caption) => '<form data-action="' + action + '">' + body + '<button>' + esc(caption) + '</button></form>';
const consent = label => '<label><input required type="checkbox" name="consent"> ' + esc(label) + '</label>';
const hidden = (name, value) => '<input type="hidden" name="' + name + '" value="' + esc(value) + '">';
const text = msg => '<p>' + esc(msg) + '</p>';
const rpc = (name, data = {}) => request('/rest/v1/rpc/engage_' + name, data);
const read = table => request('/rest/v1/' + table);

const adminGroups = {
  'Event management': ['Events', 'Create event', 'Review queue', 'Event budget', 'Event assignments'],
  'Engagement': ['Live sessions', 'Attendance', 'Follow-ups', 'Communications'],
  'Resources': ['Templates', 'Print collaterals', 'Demo tools'],
  'Administration': ['Staff access']
};
const adminPages = ['Overview', 'Analytics', ...Object.values(adminGroups).flat()];
let adminPage = 'Overview', eventId = '', stock = 'banner', workEvent;
const previews = {'Events':'Events','Create event':'Event builder','Review queue':'Review queue','Event budget':'Event budget','Print collaterals':'Print collaterals',Attendance:'Attendance desk','Follow-ups':'Requests',Templates:'Templates',Communications:'Communications',Analytics:'Analytics'};
const migrationURL = 'https://github.com/Sajankjose/geojit-engage/blob/main/supabase/migrations/20261130_admin_workspace.sql';
const utilityButtons = '<button data-click="reload">Refresh workspace</button><button data-click="logout">Sign out</button>';
function adminNavigation() {
  const nav = $('#nav');
  if ($('#admin-menu')) {
    nav.querySelectorAll('[data-page]').forEach(button => {
      const current = button.dataset.page === adminPage;
      button.classList.toggle('active', current);
      if (current) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    const group = nav.querySelector('[aria-current="page"]')?.closest('details');
    if (group) group.open = true;
    nav.querySelector('.mobile-nav-toggle').setAttribute('aria-expanded','false');
    return;
  }
  const utilities = utilityButtons;
  const link = page => '<button data-click="admin-page" data-page="'+esc(page)+'"'+
    (page===adminPage?' class="active" aria-current="page"':'')+'>'+esc(page)+'</button>';
  const groups = Object.entries(adminGroups).map(([label,pages]) =>
    '<details class="nav-group"'+(pages.includes(adminPage)?' open':'')+'><summary>'+esc(label)+'</summary>'+
    pages.map(link).join('')+(label==='Administration'?'<div class="nav-utilities">'+utilities+'</div>':'')+'</details>');
  nav.innerHTML = '<button class="mobile-nav-toggle" aria-expanded="false" aria-controls="admin-menu">Menu</button>'+
    '<div id="admin-menu">'+link('Overview')+groups.slice(0,3).join('')+link('Analytics')+groups[3]+'</div>';
  const toggle = nav.querySelector('.mobile-nav-toggle');
  toggle.onclick = () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded')!=='true'));
  const sections = nav.querySelectorAll('.nav-group');
  sections.forEach(section => section.addEventListener('toggle', () => {
    if(section.open) sections.forEach(other => { if(other!==section) other.open=false; });
  }));
}
function demoTools() {
  return panel('Interactive walkthroughs', text('These tools use fictional records stored in this browser.')+
    ['Event builder','Tool library','Presenter console','Projector','Participant hub','Host overview','Administration'].map(page =>
    '<p><a href="?demo&amp;view='+encodeURIComponent(page)+'">'+esc(page==='Administration'?'Demo audit history':page)+'</a></p>').join(''));
}
async function adminPageContent(me, staffHtml, assignmentHtml) {
  if(adminPage==='Staff access') return staffHtml;
  if(adminPage==='Event assignments') return assignmentHtml || panel('Event assignments',text('Create an event and grant an employee the Event staff role to assign them.'));
  if(adminPage==='Demo tools') return demoTools();
  const eventList = events.map(e=>'<p>'+esc(e.name)+'</p>').join('') || text('No events yet.');
  if(adminPage==='Overview') return '<div class="metrics">'+metric('Events',events.length)+metric('Active staff',staff.filter(s=>s.active).length)+metric('Branches',branches.length)+'</div>'+
    panel('Event portfolio',eventList)+'<div class="actions"><button data-click="admin-page" data-page="Create event">Create event</button><button class="secondary" data-click="admin-page" data-page="Staff access">Manage staff</button></div>';
  if(adminPage==='Print collaterals' && !events.length){workEvent=null;return collateralPage(null,stock);}
  try {
    await rpc('event_work',{eid:null});
  } catch(err) {
    if(err.code!=='PGRST202') throw err;
    return panel('Database update required',text('Apply the admin workspace migration once in the Supabase SQL Editor to enable live event operations.')+'<a href="'+migrationURL+'">Open admin workspace SQL</a></p><p><a href="?demo&amp;view='+encodeURIComponent(previews[adminPage])+'">Try this feature with fictional data</a>');
  }
  events = await read('events?select=id,name,status,branch_id,review_note,starts_at,venue,archetype,format,modules,timezone&order=starts_at');
  const eventSelect = select('Event','event_id',options(events));
  const branchSelect = select('Branch','branch',options(branches));
  if(adminPage==='Create event') {
    const templates=await read('engage_templates?select=name&order=name');
    return panel('Event details',form('admin_submit',branchSelect+field('Event name','title')+select('Template','kind',options([{name:'General IAP'},...templates],'name','name'))+field('Venue','venue_name')+field('Start (local time)','start_time','','datetime-local'),'Submit for regional review'));
  }
  if(adminPage==='Templates') {
    const templates=await read('engage_templates?select=name&order=name');
    return panel('Event templates',templates.map(t=>text(t.name)).join('')+form('template',field('Template name','name'),'Add template'));
  }
  if(adminPage==='Communications') {
    const plans=await read('engage_campaigns?select=title,channel,scheduled_for,event_id&order=scheduled_for');
    return panel('Campaign plans',plans.map(x=>text([x.title,x.channel,events.find(e=>e.id===x.event_id)?.name,new Date(x.scheduled_for).toLocaleString()].join(' · '))).join('')+
      (events.length?form('campaign',eventSelect+field('Campaign name','title')+select('Channel','channel','<option>Email</option><option>SMS</option><option>WhatsApp</option>')+field('Planned time','scheduled_for','','datetime-local'),'Save plan'):text('Create an event to plan a campaign.')));
  }
  if(adminPage==='Analytics') {
    const counts=await rpc('report');
    let sessions=[];
    try {sessions=await rpc('session_report');} catch(error){if(error.code!=='PGRST202')throw error;}
    return panel('Event participation',counts.map(x=>{
      const extra=sessions.find(s=>s.event_id===x.event_id);
      return '<article><h3>'+esc(events.find(e=>e.id===x.event_id)?.name||'Event')+'</h3>'+text(x.registrations+' registered · '+x.attendance+' attended')+
        (extra?text(extra.participants+' activity participants · '+extra.feedback_count+' feedback responses · '+(extra.average_rating??'—')+' / 5 usefulness · '+extra.requests+' follow-ups · '+extra.queued+' messages queued'):'')+'</article>';
    }).join('')||text('No events to report.'));
  }
  if(adminPage==='Follow-ups') {
    const [requests,people]=await Promise.all([rpc('followups'),rpc('branch_people')]);
    return panel('Participant requests',requests.map(x=>'<h3>'+esc(x.name)+'</h3>'+text(x.topic)+badge(x.status)+(x.status==='Withdrawn'?'':form('route_request',hidden('request_id',x.id)+field('Assign to RM email','rm_email','','email'),'Assign RM'))+(x.status==='Withdrawn'?'':form('outcome',hidden('request_id',x.id)+select('Status','next_status',['New','Contacted','Closed'].map(v=>'<option '+(v===x.status?'selected':'')+'>'+v+'</option>').join(''))+field('Outcome','call_note',x.outcome),'Save outcome'))).join('')||text('No follow-ups.'))+
      (people.length?panel('Assign a follow-up',form('request_help',select('Participant','rid',options(people.map(p=>({...p,name:p.name+' · '+p.event_name}))))+field('RM email','rm_email','','email')+field('Requested help','subject')+consent('Participant agreed to be contacted.') ,'Assign follow-up')):'');
  }
  if(adminPage==='Events' || adminPage==='Review queue') {
    const queue=adminPage==='Review queue';
    const list=queue?events.filter(e=>['Regional review','Compliance review','Head Office review'].includes(e.status)):events;
    return panel(queue?'Pending approvals':'Event portfolio',list.map(e=>'<article><h3>'+esc(e.name)+'</h3>'+badge(e.status)+text([branches.find(b=>b.id===e.branch_id)?.name,e.venue,e.starts_at && new Date(e.starts_at).toLocaleString()].filter(Boolean).join(' · '))+(e.review_note?text(e.review_note):'')+
      (queue && e.status==='Head Office review'?form('review',hidden('eid',e.id)+select('Decision','decision','<option value="approve">Approve and publish</option><option value="return">Request changes</option>')+field('Review note','note','','text',''),'Save decision'):'')+'</article>').join('')||text(queue?'No events awaiting review.':'No events yet.'));
  }
  if(!events.length) return panel(adminPage,text('Create an event to use this workspace.'));
  const e=events.find(x=>x.id===eventId)||events[0];
  eventId=e.id;
  const picker='<label>Selected event<select id="admin-event">'+events.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===eventId?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label>';
  if(adminPage==='Live sessions') {
    const published=events.filter(x=>['Published','Live','Completed','Follow-up','Archived','Cancelled'].includes(x.status));
    if(!published.length)return panel('Live sessions',text('Publish an event after its reviews to open participant registration and presenter controls.'));
    const selected=published.find(x=>x.id===eventId)||published[0];
    eventId=selected.id;
    const choices='<label>Event<select id="admin-event">'+published.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===eventId?'selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select></label>';
    try{return choices+consoleView(selected,await rpc('session_manage',{eid:eventId}));}
    catch(error){if(error.code!=='PGRST202')throw error;return panel('Activate live sessions','<a href="https://github.com/Sajankjose/geojit-engage/blob/main/supabase/migrations/20261130_live_sessions.sql">Open live sessions SQL</a>'+text('Run once in the project SQL Editor and refresh.'));}
  }
  if(adminPage==='Attendance') return picker+'<button data-click="attendance" data-id="'+esc(e.id)+'">Open attendance desk</button>';
  const assets=await rpc('event_work',{eid:e.id});
  workEvent={...e,date:e.starts_at,zone:e.timezone||'Asia/Kolkata',type:e.archetype,goal:e.archetype,language:'',branches:branches.filter(b=>b.id===e.branch_id).map(b=>b.name),collaterals:{}};
  for(const x of assets) {
    const value={...x.payload,version:x.revision};
    if(x.item==='budget') workEvent.budget=value; else workEvent.collaterals[x.item]=value;
  }
  if(adminPage==='Event budget') return picker+budgetView(workEvent,true);
  return picker+(e.starts_at?collateralPage(workEvent,stock):text('A scheduled start date is required to print this event.'));
}

function clearSession() {
  adminPage='Overview'; eventId=''; workEvent=null;
  ++viewVersion;
  root.inert=false; root.removeAttribute('aria-busy');
  session = profile = null;
  staff = events = branches = [];
  sessionStorage.removeItem(key);
  $('#nav').replaceChildren();
  root.replaceChildren();
}
async function request(path, body, method = body === undefined ? 'GET' : 'POST') {
  const headers = {
    apikey: publishableKey,
    'Content-Type': 'application/json'
  };
  if (session?.access_token) headers.Authorization = 'Bearer ' + session.access_token;
  const res = await fetch(supabaseUrl.replace(/\/$/, '') + path, {
    method,
    headers,
    body: JSON.stringify(body),
    cache: 'no-store'
  });
  const raw = await res.text();
  const data = raw ? JSON.parse(raw) : null;
  if (!res.ok) {
    if (res.status === 401 && session && !path.startsWith('/auth/')) {
      clearSession();
      login();
    }
    throw Object.assign(Error(data?.message || data?.msg || data?.error_description || 'Request failed. Please try again.'), {code:data?.code});
  }
  return data;
}

function login() {
  document.body.classList.add('sign-in');
  $('#context').textContent = 'Geojit Engage';
  $('#heading').textContent = 'Staff sign-in';
  root.innerHTML = panel(email ? 'Verify your email' : 'Sign in to your workspace', email ?
    text('Enter the code sent to ' + email) + form('verify', field('Email code', 'token', '', 'text', 'required autocomplete="one-time-code"'), 'Verify code') + '<button data-click="restart">Use another email</button>' :
    form('password', field('Email', 'email', '', 'email', 'required autocomplete="username"') + field('Password', 'password', '', 'password', 'required autocomplete="current-password"') + '<label class="check"><input type="checkbox" data-show-password> Show password</label>', 'Sign in') +
    '<details><summary>Sign in with an email code</summary>' + form('send', field('Work email', 'email', '', 'email'), 'Email me a sign-in code') + '</details>');
}

function remember(auth) {
  session = {
    access_token: auth.access_token,
    refresh_token: auth.refresh_token,
    expires_at: Date.now() + auth.expires_in * 1000,
    user: auth.user
  };
  sessionStorage.setItem(key, JSON.stringify(session));
}
async function refreshToken() {
  if (session && session.expires_at < Date.now() + 60000) {
    try {
      remember(await request('/auth/v1/token?grant_type=refresh_token', {
        refresh_token: session.refresh_token
      }));
    } catch (error) {
      clearSession();
      login();
      throw error;
    }
  }
}
async function dashboard() {
  const version = ++viewVersion;
  if (!$('#nav').childElementCount) $('#nav').innerHTML=utilityButtons;
  root.setAttribute('aria-busy','true');
  root.inert = true;
  try {
    await loadDashboard(version);
  } finally {
    if (version === viewVersion) {
      root.removeAttribute('aria-busy');
      root.inert = false;
    }
  }
}
async function loadDashboard(version) {
  await refreshToken();
  await rpc('claim');
  const [me] = await read('engage_staff?select=*&user_id=eq.' + encodeURIComponent(session.user.id));
  if (version !== viewVersion) return;
  if (profile && (!me?.active || me.role !== profile.role || me.org_id !== profile.org_id)) {
    root.replaceChildren();
    $('#nav').replaceChildren();
  }
  profile = me;
  if (!me?.active) {
    document.body.classList.remove('sign-in');
    $('#nav').innerHTML = utilityButtons;
    $('#heading').textContent = 'Access pending';
    root.innerHTML = text('Ask your platform admin to enable access for ' + session.user.email + '.');
    return;
  }
  const listings = await Promise.all([me.role === 'admin' ? rpc('admin_events') : read('events?select=id,name,status,branch_id,review_note,starts_at,venue&order=starts_at'), read('engage_branches?select=id,name,region&order=name')]);
  if (version !== viewVersion) return;
  [events, branches] = listings;
  let html = '';
  if (me.role === 'admin') {
    const directoryRows = await read('engage_staff?select=id,email,role,branch_id,region,active&order=email');
    if(version !== viewVersion) return;
    staff = directoryRows;
    const directory = staff.map(person => {
      const scope = person.role === 'branch' ? branches.find(branch => branch.id === person.branch_id)?.name : person.region;
      return '<tr><th scope="row">' + esc(person.email) + '</th><td>' + esc(labels[person.role]) +
        '</td><td>' + esc(scope || '—') + '</td><td>' + badge(person.active ? 'Active' : 'Inactive') + '</td></tr>';
    }).join('');
    html = panel('Staff directory', '<div class="staff-directory" tabindex="0" aria-label="Staff directory"><table><thead><tr><th>Email</th><th>Role</th><th>Branch or region</th><th>Status</th></tr></thead><tbody>' + directory + '</tbody></table></div>') +
      panel('Manage staff access', form('access', field('Work email', 'address', '', 'email') + select('Role', 'staff_role', Object.entries(labels).map(([v, l]) => '<option value="' + v + '">' + esc(l) + '</option>').join('')) +
        '<label>Branch (branch coordinators)<select name="branch"><option value="">Choose branch</option>' + options(branches) + '</select></label>' + field('Region (regional managers)', 'region_name', '', 'text', 'list="regions"') + '<datalist id="regions">' + options(branches, 'region', 'region') + '</datalist>' +
        select('Access', 'enabled', '<option value="true">Active</option><option value="false">Inactive</option>'), 'Save access') + text('Share this staff sign-in link with the employee after granting access.') + '<a href="mailto:?subject=Geojit%20Engage%20staff%20access&body=' + encodeURIComponent('Sign in with your approved work email at ' + location.origin + location.pathname + '?staff') + '">Email staff sign-in link</a>');
    const workers = staff.filter(s => s.role === 'event_staff' && s.active);
    let assignmentHtml='';
    if (events.length && workers.length) assignmentHtml = panel('Event assignments', form('assign_event', select('Event', 'eid', options(events)) + select('Staff member', 'staff', options(workers, 'id', 'email')) + select('Assignment', 'assigned', '<option value="true">Assign</option><option value="false">Remove</option>'), 'Save assignment'));
    html=await adminPageContent(me,html,assignmentHtml);
  } else if (me.role === 'rm') {
    const leads = await rpc('followups');
    html = panel('My follow-ups', leads.map(l => '<h3>' + esc(l.name) + '</h3>' + text(l.email + ' · ' + l.topic) + badge(l.status) + form('outcome', hidden('request_id', l.id) + select('Status', 'next_status', ['New', 'Contacted', 'Closed'].map(v => '<option ' + (v === l.status ? 'selected' : '') + '>' + v + '</option>').join('')) + field('Call outcome', 'call_note', l.outcome), 'Save outcome')).join('') || text('No follow-ups assigned.'));
  } else {
    const templates = await read('engage_templates?select=id,name&order=name');
    if (me.role === 'branch') {
      html += panel('Request an event', form('submit', field('Event name', 'title') + select('Template', 'kind', options([{
        name: 'General IAP'
      }, ...templates], 'name', 'name')) + field('Venue', 'venue_name') + field('Start (local time)', 'start_time', '', 'datetime-local'), 'Submit for regional review'));
      const people = await rpc('branch_people');
      if (people.length) html += panel('Assign a participant follow-up', form('request_help', select('Participant', 'rid', options(people.map(p => ({
        ...p,
        name: p.name + ' · ' + p.event_name
      })))) + field('RM work email', 'rm_email', '', 'email') + field('Requested help', 'subject') + consent('Participant agreed to be contacted about this request.'), 'Assign follow-up'));
    }
    if (me.role === 'marketing') {
      html += panel('Event templates', templates.map(t => text(t.name)).join('') + form('template', field('Template name', 'name'), 'Add template'));
      const campaigns = await read('engage_campaigns?select=title,channel,event_id,scheduled_for&order=scheduled_for');
      html += panel('Campaign planning', campaigns.map(c => text(c.title + ' · ' + c.channel + ' · ' + (events.find(e => e.id === c.event_id)?.name || '') + ' · ' + new Date(c.scheduled_for).toLocaleString())).join('') + (events.length ? form('campaign', select('Event', 'event_id', options(events)) + field('Campaign name', 'title') + select('Channel', 'channel', '<option>Email</option><option>SMS</option><option>WhatsApp</option>') + field('Planned time', 'scheduled_for', '', 'datetime-local'), 'Save campaign plan') : text('Campaigns can be planned once an event exists.')));
    }
    const reports = ['regional', 'marketing'].includes(me.role) ? await rpc('report') : [];
    html += panel('My events', events.map(e => {
      const report = reports.find(r => r.event_id === e.id);
      let item = '<h3>' + esc(e.name) + '</h3>' + badge(e.status) + text([branches.find(b => b.id === e.branch_id)?.name, e.venue, e.starts_at && new Date(e.starts_at).toLocaleString()].filter(Boolean).join(' · '));
      if (e.review_note) item += text(e.review_note);
      if (report) item += text(report.registrations + ' registered · ' + report.attendance + ' attended');
      if ((me.role === 'regional' && e.status === 'Regional review') || (me.role === 'compliance' && e.status === 'Compliance review') || (me.role === 'marketing' && e.status === 'Head Office review')) item += form('review', hidden('eid', e.id) + select('Decision', 'decision', '<option value="approve">' + (me.role === 'marketing' ? 'Approve and publish' : me.role === 'regional' ? 'Forward to Compliance' : 'Forward to Head Office') + '</option><option value="return">Request changes</option>') + field('Review note (required for changes)', 'note', '', 'text', ''), 'Save decision');
      if (me.role === 'branch' && e.status === 'Changes requested') item += form('review', hidden('eid', e.id) + hidden('decision', 'resubmit') + field('Revised proposal', 'note'), 'Resubmit');
      if (['marketing','event_staff'].includes(me.role) && ['Published','Live','Completed','Follow-up','Archived','Cancelled'].includes(e.status)) item+='<button data-click="session" data-id="'+esc(e.id)+'">Session console</button>';
      if (me.role === 'event_staff') item += '<button data-click="attendance" data-id="' + esc(e.id) + '">Open attendance desk</button>';
      return '<article>' + item + '</article>';
    }).join('') || text('No events in your assigned scope.'));
  }
  if (version === viewVersion) {
    document.body.classList.remove('sign-in','print-collateral');
    $('#collateral-sheet').replaceChildren();
    $('#collateral-size').textContent='';
    if(me.role==='admin') adminNavigation();
    else $('#nav').innerHTML=utilityButtons;
    $('#heading').textContent=me.role==='admin' && adminPage!=='Overview'?adminPage:labels[me.role];
    $('#context').textContent=session.user.email;
    root.innerHTML=html;
    const editor=$('#collateral-editor');
    if(editor || (profile?.role==='admin' && adminPage==='Print collaterals' && $('#proof'))) { document.body.classList.add('print-collateral'); drawProof(workEvent,editor,stock); }
  }
}
async function attendance(id) {
  const rows = await rpc('attendance', {
    eid: id
  });
  root.innerHTML = panel(events.find(e => e.id === id)?.name || 'Attendance', rows.map(r => '<p>' + esc(r.name) + ' ' + (r.checked_in_at ? 'Checked in' : '<button data-click="checkin" data-id="' + esc(r.id) + '" data-event="' + esc(id) + '">Check in</button>') + '</p>').join('') +
    (['Published','Live'].includes(events.find(e => e.id === id)?.status) ? form('walkin', hidden('eid', id) + field('Walk-in name', 'attendee_name') + field('Work or personal email', 'address', '', 'email') + consent('Participant agreed to event registration.'), 'Register and check in') : ''));
}
document.addEventListener('change', event => {
  if(event.target.id==='admin-event') {
    eventId=event.target.value;
    dashboard().catch(error=>{note.textContent=error.message;});
  }
  if (event.target.matches('[data-show-password]')) {
    event.target.form.elements.password.type = event.target.checked ? 'text' : 'password';
  }
});

document.addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target,
    a = f.dataset.action,
    d = Object.fromEntries(new FormData(f));
  const btn = f.querySelector('button');
  btn.disabled = true;
  note.textContent = '';
  try {
    if (a === 'password') {
      remember(await request('/auth/v1/token?grant_type=password', { email: d.email.trim(), password: d.password }));
      f.reset();
      await dashboard();
      return;
    }
    if (a === 'send') {
      await request('/auth/v1/otp', {
        email: d.email,
        create_user: true
      });
      email = d.email;
      login();
      return;
    }
    if (a === 'verify') {
      remember(await request('/auth/v1/verify', {
        email,
        token: d.token.trim(),
        type: 'email'
      }));
      email = null;
      await dashboard();
      return;
    }
    await refreshToken();
    if(a==='reschedule'){
      await rpc('session_manage',{eid:eventId,command:'reschedule',value:new Date(d.start_time).toISOString()});
      await dashboard();note.textContent='Schedule updated.';return;
    }
    if(f.dataset.budget || f.id==='collateral-editor') {
      const revision=Number(f.dataset.version);
      let kind=f.dataset.kind || 'budget', content;
      if(kind==='budget') {
        const copy=structuredClone(workEvent);
        updateBudget(copy,f,d);
        content=copy.budget;
      } else content={headline:d.headline,copy:d.copy,quantity:Number(d.quantity),stage:d.stage};
      await rpc('save_work',{eid:f.dataset.event,kind,expected:revision,content});
      await dashboard();
      note.textContent='Saved.';
      return;
    }
    if (a === 'access') {
      d.branch = d.staff_role === 'branch' ? d.branch || null : null;
      d.region_name = d.staff_role === 'regional' ? d.region_name.trim() : null;
      d.enabled = d.enabled === 'true';
    }
    if (a === 'assign_event') d.assigned = d.assigned === 'true';
    if ('consent' in d) d.consent = d.consent === 'on';
    if (d.start_time) d.start_time = new Date(d.start_time).toISOString();
    if (a === 'template') await request('/rest/v1/engage_templates', {
      ...d,
      org_id: profile.org_id
    });
    else if (a === 'campaign') await request('/rest/v1/engage_campaigns', {
      ...d,
      scheduled_for: new Date(d.scheduled_for).toISOString()
    });
    else await rpc(a === 'access' ? 'set_access' : a, d);
    if (a === 'walkin') await attendance(d.eid);
    else await dashboard();
    note.textContent = 'Saved.';
  } catch (e) {
    note.textContent = e.message;
  } finally {
    btn.disabled = false;
  }
});
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-session-command], [data-click], [data-action="collateral-format"], [data-action="collateral-print"], [data-action="remove-expense"]');
  if (!b) return;
  note.textContent = '';
  b.disabled = true;
  try {
    if (b.dataset.click === 'restart') {
      email = null;
      login();
      return;
    }
    if (b.dataset.click === 'logout') {
      try {
        await request('/auth/v1/logout', {});
      } finally {
        clearSession();
        email = null;
        $('#context').textContent = 'Geojit Engage';
        login();
      }
      return;
    }
    await refreshToken();
    if(b.dataset.click==='session'){
      const e=events.find(x=>x.id===b.dataset.id);
      eventId=e.id;root.innerHTML=consoleView(e,await rpc('session_manage',{eid:e.id}),profile.role);return;
    }
    if(b.dataset.sessionCommand){
      if(b.dataset.sessionCommand==='cancel' && !window.confirm('Cancel this event and close registration?'))return;
      const state=await rpc('session_manage',{eid:eventId,command:b.dataset.sessionCommand,value:b.dataset.value||''});
      if(profile.role!=='admin'){root.innerHTML=consoleView(events.find(x=>x.id===eventId),state,profile.role);return;}
      await dashboard();return;
    }
    if(b.dataset.click==='admin-page' && profile?.role==='admin' && adminPages.includes(b.dataset.page)) {
      adminPage=b.dataset.page; await dashboard(); return;
    }
    if(b.dataset.action==='collateral-format' && Object.prototype.hasOwnProperty.call(formats,b.dataset.value)) {stock=b.dataset.value; await dashboard(); return;}
    if(b.dataset.action==='collateral-print') {drawProof(workEvent,$('#collateral-editor'),stock); window.print(); return;}
    if(b.dataset.action==='remove-expense') {
      const budget=structuredClone(workEvent.budget);
      budget.expenses=budget.expenses.filter(x=>x.id!==b.dataset.value);
      await rpc('save_work',{eid:workEvent.id,kind:'budget',expected:Number(b.dataset.version),content:budget});
      await dashboard();return;
    }
    if (b.dataset.click === 'attendance') await attendance(b.dataset.id);
    if (b.dataset.click === 'checkin') {
      await rpc('checkin', {
        rid: b.dataset.id
      });
      await attendance(b.dataset.event);
    }
    if (b.dataset.click === 'reload') await dashboard();
  } catch (e) {
    note.textContent = e.message;
  } finally {
    b.disabled = false;
  }
});
if (!supabaseUrl || !publishableKey) {
  document.body.classList.add('sign-in');
  $('#context').textContent = 'Geojit Engage';
  $('#heading').textContent = 'Staff sign-in';
  root.innerHTML = panel('Connection pending', text('The staff workspace will open once the Geojit Engage Supabase project is connected.') + '<a href="?demo">Open fictional demo</a>');
} else {
  try {
    session = JSON.parse(sessionStorage.getItem(key));
    if (session) await dashboard();
    else login();
  } catch (e) {
    note.textContent = e.message;
    if (!session) login();
  }
}

document.addEventListener('input', ev=>{if(ev.target.form?.id==='collateral-editor') drawProof(workEvent,ev.target.form);});
