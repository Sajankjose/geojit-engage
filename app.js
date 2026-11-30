import {budgetView, budgetTotals, updateBudget} from './budget.js';
import {formats, collateralPage, drawProof} from './collaterals.js';
import {
  roles,
  templates,
  branches,
  visibleEvents,
  read,
  storageKey,
  uid,
  queue,
  calendar,
  openForRegistration,
  fitness
} from './model.js';
import {
  esc,
  button,
  panel,
  badge,
  empty,
  row
} from './ui.js';
import {
  templateCards,
  eventList,
  overview,
  builder,
  manage,
  staffPage
} from './staff.js';
import {
  participant,
  personFor
} from './participant.js';
const $ = s => document.querySelector(s);
const previewPage = new URLSearchParams(location.search).get('view');
const previewRole = Object.keys(roles).find(r=>roles[r].includes(previewPage));
const linked = new URLSearchParams(location.search).get('event');
let db = read(),
  role = linked ? 'Participant' : previewRole || 'Marketing admin',
  page = !linked && previewRole ? previewPage : roles[role][0],
  current = linked || db.events[0].id,
  editing = null,
  templateIndex = 0;
const assignments = {
  'Branch coordinator': branches,
  'Presenter': ['Demo educator', 'Regional educator'],
  'Event organiser': ['Demo organiser', 'Regional organiser']
};
let assignment = '';
const events = () => visibleEvents(db, role, assignment);
const selected = () => events().find(e => e.id === current);
const audit = (action) => db.audit.push({
  event: current,
  role,
  action,
  at: new Date().toISOString()
});
const save = () => localStorage.setItem(storageKey, JSON.stringify(db));

function message(text) {
  $('#notice').textContent = text;
}
let step = 0;
let collateralKind = 'banner';

function go(target) {
  step = 0;
  if (!roles[role].includes(target) && !(target === 'Event details' && roles[role].includes('Events'))) return;
  page = target;
  message('');
  render();
  window.scrollTo(0, 0);
}

