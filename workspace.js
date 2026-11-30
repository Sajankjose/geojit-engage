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

function clearSession() {
  ++viewVersion;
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
    throw Error(data?.message || data?.msg || data?.error_description || 'Request failed. Please try again.');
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
  document.body.classList.remove('sign-in');
  const version = ++viewVersion;
  root.replaceChildren();
  $('#nav').innerHTML = '<button data-click="reload">Refresh workspace</button><button data-click="logout">Sign out</button>';
  await refreshToken();
  await rpc('claim');
  const [me] = await read('engage_staff?select=*&user_id=eq.' + encodeURIComponent(session.user.id));
  if (version !== viewVersion) return;
  profile = me;
  if (!me?.active) {
    $('#heading').textContent = 'Access pending';
    root.innerHTML = text('Ask your platform admin to enable access for ' + session.user.email + '.');
    return;
  }
  $('#heading').textContent = labels[me.role];
  $('#context').textContent = session.user.email;
  [events, branches] = await Promise.all([me.role === 'admin' ? rpc('admin_events') : read('events?select=id,name,status,branch_id,review_note,starts_at,venue&order=starts_at'), read('engage_branches?select=id,name,region&order=name')]);
  let html = '';
  if (me.role === 'admin') {
    staff = await read('engage_staff?select=id,email,role,branch_id,region,active&order=email');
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
    if (events.length && workers.length) html += panel('Event assignments', form('assign_event', select('Event', 'eid', options(events)) + select('Staff member', 'staff', options(workers, 'id', 'email')) + select('Assignment', 'assigned', '<option value="true">Assign</option><option value="false">Remove</option>'), 'Save assignment'));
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
      if (me.role === 'event_staff') item += '<button data-click="attendance" data-id="' + esc(e.id) + '">Open attendance desk</button>';
      return '<article>' + item + '</article>';
    }).join('') || text('No events in your assigned scope.'));
  }
  if (version === viewVersion) root.innerHTML = html;
}
async function attendance(id) {
  const rows = await rpc('attendance', {
    eid: id
  });
  root.innerHTML = panel(events.find(e => e.id === id)?.name || 'Attendance', rows.map(r => '<p>' + esc(r.name) + ' ' + (r.checked_in_at ? 'Checked in' : '<button data-click="checkin" data-id="' + esc(r.id) + '" data-event="' + esc(id) + '">Check in</button>') + '</p>').join('') +
    (events.find(e => e.id === id)?.status === 'Published' ? form('walkin', hidden('eid', id) + field('Walk-in name', 'attendee_name') + field('Work or personal email', 'address', '', 'email') + consent('Participant agreed to event registration.'), 'Register and check in') : ''));
}
document.addEventListener('change', event => {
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
  const b = ev.target.closest('[data-click]');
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
