(()=>{
'use strict';
const $=q=>document.querySelector(q),$$=q=>[...document.querySelectorAll(q)],esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),demo=location.protocol==='file:'||window.PREVIEW;
const work=$('#workspace'),manual=$('main'),money=n=>Math.round(n).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}),date=t=>new Date(t).toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
const logo='<svg viewBox="0 0 127 96" aria-hidden="true"><path d="M107.7 8.1A105 105 0 0 0 81.5 0c-1.2 2.1-2.4 4.6-3.3 6.8a97 97 0 0 0-29.2 0A72 72 0 0 0 45.6 0a105 105 0 0 0-26.2 8.1C2.8 32.6-1.7 56.4.6 79.9a105 105 0 0 0 32.1 16.2 78 78 0 0 0 6.6-10.8 65 65 0 0 1-10.4-5l2.6-2a75 75 0 0 0 64.1 0l2.6 2a68 68 0 0 1-10.4 5 75 75 0 0 0 6.6 10.8 107 107 0 0 0 32.1-16.2c2.7-27.3-4.6-51-18.8-71.8ZM42.4 65.5c-6.3 0-11.5-5.8-11.5-12.9s5.1-12.9 11.5-12.9c6.5 0 11.7 5.8 11.6 12.9s-5.1 12.9-11.6 12.9Zm42.3 0c-6.3 0-11.5-5.8-11.5-12.9s5.1-12.9 11.5-12.9c6.5 0 11.7 5.8 11.6 12.9s-5.1 12.9-11.6 12.9Z"/></svg>';
const signin='<a class="discord" aria-label="Login with Discord" href="'+(demo?'#login':'/auth/login')+'">'+logo+' <span>Login with Discord</span></a>';
const btn=(a,t,cl='')=>'<button type="button" data-act="'+a+'" class="'+cl+'">'+t+'</button>',link=(to,t,cl='')=>'<a href="#'+to+'" class="action '+cl+'">'+t+'</a>';
const options=(list,v)=>list.map(x=>'<option '+(x===v?'selected':'')+'>'+esc(x)+'</option>').join('');
const field=(label,key,val='',type='text',required=true)=>'<label>'+esc(label)+(type==='area'?'<textarea maxlength="6000" name="'+key+'" '+(required?'required':'')+'>'+esc(val)+'</textarea>':'<input name="'+key+'" type="'+type+'" value="'+esc(val)+'" '+(required?'required':'')+'>')+'</label>';
const select=(label,key,list,v)=>'<label>'+label+'<select name="'+key+'">'+options(list,v)+'</select></label>';
const hr='<hr class="line">',hint=t=>'<div class="hint">'+t+'</div>',submit=t=>'<button class="primary">'+t+'</button>';
const form=(id,body,title)=>'<form id="'+id+'"><div class="fields">'+body+'</div><br>'+submit(title)+'</form>';
let state={},current,doc,code,tab,route,toastTimer,busy=false,search='',filter='All files',railTop=0;
function say(t){$('#toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',4800)}
const can=k=>state.me?.rights.includes(k);
const page=(kicker,title,right='')=>'<div class="spread"><div><div class="kicker">'+kicker+'</div><h1>'+esc(title)+'</h1></div><div class="row">'+right+'</div></div>';
const getState=async(body,endpoint='/api')=>{
 if(demo)return window.simulate(body,endpoint);
 const r=await fetch(endpoint,body?{method:'POST',headers:{'Content-Type':'application/json','X-Justice':'portal'},body:JSON.stringify(body)}:{cache:'no-store'});
 const o=await r.json();if(o.loggedOut){location.reload();return o}if(o.denied){location.reload();throw Error('Sign in again.')}if(!r.ok)throw Error(o.error||'Connection failed');return o
};
async function refresh(){try{state=await getState();render()}catch(e){state={};render();say(e.message)}}
async function send(op,b={},next){
 if(busy)return;busy=true;
 try{
  const res=await getState({op,id:current?.id,version:current?.version,rev:state.rev,...b});
  if(res.reload){location.reload();return}
  state=res.state;let r=res.result;
  const to=next?.(r);
  if(op==='assign'&&!state.cases.some(x=>x.id===current.id))location.hash='cases';else if(typeof to==='string'&&location.hash!=='#'+to)location.hash=to;else render();
  if(op==='quickShare'||op==='quickFile'&&b.publish){await copyPublic(state.loose.find(x=>x.id===r.doc));return}
  if(op==='share'){
   const out=$('#rawurl');
   if(out){out.value=location.origin+'/raw/'+r.token+'.txt';out.parentNode.hidden=false;out.select();try{await navigator.clipboard.writeText(out.value);say('24-hour link copied')}catch{say('Copy the selected URL now.')}}
  }else say(op==='draft'?'Private draft saved':'Saved')
 }catch(e){say(e.message)}finally{busy=false}
}
function blocked(){return '<div class="panel welcome"><div class="seal"></div><h2>Department access</h2><p>'+(state.me?'Your roles do not grant access to this page. Contact DOJ Oversight.':demo?'This is an offline preview. Choose a sample role to explore the portal. Real Discord login and shared links run on the server.':state.ready===false?'Discord is not configured yet. The server owner must finish setup.':'Use your department Discord account to access case records.')+'</p>'+(demo?ROLES.map((r,i)=>btn('role'+i,r)).join(' '):state.me?'':signin)+'</div>'}
function render(){
 const a=location.hash.slice(1).split('/');route=a[0];tab=a[2]||'overview';code=a[3];
 const active=['quick','cases','docket','tools','admin','login','new'].includes(route);
 manual.hidden=active;work.hidden=!active;
 const me=state.me;
 $('#views').innerHTML=[['home','Manual'],['cases','Cases'],...(can('quick')?[['quick','Quick filings']]:[]),['docket','Docket'],['tools','Tools'],...(can('config')||can('manage')?[['admin','Admin']]:[])].map(([k,v])=>'<a href="#'+k+'" class="'+(route===k||k==='home'&&!active?'selected':'')+'">'+v+'</a>').join('');
 $('#identity').innerHTML=me?btn('logout','<span>'+esc(me.name)+' · </span>Sign out'):signin;
 $('#finder').hidden=active;$('#toc').hidden=active;
 if(!active){if(location.hash)requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView());return}
 const prev=current?.id;current=state.cases?.find(x=>x.id===a[1]);doc=current?.docs.find(x=>x.id===code);
 if(route==='tools')work.innerHTML=toolsPage();
 else if(route==='login'||!me)work.innerHTML=blocked();
 else if(route==='quick')work.innerHTML=quickPage(a);
 else if(route==='admin')work.innerHTML=admin();
 else if(route==='new'&&can('create'))work.innerHTML=page('Court registry','Open a case',link('cases','Cancel'))+'<div class="panel">'+form('new',field('Case title','title')+field('Client or parties','party')+select('Case type','type',TYPES)+'<div class="wide">'+field('Summary and incident reference','summary','','area',false)+'</div>','Open case')+'</div>';
 else if(!can('own')&&!can('all'))work.innerHTML=blocked();
 else if(route==='docket')work.innerHTML=docket();
 else if(route==='cases'&&a[1]&&!current)work.innerHTML=hint('This file is unavailable or is not assigned to you.')+link('cases','Return to the cabinet');else work.innerHTML=cabinet();
 if($('.rails')){drawRail();$('.rails').scrollTop=railTop;$('.rails').onscroll=e=>railTop=e.target.scrollTop}
 if($('#formTiles'))drawForms('');if($('#records'))drawRecords('');
 if($('#calc'))calculate();
 if(current&&a[1]&&matchMedia('(max-width:1010px)').matches)$('#folder')?.scrollIntoView();
 else if(prev!==current?.id||active)scrollTo(0,0);
}
function cabinet(){
 const list=state.cases,open=list.filter(x=>!x.closed).length;
 const actions=btn('refresh','↻ Refresh')+(can('create')?link('new','＋ New case','primary'):'');
 return page('Court registry &nbsp; / &nbsp; '+esc(state.me.roles.map(i=>ROLES[i]).join(' · ')),'Case files',actions)+
 '<div class="sub">'+open+' open &nbsp; · &nbsp; '+(list.length-open)+' closed &nbsp; · &nbsp; '+(can('all')?'All accessible files':'Assigned to you')+'</div><div class="drawer"><div class="cabinet"><div class="filter"><input aria-label="Find case" id="caseSearch" placeholder="Find a file…" value="'+esc(search)+'"><select aria-label="Filter cases" id="filter">'+options(['All files','Open',...STATES,'Closed',...TYPES],filter)+'</select></div><div class="rails"></div></div>'+folder(current||list[0],!current)+'</div>'
}
function drawRail(){
 const files=state.cases.filter(c=>[c.title,c.party,c.type,c.id].join(' ').toLowerCase().includes(search.toLowerCase())&&(filter==='All files'||filter===c.status||filter===c.type||filter==='Open'&&!c.closed));
 $('.rails').innerHTML=files.map(c=>'<a class="filetab '+(c.id===(current||state.cases[0])?.id?'current':'')+'" href="#cases/'+c.id+'" style="--stripe:'+['#b34a32','#147665','#3a5c9d','#b37821','#893d63','#2f657b','#5f5381'][TYPES.indexOf(c.type)]+'"><div class="spread"><span>'+c.id+'</span><span>'+esc(c.status)+'</span></div><b>'+esc(c.title)+'</b><span>'+esc(c.type)+' · '+c.docs.length+(c.docs.length===1?' filing':' filings')+'</span></a>').join('')||'<p style="color:white">No matching files.</p>'
}
function folder(c,first){
 if(!c)return '<div class="panel welcome"><div class="seal"></div><h2>Your cabinet is empty</h2><p>'+(can('create')?'Open your first case to begin filing.':'Assigned cases will appear here.')+'</p></div>';
 if(first){current=c;tab='overview'}
 const pages=[['overview','Summary'],['docs','Documents · '+c.docs.length],['activity','Case log'],['history','History']];
 return '<div class="folder" id="folder"><div class="pages">'+pages.map(([k,l])=>'<a href="#cases/'+c.id+'/'+k+'" class="'+(tab===k||k==='docs'&&['write','read','forms'].includes(tab)?'selected':'')+'">'+l+'</a>').join('')+'</div><div class="sheet"><div class="spread"><div style="flex:1"><div class="kicker">'+c.id+' &nbsp; / &nbsp; '+esc(c.type)+'</div><h2>'+esc(c.title)+'</h2><span class="tag">'+esc(c.status)+'</span></div><span class="seal"></span></div>'+hr+body(c)+'</div></div>'
}
function body(c){
 const base='cases/'+c.id+'/',live=!c.closed,back=link(base+'docs','← Documents');
 if(tab==='forms'&&can('file')&&live)return back+'<br><br><h3>Choose a document</h3><input id="findForm" type="search" placeholder="Search 49 forms by number or title"><br><div class="tiles" id="formTiles"></div>';
 if(tab==='write'&&can('file')&&live&&Object.hasOwn(FORMS,code))return back+editor(c);
 if(tab==='read'&&doc){
  const shareable=![1,4,36,43].includes(+doc.code.slice(-2));
  return '<div class="row">'+back+btn('print','Print / PDF')+btn('download','Download TXT')+btn('copy','Copy text')+(can('file')&&live?btn('duplicate','Use as new draft'):'')+'</div>'+hr+'<pre>'+esc(raw(c,doc))+'</pre>'+hr+
  (can('review')&&live&&doc.status==='Submitted'&&doc.by!==state.me.id?form('review',select('Decision','decision',['Approved','Denied','Returned'])+field('Review reason','note'),'Record decision')+hr:'')+
  (can('share')&&shareable?'<h3>FiveM export</h3><p class="sub">Anyone with the link can view this single filing for 24 hours. Creating a new link invalidates the previous one. Only publish records cleared for release.</p>'+(demo?hint('Public URLs require the hosted portal. You can download or copy this record here.'):btn('share','Create raw link')+'<label hidden>Save this link now<input readonly id="rawurl"></label>')+(doc.expires>Date.now()?hint('Active until '+date(doc.expires))+btn('revoke','Revoke link','danger'):''):'')
 }
 if(tab==='docs')return '<div class="spread"><h3>Case documents</h3>'+(can('file')&&live?link(base+'forms','＋ New document','primary'):'')+'</div>'+
 (can('file')&&live?c.drafts.map(x=>'<a class="entry" href="#'+base+'write/'+x.code+'"><span class="tag muted">Private draft</span> '+x.code+' · '+esc(FORMS[x.code].title)+'</a>').join(''):'')+
 (c.docs.map(x=>'<a class="entry" href="#'+base+'read/'+x.id+'"><b>'+x.code+' · '+esc(FORMS[x.code].title)+'</b> <span class="tag">'+x.status+'</span><small>'+esc(x.author)+' · '+date(x.at)+'</small></a>').join('')||hint('No submitted documents yet.'));
 if(tab==='history')return historyRows(c.history);
 if(tab==='activity'){
  const kinds=[...(can('events')?['Note','Evidence','Cell call','Bail deadline','Appeal deadline','Service']:[]),...(can('hear')?['Hearing']:[])];
  return (live&&kinds.length?form('event',select('Entry type','kind',kinds)+field('Scheduled for · local time','time','','datetime-local',false)+'<div class="wide">'+field('Details / evidence reference / location','body','','area')+'</div>','Add to log')+hr:'')+
  (c.events.map(x=>'<div class="entry"><b>'+x.kind+'</b> '+(x.time?date(x.time):'')+'<small>'+esc(x.who)+' · '+date(x.at)+'</small>'+esc(x.body)+(x.done?' ✓ Completed':x.time&&live&&kinds.includes(x.kind)?'<br>'+btn('done'+x.id,'Mark complete'):'')+'</div>').join('')||hint('No events recorded.'))
 }
 const people=c.people.map(id=>esc(state.members[id]||id)).join(', ');
 return '<div class="kicker">Client / parties</div><h3>'+esc(c.party)+'</h3><small>Opened '+date(c.created)+'</small><p style="white-space:pre-wrap">'+esc(c.summary)+'</p><div class="row">'+link(base+'docs','View documents')+(can('file')&&live?link(base+'forms','＋ File document','primary'):'')+'</div>'+hr+
 '<div class="kicker">Assigned team</div><p>'+people+'</p>'+(can('assign')&&live?'<details><summary>Manage assignments</summary><br><form id="assign">'+Object.entries(state.members).map(([id,n])=>'<label><input type="checkbox" name="people" value="'+id+'" '+(c.people.includes(id)?'checked':'')+'>'+esc(n)+' · '+id+'</label>').join('')+field('Additional Discord user IDs, comma separated','ids',c.people.filter(x=>!state.members[x]).join(', '),'text',false)+'<br>'+submit('Save assignments')+'</form></details>':'')+hr+
 (live?(can('status')?'<form id="status" class="row">'+select('Case status','status',STATES,c.status)+submit('Update status')+'</form>':'')+(can('close')?hr+'<details><summary>Close case</summary><br>'+form('close',field('Closure reason','reason'),'Confirm closure')+'</details>':''):hint('Closed '+date(c.closed)+' · '+esc(c.reason))+(can('assign')?btn('reopen','Reopen case'):''))
}
function historyRows(rows){return rows.map(x=>'<div class="entry">'+esc(x.action)+'<small>'+esc(x.who)+' · '+date(x.at)+'</small></div>').join('')||hint('No activity yet.')}
function drawForms(q){
 const norm=v=>v.toLowerCase().replace(/[ -]/g,'');
 $('#formTiles').innerHTML=Object.entries(FORMS).filter(([id,f])=>norm(id+f.title).includes(norm(q))).map(([id,f])=>'<a href="#'+(route==='quick'?'quick':'cases/'+current.id)+'/write/'+id+'"><small>'+id+'</small><b>'+esc(f.title)+'</b><small>'+esc(f.fee)+'</small></a>').join('')||'No matching forms.'
}
function editor(c){
 const f=FORMS[code],draft=c.drafts.find(x=>x.code===code);
 return '<br><br><div class="kicker">'+code+' · '+esc(f.fee)+'</div><h2>'+esc(f.title)+'</h2>'+hint(esc(f.info))+
 '<form id="filing"><div class="fields">'+f.fields.map(([k,l],i)=>{
 const v=draft?draft.values[i]:/^(docket number|case \/ incident ID)$/i.test(l)?c.id:'';
 if(k==='group')return '<h3 class="wide">'+esc(l)+'</h3>';
 if(k==='note')return '<small class="wide">'+esc(l)+'</small>';
 if(k==='check')return '<label><input name="v'+i+'" type="checkbox" '+(v?'checked':'')+'>'+esc(l)+'</label>';
 return '<div class="'+(k==='area'?'wide':'')+'">'+field(l,'v'+i,v,k,false)+'</div>'
 }).join('')+'</div>'+hr+'<p class="sub">Everyone with access to this case can read submitted pages. Keep privileged material in your private draft. Enter only the sections you are authorized to complete. Leave other signatures blank. Submitted pages are preserved as filed. Save your draft before leaving.</p><div class="row">'+btn('draft','Save private draft')+btn('draftTxt','Download draft')+submit('Submit to case')+'</div></form>'
}
function docket(){
 const events=state.cases.flatMap(c=>c.closed?[]:c.events.filter(x=>x.time&&!x.done).map(x=>({...x,c}))).sort((x,y)=>x.time.localeCompare(y.time));
 return page('Court calendar · local time','Docket',btn('refresh','↻ Refresh')+link('cases','Case files'))+'<div class="panel">'+(events.map(x=>'<a class="entry" href="#cases/'+x.c.id+'/activity"><span class="tag">'+(Date.parse(x.time)<Date.now()?'Past due · ':'')+x.kind+'</span> <b>'+date(x.time)+'</b><small>'+x.c.id+' · '+esc(x.c.title)+'</small>'+esc(x.body)+'</a>').join('')||hint('No upcoming events. Schedule hearings and deadlines in a folder’s Case log.'))+'</div>'
}
function quickPage(a){
 const back=link('quick','← Quick filings'),head=page('Attorney services &nbsp; / &nbsp; No case required','Quick filings',a[1]?back:btn('refresh','↻ Refresh'));
 if(!can('quick'))return blocked();
 if(a[1]==='write'&&Object.hasOwn(FORMS,a[2])){
  code=a[2];const f=FORMS[code],c={id:'',drafts:state.looseDrafts};
  const fields=editor(c).split('<form id="filing">')[1].split('<hr class="line">')[0];
  return head+'<div class="panel standalone"><div class="spread"><div class="kicker">'+code+' · Standalone filing</div><span class="seal"></span></div><h2>'+esc(f.title)+'</h2>'+hint(esc(f.info))+
  '<form id="quickForm">'+fields+hr+(code==='DOJ-44'?'<label><input type="checkbox" name="attest" required>I am authorized to reject these charges for the State. I have reviewed the evidence and any remaining custody grounds.</label>':'')+
  '<p class="sub">No case or trial will be created. Check the names, signatures and disclosure authority. Filing preserves this copy permanently. It does not grant authority to sign for another person or issue an order.</p>'+
  '<div class="row">'+btn('quickDraft','Save private draft')+btn('draftTxt','Download draft')+'<button>File privately</button>'+(can('share')&&!privateForm(code)&&!demo?'<button class="primary" value="publish">File & copy PD link</button>':'')+'</div>'+
  (privateForm(code)?hint('This confidential form cannot be published by link.'):demo?hint('The hosted edition also offers File & copy PD link. No records leave this preview.'):hint('Anyone with a PD link can read only this document for 24 hours. Use private filing for restricted information.'))+'</form></div>'
 }
 if(a[1]==='read'){
  doc=state.loose.find(d=>d.id===a[2]);
  if(!doc)return head+hint('Record unavailable.');
  const live=doc.key&&doc.expires>Date.now();
  return head+'<div class="panel standalone"><div class="spread"><div><div class="kicker">'+doc.code+' · '+doc.id+'</div><h2>'+esc(FORMS[doc.code].title)+'</h2></div><span class="seal"></span></div>'+
  (can('share')&&!privateForm(doc.code)?(demo?hint('Preview only. Use Download TXT for a standalone copy. Hosted records include secure link controls.'):live?'<div class="hint"><b>PD access expires '+date(doc.expires)+'</b><input readonly id="pdUrl" value="'+location.origin+'/record/'+doc.key+'"><br><div class="row">'+btn('copyPD','Copy PD link','primary')+btn('copyRaw','Copy raw TXT link')+'<a class="action" target="_blank" rel="noopener" href="/record/'+doc.key+'">View as PD ↗</a>'+btn('quickRevoke','Revoke','danger')+'</div></div>':btn('quickShare','Create 24-hour PD link','primary')):'')+
  hr+'<div class="row">'+btn('download','Download TXT')+btn('copy','Copy text')+btn('print','Print / PDF')+'</div>'+hr+'<pre class="fileprint">'+esc(raw(null,doc))+'</pre></div>'
 }
 return head+'<p>File a record directly with DOJ and send an officer a document link. No case number or courtroom required.</p>'+
 '<div class="front">'+[['44','Charge rejection','Record unsupported charges and the grounds for rejection.'],['45','Supplemental evidence','Ask the submitting officer for specific missing information.'],['49','Custody review','Request release after charges have been rejected.']].map(([n,t,info])=>'<a href="#quick/write/DOJ-'+n+'"><div class="kicker">DOJ-'+n+' &nbsp; ↗</div><h2>'+t+'</h2>'+info+'</a>').join('')+'</div><br>'+
 '<div class="two"><div class="panel"><h2>All 49 documents</h2><input id="findForm" placeholder="Find by name or number"><br><div class="tiles" id="formTiles"></div></div><div class="panel"><h2>'+(can('config')?'Filing register':'My filings')+'</h2>'+
 state.looseDrafts.map(d=>'<a class="entry" href="#quick/write/'+d.code+'"><span class="tag muted">Draft</span> '+d.code+' · '+esc(FORMS[d.code].title)+'</a>').join('')+
 '<input type="search" id="findRecord" placeholder="Document ID, incident, party or officer"><div id="records"></div></div></div>'
}
function drawRecords(q){
 $('#records').innerHTML=state.loose.filter(d=>[d.id,d.code,d.author,FORMS[d.code].title,...d.values].join(' ').toLowerCase().includes(q.toLowerCase())).map(d=>'<a class="entry" href="#quick/read/'+d.id+'"><b>'+d.code+' · '+esc(FORMS[d.code].title)+'</b><small>'+d.id+' · '+date(d.at)+' · '+esc(d.author)+'</small><span class="tag">'+(d.expires>Date.now()?'Link active':'Private')+'</span> '+esc(d.values.find(Boolean)?.slice(0,65))+'</a>').join('')||hint('No matching records.')
}
function valuesFrom(f){
 const fd=new FormData(f);
 return FORMS[code].fields.map(([k],i)=>k==='check'?(fd.has('v'+i)?'Yes':''):fd.get('v'+i)||'')
}
function download(d,c){
 let a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([raw(c,d)],{type:'text/plain;charset=utf-8'}));a.download=(c?.id||'Standalone')+'_'+d.code+'_'+d.id+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