function render() {
  const scopes = assignments[role] || [];
  if (!scopes.includes(assignment)) assignment = scopes[0] || '';
  $('#scope').hidden = $('#scope-label').hidden = !scopes.length;
  $('#scope').innerHTML = scopes.map(s => `<option ${assignment===s?'selected':''}>${s}</option>`).join('');
  const list = events();
  if (!list.some(e => e.id === current) && !linked) current = list[0]?.id;
  const e = selected();
  $('#role').innerHTML = Object.keys(roles).map(r => `<option ${r===role?'selected':''}>${esc(r)}</option>`).join('');
  $('#role').disabled = !!linked;
  $('#nav').innerHTML = roles[role].filter(p => p !== 'Event builder').map(p => `<button class="${p===page||(p==='Events'&&page==='Event details')?'active':''}" data-page="${p}">${p}</button>`).join('');
  $('#context').textContent = role + ' workspace';
  $('#heading').textContent = page === 'Overview' ? 'Event overview' : page;
  $('#new').hidden = !roles[role].includes('Event builder') || page === 'Event builder';
  let html = '';
  if (page === 'Overview') html = overview(db, list);
  else if (page === 'Events') html = panel('Event portfolio', eventList(list));
  else if (page === 'Event details' && e) html = manage(e);
  else if (page === 'Event builder') html = builder(templateIndex, editing ? db.events.find(e => e.id === editing) : null);
  else if (page === 'Templates') html = templateCards();
  else if (page === 'Tool library') html = panel('Pilot activities', [
    ['Live poll', 'Confidence check · aggregate responses'],
    ['Quiz', 'Market history · instant learning feedback'],
    ['FFT Quick Check', 'Six reflections · private educational takeaway'],
    ['Service discovery', 'Flip, FundsGenie and MyGeojit · private takeaway'],
    ['Q&A', 'Anonymous question · presenter moderation']
  ].map(([name, detail]) => row('<b>' + name + '</b><div class="sub">' + detail + '</div>', badge('Demo v1'))).join(''));
  else if (page === 'Review queue') {
    const final = role === 'Marketing admin';
    const pending = list.filter(e => e.status === (final ? 'Admin review' : 'Review'));
    html = panel(final ? 'Final approval for publication' : 'Compliance review', pending.map(e => {
      const details = '<h3>'+esc(e.name)+'</h3><p>'+esc(e.goal)+'</p><div class="sub">'+esc([e.date,e.zone,e.venue,e.level,e.access,e.modules.join(', ')||'Presentation only'].join(' · '))+'</div>';
      const approve = final ? 'Approve and publish' : 'Forward to admin';
      return '<section class="review-event" data-budget-version="'+(e.budget?.version||0)+'">'+details+(final ? budgetView(e) : '')+
        '<div class="actions">'+button(approve,final?'publish':'approve',e.id)+button('Return to organiser','reject',e.id,true)+'</div></section>';
    }).join('') || empty('No events are waiting for this review.'));
  } else if (page === 'Administration') {
    html = panel('Workspace previews', Object.entries(roles).map(([r, views]) => row(esc(r), esc(views.join(' · ')))).join('')) + panel('Audit history', [...db.audit].reverse().map(a => row(esc(a.action) + ' · ' + esc(db.events.find(e => e.id === a.event)?.name), esc(a.role) + ' · ' + esc(new Date(a.at).toLocaleString()))).join('') || empty('No changes recorded.'));
  } else if (e) {
    if (!linked) html = '<label class="picker">Selected event<select id="picker">' + list.map(x => `<option value="${esc(x.id)}" ${e.id===x.id?'selected':''}>${esc(x.name)}</option>`).join('') + '</select></label>';
    html += page === 'Event budget' ? (role === 'Event organiser' ? budgetView(e,true) : panel('Expense details · '+e.name,budgetView(e))) : page === 'Print collaterals' ? collateralPage(e, collateralKind) : page === 'Participant hub' ? participant(e, db) : staffPage(page, e, db, role, assignment);
  } else html = empty(linked ? 'This event is unavailable in this browser demo.' : 'No events assigned to this workspace.');
  $('#app').innerHTML = html;
  if (page === 'Event builder') showStep();
  const editor = $('#collateral-editor');
  document.body.classList.toggle('print-collateral', !!editor);
  if (editor) {
    drawProof(e, editor);
    document.fonts.ready.then(() => { if (editor.isConnected) drawProof(e, editor); });
  } else {
    $('#collateral-size').textContent = '';
    $('#collateral-sheet').replaceChildren();
  }
}

function showStep() {
  const form = $('#builder');
  [...form.querySelectorAll('section')].forEach((section, i) => section.hidden = i !== step);
  [...form.querySelectorAll('.steps li')].forEach((el, i) => i === step ? el.setAttribute('aria-current', 'step') : el.removeAttribute('aria-current'));
  form.querySelector('[data-action=back]').hidden = !step;
  form.querySelector('[data-action=next]').hidden = step === 2;
  form.querySelector('[type=submit]').hidden = step !== 2;
}

