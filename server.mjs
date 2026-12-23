import http from 'node:http';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
process.umask(0o077);
if(fs.existsSync('.env'))process.loadEnvFile('.env');
const src=n=>fs.readFileSync('private/'+n,'utf8');
const {initial,mutate,snapshot,permissions,raw,check,snow}=new Function(src('forms.js')+'\n'+src('core.js')+'\nreturn {initial,mutate,snapshot,permissions,raw,check,snow}')();
const E=process.env,port=Number(E.PORT||3000),origin=new URL(E.BASE_URL||E.RENDER_EXTERNAL_URL||'http://localhost:'+port).origin;
const secure=origin.startsWith('https:'),callback=origin+'/auth/callback',osRole=E.DISCORD_OS_ROLE_ID;
if(!secure&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))throw Error('Use an HTTPS BASE_URL.');
if(!snow(osRole)||osRole===E.DISCORD_GUILD_ID)throw Error('Set DISCORD_OS_ROLE_ID in .env to your Discord DOJ OS role ID. See README.md.');
fs.mkdirSync('data',{recursive:true});
const db=new DatabaseSync('data/justice.sqlite');
db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY,body TEXT NOT NULL);');
const insert=db.prepare('INSERT OR REPLACE INTO state(id,body) VALUES(1,?)');
let s=JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get()?.body||'null')||initial();
let cfg={client:E.DISCORD_CLIENT_ID,secret:E.DISCORD_CLIENT_SECRET,guild:E.DISCORD_GUILD_ID};
const save=()=>insert.run(JSON.stringify(s));
if(!s.bootstrapped){s.mapping=[{id:osRole,label:'DOJ Oversight',rank:0}];s.bootstrapped=true;save()}
if(E.RECOVER_FROM_ENV==='yes'){
 if(!snow(E.DISCORD_GUILD_ID)||!snow(E.DISCORD_CLIENT_ID)||!E.DISCORD_CLIENT_SECRET)throw Error('Recovery requires complete Discord settings.');
 if(s.connection&&s.connection.guild!==E.DISCORD_GUILD_ID)s.members={};
 delete s.connection;s.mapping=[{id:osRole,label:'DOJ Oversight',rank:0}];s.locked=true;s.rev++;save()
}
const sessions=new Map(),pending=new Map(),token=()=>randomBytes(32).toString('hex'),hash=v=>createHash('sha256').update(v).digest('hex');
const env={token,hash,id:()=>randomBytes(8).toString('hex'),configure:b=>{
 const url=new URL(b.link);
 check(url.origin==='https://discord.com'&&['/oauth2/authorize','/api/oauth2/authorize'].includes(url.pathname),'Enter the Discord OAuth2 authorization URL.');
 const client=url.searchParams.get('client_id');check(snow(client)&&snow(b.guild),'Check client and server IDs.');
 check(client===cfg.client||b.secret,'Supply the new client secret.');
 const secret=b.secret||cfg.secret;check(typeof secret==='string'&&/^[a-zA-Z0-9._-]{8,200}$/.test(secret),'Check the OAuth client secret.');
 if(cfg.guild!==b.guild){check(snow(b.osRole)&&b.osRole!==b.guild,'Provide a DOJ OS role ID from the new server.');s.mapping=[{id:b.osRole,label:'DOJ Oversight',rank:0}];s.members={}}
 s.connection={client,guild:b.guild,secret};s.epoch=(s.epoch||0)+1;
}};
cfg=s.connection||cfg;
console.log('Active Discord settings come from '+(s.connection?'saved Admin settings':'environment variables')+'.');
if(cfg.guild===cfg.client||cfg.guild===osRole||cfg.client===osRole)console.warn('Check IDs. The application, guild and OS role IDs must be different.');
const ready=()=>!!(snow(cfg.client)&&snow(cfg.guild)&&cfg.secret);
const discord='https://discord.com/api/v10';
const loginPage=src('login.html'),index=src('index.html').replace('<link rel="stylesheet" href="/portal.css">',()=>'<style>'+src('portal.css')+'</style>');
const page=index.replace(/<script src="\/([a-z]+\.js)"><\/script>/g,(_,name)=>'<script nonce="%%NONCE%%">'+src(name)+'</script>');
const openManual=index.replace(/<script src="\/[a-z]+\.js"><\/script>/g,'').replace('<div id="identity"></div>','<a href="/auth/login" class="discord">Login with Discord</a>').replace('</body>',()=>'<script nonce="%%NONCE%%">'+src('manual.js')+'</script></body>');
// Only report fixed error messages. Never log OAuth codes, URLs or Discord response bodies.
async function request(url,options){
 const stage=url.endsWith('/oauth2/token')?'TOKEN':url.endsWith('/member')?'MEMBER':'PROFILE';
 const fail=(key,description)=>{
  const tag='DOJ-'+stage+'-'+key;
  console.warn('['+tag+'] '+description);
  throw Error('['+tag+'] '+description)
 };
 let res;
 try{res=await fetch(url,{...options,signal:AbortSignal.timeout(8500),redirect:'error'})}
 catch{fail('NETWORK','The portal could not reach Discord. Check the server connection and retry.')}
 const data=await res.json().catch(()=>null);
 if(!res.ok){
  const n=res.status, code=data?.code;
  if(n===429)fail('429','Discord is rate limiting requests. Wait a moment and start a fresh login.');
  if(n>=500)fail('SERVICE','Discord is temporarily unavailable. Retry later.');
  if(stage==='TOKEN'){
   if(data?.error==='invalid_client'||n===401)fail('CLIENT','Check the OAuth2 Client ID and Client Secret from the same Discord application.');
   if(data?.error==='invalid_grant')fail('GRANT','Start a new login from the portal homepage. If this repeats, compare the exact redirect in Discord with the callback printed at startup.');
   if(data?.error==='invalid_scope')fail('SCOPE','Check authorization for identify and guilds.members.read.');
  }
  if(stage==='MEMBER'){
   if(code===10004)fail('GUILD','Check DISCORD_GUILD_ID. It must identify the Discord server containing the DOJ roles.');
   if(code===10007)fail('ACCOUNT','Sign in using an account that belongs to the configured Discord server.');
   if(n===404||code===50001)fail('ACCESS','Check the Discord server ID and confirm the signed-in account belongs to that server.');
   if(n===403)fail('FORBIDDEN','Check server membership and authorize the guilds.members.read permission.');
  }
  if(n===401)fail('SESSION','Discord rejected the session. Begin a fresh sign-in.');
  fail(n,'Discord rejected this request. Give the bracketed error ID to the portal administrator.');
 }
 if(!data||typeof data!=='object')fail('RESPONSE','Discord returned an unreadable response. Try signing in again.');
 return data
}
async function member(access){
 const m=await request(discord+'/users/@me/guilds/'+cfg.guild+'/member',{headers:{Authorization:'Bearer '+access}});
 if(!m.user)m.user=await request(discord+'/users/@me',{headers:{Authorization:'Bearer '+access}});
 check(m.user&&snow(m.user.id)&&Array.isArray(m.roles),'Discord member unavailable.');
 return {name:m.nick||m.user.global_name||m.user.username,id:m.user.id,owner:false,roles:m.roles}
}
function remember(u){
 const p=permissions(s,u);
 if(p.roles.length&&s.members[u.id]!==u.name){s.members[u.id]=u.name;save()}
}
const now=()=>Date.now();
setInterval(()=>{for(const store of [pending,sessions])for(const [k,v]of store)if(v.end<now())store.delete(k)},300000).unref();
http.createServer(async(req,res)=>{
 const send=(code,msg,type='application/json')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8'});res.end(type==='application/json'?JSON.stringify(msg):msg)};
 const go=to=>{res.writeHead(302,{Location:to});res.end()};
 const cookie=(name,v,ttl)=>res.setHeader('Set-Cookie',name+'='+v+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+ttl+(secure?'; Secure':''));
 const cookies=Object.fromEntries((req.headers.cookie||'').split(/; */).map(x=>x.split('=')));
 res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');
 const nonce=token();
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'nonce-"+nonce+"'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 try{
  if(req.method==='GET'&&req.url==='/healthz')return send(200,{ok:true});
  if(req.headers.host!==new URL(origin).host)return send(400,{error:'Use the configured portal address.'});
  const url=new URL(req.url,origin),path=url.pathname,get=req.method==='GET';
  if(get&&path==='/'){
   const active=sessions.get(cookies.sid);
   let message='Use a Discord account with a mapped DOJ role to view the manual and records.';
   if(active&&active.end>now()&&active.epoch===s.epoch){
    try{
     const u=await member(active.access);
     if(active.id===u.id&&active.epoch===s.epoch&&sessions.has(cookies.sid)&&permissions(s,u).roles.length)
      return send(200,page.replaceAll('%%NONCE%%',nonce),'text/html');
     message='No DOJ role is mapped to your account. Ask Oversight to check your role or sign in with another account.'
    }catch{message='Unable to verify membership. Please sign in again.'}
   }
   if(s.locked===false)return send(200,openManual.replaceAll('%%NONCE%%',nonce),'text/html');
   return send(200,loginPage.replace('%%MESSAGE%%',message),'text/html')
  }
  if(get&&/^\/record\/[a-f0-9]{64}$/.test(path)){
   const h=hash(path.slice(8)),d=(s.records||[]).find(d=>d.secret===h&&d.expires>now());
   if(!d)return send(404,'This record link has expired or was revoked.','text/plain');
   const safe=t=>t.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
   return send(200,'<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+d.code+' | San Andreas DOJ</title><style>body{margin:0;background:#ebf0f2;color:#132f47;font:16px/1.6 Arial}main{max-width:740px;margin:4vh auto;background:white;box-shadow:0 5px 35px #112b4122}header{padding:26px 6%;background:#102b43;color:white;border-bottom:5px solid #d5a85c}b{letter-spacing:2px;font-size:12px;color:#ffdc96}pre{padding:2% 6% 6%;font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}a{color:#134e75}footer{padding:2% 6%;background:#f5f9fa;font-size:13px}@media print{footer{display:none}main{box-shadow:none}}</style><main><header><b>STATE OF SAN ANDREAS</b><br>Department of Justice · Filed record</header><pre>'+safe(raw(null,d))+'</pre><footer>Link expires '+new Date(d.expires).toUTCString()+' · <a href="/raw/'+path.slice(8)+'.txt">Raw text</a></footer></main></html>','text/html')
  }
  if(get&&/^\/raw\/[a-f0-9]{64}\.txt$/.test(path)){
   const h=hash(path.slice(5,-4));
   const one=(s.records||[]).find(x=>x.secret===h&&x.expires>now());if(one)return send(200,raw(null,one),"text/plain");
   for(const c of s.cases){const d=c.docs.find(x=>x.secret===h&&x.expires>now());if(d)return send(200,raw(c,d),'text/plain')}
   return send(404,'This link is unavailable.','text/plain')
  }
  if(get&&path==='/auth/login'){
   check(ready(),'Configure Discord in the server .env first.');
   const state=token(),v=token();
   pending.set(v,{state,end:now()+600000,epoch:s.epoch});cookie('flow',v,600);
   return go('https://discord.com/oauth2/authorize?'+new URLSearchParams({client_id:cfg.client,redirect_uri:callback,response_type:'code',scope:'identify guilds.members.read',state}))
  }
  if(get&&path==='/auth/callback'){
   const x=pending.get(cookies.flow);pending.delete(cookies.flow);
   check(x&&x.epoch===s.epoch&&x.end>now()&&x.state===url.searchParams.get('state')&&url.searchParams.get('code'),'Login cancelled or expired. Return to the manual and retry.');
   const auth=await request('https://discord.com/api/oauth2/token',{method:'POST',body:new URLSearchParams({grant_type:'authorization_code',code:url.searchParams.get('code'),redirect_uri:callback,client_id:cfg.client,client_secret:cfg.secret})});
   check(auth.access_token&&Number(auth.expires_in)>0,'[DOJ-TOKEN-RESPONSE] Discord did not return a usable session.');
   const u=await member(auth.access_token);check(x.epoch===s.epoch);remember(u);
   const sid=token();sessions.delete(cookies.sid);
   sessions.set(sid,{id:u.id,access:auth.access_token,epoch:s.epoch,end:now()+Math.min(8*3600,auth.expires_in)*1000});cookie('sid',sid,28800);return go(permissions(s,u).roles.length===1&&permissions(s,u).roles[0]===1?'/#admin':'/#cases')
  }
  if(!get){
   check(req.method==='POST'&&req.headers.origin===origin&&req.headers['content-type']==='application/json'&&req.headers['x-justice']==='portal');
   if(path==='/logout'){sessions.delete(cookies.sid);cookie('sid','',0);return send(200,{})}
  }
  if(path!=='/api')return send(404,{error:'Not found'});
  const session=sessions.get(cookies.sid);
  if(!session||session.end<now()||session.epoch!==s.epoch)return send(401,{loggedOut:true,ready:ready()});
  let body;
  if(!get){
   let rawBody='';req.setEncoding('utf8');for await(const chunk of req){rawBody+=chunk;check(rawBody.length<150000,'Request too large.')}
   body=JSON.parse(rawBody)
  }
  let u;
  try{u=await member(session.access)}catch{sessions.delete(cookies.sid);return send(403,{denied:true})}
  if(!permissions(s,u).roles.length)return send(403,{denied:true});
  check(u.id===session.id&&session.epoch===s.epoch&&sessions.has(cookies.sid));remember(u);
  const view=()=>{let v=snapshot(s,u);if(v.mapping)v.cfg={link:'https://discord.com/oauth2/authorize?client_id='+cfg.client,guild:cfg.guild,callback};return v};
  if(get)return send(200,view());
  const prev=s;
  try{
   s=structuredClone(s);const result=mutate(s,u,body,env);
   if(body.op==='mapping')check(!s.mapping.some(m=>m.id===cfg.guild),'Do not map the everyone role.');
   if(body.op==='mapping')check(permissions(s,u).roles.includes(0),'Keep a DOJ OS role that you hold to avoid locking yourself out.');
   save();
   if(body.op==='settings'){cfg=s.connection;sessions.clear();pending.clear();return send(200,{reload:true})}
   return send(200,{state:view(),result})
  }catch(e){s=prev;throw e}
 }catch(e){
  const msg=e.constructor===Error?e.message:'Request failed. Check the connection, fields and sign-in.';
  if(req.url.startsWith('/auth/'))return send(400,msg+' Return to the portal to try again.','text/plain');
  send(403,{error:msg})
 }
}).listen(port,E.HOST||'127.0.0.1',()=>console.log('Justice portal: '+origin+'   Discord callback: '+callback));
