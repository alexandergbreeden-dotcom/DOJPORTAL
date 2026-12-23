// The isolated test directory and simulated Discord calls never contact a live server.
import fs from 'node:fs';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const temp=fs.mkdtempSync(os.tmpdir()+'/justice-test-');
for(const n of ['server.mjs','private'])fs.cpSync(n,temp+'/'+n,{recursive:true});
const id=i=>'10000000000000000'+i,role=i=>'20000000000000000'+i;
fs.writeFileSync(temp+'/mock.mjs',`
globalThis.fetch=async(url,o)=>{
 const code=o.body?.get('code')||o.headers.Authorization.split(' ')[1];
 if(url.endsWith('/oauth2/token')&&code==='bad')return Response.json({error:'invalid_client',secret:'do-not-display'},{status:401});
 if(url.endsWith('/oauth2/token')&&code==='stale')return Response.json({error:'invalid_grant'},{status:400});
 if(url.endsWith('/member')&&code==='outside')return Response.json({code:10007},{status:404});
 if(url.endsWith('/member')&&code==='wrongserver')return Response.json({code:10004},{status:404});
 if(url.endsWith('/oauth2/token'))return Response.json({access_token:code,expires_in:3600});
 if(!url.endsWith('/users/@me/guilds/111111111111111111/member'))throw Error('Unexpected call');
 return Response.json({user:{id:'10000000000000000'+code,username:'Tester '+code},roles:['20000000000000000'+code]})
}
`);
const port=String(20000+Math.floor(Math.random()*20000)),base='http://127.0.0.1:'+port;
let proc;
async function start(){
 proc=spawn(process.execPath,['--import','./mock.mjs','server.mjs'],{cwd:temp,env:{...process.env,HOST:'127.0.0.1',PORT:port,BASE_URL:base,DISCORD_OS_ROLE_ID:role(0),DISCORD_CLIENT_SECRET:'simulated',DISCORD_CLIENT_ID:id(1),DISCORD_GUILD_ID:'111111111111111111'}});
 proc.stderr.pipe(process.stderr);
 await new Promise((ok,no)=>{proc.stdout.on('data',line=>{if(String(line).includes('Justice portal:'))ok()});proc.once('exit',no)})
}
async function stop(){if(proc?.exitCode===null&&!proc.killed)await new Promise(ok=>{proc.once('exit',ok);proc.kill()})}
const cookies={};
async function login(i,expected){
 const r=await fetch(base+'/auth/login',{redirect:'manual'}),flow=r.headers.get('set-cookie').split(';')[0];
 const state=new URL(r.headers.get('location')).searchParams.get('state');
 const next=await fetch(base+'/auth/callback?code='+i+'&state='+state,{redirect:'manual',headers:{cookie:flow}});
 if(expected){const body=await next.text();assert.equal(next.status,400);assert(body.includes(expected));assert(!body.includes('do-not-display'));return}
 assert.equal(next.status,302);cookies[i]=next.headers.get('set-cookie').split(';')[0]
}
async function api(i,data,status=200){
 const r=await fetch(base+'/api',{method:data?'POST':'GET',headers:{'X-Justice':'portal','Content-Type':'application/json',Origin:base,cookie:cookies[i]||''},body:data?JSON.stringify(data):undefined});
 const v=await r.json();assert.equal(r.status,status,JSON.stringify(v).slice(0,150));return v
}
try{
 await start();await api(7,null,401);
 assert.equal((await fetch(base+'/auth/callback?state=unverified&code=1')).status,400);
 await login('bad','DOJ-TOKEN-CLIENT');await login('stale','DOJ-TOKEN-GRANT');
 await login('outside','DOJ-MEMBER-ACCOUNT');await login('wrongserver','DOJ-MEMBER-GUILD');
 for(let i=0;i<6;i++)await login(i);
 const list=[0,1,2,3,4].map(rank=>({label:'Team '+rank,id:role(rank),rank}));
 await api(0,{op:'mapping',rev:0,list});
 let chief=await api(1);assert(chief.matrix&&!chief.mapping);
 await api(1,{op:'matrix',rev:1,list:chief.matrix});
 await api(1,{op:'mapping',rev:2,list},403);
 const html=async i=>await(await fetch(base+'/',{headers:{cookie:cookies[i]||''}})).text();
 for(const i of [5,6])assert(!(await html(i)).includes('Prosecutorial Discretion'));
 assert((await html(3)).includes('Prosecutorial Discretion'));
 assert.equal((await fetch(base+'/index.html')).status,404);
 await api(1,{op:'gate',locked:false,rev:2},403);
 await api(0,{op:'gate',locked:false,rev:2});
 assert((await html(6)).includes('Prosecutorial Discretion'));await api(6,null,401);
 await api(0,{op:'gate',locked:true,rev:3});
 assert(!(await html(6)).includes('Prosecutorial Discretion'));
 const b={op:'quickFile',publish:true,attest:true,code:'DOJ-44',values:Array(12).fill('Incident 101 <example>')};
 await api(4,b,403);
 const rr=await api(3,b);
 assert.equal(rr.state.cases.length,0);assert.equal(rr.state.loose.length,1);
 assert.equal((await api(2)).loose.length,0);
 const key=rr.state.loose[0].key;
 const viewUrl=base+'/record/'+key,rawUrl=base+'/raw/'+key+'.txt';
 const shared=await (await fetch(viewUrl)).text();assert(shared.includes('DOJ-44')&&shared.includes('&lt;example&gt;')&&!shared.includes('Prosecutorial Discretion'));
 assert((await(await fetch(rawUrl)).text()).includes('DOJ-44'));
 await api(3,{op:'quickRevoke',doc:rr.result.doc});
 for(const url of [rawUrl,viewUrl])assert.equal((await fetch(url)).status,404);
 const fresh=await api(2,{op:'new',title:'Test v. Sample',party:'Sample',summary:'Testing',type:'Civil'});
 const cid=fresh.result.id;assert.equal((await api(3)).cases.length,0);await api(5,null,403);
 let version=1;
 async function act(i,op,obj={},ok=200){
 const r=await api(i,{id:cid,version,op,...obj},ok);
 if(r.state)version=r.state.cases[0].version;return r.result
 }
 await act(3,'status',{status:'Intake'},403);
 await act(2,'assign',{people:[id(3),id(4)]});
 await act(4,'status',{status:'On hold'});await act(4,'close',{reason:'x'},403);
 await act(4,'file',{code:'DOJ-05',values:['x']},403);
 await act(3,'event',{kind:'Evidence',body:'Receipt 1001'});
 await act(2,'event',{kind:'Hearing',body:'Courtroom',time:new Date()});
 await act(3,'draft',{code:'DOJ-05',values:['Private data']});
 assert.equal((await api(2)).cases[0].drafts.length,0);
 let doc,privateDoc;
 for(let n=1;n<=49;n++){
 const r=await act(3,'file',{code:'DOJ-'+String(n).padStart(2,'0'),values:Array(50).fill('Example')});
 if(n===1)privateDoc=r.doc;if(n===5)doc=r.doc
 }
 await act(3,'share',{doc:privateDoc},403);
 await act(2,'review',{doc,decision:'Approved',note:'Accepted'});
 let {token}=await act(3,'share',{doc});
 const raw=base+'/raw/'+token+'.txt',txt=await(await fetch(raw)).text();
 assert(txt.includes('DOJ-05')&&!txt.includes('DOJ-01')&&!txt.includes('Private data'));
 await act(3,'revoke',{doc});assert.equal((await fetch(raw)).status,404);
 await act(3,'close',{reason:'  '},403);
 await act(3,'close',{reason:'Completed'});await act(4,'status',{status:'Intake'},403);
 await act(2,'reopen');await api(0,{op:'mapping',rev:4,list:list.slice(0,3)});
 await api(3,null,403);
 await stop();await start();await login(2);assert.equal((await api(2)).cases[0].docs.length,49);
 console.log('PASS • Manual gating on/off, DOJ-44 standalone view & raw export, OAuth flow with mock Discord, server roles, case isolation, 49 filings, revocation, deadlines, closure and persistence.');
}finally{await stop();fs.rmSync(temp,{recursive:true,force:true})}