function nextStep() {
  const invalid = $('#builder section:not([hidden])').querySelector(':invalid');
  if (invalid) return invalid.reportValidity();
  const f = $('#builder');
  if (step === 1 && f.elements.access.value === 'Invitation only' && !f.elements.code.value.trim()) return message('Enter an invitation code.');
  if (step === 1 && f.elements.format.value !== 'In-person' && !/^https:\/\//i.test(f.elements.venue.value)) return message('Enter the HTTPS meeting link in the venue field.');
  step = Math.min(2, step + 1);
  showStep();
  message('');
  $('#builder section:not([hidden]) input, #builder section:not([hidden]) select')?.focus();

}
document.addEventListener('change', ev => {
  if (ev.target.id === 'role') {
    role = ev.target.value;
    editing = null;
    go(roles[role][0]);
  }
  if (ev.target.id === 'scope') {
    assignment = ev.target.value;
    message('');
    render();
  }
  if (ev.target.id === 'picker') {
    current = ev.target.value;
    message('');
    render();
  }
  if (ev.target.name === 'type' && page === 'Event builder') {
    const t = templates.find(t => t.type === ev.target.value),
      f = ev.target.form;
    for (const k of ['name', 'goal', 'theme', 'audience', 'level']) f.elements[k].value = t[k];
    for (const el of f.querySelectorAll('[name=modules]')) el.checked = t.modules.includes(el.value);
  }
});

function suppress(e, person, trigger) {
  db.outbox.filter(m => m.event === e.id && (!person || m.person === person) && m.trigger === trigger).forEach(m => m.state = 'Suppressed');
}

function share(e) {
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('event', e.id);
  const box = document.createElement('dialog');
  box.innerHTML = '<h2>Participant invitation</h2><p>This demo link opens sample events on any browser. Newly created events are stored on this browser only.</p><canvas aria-label="Event invitation QR code"></canvas><p><a href="' + esc(url.href) + '" target="_blank" rel="noopener">Open participant hub ↗</a></p><label>Invitation URL<input readonly value="' + esc(url.href) + '"></label><form method="dialog"><button>Close</button></form>';
  const qr = new window.EventQR(-1, 1);
  qr.addData(url.href);
  qr.make();
  const c = box.querySelector('canvas'),
    size = qr.getModuleCount(),
    scale = 5;
  c.width = c.height = (size + 8) * scale;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#022f2d';
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (qr.isDark(y, x)) ctx.fillRect((x + 4) * scale, (y + 4) * scale, scale, scale);
  document.body.append(box);
  box.addEventListener('close', () => box.remove());
  box.showModal();
}

function transition(e, status) {
  e.status = status;
  if (status !== 'Live') e.open = status === 'Published';
  e.activity = '';
  audit(status);
  if (status === 'Cancelled') suppress(e, null, 'Event reminder');
  if (status === 'Completed') db.people.filter(p => p.event === e.id).forEach(p => queue(db, e.id, p.id, p.checked ? 'Thank-you and resources' : 'Alternate resources'));
}

function withWriteLock(action) {
  return navigator.locks ? navigator.locks.request(storageKey, action) : action();
}
document.addEventListener('click', ev => {
  const action = ev.target.closest('button')?.dataset.action;
  const mutations = ['remove-expense','publish','approve', 'reject', 'advance', 'cancel', 'toggle', 'activity', 'moderate', 'selfcheck', 'check', 'withdraw-education', 'withdraw-request'];
  if (mutations.includes(action)) return withWriteLock(() => click(ev));
  click(ev);
});

function click(ev) {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.page) {
    editing = null;
    return go(b.dataset.page);
  }
  const a = b.dataset.action,
    v = b.dataset.value;
  if (!a) return;
  // Refresh before writes so open tabs act on current attendance and session state.
  if (a === 'budget') return go('Event budget');
  if (a === 'collaterals') return go('Print collaterals');
  if (a === 'collateral-format' && Object.hasOwnProperty.call(formats, v)) {
    collateralKind = v;
    return render();
  }
  if (a === 'collateral-print') {
    const editor = $('#collateral-editor');
    if (editor?.reportValidity()) {
      drawProof(selected(), editor);
      window.print();
    }
    return;
  }
  if (a === 'next') return nextStep();
  if (a === 'back') {
    step = Math.max(0, step - 1);
    showStep();
    return;
  }
  if (a === 'move-up') {
    const item = b.closest('.agenda-item'),
      prev = item.previousElementSibling;
    if (prev?.classList.contains('agenda-item')) item.parentElement.insertBefore(item, prev);
    return;
  }
  db = read();
  let e = selected();
  const p = e && personFor(e, db);
  if (a === 'template') {
    templateIndex = Number(v);
    editing = null;
    return go('Event builder');
  }
  if (a === 'manage') {
    current = v;
    return go('Event details');
  }
  if (a === 'remove-expense') {
    if (role !== 'Event organiser' || page !== 'Event budget' || !e?.budget || e.budget.version !== Number(b.dataset.version)) return render();
    const expense = e.budget.expenses.find(x => x.id === v);
    if (!expense || !confirm('Remove this expense from the event budget?')) return;
    e.budget.expenses = e.budget.expenses.filter(x => x.id !== v);
    e.budget.version++;
    audit('Removed expense · '+expense.description);
  } else if (['approve','reject','publish'].includes(a)) {
    const final = role === 'Marketing admin';
    if (!(final || role === 'Compliance reviewer') || (a === 'publish' && !final) || (a === 'approve' && final)) return;
    e = events().find(x => x.id === v && x.status === (final ? 'Admin review' : 'Review'));
    if (!e || page !== 'Review queue') return render();
    current = e.id;
    if (a === 'reject') {
      const reason = prompt('Reason for returning this event');
      if (!reason?.trim()) return;
      e.reason = reason;
      transition(e, 'Draft');
    } else {
      e.reason = '';
      if (final) {
        if (Number(b.closest('.review-event')?.dataset.budgetVersion) !== (e.budget?.version||0)) {
          render();
          return message('The expense details have changed. Review the latest figures before publishing.');
        }
        e.publicationApproval = {role, at:new Date().toISOString(), budget:budgetTotals(e), version:e.budget?.version||0};
        audit('Final approval for publication');
      }
      transition(e, final ? 'Published' : 'Admin review');
    }
  } else if (!e) return;
  else if (a === 'edit' && e.status === 'Draft') {
    editing = e.id;
    return go('Event builder');
  } else if (a === 'advance') {
    const next = {
      Draft: 'Review',
      Published: 'Live',
      Live: 'Completed',
      Completed: 'Follow-up',
      'Follow-up': 'Archived'
    } [e.status];
    if (!next) return render();
    transition(e, next);
  } else if (a === 'cancel') {
    if (!confirm('Cancel this event and suppress pending reminders?')) return;
    transition(e, 'Cancelled');
  } else if (a === 'toggle') {
    e.open = !e.open;
    audit(e.open ? 'Registration opened' : 'Registration closed');
  } else if (a === 'preview') {
    const box = document.createElement('dialog');
    box.innerHTML = panel(e.name, badge('Participant preview') + '<p>' + esc(e.goal) + '</p><p>' + esc([e.date, e.zone, e.venue, e.language].join(' · ')) + '</p><p>' + esc(e.modules.join(' → ') || 'Presentation and feedback') + '</p>') + '<form method="dialog"><button>Close</button></form>';
    document.body.append(box);
    box.addEventListener('close', () => box.remove());
    box.showModal();
    return;
  } else if (a === 'share') return share(e);
  else if (a === 'activity' && e.status === 'Live' && (!v || e.modules.includes(v))) {
    e.activity = v;
    audit(v ? 'Launched ' + v : 'Activity ended');
  } else if (a === 'moderate') {
    const q = db.questions.find(q => q.id === v && q.event === current);
    if (q) {
      q.approved = true;
      audit('Question approved for projector');
    }
  } else if (a === 'selfcheck' || a === 'check') {
    const who = a === 'selfcheck' ? p : db.people.find(p => p.event === current && p.id === v);
    if (who && ['Published', 'Live'].includes(e.status) && (a === 'selfcheck' || (who.branch || e.branches[0]) === assignment)) who.checked = true;
  } else if (a === 'withdraw-education' && p) {
    p.education = false;
    p.educationWithdrawn = new Date().toISOString();
    suppress(e, p.id, 'Education follow-up');
  } else if (a === 'withdraw-request' && p) {
    const l = db.leads.find(l => l.id === v && l.person === p.id && l.event === current);
    if (l) {
      l.status = 'Withdrawn';
      l.withdrawn = new Date().toISOString();
      suppress(e, l.id, 'Assistance acknowledgement / D365 handoff');
    }
  } else if (a === 'calendar') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([calendar(e)], {
      type: 'text/calendar'
    }));
    link.download = 'geojit-engage.ics';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return;
  }
  save();
  render();
}
document.addEventListener('submit', ev => {
  if (!ev.target.id) return;
  ev.preventDefault();
  withWriteLock(() => submit(ev.target));
});

