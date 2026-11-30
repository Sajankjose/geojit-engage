import {supabaseUrl,publishableKey} from './config.js';
import {participantView} from './live-session.js';
import {fitness} from './model.js';
const link=new URLSearchParams(location.search).get('session');
const key='engage-ticket-'+link;
const root=document.querySelector('#app'),notice=document.querySelector('#notice');
document.querySelector('aside').hidden=true;
document.querySelector('main').style.margin='0 auto';
document.querySelector('#new').hidden=true;
document.querySelector('#heading').textContent='Geojit Engage';
let current,previous='',pending=false,reading=false,dirty=false,version=0;
async function rpc(method,args){
  const res=await fetch(supabaseUrl+'/rest/v1/rpc/engage_session_'+method,{method:'POST',headers:{apikey:publishableKey,'Content-Type':'application/json'},body:JSON.stringify({link,...args})});
  const raw=await res.text(),data=raw?JSON.parse(raw):null;
  if(!res.ok)throw Error(data?.message||'Unable to load this event.');
  return data;
}
async function load(force=false){
  if(reading&&!force)return;
  const loading=++version;reading=true;
  try{
    const s=await rpc('page',{ticket:sessionStorage.getItem(key)});
    if(loading!==version)return;
    current=s;
    const html=participantView(s,sessionStorage.getItem(key+'-takeaway'));
    if(html!==previous&&(force||(!pending&&!dirty))){root.innerHTML=html;previous=html;dirty=false;}
  }finally{if(loading===version)reading=false;}
}
root.addEventListener('input',()=>{dirty=true;});
root.addEventListener('submit',async ev=>{
  ev.preventDefault();if(pending)return;pending=true;
  const f=ev.target,d=Object.fromEntries(new FormData(f)),command=f.dataset.live,b=f.querySelector('button');
  b.disabled=true;notice.textContent='';
  try{
    if(command==='register'){
      const ticket=await rpc('register',{attendee:d.attendee,address:d.address,consent:d.consent==='yes'});
      sessionStorage.setItem(key,ticket);
    }else{
      let value=d.value||'',takeaway='';
      if(d.activity==='FFT Quick Check'){
        value='Completed';takeaway=fitness.find((_,i)=>['Not yet','Working on it'].includes(d['q'+i]))?.[1]||'Choose one money habit to review this month.';
      }else if(d.activity==='Service discovery'){
        value='Completed';takeaway={Flip:'Explore trading through Flip.',FundsGenie:'Explore mutual funds through FundsGenie.',MyGeojit:'Use MyGeojit for account services.'}[d.service];
      }
      await rpc('action',{ticket:sessionStorage.getItem(key),command,value,activity:d.activity||''});
      if(takeaway)sessionStorage.setItem(key+'-takeaway',takeaway);
    }
    f.reset();dirty=false;await load(true);notice.textContent='Saved.';
  }catch(error){notice.textContent=error.message;}finally{b.disabled=false;pending=false;}
});
function refresh(){load().catch(e=>notice.textContent=e.message);}
refresh();setInterval(()=>{if(!document.hidden&&!pending)refresh();},6000);

root.addEventListener('click',ev=>{
  if(!ev.target.closest('[data-calendar]') || !current)return;
  const safe=v=>String(v||'').replaceAll('\\','\\\\').replace(/[\r\n]+/g,'\\n').replace(/[,;]/g,'\\$&');
  const stamp=v=>new Date(v).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const file=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Geojit//Engage//EN','BEGIN:VEVENT','UID:'+safe(link)+'@geojit-engage','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(current.starts),'SUMMARY:'+safe(current.name),'LOCATION:'+safe(current.venue),'END:VEVENT','END:VCALENDAR',''].join('\r\n');
  const a=document.createElement('a');a.download='Geojit-event.ics';a.href=URL.createObjectURL(new Blob([file],{type:'text/calendar'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
});
