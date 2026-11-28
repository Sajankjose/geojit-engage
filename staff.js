import {
  templates,
  branches,
  activities,
  readableDate
} from './model.js';
import {
  esc,
  button,
  select,
  field,
  check,
  panel,
  badge,
  metric,
  empty,
  row
} from './ui.js';
export function templateCards() {
  return '<div class="templates">' + templates.map((t, i) => `<button class="template t${i}" data-action="template" data-value="${i}"><span class="art" aria-hidden="true"></span><small>${t.level}</small><strong>${t.type}</strong><span>${t.goal}</span><b>Use template ↗</b></button>`).join('') + '</div>';
}
export function eventList(events) {
  return events.length ? events.map(e => row(`<b>${esc(e.name)}</b><div class="sub">${esc(readableDate(e.date))} · ${esc(e.venue)}</div>`, badge(e.status) + button('Manage', 'manage', e.id, true))).join('') : empty('No events match this view.');
}
export function overview(db, events) {
  const next = events.filter(e => ['Published', 'Live'].includes(e.status)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const hero = next ? `<section class="hero"><div><small>Featured event · ${esc(next.type)}</small><h2>${esc(next.name)}</h2><p>${esc(next.venue)} · ${esc(next.level)}</p>${button('Manage event →','manage',next.id)}</div><div class="datecard" aria-hidden="true"><span>${new Date(next.date).toLocaleString('en',{month:'short'})}</span><strong>${next.date.slice(8,10)}</strong><i>${next.date.slice(11)}</i></div></section>` : '';
  return hero + `<div class="metrics">${metric('Events',events.length)+metric('Registrations',db.people.length)+metric('Checked in',db.people.filter(p=>p.checked).length)+metric('Assistance requests',db.leads.length)}</div><h2>Pilot templates</h2>` + templateCards() + panel('Event portfolio', eventList(events));
}
export function builder(templateIndex, draft) {
  const t = draft || templates[templateIndex];
  return `<form id="builder"><ol class="steps" aria-label="Event setup progress"><li aria-current="step">1. Event details</li><li>2. Schedule</li><li>3. Team and agenda</li></ol>${panel('Event details',select('Pilot template','type',templates.map(t=>t.type),t.type)+field('Event title','name',t.name)+`<div class="cols">${field('Learning objective','goal',t.goal)+field('Theme','theme',t.theme)+field('Audience','audience',t.audience)+select('Experience level','level',['Essential','Interactive','Immersive'],t.level)}</div>`)}
  ${panel('Schedule and access','<div class="cols">'+field('Start date and time','date',t.date,'datetime-local')+select('Time zone','zone',['Asia/Kolkata','Asia/Dubai','Europe/London'],t.zone)+field('Duration in minutes','duration',t.duration||60,'number','required min="1" max="1440"')+field('Capacity','capacity',t.capacity||50,'number','required min="1" step="1"')+select('Format','format',['In-person','Online','Hybrid'],t.format)+select('Session language','language',['English','Malayalam'],t.language)+'</div>'+field('Venue or meeting link','venue',t.venue)+select('Registration access','access',['Public','Invitation only'],t.access)+field('Invitation code (for invitation-only events)','code',t.code||'','text','autocomplete="off"'))}
  ${panel('Team and agenda','<div class="cols">'+select('Organiser','owner',['Demo organiser','Regional organiser'],t.owner)+select('Presenter','presenter',['Demo educator','Regional educator'],t.presenter)+'</div><fieldset><legend>Assigned branches</legend>'+branches.map((b,i)=>check(b,'branches',b,t.branches?t.branches.includes(b):i===0)).join('')+'</fieldset><fieldset><legend>Activities in session order</legend>'+[...t.modules,...activities.filter(a=>!t.modules.includes(a))].map(a=>'<div class="agenda-item">'+check(a,'modules',a,t.modules.includes(a))+button('Move up','move-up',a,true)+'</div>').join('')+'</fieldset><p class="sub">All templates include registration, attendance, feedback and learning resources. Assistance requires a separate opt-in.</p>')}
  <div class="actions setup-actions">${button('Back','back','',true)+button('Continue','next')}<button type="submit">Save draft</button></div></form>`;
}
export function manage(e) {
  const next = {
    Draft: 'Submit for review',
    Published: 'Start live session',
    Live: 'Complete session',
    Completed: 'Start follow-up',
    'Follow-up': 'Archive event'
  };
  const editable = e.status === 'Draft';
  return button('Event budget','budget','',true) + button('Manage print collaterals','collaterals','',true) + panel(e.name, badge(e.status) + `<p>${esc(e.goal)}</p><dl>${Object.entries({'Session':readableDate(e.date)+' · '+e.zone,'Venue':e.venue,'Experience':e.level+' · '+e.language,'Team':[e.owner,e.presenter,...e.branches].join(' · '),'Capacity':e.capacity,'Access':e.access,'Agenda':e.modules.join(' → ')||'Presentation and feedback','Template version':e.version}).map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` + (e.reason ? '<p>Reviewer note · ' + esc(e.reason) + '</p>' : '') + '<div class="actions">' + (editable ? button('Edit draft', 'edit', '', true) + button('Preview invitation', 'preview', '', true) : '') + (next[e.status] ? button(next[e.status], 'advance') : '') + (['Published', 'Live'].includes(e.status) ? button(e.open ? 'Close registration' : 'Open registration', 'toggle', '', true) + button('Participant link and QR', 'share', '', true) : '') + (['Draft', 'Review', 'Admin review', 'Published', 'Live'].includes(e.status) ? button('Cancel event', 'cancel', '', true) : '') + '</div>') + (e.status === 'Published' ? panel('Schedule change', '<form id="reschedule">' + field('Revised start date and time', 'date', e.date, 'datetime-local') + '<button>Reschedule event</button></form>') : '');
}
export function staffPage(page, e, db, role, assignment) {
  const rows = k => db[k].filter(r => r.event === e.id);
  const people = rows('people').filter(p => role !== 'Branch coordinator' || (p.branch || e.branches[0]) === assignment),
    attended = people.filter(p => p.checked).length,
    responses = rows('responses');
  if (page === 'Host overview') return panel(e.name, '<p>' + esc(readableDate(e.date)) + ' · ' + esc(e.venue) + '</p><div class="metrics">' + metric('Registered', people.length) + metric('Attended', attended) + '</div>' + button('Participant link and QR', 'share'));
  if (page === 'Attendance desk') return panel('Attendance roster', people.map(p => row('<b>' + esc(p.name) + '</b><div class="sub">' + esc(p.email) + (p.walk ? ' · Walk-in' : '') + '</div>', p.checked ? badge('Checked in') : ['Published', 'Live'].includes(e.status) ? button('Check in', 'check', p.id) : '')).join('') || empty('No registrations yet.')) + (['Published', 'Live'].includes(e.status) ? panel('Assisted walk-in', `<form id="walkin">${field('Fictional name','name')+field('Fictional email','email','','email')+check('Participant agrees to event-related communication.','consent','yes',false,true)}<button>Register and check in</button></form>`) : '');
  if (page === 'Projector' || page === 'Presenter console') {
    const active = responses.filter(r => r.activity === e.activity);
    const counts = ['Getting started', 'Some confidence', 'Very confident', 'A price history', 'A guaranteed return'].map(a => [a, active.filter(r => r.answer === a).length]).filter(([, n]) => n);
    const display = panel(e.activity || 'Session screen', badge(e.status) + '<p>' + esc(e.name) + '</p>' + metric('Activity completions', active.length) + (counts.length ? (active.length >= 5 && counts.every(([, n]) => n >= 3) ? counts.map(([a, n]) => row(esc(a), String(n))).join('') : empty('Response breakdown is hidden while groups are small.')) : '') + rows('questions').filter(q => q.approved).map(q => row(esc(q.text), '')).join(''));
    if (page === 'Projector') return display;
    return panel('Live controls', `<p>${esc(e.goal)}</p><p>Agenda · ${esc(e.modules.join(' → ')||'Presentation')}</p>` + (e.status === 'Live' ? '<div class="actions">' + e.modules.map(a => button('Launch ' + a, 'activity', a, true)).join('') + button('End activity', 'activity', '') + '</div>' : empty('The organiser can start the session from Events.'))) + display + panel('Questions awaiting moderation', rows('questions').filter(q => !q.approved).map(q => row(esc(q.text), button('Show on projector', 'moderate', q.id, true))).join('') || empty('No questions awaiting moderation.'));
  }
  if (page === 'Requests') {
    let leads = rows('leads').filter(l => role === 'RM / executive' ? l.owner === 'Demo executive' : l.branch === assignment);
    return panel('Consented requests', leads.map(l => row('<b>' + esc(l.topic) + '</b><div>' + esc(l.name) + ' · ' + esc(l.email) + (l.method === 'Phone' ? ' · ' + esc(l.phone) : '') + '</div><div class="sub">' + esc(l.method) + ' · ' + esc(l.time) + ' · ' + esc(l.branch) + ' · ' + esc(l.owner) + '</div>', badge(l.status) + (!['Resolved', 'Withdrawn', 'Closed', 'Converted'].includes(l.status) ? `<form id="update-request" data-id="${l.id}">${select('Next status','status',({New:['Assigned'],Assigned:['Contacted','Unreachable','Declined'],Contacted:['Appointment','Resolved','Closed'],Appointment:['Resolved','Converted','Closed'],Unreachable:['Contacted','Closed'],Declined:['Closed']})[l.status]||['Closed'])}<button>Update request</button></form>` : ''))).join('') || empty('No consented requests assigned here.'));
  }
  if (page === 'Communications') return panel('Simulated delivery log', rows('outbox').map(m => row(esc(m.trigger), badge(m.state))).join('') || empty('Participant actions will appear here.')) + panel('Connected journeys', '<p>Confirmation and reminder on registration. Learning follow-up requires education consent. Requested assistance creates a simulated D365 handoff. Cancellation suppresses pending reminders.</p>');
  if (page === 'Analytics') {
    const share = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';
    return '<div class="metrics">' + metric('Registrations', people.length) + metric('Walk-ins', people.filter(p => p.walk).length) + metric('Attendance', share(attended, people.length)) + metric('Participation', share(new Set(responses.map(r => r.person)).size, attended)) + metric('Feedback responses', rows('feedback').length) + metric('Usefulness / 5', rows('feedback').length ? (rows('feedback').reduce((s, f) => s + Number(f.rating), 0) / rows('feedback').length).toFixed(1) : '—') + metric('Assistance requests', rows('leads').length) + metric('Resolved or converted', rows('leads').filter(l => ['Resolved', 'Converted'].includes(l.status)).length) + '</div>';
  }
  return '';
}
