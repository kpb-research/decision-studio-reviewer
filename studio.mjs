import './navigation.js';
import {calculate,changes,crossover,reviewBands,reviewText,trade,fields,inputText,parseInput,units,usd,verdict} from './model.mjs';
import {fresh,snapshot,fromFile,fromLink,equal} from './snapshot.mjs';
import {report} from './report.mjs';

const get = id => document.getElementById(id);
const text = (id,value) => { get(id).textContent=value; };
const signed = n => usd(n,true);
const inputs = [];
let active = null;
let pending = null;
let sequence = 0;
let busy = false;

for (const cell of document.querySelectorAll('[data-input]')) {
  const i=Number(cell.dataset.input);
  const label=document.createElement('label');
  const caption=document.createElement('span');
  caption.textContent=cell.textContent;
  if (i>1) caption.className='sr';
  const box=document.createElement('span');
  box.className='entry';
  const input=document.createElement('input');
  input.id='x'+i;
  input.type='text';
  input.inputMode=units[i].startsWith('USD')?'decimal':'numeric';
  input.setAttribute('aria-describedby','error-'+i);
  const unit=document.createElement('span');
  unit.textContent=units[i];
  const error=document.createElement('small');
  error.id='error-'+i;
  error.className='error';
  inputs[i]=input;
  box.append(input,unit);
  label.append(caption,box);
  cell.replaceChildren(label,error);
}

function readInputs() {
  const errors=[];
  const v=inputs.map((x,i)=>{
    let value;
    let reason='';
    try {value=parseInput(i,x.value);} catch {
      reason=units[i]==='min'?'Whole minutes, 0 to 1440':units[i]==='%'?
        'Whole percent, 0 to 100':'Use 0 to 99999.99, up to two decimals';
      errors.push(fields[i]);
    }
    text('error-'+i,reason);
    x.setAttribute('aria-invalid',String(Boolean(reason)));
    return value;
  });
  return {v,errors};
}
function plot({a,b}) {
  const lo=Math.min(0,a.net,b.net);
  const hi=Math.max(0,a.net,b.net);
  const unit=396/(hi-lo || 1);
  const zero=35-lo*unit;
  for (const [id,n] of [['bar-a',a.net],['bar-b',b.net]]) {
    get(id).setAttribute('x',zero+Math.min(n,0)*unit);
    get(id).setAttribute('width',Math.abs(n)*unit);
  }
  get('zero').setAttribute('d','M'+zero+' 0v78');
  get('plot').setAttribute('aria-label','Draft '+signed(a.net)+', Checked '+signed(b.net)+'. The line marks zero.');
}
function line(label,a,b) {
  const row=document.createElement('tr');
  const th=document.createElement('th');
  th.scope='row';
  th.textContent=label;
  row.append(th);
  row.insertCell().textContent=a;
  row.insertCell().textContent=b;
  return row;
}
function draw(v,prior) {
  const r=calculate(v);
  const {a,b,advantage,threshold}=r;
  plot(r);
  for (const [id,n] of [['net-a',a.net],['net-b',b.net],['gap',advantage],['pa',a.provider],['pb',b.provider]]) {
    text(id,signed(n));
  }
  text('verdict',verdict(r));
  text('threshold',crossover(threshold));
  text('split',trade(v,r));
  text('time-now','Your review of Checked takes '+v[7]+' min. Change only that time.');
  text('windows',reviewText(v));
  const choices=reviewBands(v);
  get('experiments').hidden=choices.length===1;
  [...get('experiments').children].forEach((button,i)=>{
    const band=choices[i];
    button.hidden=!band;
    if (!band) return;
    const exact=v[7]===band.minute;
    button.dataset.minute=band.minute;
    button.textContent=(exact?'Now ':'Try ')+band.minute+' min';
    button.setAttribute('aria-disabled',String(exact));
  });
  get('chance').value=String(v[8]);
  get('chance').setAttribute('aria-valuetext',v[8]+' percent');
  text('pct',v[8]+'%');
  const edits=changes(prior,v);
  const before=prior && calculate(prior);
  text('delta',before?'Checked minus Draft moved from '+signed(before.advantage)+' to '+signed(advantage)+'.':
    'This is the initial comparison. Change one assumption to see its effect on the gap.');
  const lines=edits.map(change=>{
    const li=document.createElement('li');
    li.textContent=change;
    return li;
  });
  get('edits').replaceChildren(...lines);
  text('retained',before?(10-edits.length)+' of 10 inputs unchanged. Both service scopes and access periods stay fixed.':'');
  get('lines').replaceChildren(
    line('Expected benefit',usd(a.gross),usd(b.gross)),
    line('Fee',usd(v[2]),usd(v[6])),
    line('Review cost',usd(a.time),usd(b.time)),
    line('Total cost',usd(a.total),usd(b.total)),
    line('Net value',signed(a.net),signed(b.net)),
    ...(before?[line('Previous net',signed(before.a.net),signed(before.b.net))]:[])
  );
  return r;
}

