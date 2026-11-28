export const templates = [{
  type: 'General IAP',
  name: 'Investor awareness programme',
  level: 'Essential',
  audience: 'New investors',
  goal: 'Understand the basics of investing',
  modules: ['Q&A'],
  theme: 'Investor education'
}, {
  type: 'Corporate wellness',
  name: 'Financial wellness at work',
  level: 'Immersive',
  audience: 'Employees',
  goal: 'Reflect on everyday financial preparedness',
  modules: ['Live poll', 'FFT Quick Check', 'Q&A'],
  theme: 'Financial wellness'
}, {
  type: 'P&S familiarisation',
  name: 'Explore Geojit services',
  level: 'Interactive',
  audience: 'Existing clients',
  goal: 'Find a service and understand how to use it',
  modules: ['Service discovery', 'Quiz', 'Q&A'],
  theme: 'Service education'
}];
export const roles = {
  'Marketing admin': ['Overview', 'Events', 'Event builder', 'Event budget', 'Print collaterals', 'Templates', 'Tool library', 'Review queue', 'Communications', 'Analytics', 'Administration'],
  'Event organiser': ['Events', 'Event builder', 'Event budget', 'Print collaterals', 'Templates', 'Communications'],
  'Compliance reviewer': ['Review queue'],
  'Branch coordinator': ['Attendance desk', 'Requests'],
  'Presenter': ['Presenter console', 'Projector'],
  'Corporate host': ['Host overview'],
  'RM / executive': ['Requests'],
  'Participant': ['Participant hub']
};
export const branches = ['Kochi', 'Thrissur', 'Kottayam'];
export const activities = ['Live poll', 'Quiz', 'FFT Quick Check', 'Service discovery', 'Q&A'];
export const fitness = [
  ['Do you track your monthly spending?', 'Try listing essential monthly expenses.'],
  ['Have you set aside money for emergencies?', 'Explore how an emergency fund works.'],
  ['Do you review your regular repayments?', 'List regular repayments alongside your monthly expenses.'],
  ['Have you reviewed your protection cover?', 'Make a list of the policies you already hold.'],
  ['Have you written down a financial goal?', 'Write down one goal and its time frame.'],
  ['Do you review your savings regularly?', 'Choose a date to review your savings habits.']
];
export function seed() {
  const events = templates.map((t, i) => ({
    ...t,
    id: 'pilot-' + (i + 1),
    status: ['Published', 'Published', 'Draft'][i],
    open: i !== 2,
    date: ['2026-12-04T10:00', '2026-12-09T14:00', '2026-12-15T11:00'][i],
    zone: 'Asia/Kolkata',
    venue: ['Geojit learning centre, Kochi', 'Corporate learning hall, Thrissur', 'Kochi branch'][i],
    capacity: 50,
    duration: 60,
    branches: [branches[i === 1 ? 1 : 0]],
    presenter: 'Demo educator',
    owner: 'Demo organiser',
    access: 'Public',
    code: 'ENGAGE',
    language: 'English',
    format: 'In-person',
    version: 1,
    activity: ''
  }));
  return {
    events,
    people: [],
    responses: [],
    leads: [],
    feedback: [],
    questions: [],
    outbox: [],
    audit: []
  };
}
export const storageKey = 'geojit-engage-v2';
export function read() {
  const db = JSON.parse(localStorage.getItem(storageKey) || 'null') || seed();
  // Previously approved drafts still need the new final decision.
  for (const event of db.events) if (event.status === 'Approved') event.status = 'Admin review';
  return db;
}
export const uid = () => crypto.randomUUID();
export const openForRegistration = e => ['Published', 'Live'].includes(e.status) && e.open;
export const readableDate = date => new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit'
}).format(new Date(date));
export function visibleEvents(db, role, assignment) {
  return db.events.filter(e => {
    if (role === 'Corporate host') return e.type === 'Corporate wellness' && e.owner === 'Demo organiser';
    if (role === 'Branch coordinator') return e.branches.includes(assignment);
    if (role === 'Event organiser') return e.owner === assignment;
    if (role === 'Presenter') return e.presenter === assignment;
    if (role === 'Participant') return !['Draft', 'Review', 'Admin review'].includes(e.status);
    if (role === 'RM / executive') return db.leads.some(l => l.event === e.id && l.owner === 'Demo executive');
    return true;
  });
}
export function queue(db, event, person, trigger) {
  const key = [event, person, trigger].join('/');
  if (!db.outbox.some(m => m.key === key)) db.outbox.push({
    event,
    person,
    trigger,
    key,
    state: 'Simulated'
  });
}
export function calendar(e) {
  const safe = v => String(v).replace(/\\/g, '\\\\').replace(/[\r\n]+/g, '\\n').replace(/[,;]/g, '\\$&');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Geojit//Engage//EN', 'BEGIN:VEVENT', 'UID:' + e.id + '@engage.demo', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z', 'DTSTART;TZID=' + e.zone + ':' + e.date.replace(/[-:]/g, '') + '00', 'DURATION:PT' + e.duration + 'M', 'SEQUENCE:' + (e.revision || 0), 'SUMMARY:' + safe(e.name), 'LOCATION:' + safe(e.venue), 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