async function copyPublic(d,plain=false){
 const val=location.origin+(plain?'/raw/'+d.key+'.txt':'/record/'+d.key);
 try{await navigator.clipboard.writeText(val);say('Link copied. Access lasts 24 hours from creation.')}
 catch{if($('#pdUrl')){$('#pdUrl').value=val;$('#pdUrl').select()}say('Copy the document URL from the link field.')}
}

function toolsPage(){
 return page('Front desk','Duty tools',link('r7.6','Fee schedule')+link('r4.6','Bail terms'))+'<div id="calc" class="two"><div class="panel"><h2>Cell consultation</h2>'+field('Active minutes · 5 minimum, 30 maximum','minutes','15','number')+'<div class="output" id="cellOut"></div>'+hr+'<div class="row">'+btn('timer','Start 30-minute timer')+btn('clearTimer','End visit')+'</div><div class="output" id="clock"></div><small>Start at client access. Waiting during the visit counts toward the window. Exclude idle minutes from billing.</small></div><div class="panel"><h2>Bail & deadlines</h2>'+field('Initial payable fine','fine','30000','number')+field('Months of custody','months','20','number')+field('Release / sentencing time','release','','datetime-local')+'<br><label><input type="checkbox" name="murder">Pending murder charge</label><div class="output" id="bailOut"></div><small>Requires a not-guilty plea and agreed bail terms. See Ref 4.6. Track due dates in the case log.</small></div><div class="panel"><h2>Filing commission</h2>'+field('Collected fee','fee','50000','number')+select('Decision','decision',['Approved','Denied','Pending','Waived'])+'<br><label><input name="counsel" type="checkbox" checked>With counsel</label><div class="output" id="feeOut"></div></div><div class="panel"><h2>Fine adjustment</h2>'+field('Total fines before cap','before','220000','number')+field('Qualifying reductions','removed','30000','number')+'<div class="output" id="fineOut"></div>'+hr+'<h3>Government settlement</h3>'+field('Eligible settlement','award','200000','number')+'<div id="awardOut" class="output"></div></div></div>'
}
function clock(){if(!$('#clock'))return;const t=Number(sessionStorage.visitUntil);let n=Math.ceil((t-Date.now())/1000);$('#clock').textContent=!t?'':n<=0?'Window ended · return processing to PD':Math.floor(n/60)+':'+String(n%60).padStart(2,'0')+' remaining'}
setInterval(clock,1000);
function calculate(){
 const el=k=>$('#calc [name="'+k+'"]'),num=k=>Math.max(0,Number(el(k).value)||0);
 let pay=Math.max(5,Math.min(30,num('minutes')))*1500;
 $('#cellOut').textContent=money(pay+5000)+' total · '+money(pay)+' attorney';
 let t=el('release').valueAsNumber?new Date(el('release').value).getTime():0;
 $('#bailOut').textContent=(el('murder').checked?'Ineligible for bail':money(num('fine')+1000*Math.floor(num('months')))+' total'+(t?' · Bail filing due '+date(t+48*3600000):''))+(t?' | Ordinary PD appeal if sentenced instead: '+date(t+72*3600000):'');
 const amt=num('fee'),w=el('counsel').checked,decision=el('decision').value,j=decision==='Denied'?.25:w?.7:.8,a=w?.2:0;
 $('#feeOut').textContent=['Pending','Waived'].includes(decision)?'No current payout':'Judge '+money(amt*j)+' · Attorney '+money(amt*a)+' · DOJ '+money(amt*(1-j-a));
 $('#fineOut').textContent=money(Math.max(0,Math.min(num('before'),150000)-num('removed')))+' payable'+(num('removed')>25000?' · Review required':'');
 $('#awardOut').textContent=money(num('award')*.3)+' counsel · '+money(num('award')*.7)+' client';clock()
}
function mapRow(m={}){return '<div class="fields mapping">'+field('Discord role name','label',m.label)+field('Role ID','roleid',m.id)+select('Website role','rank',ROLES,ROLES[m.rank])+'<div>'+btn('remove','Remove mapping','danger')+'</div></div>'}
function admin(){
 if(!state.matrix&&!state.mapping)return blocked();
 let content=page('Access control','Administration',btn('refresh','↻ Refresh'));
 if(state.mapping){
 const cfg=state.cfg;
 content+='<div class="panel"><h2>Manual access</h2><label><input id="gate" type="checkbox" '+(state.locked?'checked':'')+'>Require Discord login and a mapped DOJ role to read SOPs</label><p class="sub">On by default. Switching this off makes only the manual public. Case files and attorney records always require permission.</p>'+btn('gate','Save manual access','primary')+(demo?hint('Demo setting only. The offline preview contains no SOP text.'):'')+'</div><br><div class="panel"><h2>Discord connection</h2>'+hint(demo?'Preview only. Never enter real credentials here.':'Register this exact redirect in your Discord application: <b>'+esc(cfg.callback)+'</b>')+
 (demo?'<p>Use the server edition to configure the OAuth2 URL, server ID and client secret.</p>':form('settings','<div class="wide">'+field('Discord OAuth2 authorization link','link',cfg.link,'url')+'</div>'+field('Discord server ID','guild',cfg.guild)+field('New DOJ OS role ID · only when switching servers','osRole','','text',false)+field('Client secret · blank keeps current','secret','','password',false),'Update connection'))+
 '<small>Uses identify and guilds.members.read. Changing the connection signs everyone out. Switching servers clears mappings and the directory.</small>'+hr+
 '<h2>Discord role mappings</h2><p>Map each Discord role ID once. Members inherit the combined rights of matching roles. Removing a mapping removes its portal access.</p><form id="mapping"><div id="mapRows">'+state.mapping.map(mapRow).join('')+'</div>'+hr+'<div class="row">'+btn('addMap','＋ Add role')+submit('Save mappings')+'</div></form></div><br>'
 }
 if(state.matrix)content+='<div class="panel"><h2>Role permissions</h2><p class="sub">DOJ OS always has full access. Only Oversight can manage Discord. Chief Justice retains permission management. Assigned access requires a member’s Discord user ID on the case.</p><form id="matrix"><div class="matrix"><table><thead><tr><th>Permission</th>'+ROLES.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+Object.entries(RIGHTS).map(([k,label])=>'<tr><td>'+label+'</td>'+state.matrix.map((row,i)=>'<td><input type="checkbox" aria-label="'+ROLES[i]+' '+label+'" name="'+i+'-'+k+'" '+(row.includes(k)?'checked':'')+' '+(i===0||k==='config'||i===1&&k==='manage'?'disabled':'')+'></td>').join('')+'</tr>').join('')+'</tbody></table></div><br>'+submit('Save permissions')+'</form></div>';
 if(state.mapping)content+='<br><div class="panel"><h2>Recent activity</h2>'+historyRows(state.audit)+'</div>';
 return content
}
function filing(op){const fd=new FormData($('#filing'));return send(op,{code,values:FORMS[code].fields.map((_,i)=>fd.get('v'+i)||'')},r=>op==='file'?'cases/'+r.id+'/read/'+r.doc:undefined)}
work.onsubmit=e=>{
 e.preventDefault();const f=e.target,k=f.id,data=new FormData(f);let b=Object.fromEntries(data);
 if(k==='quickForm'){
 const publish=e.submitter?.value==='publish';
 if(confirm(publish?'File and share this record with anyone holding the link for 24 hours?':'File this record privately without opening a case?'))send('quickFile',{code,values:valuesFrom(f),attest:data.has('attest'),publish},r=>'quick/read/'+r.doc);return
 }
 if(k==='filing'){if(confirm('Submit this page to the case? The filed copy will be permanent.'))filing('file');return}
 if(k==='event'&&b.time)b.time=new Date(b.time).toISOString();
 if(k==='review')b.doc=doc.id;
 if(k==='assign')b.people=[...data.getAll('people'),...b.ids.split(/[,\s]+/).filter(Boolean)];
 if(k==='matrix')b.list=ROLES.map((_,i)=>Object.keys(RIGHTS).filter(r=>data.has(i+'-'+r)));
 if(k==='mapping')b.list=$$('.mapping').map(el=>({label:el.querySelector('[name=label]').value,id:el.querySelector('[name=roleid]').value.trim(),rank:el.querySelector('select').selectedIndex}));
 if(k==='settings'&&!confirm('Apply Discord settings? All sessions will end. Changing server removes mappings.'))return;
 send(k,b,r=>k==='new'?'cases/'+r.id:undefined)
};
document.addEventListener('click',async e=>{
 const k=e.target.closest('[data-act]')?.dataset.act;if(!k)return;
 try{
 if(k==='refresh')return refresh();
 if(k==='logout'){await getState({},'/logout');location.hash='home';location.reload();return}
 if(k.startsWith('role')&&demo)return window.pickRole(+k.slice(4));
 if(k==='addMap')$('#mapRows').insertAdjacentHTML('beforeend',mapRow());
 if(k==='remove')e.target.closest('.mapping').remove();
 if(k==='draft')filing('draft');
 if(k==='timer'){if(Number(sessionStorage.visitUntil)>Date.now())return say('A visit is already running.');sessionStorage.visitUntil=Date.now()+1800000;clock()}
 if(k==='clearTimer'){sessionStorage.removeItem('visitUntil');clock()}
 if(k==='print')window.print();
 if(k==='duplicate'&&confirm('Copy as a new draft? This replaces your current draft for this form. Check all signatures.'))send('draft',{code:doc.code,values:doc.values},()=> 'cases/'+current.id+'/write/'+doc.code);
 if(k==='share'&&confirm('Publish this single filing to anyone with the link for 24 hours? Confirm that it is cleared for release.'))send('share',{doc:doc.id});
 if(k==='revoke')send('revoke',{doc:doc.id});
 if(k==='reopen')send('reopen');
 if(k.startsWith('done'))send('resolve',{entry:k.slice(4)});
 if(k==='download')download(doc,current);
 if(k==='draftTxt')download({id:'DRAFT',author:state.me.name,at:new Date().toISOString(),code,values:valuesFrom($('#quickForm')||$('#filing')),status:'Unfiled draft',standalone:!current},current);
 if(k==='quickDraft')send(k,{code,values:valuesFrom($('#quickForm'))});
 if(k==='quickRevoke'&&confirm('Revoke both public links now?'))send(k,{doc:doc.id});
 if(k==='quickShare'&&confirm('Publish this document to anyone with the link for 24 hours?'))send(k,{doc:doc.id});
 if(k==='copyPD'||k==='copyRaw')await copyPublic(doc,k==='copyRaw');
 if(k==='gate'&&confirm($('#gate').checked?'Require a mapped role for the manual?':'Make the SOP manual public to all visitors? Cases and filings remain restricted.'))send('gate',{locked:$('#gate').checked});
 if(k==='copy'){await navigator.clipboard.writeText(raw(current,doc));say('Document copied')}
 }catch(err){say(err.message)}
});
work.oninput=e=>{
 if(['caseSearch','filter'].includes(e.target.id)){search=$('#caseSearch').value;filter=$('#filter').value;drawRail()}
 if(e.target.id==='findRecord')drawRecords(e.target.value);
 if(e.target.id==='findForm')drawForms(e.target.value);
 if($('#calc'))calculate()
};
window.onhashchange=render;
if(!demo)window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()});
if(!demo)setInterval(async()=>{
 if(!state.me||document.hidden||busy)return;
 try{
  const check=await getState();
  if(!check.me||check.me.id!==state.me.id||JSON.stringify(check.me.rights)!==JSON.stringify(state.me.rights)||state.cases.some(c=>!check.cases.some(x=>x.id===c.id))){
   state=check;render();say('Access updated.');
  }
 }catch{state={};render();say('Session unavailable. Refresh to reconnect.')}
},90000);
refresh()
})();