function removeFiles() {
  for (const id of ['report','json']) {
    const link=get(id);
    if(link.hasAttribute('href')) URL.revokeObjectURL(link.href);
    link.removeAttribute('href');
    link.removeAttribute('download');
    link.hidden=true;
  }
  get('retry').hidden=true;
  get('integrity').hidden=true;
  text('fingerprint','');
}
function downloads(s) {
  const {id,revision}=s.payload;
  const prefix='supplier-'+id.slice(0,8)+'-r'+revision+'-'+s.sha256.slice(0,10);
  // The URL commit and the two-file export have separate failure boundaries.
  // Stage both object URLs before exposing either one, even after a retry.
  const files=[];
  try {
    for (const [key,ext,type,data] of [['report','html','text/html',report(s)],['json','json','application/json',s.body]]) {
      const url=URL.createObjectURL(new Blob([data],{type:type+';charset=utf-8'}));
      files.push({key,ext,url});
    }
  } catch {
    for (const file of files) URL.revokeObjectURL(file.url);
    text('status','Revision '+revision+' is in the URL. Downloads are unavailable. Retry below.');
    text('export-note','Both files are unavailable. Keep the current address and try again.');
    get('retry').hidden=false;
    return;
  }
  for (const {key,ext,url} of files) {
    const link=get(key);
    link.href=url;
    link.download=prefix+'.'+ext;
    link.hidden=false;
  }
  text('fingerprint',s.sha256);
  get('integrity').hidden=false;
}
function current() {
  return active && !location.search && '#'+active.fragment===location.hash;
}
function refresh(note='') {
  if (!current()) return;
  const {inputs:saved,revision,id,prior}=active.payload;
  const {v,errors}=readInputs();
  const valid=!errors.length;
  const dirty=!valid || !equal(v,saved);
  const capped=revision>=999999;
  removeFiles();
  get('workspace').hidden=false;
  get('outcome').hidden=!valid;
  get('incomplete').hidden=valid;
  get('ledger').hidden=!valid;
  text('revision','Revision '+revision+' · '+id.slice(0,8)+' / '+active.sha256.slice(0,8));
  text('mode',!valid?'Incomplete':dirty?'Preview':'In URL');
  get('commit').setAttribute('aria-disabled',String(!valid || !dirty || busy || capped));
  get('undo').disabled=!dirty;
  const action=!valid?'Check '+errors.join(', ')+'.':capped&&dirty?'Revision limit reached. Reset to start a new comparison.':
    dirty?'Preview. Save this revision to update the link and files.':'This revision is in the URL. Save the files for offline use.';
  const r=valid?draw(v,dirty?saved:prior):null;
  if (!valid) {text('pa','—');text('pb','—');}
  text('status',note || (dirty && valid?verdict(r)+' '+action:action));
  text('export-note',dirty?action:'Revision '+revision+' · '+id.slice(0,8)+' / '+active.sha256.slice(0,8)+'. The HTML is for reading and printing. Keep the JSON to reopen it.');
  if (!dirty) downloads(active);
}

function clearInspection() {
  pending=null;
  get('offer').hidden=true;
  get('open-file').value='';
  text('inspection','');
}
function activate(s,historyMethod,note) {
  if (historyMethod && location.hash!=='#'+s.fragment) history[historyMethod](null,'','studio.html#'+s.fragment);
  active=s;
  busy=false;
  clearInspection();
  document.title='Supplier comparison · Revision '+s.payload.revision+' · '+s.sha256.slice(0,8)+' · KPB';
  s.payload.inputs.forEach((n,i)=>{inputs[i].value=inputText(i,n);});
  get('waiting').hidden=true;
  get('failure').hidden=true;
  get('portable').hidden=false;
  refresh(note);
}
async function loadRoute() {
  const n=++sequence;
  const url=location.href;
  active=null;
  busy=false;
  clearInspection();
  removeFiles();
  get('workspace').hidden=true;
  get('portable').hidden=true;
  get('waiting').hidden=false;
  get('failure').hidden=true;
  try {
    if (location.search || url.endsWith('#') || url.endsWith('?')) throw Error();
    const incoming=Boolean(location.hash);
    const obj=await (incoming?fromLink(location.hash):fresh());
    if (n===sequence && url===location.href) activate(obj,incoming?null:'replaceState','');
  } catch {
    if (n!==sequence) return;
    document.title='Comparison unavailable · KPB';
    get('waiting').hidden=true;
    get('failure').hidden=false;
    get('portable').hidden=true;
    text('export-note','Open a valid studio file or start again.');
  }
}

