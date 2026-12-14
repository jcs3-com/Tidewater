// Client document drop: /api/intake. The browser never talks to Google. Each upload is relayed to a Google
// Apps Script web app (INTAKE_SCRIPT_URL) running in the Tidewater Workspace, which writes into a Drive folder
// and emails the owner. Flow: start (Turnstile + fields -> signed ticket) -> file (one per request) -> finish.
import {verifyTurnstile,sameOriginRequest} from './index.js';

export const INTAKE_LIMITS = {maxFiles:20, maxFileBytes:20*1024*1024, ticketMs:2*60*60*1000};
export const ALLOWED_EXT = new Set(['pdf','jpg','jpeg','png','heic','heif','webp','gif','tif','tiff','doc','docx','xls','xlsx','csv','txt','rtf']);
// Base64 of maxFileBytes plus padding slack.
const MAX_B64 = Math.ceil(INTAKE_LIMITS.maxFileBytes/3)*4+16;

const clean = (v,max=2000) => typeof v==='string' ? v.trim().replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max) : '';
const isEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length<=254;
const json = (v,status=200) => new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const bad = (error,status=400) => json({error},status);
export const safeName = n => clean(String(n||'').split(/[\\/]/).pop(),150).replace(/[<>:"|?*]/g,'_') || 'file';
export const extOf = n => (String(n).match(/\.([a-z0-9]{1,5})$/i)||[])[1]?.toLowerCase() || '';

const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromB64url = s => atob(s.replace(/-/g,'+').replace(/_/g,'/'));
async function hmac(secret,data){const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return b64url(await crypto.subtle.sign('HMAC',key,enc.encode(data)));}
export async function signTicket(secret,payload){const body=b64url(enc.encode(JSON.stringify(payload)));return `${body}.${await hmac(secret,body)}`;}
export async function readTicket(secret,ticket,now=Date.now()){
  const [body,sig]=String(ticket||'').split('.');
  if(!body||!sig)return null;
  const expected=await hmac(secret,body);
  if(expected.length!==sig.length)return null;
  let diff=0;for(let i=0;i<sig.length;i++)diff|=sig.charCodeAt(i)^expected.charCodeAt(i);
  if(diff)return null;
  try{const p=JSON.parse(fromB64url(body));return p.e>now?p:null;}catch{return null;}
}

async function callScript(env,params,body,contentType){
  const url=new URL(env.INTAKE_SCRIPT_URL);
  for(const [k,v] of Object.entries({...params,token:env.INTAKE_TOKEN}))url.searchParams.set(k,v);
  // Apps Script answers POST with a 302 to googleusercontent.com, and the output is served by a GET there.
  // Follow it by hand: the Workers runtime refuses automatic redirects for streamed request bodies.
  let res=await fetch(url,{method:'POST',body,headers:{'content-type':contentType},redirect:'manual'});
  const next=res.status>=300&&res.status<400&&res.headers.get('location');
  if(next)res=await fetch(new URL(next,url),{method:'GET',redirect:'follow'});
  const out=await res.json().catch(()=>null);
  if(!res.ok||!out||!out.ok)throw new Error(`intake script ${params.action} failed: ${res.status} ${out?.error||''}`);
  return out;
}

async function start(req,env){
  let fields;try{fields=await req.json();}catch{return bad('Invalid request.');}
  if(!fields||typeof fields!=='object')return bad('Invalid request.');
  if(clean(fields.website))return json({ticket:'',ignored:true}); // honeypot: look successful, store nothing
  const name=clean(fields.name,120),organization=clean(fields.organization,160),email=clean(fields.email,254).toLowerCase();
  const project=clean(fields.project,160),note=clean(fields.note,2000);
  const files=Array.isArray(fields.files)?fields.files:[];
  if(!name||!organization)return bad('Please add your name and organization.',422);
  if(!isEmail(email))return bad('Please enter a valid email address.',422);
  if(!files.length)return bad('Please choose at least one file.',422);
  if(files.length>INTAKE_LIMITS.maxFiles)return bad(`Please send no more than ${INTAKE_LIMITS.maxFiles} files at a time.`,422);
  for(const f of files){
    if(!ALLOWED_EXT.has(extOf(f?.name)))return bad(`${safeName(f?.name)} is not a supported file type.`,422);
    if(!(Number(f?.size)>0)||Number(f.size)>INTAKE_LIMITS.maxFileBytes)return bad(`${safeName(f?.name)} is larger than 20 MB.`,422);
  }
  if(!(await verifyTurnstile(fields,env)))return bad('Please complete the verification and try again.',422);
  const sid=crypto.randomUUID().slice(0,8);
  const details={sid,name,organization,email,project,note,files:files.map(f=>({name:safeName(f.name),size:Number(f.size)})),received:new Date().toISOString()};
  const out=await callScript(env,{action:'start'},JSON.stringify(details),'application/json');
  const ticket=await signTicket(env.INTAKE_TOKEN,{s:sid,f:out.folderId,n:files.length,e:Date.now()+INTAKE_LIMITS.ticketMs});
  return json({ticket});
}

async function file(req,env,t){
  const len=Number(req.headers.get('content-length')||0);
  if(len>MAX_B64)return bad('File is larger than 20 MB.',413);
  let name;try{name=safeName(decodeURIComponent(req.headers.get('x-file-name')||''));}catch{return bad('Invalid file name.',422);}
  if(!ALLOWED_EXT.has(extOf(name)))return bad(`${name} is not a supported file type.`,422);
  const type=clean(req.headers.get('x-file-type')||'',100)||'application/octet-stream';
  let body;
  // Stream through with a fixed length when the size is known (cheap on CPU); otherwise buffer and check.
  if(len&&typeof FixedLengthStream==='function'&&req.body){const {readable,writable}=new FixedLengthStream(len);req.body.pipeTo(writable);body=readable;}
  else{body=await req.arrayBuffer();if(body.byteLength>MAX_B64)return bad('File is larger than 20 MB.',413);}
  if(!(body.byteLength??len))return bad('Empty upload.',422);
  await callScript(env,{action:'file',folder:t.f,sid:t.s,max:String(t.n),name,type},body,'text/plain');
  return json({ok:true});
}

async function finish(env,t){
  await callScript(env,{action:'finish',folder:t.f,sid:t.s},'{}','application/json');
  return json({ok:true,message:'Received. Your files are with Tidewater.'});
}

export async function handleIntake(req,env){
  if(req.method!=='POST')return bad('Method not allowed.',405);
  if(!sameOriginRequest(req,env))return bad('Origin not allowed.',403);
  if(!env.INTAKE_SCRIPT_URL||!env.INTAKE_TOKEN)return bad('Online upload is unavailable right now. Please email your files to hello@tidewaterbid.com.',503);
  const step=new URL(req.url).searchParams.get('step');
  try{
    if(step==='start')return await start(req,env);
    const t=await readTicket(env.INTAKE_TOKEN,req.headers.get('x-intake-ticket'));
    if(!t)return bad('This upload session has expired. Please start again.',401);
    if(step==='file')return await file(req,env,t);
    if(step==='finish')return await finish(env,t);
    return bad('Not found.',404);
  }catch(e){console.error(String(e));return bad('Upload failed. Please try again, or email your files to hello@tidewaterbid.com.',502);}
}
