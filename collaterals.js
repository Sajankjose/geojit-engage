import {esc, field, select} from './ui.js';
import {readableDate} from './model.js';

export const formats = {
  banner: {name:'Backdrop banner', size:'6 × 4 ft', width:'72in', height:'48in'},
  invite: {name:'One-page invitation', size:'A4 portrait', width:'210mm', height:'297mm'},
  leaflet: {name:'Leaflet', size:'A5 portrait', width:'148mm', height:'210mm'},
  standee: {name:'Standee', size:'2 × 6 ft', width:'24in', height:'72in'}
};
const stages = ['Draft', 'Ready to print', 'Sent to printer', 'Printed'];
const dimensions = {banner:[960,640], invite:[560,792], leaflet:[560,560*210/148], standee:[480,1440]};
function defaults(e,kind){
  if(kind==='invite')return 'You are invited to join us. '+e.goal+'.';
  if(kind==='leaflet')return [e.goal, ...(e.modules||[])].join(' • ');
  return e.goal;
}

const creatives = {
  banner: {headline:'Good questions start here.', copy:'Join the conversation about money, goals and investing.', caption:'Investor awareness programme', bg:'#123e39', ink:'#ffffff', accent:'#bce5ca'},
  invite: {headline:'Let’s talk about investing.', copy:'Bring a question about saving, risk or getting started. Join a Geojit investor education session.', caption:'An invitation to learn', bg:'#f8e4d0', ink:'#40342f', accent:'#b95837'},
  leaflet: {headline:'Three questions before you invest.', copy:'What am I saving for? When will I need the money? How much uncertainty can I accept?', caption:'Investor education', bg:'#e8f0dc', ink:'#263e30', accent:'#48785d'},
  standee: {headline:'Welcome. Take a seat.', copy:'Bring your questions. Explore the basics of investing with Geojit.', caption:'Investor awareness programme', bg:'#dcedef', ink:'#163d47', accent:'#367983'}
};

// Original vector illustrations stay sharp at the full banner and standee sizes.
function illustration(kind,accent) {
  const drawings={
    banner:'<circle cx="140" cy="64" r="29" fill="#efbc85"/><path d="M0 151Q84 30 207 131T360 86V190H0Z" fill="#54877a"/><path d="M0 172Q116 85 216 151T360 116V190H0Z" fill="#94c9b5"/><path d="M0 188Q140 137 245 174T360 155" fill="none" stroke="#e3edcb" stroke-width="4"/>',
    invite:'<path d="M28 24h192q22 0 22 22v59q0 22-22 22H95l-45 33v-33H28q-20 0-20-22V46q0-22 20-22Z" fill="#c77a58"/><path d="M171 75h133q20 0 20 19v45q0 18-20 18h-13v26l-36-26h-84q-20 0-20-18V94q0-19 20-19Z" fill="#26665f"/><path d="M48 55h118M48 77h70M184 103h100M184 123h61" stroke="#fff2d7" stroke-width="6" stroke-linecap="round"/>',
    leaflet:'<path d="M25 43q76-22 148 16 74-38 153-16v112q-78-18-153 16-75-34-148-16Z" fill="#658b70"/><path d="M42 28q72-16 131 18v108q-61-32-131-18Z" fill="#fff8db"/><path d="M173 46q68-34 138-18v108q-71-14-138 18Z" fill="#e4d59f"/><path d="M64 62q45-4 82 14m-82 10q39-3 76 12m58-24q44-19 82-17m-82 40q38-16 74-15" fill="none" stroke="#6a8567" stroke-width="4"/>',
    standee:'<circle cx="238" cy="53" r="36" fill="#e9aa76"/><path d="M56 183V91a64 64 0 01128 0v92m-110 0V91a46 46 0 0192 0v92m-92 0h193" fill="none" stroke="'+accent+'" stroke-width="8"/><path d="M207 182q3-63 75-88-2 62-75 88" fill="#79a697"/><path d="M206 182q-3-43-33-61-6 40 33 61" fill="#366959"/>'
  };
  return drawings[kind];
}
function gallery(e,kind){
  return '<div class="stock-grid creative-gallery">'+Object.entries(formats).map(([key,s])=>{
    const job=e?.collaterals?.[key];
    return '<button type="button" class="stock creative-card" data-action="collateral-format" data-value="'+key+'" aria-pressed="'+(kind===key)+'"><span class="creative-thumbnail" aria-hidden="true">'+
      artwork(e,key,job?.headline,job?.copy)+'</span><span><b>'+s.name+'</b><small>'+s.size+(job?' · '+esc(job.stage):'')+'</small></span></button>';
  }).join('')+'</div>';
}
export function collateralPage(e,kind){
  const spec=formats[kind],job=e?.collaterals?.[kind]||{};
  if(!e)return gallery(null,kind)+'<section class="panel proof-panel"><div class="proof-heading"><h2>'+spec.name+'</h2><span>'+spec.size+'</span></div><div id="proof"></div><div class="actions"><button data-action="collateral-print">Print / Save PDF</button><button class="secondary" data-click="admin-page" data-page="Create event">Create event to personalise</button></div></section>';
  return gallery(e,kind)+`
    <div class="print-workbench"><section class="panel"><h2>${spec.name}</h2>
    <form id="collateral-editor" data-event="${esc(e.id)}" data-kind="${kind}" data-version="${job.version||0}">
      <label>Headline<input name="headline" maxlength="160" placeholder="${esc(e.name)}" value="${esc(job.headline||'')}"></label>
      <label>Message<textarea name="copy" maxlength="500" placeholder="${esc(defaults(e,kind))}">${esc(job.copy||'')}</textarea></label>
      <p class="sub">Leave these blank to use the event wording. Date and venue follow the event schedule.</p>
      <div class="cols">${field('Print quantity','quantity',job.quantity||1,'number','required min="1" max="99999" step="1"')}${select('Print status','stage',stages,job.stage)}</div>
      <div class="actions"><button type="submit">Save collateral</button><button type="button" class="secondary" data-action="collateral-print">Print / Save PDF</button></div>
    </form></section><section class="panel proof-panel"><div class="proof-heading"><h2>Print preview</h2><span>${spec.size}</span></div><div id="proof"></div><p class="sub">One sheet at actual size. Select Save as PDF or your printer at 100% scale.</p></section></div>`;
}

