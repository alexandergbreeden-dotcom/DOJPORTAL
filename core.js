const ROLES=['DOJ OS','Chief Justice','Judge','Attorney','Paralegal'];
const RIGHTS={all:'View all cases',own:'View assigned cases',create:'Create cases',assign:'Assign members',status:'Update status',close:'Close with reason',quick:'File without a case',file:'Draft & submit',review:'Review filings',share:'Publish raw links',events:'Notes & evidence',hear:'Schedule hearings',manage:'Edit permissions',config:'Discord & role mapping'};
const STATES=['Intake','Under review','Awaiting hearing','In trial','Appeal','On hold'];
const TYPES=['Criminal','Civil','Appeal','Bail','Family','Administrative','Internal affairs'];
const initial=()=>({sequence:0,cases:[],members:{},mapping:[],matrix:[Object.keys(RIGHTS),['manage'],['all','own','create','assign','status','close','file','quick','review','share','events','hear'],['own','create','status','close','file','quick','share','events'],['own','status']],audit:[],rev:0});
function check(x,msg='Access denied'){if(!x)throw Error(msg)}
function str(v,n=240,empty=false){check(typeof v==='string'&&v.length<=n&&(empty||v.trim()),'Complete all required fields within the size limit.');return v.trim()}
function snow(x){return typeof x==='string'&&/^\d{16,21}$/.test(x)}
function permissions(s,u){
 const roles=u.owner?[0]:[...new Set(s.mapping.filter(m=>u.roles.includes(m.id)).map(m=>m.rank))].sort();
 return {id:u.id,name:u.name,roles,rights:[...new Set(roles.flatMap(i=>s.matrix[i]))]};
}
function visible(p,c){return p.rights.includes('all')||p.rights.includes('own')&&c.people.includes(p.id)}
function snapshot(s,u){
 const me=permissions(s,u),has=k=>me.rights.includes(k);
 const loose=has('quick')?(s.records||[]).filter(d=>d.by===u.id||has('config')).map(({secret,key,...x})=>({...x,key:has('share')&&x.expires>Date.now()?key:undefined})):[];
 return {me,locked:s.locked!==false,loose,looseDrafts:has('quick')?(s.looseDrafts||[]).filter(d=>d.by===u.id):[],rev:s.rev,cases:s.cases.filter(c=>visible(me,c)).map(c=>({...c,drafts:c.drafts.filter(d=>d.by===u.id),docs:c.docs.map(({secret,...d})=>d)})),
 members:has('assign')?s.members:{},matrix:has('manage')?s.matrix:null,mapping:has('config')?s.mapping:null,audit:has('config')?s.audit.slice(0,120):[]}
}
function mutate(s,u,b,env){
 const p=permissions(s,u),allow=k=>check(p.rights.includes(k)),at=new Date().toISOString(),who=u.name+' · '+u.id;
 const audit=action=>{s.audit.unshift({at,who,action});s.rev++};
 const op=b.op;
 if(op==='gate'){allow('config');check(s.rev===b.rev&&typeof b.locked==='boolean');s.locked=b.locked;audit(b.locked?'Restricted SOPs to DOJ':'Made SOPs public');return {}}
 if(['mapping','matrix','settings'].includes(op)){
  allow(op==='matrix'?'manage':'config');check(s.rev===b.rev,'Administration changed. Refresh first.');
  if(op==='mapping'){
   check(Array.isArray(b.list)&&b.list.length<120);
   const ids=new Set();
   s.mapping=b.list.map(m=>{check(snow(m.id)&&!ids.has(m.id)&&Number.isInteger(m.rank)&&ROLES[m.rank],'Provide one unique numeric Discord role ID per row.');ids.add(m.id);return {id:m.id,rank:m.rank,label:str(m.label,60)}})
  }else if(op==='matrix'){
   check(Array.isArray(b.list)&&b.list.length===5);
   s.matrix=b.list.map((ls,i)=>i===0?Object.keys(RIGHTS):Object.keys(RIGHTS).filter(k=>k!=='config'&&(k==='manage'&&i===1||ls.includes(k))));
  }else env.configure(b);
  audit('Updated '+op);return {};
 }
 if(typeof op==="string"&&op.startsWith("quick"))return standalone(s,u,p,b,env,at,who);
 let c=s.cases.find(x=>x.id===b.id);
 if(op==='new'){
  allow('create');check(TYPES.includes(b.type));check(p.rights.includes('own')||p.rights.includes('all'),'Case visibility required.');
  c={id:'SA-'+String(++s.sequence).padStart(5,'0'),title:str(b.title,110),type:b.type,summary:str(b.summary,6000,true),party:str(b.party,160),status:'Intake',people:[u.id],created:at,version:0,docs:[],events:[],history:[],drafts:[]};s.cases.unshift(c)
 }else{
  check(c&&visible(p,c));check(b.version===c.version,'This folder changed. Refresh and try again.');
  check(!c.closed||['revoke','share','reopen'].includes(op),'Case is closed.');
 }
 function log(action){c.version++;c.updated=at;c.history.unshift({who,at,action});s.audit.unshift({who,at,action:c.id+' · '+action})}
 const d=c.docs.find(x=>x.id===b.doc);
 switch(op){
 case 'new':log('Opened case');break;
 case 'assign':
  allow('assign');check(Array.isArray(b.people)&&b.people.every(snow)&&b.people.length<100,'Use numeric Discord user IDs.');c.people=[...new Set(b.people)];log('Assigned members: '+(c.people.join(', ')||'none'));break;
 case 'status':
  allow('status');check(STATES.includes(b.status));c.status=b.status;log('Changed status to '+b.status);break;
 case 'close':
  allow('close');c.reason=str(b.reason,900);c.closed=at;c.status='Closed';log('Closed · '+c.reason);break;
 case 'reopen':
  allow('assign');delete c.closed;delete c.reason;c.status='Under review';log('Reopened case');break;
 case 'event':{
  const k=b.kind;
  check(['Note','Evidence','Hearing','Bail deadline','Appeal deadline','Cell call','Service'].includes(k));allow(k==='Hearing'?'hear':'events');
  let time=b.time?new Date(b.time).toISOString():'';
  if(['Hearing','Bail deadline','Appeal deadline'].includes(k))check(time,'Select a date and time.');
  c.events.unshift({id:env.id(),kind:k,body:str(b.body,6000),at,time,who});log('Added '+k);break}
 case 'resolve':{
  const x=c.events.find(a=>a.id===b.entry);check(x&&x.time&&!x.done);allow(x.kind==='Hearing'?'hear':'events');x.done=at;log('Completed '+x.kind+' · '+x.time);break}
 case 'draft':case 'file':{
  allow('file');check(/^DOJ-\d\d$/.test(b.code)&&FORMS[b.code]);
  const values=cleanValues(b);
  const a={code:b.code,values,at,by:u.id,author:u.name};
  c.drafts=c.drafts.filter(x=>x.by!==u.id||x.code!==b.code);
  if(op==='draft'){c.drafts.push(a);break}
  a.id=env.id();a.status='Submitted';c.docs.unshift(a);log('Filed '+a.code+' · '+a.id);return {doc:a.id,id:c.id}}
 case 'review':
  allow('review');check(d&&['Approved','Denied','Returned'].includes(b.decision)&&d.status==='Submitted','Select a pending filing.');
  check(u.id!==d.by,'Another reviewer must decide your own filing.');
  d.review={by:who,at,note:str(b.note,1800)};d.status=b.decision;delete d.secret;delete d.expires;log(d.status+' · '+d.code+' · '+d.id);break;
 case 'share':{
  allow('share');check(d&&![1,4,36,43].includes(+d.code.slice(-2)),'Private records cannot be published by link.');
  const token=env.token();d.secret=env.hash(token);d.expires=Date.now()+86400000;log('Created 24-hour export · '+d.code+' · '+d.id);return {token}}
 case 'revoke':
  allow('share');check(d);delete d.secret;delete d.expires;log('Revoked export · '+d.code);break;
 default:throw Error('Unknown action')
 }
 return {id:c.id}
}
function raw(c,d){
 const f=FORMS[d.code], lines=['SAN ANDREAS  /  DEPARTMENT OF JUSTICE',d.code+'   '+f.title,d.standalone?'Document '+d.id:'Case '+c.id+'   •   Filing '+d.id,'Filed by '+d.author+'   •   '+d.at,'Review status: '+d.status,''];
 f.fields.forEach(([kind,label],i)=>{if(kind==='group')lines.push('',label.toUpperCase());else if(kind==='note')lines.push(label);else if(d.values[i])lines.push(label+': '+d.values[i])});
 if(d.review)lines.push('','Reviewed by '+d.review.by+' · '+d.review.at,d.review.note);
 lines.push('','FiveM roleplay record. Submission alone does not issue a court order.');return lines.join('\n')
}