get('assumptions').addEventListener('submit',e=>e.preventDefault());
get('assumptions').addEventListener('input',()=>{
  sequence++;
  busy=false;
  clearInspection();
  refresh();
});
get('experiments').addEventListener('click',event=>{
  const control=event.target.closest('button');
  if (!current() || !control || control.hidden || control.getAttribute('aria-disabled')==='true') return;
  inputs[7].value=control.dataset.minute;
  inputs[7].dispatchEvent(new Event('input',{bubbles:true}));
});
get('retry').onclick=()=>{
  if (!current() || busy || !equal(readInputs().v,active.payload.inputs)) return;
  refresh();
  if (get('retry').hidden) get('report').focus();
};
get('chance').addEventListener('input',event=>{
  if (!current()) return;
  inputs[8].value=event.target.value;
  inputs[8].dispatchEvent(new Event('input',{bubbles:true}));
});
for (const link of document.querySelectorAll('a[href="#main"]')) {
  // Fragments belong to the saved scenario. Moving within a page must not replace it.
  const jump=document.createElement('button');
  jump.type='button';
  jump.className=link.className;
  jump.textContent=link.textContent;
  link.replaceWith(jump);
  jump.addEventListener('click',()=>{
    get('main').focus();
    get('main').scrollIntoView();
  });
}
get('undo').onclick=()=>{
  if (!current()) return;
  sequence++;
  activate(active,null,'Restored the saved inputs.');
  get('commit').focus();
};
async function change(reset) {
  if (!current() || busy) return;
  const {v,errors}=readInputs();
  const {id,revision,inputs:old}=active.payload;
  if (!reset && (errors.length || equal(v,old) || revision>=999999)) return;
  const n=++sequence;
  busy=true;
  clearInspection();
  get('commit').setAttribute('aria-disabled','true');
  try {
    const next=await (reset?fresh():snapshot(id,revision+1,v,old));
    if (n===sequence && current()) activate(next,'pushState',reset?'New example. Back restores the preceding revision.':
      'Revision '+next.payload.revision+' saved. '+verdict(next.payload.result));
  } catch {
    if (n===sequence) {
      busy=false;
      refresh('Could not save. The previous revision remains available.');
    }
  }
}
get('commit').onclick=()=>change(false);
get('reset').addEventListener('keydown',event=>{
  if (event.repeat && (event.key==='Enter' || event.key===' ')) event.preventDefault();
});
get('reset').onclick=event=>{ if (event.detail<2) change(true); };
get('open-file').onchange=async e=>{
  if (!current()) return;
  const file=e.target.files?.[0];
  const url=location.href;
  const n=++sequence;
  if (busy) {busy=false;refresh();}
  clearInspection();
  if (!file) return;
  text('inspection','Checking file and recalculating both paths…');
  try {
    const checked=await fromFile(file);
    if (n!==sequence || location.href!==url) return;
    pending=checked;
    const p=checked.payload;
    text('inspection','Scenario '+p.id+' · Revision '+p.revision+' · '+checked.sha256.slice(0,12)+'. '+
      verdict(p.result)+' Opening this comparison will discard any unsaved edits.');
    get('offer').hidden=false;
  } catch {
    if (n===sequence) text('inspection','Invalid or incompatible comparison. Choose an unmodified studio JSON up to 8 KiB.');
  }
};
get('cancel').onclick=()=>{clearInspection();get('open-file').focus();};
get('accept').onclick=()=>{
  if (!pending || !current()) return;
  sequence++;
  try {
    activate(pending,'pushState','Opened and recalculated the saved comparison.');
  } catch {
    text('inspection','Could not open this file in browser history. Your current inputs remain. Retry or cancel.');
    return;
  }
  get('revision').tabIndex=-1;
  get('revision').focus();
};
for (const id of ['json','report']) get(id).addEventListener('click',event=>{
  if (!current() || !equal(readInputs().v,active.payload.inputs)) {
    event.preventDefault();
    refresh();
  }
});
window.addEventListener('hashchange',loadRoute);
window.addEventListener('pageshow',e=>{if(e.persisted) loadRoute();});
window.addEventListener('pagehide',()=>{sequence++; removeFiles();});
loadRoute();
