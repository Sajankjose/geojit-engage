import {esc,field,button,panel,select,check,metric,badge} from './ui.js';
import {fitness,activities} from './model.js';

export function publicLink(token){
  const url=new URL(location.pathname,location.origin);
  url.searchParams.set('session',token);
  return url.href;
}
export function consoleView(event,s,role='admin'){
  const next={Published:['start','Start live session'],Live:['complete','Complete session'],Completed:['follow-up','Start follow-up'],'Follow-up':['archive','Archive event']}[s.status];
  const control=(label,command,value='')=>'<button data-session-command="'+esc(command)+'" data-value="'+esc(value)+'">'+esc(label)+'</button>';
  const mutable=['Published','Live'].includes(s.status);
  const qr=new window.EventQR(-1,1);qr.addData(publicLink(s.invitation));qr.make();
  const size=qr.getModuleCount();let path='';
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(qr.isDark(y,x)) path+='M'+x+' '+y+'h1v1h-1z';
  const code='<svg width="160" height="160" role="img" aria-label="Participant registration QR code" viewBox="-4 -4 '+(size+8)+' '+(size+8)+'"><rect x="-4" y="-4" width="100%" height="100%" fill="white"/><path d="'+path+'"/></svg>';
  const links=code+'<p><a target="_blank" rel="noopener" href="'+esc(publicLink(s.invitation))+'">Open participant registration</a></p><label>Share participant link<input readonly value="'+esc(publicLink(s.invitation))+'"></label><p><a target="_blank" rel="noopener" href="'+esc(publicLink(s.projector))+'">Open projector / host display</a></p>';
  return panel(event.name,badge(s.status)+links+'<div class="actions">'+(next?control(next[1],next[0]):'')+(mutable?control(s.registration_open?'Close registration':'Reopen registration',s.registration_open?'close':'open')+(role==='event_staff'?'':control('Cancel event','cancel')):'')+'</div>'+
    (s.status==='Published' && role!=='event_staff'?'<form data-action="reschedule">'+field('Revised start (local time)','start_time','','datetime-local')+'<button>Save new time</button></form>':''))+
    (s.status==='Live'?panel('Presenter controls','<p>Current activity · '+esc(s.active||'None')+'</p><div class="actions">'+activities.map(a=>control(a,'activity',a)).join('')+control('End activity','activity')+'</div>'):'')+
    panel('Questions to moderate',s.questions.map(q=>'<p>'+esc(q.text)+'</p>'+control('Show on projector','moderate',q.id)).join('')||'<p>No questions waiting.</p>')+
    panel('Session history',s.history.map(h=>'<p>'+esc(h.action)+' · '+esc(new Date(h.at).toLocaleString())+'</p>').join('')||'<p>No session changes yet.</p>');
}

export function participantView(s,takeaway){
  const form=(action,body,label)=>'<form data-live="'+action+'">'+body+'<button>'+esc(label)+'</button></form>';
  const title=panel(s.name,badge(s.status)+'<p>'+esc(new Date(s.starts).toLocaleString())+' · '+esc(s.venue)+'</p>'+
    (!s.display && s.status!=='Cancelled'?'<button class="secondary" data-calendar>Download calendar</button>':''));
  const questions=(s.questions||[]).map(q=>'<p>'+esc(q)+'</p>').join('');
  if(s.display) return title+'<div class="metrics">'+metric('Registered',s.registered)+metric('Attended',s.attended)+'</div>'+panel(s.active||'Session screen',Object.entries(s.results||{}).map(([a,n])=>'<p>'+esc(a)+' · '+esc(n)+'</p>').join('')+questions);
  if(!s.registered) return title+(s.open?panel('Register for this event',form('register',field('Name','attendee')+field('Email','address','','email')+check('I agree to registration for this event.','consent','yes',false,true),'Register')):'<p>Registration is closed.</p>');
  let html=title+panel('Your registration',s.checked?badge('Checked in'):badge('Registered')+(['Live','Published'].includes(s.status)?form('checkin','','Check in'):''));
  if(s.checked && s.status==='Live'){
    if(s.active && !s.answered && s.active!=='Q&A'){
      const inputs={'Live poll':select('How confident do you feel about this topic?','value',['Getting started','Some confidence','Very confident']),
        Quiz:select('What does a historical market chart show?','value',['A price history','A guaranteed return']),
        'FFT Quick Check':fitness.map(([q],i)=>select(q,'q'+i,['Skip','Yes','Working on it','Not yet'])).join(''),
        'Service discovery':select('Which service would you like to explore?','service',['Flip','FundsGenie','MyGeojit'])};
      html+=panel(s.active,form('answer','<input type="hidden" name="activity" value="'+esc(s.active)+'">'+inputs[s.active],'Submit response'));
    } else if(s.answered) html+='<p>Your response was recorded.</p>';
    html+=panel('Questions for the presenter',questions+form('question',field('Ask a question','value','','text','required maxlength="500"'),'Send question'));
  }
  if(takeaway)html+=panel('Your private takeaway','<p>'+esc(takeaway)+'</p>');
  if(s.requested)html+=panel('Assistance requested',form('withdraw','','Withdraw request'));
  if(!['Cancelled','Archived'].includes(s.status)){
    if(!s.requested)html+=panel('Request assistance',form('help',field('What would you like help with?','value','','text','required maxlength="500"')+check('I agree that Geojit may contact me about this request.','consent','yes',false,true),'Request contact'));
    if(s.checked)html+=panel('Session feedback',s.feedback?'Thank you for your feedback.':form('feedback',select('Usefulness (1–5)','value',['5','4','3','2','1']),'Submit feedback'));
  }
  return html;
}