function cleanValues(b){
  const values=FORMS[b.code].fields.map(([kind],i)=>['note','group'].includes(kind)?'':kind==='check'?(b.values[i]?'Yes':''):str(b.values[i]??'',6000,true));
  check(values.some(Boolean),'Fill in a field before saving.');check(values.join('').length<=50000,'Please shorten the filing.');
  return values
}
function standalone(s,u,p,b,env,at,who){
 check(p.rights.includes('quick'));
 const op=b.op,os=p.rights.includes('config');
 s.records??=[];s.looseDrafts??=[];
 let d=s.records.find(x=>x.id===b.doc);
 const log=action=>s.audit.unshift({who,at,action:action+' · '+d.code+' · '+d.id});
 const publish=()=>{
  check(p.rights.includes('share')&&!privateForm(d.code),'Private records cannot be shared by link.');
  d.key=env.token();d.secret=env.hash(d.key);d.expires=Date.now()+86400000;
  log('Published standalone record for 24 hours')
 };
 if(['quickShare','quickRevoke'].includes(op)){
  check(d&&(d.by===u.id||os));
  if(op==='quickShare')publish();
  else{delete d.key;delete d.secret;delete d.expires;log('Revoked standalone link')}
  return {doc:d.id}
 }
 check(['quickDraft','quickFile'].includes(op)&&typeof b.code==='string'&&Object.hasOwn(FORMS,b.code));
 const record={code:b.code,by:u.id,author:u.name,at,values:cleanValues(b)};
 const ix=s.looseDrafts.findIndex(x=>x.by===u.id&&x.code===b.code);
 if(ix>=0)s.looseDrafts.splice(ix,1);
 if(op==='quickDraft'){s.looseDrafts.unshift(record);return {}}
 check(!b.publish||p.rights.includes('share')&&!privateForm(b.code));
 if(b.code==='DOJ-44'){
  check([1,2,3,4,5,6,7,8,10].every(i=>record.values[i]),'Complete the incident, timing, accused, officer, counts, reasons, evidence, custody and signature fields. Use “None” where applicable.');
  check(b.attest===true,'Confirm your authority to reject these charges.')
 }
 d={...record,id:'DOC-'+env.id().toUpperCase(),status:'Filed',standalone:true};
 s.records.unshift(d);log('Filed without case');if(b.publish)publish();
 return {doc:d.id}
}
function privateForm(code){return ['DOJ-01','DOJ-04','DOJ-36','DOJ-43'].includes(code)}