function submit(f) {
  db = read();
  const data = new FormData(f),
    d = Object.fromEntries(data),
    e = selected(),
    p = e && personFor(e, db);
  let note = 'Saved.';
  if (f.dataset.budget) {
    if (!e || e.id !== f.dataset.event || role !== 'Event organiser' || page !== 'Event budget') return;
    try { audit(updateBudget(e,f,d)); } catch (err) { return message(err.message); }
    note = 'Event budget saved.';
  } else if (f.id === 'collateral-editor') {
    const kind = f.dataset.kind;
    if (page !== 'Print collaterals' || !roles[role].includes(page) || !e || e.id !== f.dataset.event || !Object.hasOwnProperty.call(formats,kind)) return;
    e.collaterals ||= {};
    const version = e.collaterals[kind]?.version || 0;
    if (version !== Number(f.dataset.version)) return message('This collateral was updated in another tab. Reopen the format to load the saved version.');
    e.collaterals[kind] = {headline:d.headline.trim(),copy:d.copy.trim(),quantity:Number(d.quantity),stage:d.stage,version:version+1};
    audit('Saved '+formats[kind].name+' · '+d.stage);
    note = formats[kind].name+' saved for '+e.name+'.';
  } else if (f.id === 'reschedule' && e && e.status === 'Published') {
    e.date = d.date;
    e.revision = (e.revision || 0) + 1;
    db.people.filter(p => p.event === current).forEach(p => queue(db, current, p.id, 'Rescheduled · revision ' + e.revision));
    audit('Event rescheduled');
    note = 'Schedule updated. Participants can download the revised calendar.';
  } else if (f.id === 'builder') {
    if (!roles[role].includes('Event builder')) return;
    if (step < 2) return nextStep();
    const assigned = data.getAll('branches'),
      modules = data.getAll('modules');
    if (!assigned.length) return message('Select at least one branch.');
    if (d.access === 'Invitation only' && !d.code.trim()) return message('Enter an invitation code.');
    if (!d.name.trim() || !d.venue.trim() || !d.goal.trim()) return message('Enter an event title, venue and learning objective.');
    if (['Online', 'Hybrid'].includes(d.format) && !/^https:\/\//i.test(d.venue)) return message('Enter the HTTPS meeting link in the venue field.');
    const previous = editing && db.events.find(x => x.id === editing && x.status === 'Draft');
    if (editing && !previous) return message('The event is no longer a draft.');
    current = previous?.id || uid();
    const draft = {
      ...d,
      id: current,
      status: 'Draft',
      open: false,
      activity: '',
      capacity: Number(d.capacity),
      duration: Number(d.duration),
      branches: assigned,
      modules,
      version: 1
    };
    if (previous) Object.assign(previous, draft);
    else db.events.push(draft);
    audit('Draft saved');
    editing = null;
    page = 'Events';
    note = 'Event saved as a draft.';
  } else if (!e) return;
  else if (['register', 'walkin'].includes(f.id)) {
    const walk = f.id === 'walkin';
    if (!(walk ? ['Published', 'Live'].includes(e.status) : openForRegistration(e))) return message('Registration is closed.');
    if (!walk && e.access === 'Invitation only' && d.code !== e.code) return message('Check the invitation code.');
    if (!d.name.trim()) return message('Enter a fictional name.');
    const roster = db.people.filter(p => p.event === current),
      email = d.email.trim().toLowerCase();
    if (roster.some(p => p.email === email)) return message('This email is already registered for the event.');
    if (roster.length >= e.capacity) return message('This event is full.');
    const branch = walk ? assignment : e.branches[roster.length % e.branches.length];
    const person = {
      id: uid(),
      branch,
      event: current,
      name: d.name.trim(),
      email,
      interest: d.interest || '',
      client: d.client || '',
      checked: walk,
      walk,
      education: !!d.education,
      consentVersion: 'event-v1',
      consented: new Date().toISOString()
    };
    db.people.push(person);
    if (!walk) sessionStorage.setItem('engage-person-' + current, person.id);
    queue(db, current, person.id, 'Registration confirmation');
    queue(db, current, person.id, 'Event reminder');
    if (person.education) queue(db, current, person.id, 'Education follow-up');
    note = walk ? 'Walk-in checked in.' : 'Your registration is confirmed.';
  } else if (f.id === 'update-request') {
    const l = db.leads.find(l => l.event === current && l.id === f.dataset.id);
    if (!l || !['Branch coordinator', 'RM / executive'].includes(role) || l.status === 'Withdrawn') return render();
    l.status = d.status;
    if (d.status === 'Assigned') l.owner = 'Demo executive';
    audit('Request ' + d.status);
  } else if (!p || role !== 'Participant' || e.status === 'Cancelled') return;
  else if (['answer', 'fitness', 'service'].includes(f.id)) {
    const allowed = {
      answer: ['Live poll', 'Quiz'],
      fitness: ['FFT Quick Check'],
      service: ['Service discovery']
    };
    if (!p.checked || e.status !== 'Live' || !allowed[f.id].includes(e.activity)) return message('This activity has ended.');
    if (db.responses.some(r => r.event === current && r.person === p.id && r.activity === e.activity)) return message('You have already completed this activity.');
    if (f.id === 'fitness') {
      const answered = fitness.filter((_, i) => d['q' + i] !== 'Choose or skip').length;
      if (!answered) return message('Choose an answer to get a reflection, or skip this activity.');
      const index = fitness.findIndex((_, i) => ['Working on it', 'Not yet'].includes(d['q' + i]));
      const next = index < 0 ? 'Revisit one of these habits at your next monthly review.' : fitness[index][1];
      sessionStorage.setItem('engage-result-' + p.id, 'You reflected on ' + answered + ' of six habits. ' + next);
    }
    if (f.id === 'service') sessionStorage.setItem('engage-result-' + p.id, {
      Flip: 'Flip is the trading platform. Explore its watchlist and order history in the service demo.',
      FundsGenie: 'FundsGenie is the mutual fund platform. Explore the portfolio view in the service demo.',
      MyGeojit: 'MyGeojit is the account services portal. Explore the reports and statements section.'
    } [d.service]);
    db.responses.push({
      event: current,
      person: p.id,
      activity: e.activity,
      answer: d.answer || ''
    });
    note = e.activity === 'Quiz' ? 'A historical chart shows a price history.' : 'Your activity is complete.';
  } else if (f.id === 'request') {
    if (d.method === 'Phone' && !d.phone.trim()) return message('Enter a callback number or select email.');
    if (db.leads.some(l => l.event === current && l.person === p.id && !['Withdrawn', 'Closed', 'Resolved', 'Converted'].includes(l.status))) return message('Your request is already in the queue.');
    const lead = {
      id: uid(),
      event: current,
      person: p.id,
      name: p.name,
      email: p.email,
      ...d,
      owner: 'Branch coordinator',
      status: 'New',
      consentVersion: 'assistance-v1',
      consented: new Date().toISOString()
    };
    db.leads.push(lead);
    queue(db, current, lead.id, 'Assistance acknowledgement / D365 handoff');
    note = 'Your request is with the ' + d.branch + ' coordinator.';
  } else if (f.id === 'question') {
    if (!p.checked || e.status !== 'Live' || !e.modules.includes('Q&A') || !d.text.trim()) return;
    db.questions.push({
      id: uid(),
      event: current,
      text: d.text.trim(),
      approved: false
    });
    note = 'Question submitted for moderation.';
  } else if (f.id === 'feedback') {
    if (!p.checked || db.feedback.some(x => x.event === current && x.person === p.id)) return render();
    if ([d.rating, d.clarity, d.confidence].some(v => !['1', '2', '3', '4', '5'].includes(v))) return message('Choose a rating for each question.');
    db.feedback.push({
      event: current,
      person: p.id,
      ...d
    });
    note = 'Thank you for your feedback.';
  }
  save();
  render();
  message(note);
}
document.addEventListener('input', ev => {
  if (ev.target.form?.id === 'collateral-editor') drawProof(selected(), ev.target.form);
});
window.addEventListener('storage', ev => {
  if (ev.key === storageKey) {
    db = read();
    if (page !== 'Event builder' && page !== 'Print collaterals' && page !== 'Event budget') render();
    else if (page === 'Event budget' && role === 'Marketing admin') render();
    else if (page === 'Print collaterals' && selected() && $('#collateral-editor')) drawProof(selected(), $('#collateral-editor'));
  }
});
render();