const measure=document.createElement('canvas').getContext('2d');
function wrap(value,width,size,weight){
  measure.font=weight+' '+size+'px "Radio Canada Big", Arial, sans-serif';
  const lines=[];
  let line='';
  for(const word of String(value).trim().split(/\s+/)){
    const candidate=line?line+' '+word:word;
    if(measure.measureText(candidate).width<=width){line=candidate;continue;}
    if(line)lines.push(line);
    line='';
    for(const c of word){
      if(line&&measure.measureText(line+c).width>width){lines.push(line);line='';}
      line+=c;
    }
  }
  if(line)lines.push(line);
  return lines;
}
// Fit each block within its reserved artwork area before drawing it.
function textBox(value,x,y,w,h,maxSize,weight,color){
  let size=maxSize,lines=wrap(value,w,size,weight);
  while(lines.length*size*1.2>h && size>1){
    size*=0.92;
    lines=wrap(value,w,size,weight);
  }
  return `<text fill="${color}" font-size="${size}" font-weight="${weight}">${lines.map((line,i)=>`<tspan x="${x}" y="${y+size+i*size*1.2}">${esc(line)}</tspan>`).join('')}</text>`;
}

function artwork(e,kind,headline,message){
  const c=creatives[kind],spec=formats[kind],[w,h]=dimensions[kind];
  const pad=w*.065,banner=kind==='banner',tall=kind==='standee',head=banner?78:tall?124:84;
  const end=e?h*(banner?.81:.78):h;
  const title=head+(end-head)*.14, titleHeight=(end-head)*.27,copyY=title+titleHeight+9;
  const artHeight=(end-head)*.32,artWidth=Math.min(w-pad*2,artHeight*360/190);
  const titleText=headline?.trim()||e?.name||c.headline;
  const bodyText=message?.trim()||(e?defaults(e,kind):c.copy);
  const date=e?.date?readableDate(e.date)+(e.zone?' · '+e.zone:''):'';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(spec.name)} artwork" font-family="Radio Canada Big,Arial,sans-serif">
    <rect width="${w}" height="${h}" fill="white"/><image href="assets/geojit-logo.png" x="${pad}" y="${head*.21}" width="${head*2.1}" height="${head*.58}"/>
    <rect y="${head}" width="${w}" height="${end-head}" fill="${c.bg}"/>
    ${textBox(c.caption,pad,head+(end-head)*.045,w-pad*2,(end-head)*.08,banner?25:18,600,c.ink)}
    ${textBox(titleText,pad,title,w-pad*2,titleHeight,banner?76:tall?77:56,700,c.ink)}
    ${textBox(bodyText,pad,copyY,w-pad*2,end-artHeight-copyY-12,banner?33:tall?38:25,400,c.ink)}
    <svg x="${(w-artWidth)/2}" y="${end-artHeight}" width="${artWidth}" height="${artHeight}" viewBox="0 0 360 190">${illustration(kind,c.accent)}</svg>
    ${e?textBox(date,pad,end+10,w-pad*2,(h-end)*.39,banner?26:23,700,'#153c37')+textBox(e.venue,pad,end+(h-end)*.50,w-pad*2,(h-end)*.4,banner?25:22,500,'#375a54'):''}
  </svg>`;
}
export function drawProof(e,form,kind=form?.dataset.kind){
  const spec=formats[kind],data=form?new FormData(form):null;
  const svg=artwork(e,kind,data?.get('headline'),data?.get('copy'));
  document.querySelector('#proof').innerHTML=svg;
  document.querySelector('#collateral-sheet').innerHTML=svg;
  document.querySelector('#collateral-size').textContent='@page { size: '+spec.width+' '+spec.height+'; margin: 0; }';
}
