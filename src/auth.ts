import {createRemoteJWKSet,jwtVerify} from 'jose';
export type Env={DB:D1Database,ASSETS:Fetcher,APP_ORIGIN?:string,GOOGLE_CLIENT_ID?:string,GOOGLE_CLIENT_SECRET?:string,ALLOWED_EMAILS?:string,DEMO_AUTH?:string};
export type Person={user_id:string,email:string};
export class Err extends Error{constructor(public status:number,message:string){super(message)}}
export const now=()=>Math.floor(Date.now()/1000);
const jwks=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const enc=new TextEncoder();
const b64=(a:Uint8Array)=>btoa(String.fromCharCode(...a)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
export const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(s:string){return b64(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))))}
export function localDemo(req:Request,e:Env){
  const u=new URL(req.url);
  return e.DEMO_AUTH==='1' && e.APP_ORIGIN===u.origin && u.protocol==='http:' &&
    ['127.0.0.1','localhost','[::1]'].includes(u.hostname) && !e.GOOGLE_CLIENT_ID && !e.GOOGLE_CLIENT_SECRET;
}
export function strictOrigin(req:Request,e:Env){
  if(!e.APP_ORIGIN || req.headers.get('Origin')!==e.APP_ORIGIN || new URL(req.url).origin!==e.APP_ORIGIN) throw new Err(403,'Origin mismatch');
}
function getCookie(req:Request,name:string){return (req.headers.get('Cookie')||'').split(/;\s*/).find(v=>v.startsWith(name+'='))?.slice(name.length+1)}
function cookie(req:Request,name:string,value:string,age:number){
  const secure=new URL(req.url).protocol==='https:'?'; Secure':'';
  return name+'='+value+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+age+secure;
}
function redirect(to:string,cookies:string[]=[]){
  const headers=new Headers({Location:to,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  for(const c of cookies)headers.append('Set-Cookie',c);
  return new Response(null,{status:303,headers});
}
export async function session(req:Request,e:Env):Promise<Person|null>{
  const s=getCookie(req,'ai_session'); if(!s||s.length!==43)return null;
  return e.DB.prepare('SELECT user_id,email FROM sessions WHERE hash=? AND expires>?').bind(await digest(s),now()).first<Person>();
}
async function login(req:Request,e:Env,p:Person,clear=false){
  const s=random();await e.DB.prepare('INSERT INTO sessions VALUES (?,?,?,?)').bind(await digest(s),p.user_id,p.email,now()+43200).run();
  return redirect('/',[cookie(req,'ai_session',s,43200),...(clear?[cookie(req,'ai_oidc','',0)]:[])]);
}
function config(req:Request,e:Env){
  const u=new URL(req.url);
  if(u.protocol!=='https:'||u.origin!==e.APP_ORIGIN||e.DEMO_AUTH==='1'||!e.GOOGLE_CLIENT_ID||!e.GOOGLE_CLIENT_SECRET||!e.ALLOWED_EMAILS?.trim())throw new Err(503,'Google login not configured');
  return {callback:u.origin+'/auth/callback',clientId:e.GOOGLE_CLIENT_ID,secret:e.GOOGLE_CLIENT_SECRET};
}
export async function auth(req:Request,e:Env,path:string):Promise<Response>{
  if(path==='/auth/demo'&&req.method==='POST'){
    if(!localDemo(req,e))throw new Err(404,'Not found');
    strictOrigin(req,e);
    let variant='owner';try{const f=await req.formData();if(f.get('variant')==='other')variant='other'}catch{}
    return login(req,e,{user_id:'dev:'+variant,email:variant+'@demo.invalid'});
  }
  if(path==='/auth/logout'&&req.method==='POST'){
    strictOrigin(req,e);const token=getCookie(req,'ai_session');
    if(token?.length===43)await e.DB.prepare('DELETE FROM sessions WHERE hash=?').bind(await digest(token)).run();
    return redirect('/',[cookie(req,'ai_session','',0)]);
  }
  if(path==='/auth/google'&&req.method==='GET'){
    const c=config(req,e);
    const nonce=random(),state=random(),verifier=random(),challenge=await digest(verifier);
    await e.DB.batch([e.DB.prepare('DELETE FROM login_requests WHERE expires<=?').bind(now()),e.DB.prepare('INSERT INTO login_requests VALUES (?,?,?,?)').bind(await digest(state),nonce,verifier,now()+300)]);
    const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
    u.search=new URLSearchParams({client_id:c.clientId,redirect_uri:c.callback,response_type:'code',scope:'openid email',state,nonce,code_challenge:challenge,code_challenge_method:'S256'}).toString();
    return redirect(u.toString(),[cookie(req,'ai_oidc',state,300)]);
  }
  if(path==='/auth/callback'&&req.method==='GET'){
    const c=config(req,e), u=new URL(req.url);
    const state=u.searchParams.get('state'),code=u.searchParams.get('code');
    if(!state||state.length!==43||state!==getCookie(req,'ai_oidc')||!code)throw new Err(403,'Login expired');
    const saved=await e.DB.prepare('DELETE FROM login_requests WHERE state_hash=? AND expires>? RETURNING nonce, verifier').bind(await digest(state),now()).first<{nonce:string,verifier:string}>();
    if(!saved)throw new Err(403,'Login expired');
    const res=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({code,code_verifier:saved.verifier,client_id:c.clientId,client_secret:c.secret,redirect_uri:c.callback,grant_type:'authorization_code'})});
    if(!res.ok)throw new Err(403,'Login rejected');
    const {id_token}=await res.json<{id_token:string}>();if(!id_token)throw new Err(403,'Login rejected');
    let payload;try{({payload}=await jwtVerify(id_token,jwks,{issuer:['https://accounts.google.com','accounts.google.com'],audience:c.clientId,algorithms:['RS256'],requiredClaims:['exp','iat','sub']}))}catch{throw new Err(403,'Login rejected')}
    const email=typeof payload.email==='string'?payload.email.toLowerCase():'';
    const allowed=e.ALLOWED_EMAILS!.split(',').map(v=>v.trim().toLowerCase());
    if(payload.nonce!==saved.nonce||payload.email_verified!==true||!email||!allowed.includes(email)||!payload.sub||(payload.azp!==undefined&&payload.azp!==c.clientId))throw new Err(403,'Account not allowed');
    return login(req,e,{user_id:'google:'+payload.sub,email},true);
  }
  throw new Err(404,'Not found');
}
