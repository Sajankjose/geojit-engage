import {
  esc,
  button,
  select,
  field,
  check,
  panel,
  badge,
  empty
} from './ui.js';
import {
  openForRegistration,
  readableDate,
  fitness
} from './model.js';
export const personFor = (e, db) => db.people.find(p => p.event === e.id && p.id === sessionStorage.getItem('engage-person-' + e.id));
const resources = {
  'General IAP': ['Investor learning', 'https://investor.sebi.gov.in/', 'Review the basics of investing and revisit the terms discussed during the session.'],
  'Corporate wellness': ['Financial fitness', 'https://www.geojit.com/campaigns/fft.html', 'Use the reflection to choose one money habit you would like to understand better.'],
  'P&S familiarisation': ['Geojit services', 'https://www.geojit.com/', 'Revisit the service directory and identify the channel for your next service enquiry.']
};
export function participant(e, db) {
  const p = personFor(e, db),
    [label, url, summary] = resources[e.type] || resources['General IAP'];
  let h = panel(e.name, badge(e.status) + '<p>' + esc(e.goal) + '</p><p>' + esc(readableDate(e.date)) + ' · ' + esc(e.zone) + ' · ' + esc(e.duration) + ' min<br>' + esc(e.venue) + ' · ' + esc(e.language) + '</p>' + (e.status !== 'Cancelled' ? button('Download calendar', 'calendar', '', true) : ''));
  if (e.status === 'Cancelled') return h + empty('This event has been cancelled.');
  if (!p) {
    if (!openForRegistration(e)) return h + empty('Registration is closed.');
    return h + panel('Reserve your place', `<form id="register">${field('Fictional name','name')+field('Fictional email','email','','email')+select('Existing Geojit client?','client',['Prefer not to say','Yes','No'])+field('Topic of interest (optional)','interest','','text','maxlength="120"')+(e.access==='Invitation only'?field('Invitation code','code'):'')+check('I agree to receive updates about this event.','consent','yes',false,true)+check('I would like to receive ongoing educational resources.','education')}<button>Register</button></form>`);
  }
  h += panel('Your registration', `<p>${esc(p.name)} · ${p.checked?'Checked in':'Registered'}</p>` + (!p.checked && ['Published', 'Live'].includes(e.status) ? button('Check in', 'selfcheck') : '') + (p.education ? button('Withdraw education opt-in', 'withdraw-education', '', true) : ''));
  const activity = e.activity,
    answered = db.responses.some(r => r.event === e.id && r.person === p.id && r.activity === activity);
  if (p.checked && e.status === 'Live') {
    if (activity === 'FFT Quick Check' && !answered) h += panel('Private financial fitness check', `<form id="fitness"><p>Six optional reflections. Your answers stay in this tab.</p>${fitness.map(([q],i)=>select(q,'q'+i,['Choose or skip','Yes','Working on it','Not yet'])).join('')}<button>See my snapshot</button></form>`);
    if ((activity === 'Live poll' || activity === 'Quiz') && !answered) h += panel(activity, `<form id="answer">${activity==='Quiz'?select('What does a historical market chart show?','answer',['A price history','A guaranteed return']):select('How confident do you feel about this topic?','answer',['Getting started','Some confidence','Very confident'])}<button>Submit response</button></form>`);
    if (activity === 'Service discovery' && !answered) h += panel('Explore a Geojit service', '<p>Flip supports trading, FundsGenie helps you explore mutual funds, and MyGeojit provides account services.</p><form id="service">' + select('Which service would you like to explore?', 'service', ['Flip', 'FundsGenie', 'MyGeojit']) + '<button>View service takeaway</button></form>');
    if (answered) h += panel(activity, empty('Your response has been recorded.'));
    if (e.modules.includes('Q&A')) h += panel('Ask the presenter', '<form id="question"><label>Question (shown anonymously after moderation)<textarea name="text" required maxlength="500"></textarea></label><button>Send question</button></form>');
  }
  const takeaway = sessionStorage.getItem('engage-result-' + p.id);
  if (takeaway) h += panel('Your private takeaway', '<p>' + esc(takeaway) + '</p>');
  h += panel('Learning resources', '<p>' + summary + '</p><a href="' + url + '" target="_blank" rel="noopener">Open ' + label + ' ↗</a>');
  const lead = db.leads.find(l => l.event === e.id && l.person === p.id && !['Withdrawn', 'Closed', 'Resolved', 'Converted'].includes(l.status));
  h += lead ? panel('Your assistance request', badge(lead.status) + '<p>' + esc(lead.topic) + '</p>' + button('Withdraw request', 'withdraw-request', lead.id, true)) : panel('Request assistance (optional)', `<form id="request">${field('What would you like help with?','topic')+select('Preferred contact method','method',['Email','Phone'])+field('Phone for callback (if selected)','phone','','tel','')+select('Preferred time','time',['Morning','Afternoon','Evening'])+select('Preferred branch','branch',e.branches)+check('I agree that Geojit may contact me about this request.','consent','yes',false,true)}<button>Request contact</button></form>`);
  if (p.checked) h += db.feedback.some(f => f.event === e.id && f.person === p.id) ? panel('Feedback', empty('Thank you for your feedback.')) : panel('Session feedback', '<form id="feedback">' + ['Usefulness', 'Presenter clarity', 'Next-step confidence'].map((l, i) => select(l + ' (1–5)', ['rating', 'clarity', 'confidence'][i], ['Choose a rating', '1', '2', '3', '4', '5'])).join('') + '<label>Comments (optional)<textarea name="text"></textarea></label><button>Submit feedback</button></form>');
  return h;
}
