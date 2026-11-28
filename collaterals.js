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

export function collateralPage(e,kind){
  const spec=formats[kind], job=e.collaterals?.[kind]||{};
  const tiles=Object.entries(formats).map(([key,s])=>{
    const item=e.collaterals?.[key];
    return `<button type="button" class="stock" data-action="collateral-format" data-value="${key}" aria-pressed="${kind===key}">
      <i class="stock-paper ${key}" aria-hidden="true"></i><span><b>${s.name}</b><small>${s.size}</small></span>
      <span class="job-state">${esc(item?.stage||'Template')}</span></button>`;
  }).join('');
  return `<div class="stock-grid">${tiles}</div>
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

export function drawProof(e,form){
  const kind=form.dataset.kind, spec=formats[kind], [w,h]=dimensions[kind];
  const data=new FormData(form);
  const title=data.get('headline').trim()||e.name, copy=data.get('copy').trim()||defaults(e,kind);
  const pad=Math.round(w*.075), left=w-2*pad, banner=kind==='banner', standing=kind==='standee';
  const top=banner?90:standing?185:105, foot=banner?120:standing?350:190, dark=kind!=='leaflet';
  const ink=dark?'#ffffff':'#022f2d', soft=dark?'#c7efea':'#4a6361';
  const theme={invite:'Event invitation',standee:'Welcome',leaflet:'Session guide',banner:e.theme||e.type}[kind];
  const titleY=top+(banner?59:standing?148:82), titleH=banner?156:standing?310:145;
  const bodyY=titleY+titleH+16, end=h-foot;
  const date=readableDate(e.date)+' · '+e.zone;
  const footY=end+pad*.46;
  const logoWidth=banner?155:standing?175:125;
  const circles=[0,1,2,3,4,5].map(i=>`<circle cx="${w*1.05}" cy="${top}" r="${w*(.15+i*.048)}" fill="none" stroke="${dark?'#39605b':'#bdded9'}" stroke-width="2"/>`).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(spec.name)} preview" font-family="Radio Canada Big,Arial,sans-serif">
    <rect width="${w}" height="${h}" fill="#ffffff"/>
    <rect y="${top}" width="${w}" height="${end-top}" fill="${dark?'#1c3f3a':'#e7f7f5'}"/>
    <svg y="${top}" width="${w}" height="${end-top}" overflow="hidden">${circles}</svg>
    <image href="assets/geojit-logo.png" x="${pad}" y="${(top-logoWidth*76/294)/2}" width="${logoWidth}" height="${logoWidth*76/294}"/>
    <rect x="${pad}" y="${top+(standing?55:22)}" width="32" height="4" fill="#ff7e4d"/>
    ${textBox(theme,pad,top+(standing?74:32),left,standing?58:25,standing?30:17,600,soft)}
    ${textBox(title,pad,titleY,left,titleH,banner?68:standing?70:49,700,ink)}
    ${textBox(copy,pad,bodyY,left,end-bodyY-pad*.45,banner?36:standing?41:28,400,soft)}
    ${textBox(date,pad,footY,left,foot*.29,banner?27:standing?36:22,700,'#022f2d')}
    ${textBox(e.venue,pad,footY+foot*.32,left,foot*.32,banner?23:standing?33:21,400,'#4a6361')}
    ${!banner?textBox(kind==='invite'?'To attend, contact Geojit · '+e.branches.join(' / '):e.format+' · '+e.language,pad,h-foot*.24,left,foot*.20,standing?26:15,600,'#036057'):''}
    </svg>`;
  document.querySelector('#proof').innerHTML=svg;
  document.querySelector('#collateral-sheet').innerHTML=svg;
  document.querySelector('#collateral-size').textContent='@page { size: '+spec.width+' '+spec.height+'; margin: 0; }';
}
