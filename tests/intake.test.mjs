import test from 'node:test';
import assert from 'node:assert/strict';
import {handleIntake,signTicket,readTicket,safeName} from '../worker/src/intake.js';

const env={ALLOWED_ORIGIN:'https://example.test',INTAKE_SCRIPT_URL:'https://script.example.test/exec',INTAKE_TOKEN:'test-token'};
const oldFetch=globalThis.fetch;let calls=[];
function mock(reply=()=>({ok:true,folderId:'fld123'})){calls=[];globalThis.fetch=async(input,init={})=>{const url=new URL(String(input));calls.push({url,init});return new Response(JSON.stringify(reply(url)),{status:200});};}
const restore=()=>{globalThis.fetch=oldFetch;};
const req=(step,body,headers={},origin='https://example.test')=>new Request(`https://example.test/api/intake?step=${step}`,{method:'POST',headers:{origin,...headers},body});
const start={name:'Pat Client',organization:'Farm Co',email:'pat@example.org',files:[{name:'receipt.pdf',size:1200}]};
const startReq=(data=start)=>req('start',JSON.stringify(data),{'content-type':'application/json'});

test('intake rejects other origins and is unavailable until configured',async()=>{
 mock();
 assert.equal((await handleIntake(startReq(),{...env})).status,200);
 assert.equal((await handleIntake(req('start','{}',{},'https://evil.test'),env)).status,403);
 assert.equal((await handleIntake(startReq(),{ALLOWED_ORIGIN:env.ALLOWED_ORIGIN})).status,503);
 restore();
});
test('intake start validates fields and file list before calling Drive',async()=>{
 mock();
 assert.equal((await handleIntake(startReq({...start,email:'nope'}),env)).status,422);
 assert.equal((await handleIntake(startReq({...start,files:[{name:'virus.exe',size:10}]}),env)).status,422);
 assert.equal((await handleIntake(startReq({...start,files:[{name:'big.pdf',size:30*1024*1024}]}),env)).status,422);
 assert.equal((await handleIntake(startReq({...start,files:Array.from({length:21},(_,i)=>({name:`f${i}.pdf`,size:1}))}),env)).status,422);
 const pot=await handleIntake(startReq({...start,website:'bot'}),env);assert.equal(pot.status,200);assert.equal((await pot.json()).ignored,true);
 assert.equal(calls.length,0);
 restore();
});
test('intake start creates a Drive folder and returns a signed ticket bound to it',async()=>{
 mock();
 const res=await handleIntake(startReq(),env);assert.equal(res.status,200);
 const {ticket}=await res.json();
 assert.equal(calls[0].url.searchParams.get('action'),'start');assert.equal(calls[0].url.searchParams.get('token'),'test-token');
 const t=await readTicket('test-token',ticket);assert.equal(t.f,'fld123');assert.equal(t.n,1);
 assert.equal(await readTicket('other-secret',ticket),null);
 restore();
});
test('intake file and finish require a valid ticket and relay to the ticket folder',async()=>{
 mock();
 const ticket=await signTicket('test-token',{s:'abc',f:'fld123',n:2,e:Date.now()+60000});
 const fileHeaders={'x-intake-ticket':ticket,'x-file-name':encodeURIComponent('2026-12-14 invoice.pdf'),'x-file-type':'application/pdf','content-type':'text/plain'};
 assert.equal((await handleIntake(req('file','QUJD',fileHeaders),env)).status,200);
 const call=calls.at(-1).url;assert.equal(call.searchParams.get('action'),'file');assert.equal(call.searchParams.get('folder'),'fld123');assert.equal(call.searchParams.get('name'),'2026-12-14 invoice.pdf');
 assert.equal((await handleIntake(req('file','QUJD',{...fileHeaders,'x-intake-ticket':ticket.slice(0,-2)+'xx'}),env)).status,401);
 const expired=await signTicket('test-token',{s:'abc',f:'fld123',n:2,e:Date.now()-1});
 assert.equal((await handleIntake(req('file','QUJD',{...fileHeaders,'x-intake-ticket':expired}),env)).status,401);
 assert.equal((await handleIntake(req('file','QUJD',{...fileHeaders,'x-file-name':'run.exe'}),env)).status,422);
 assert.equal((await handleIntake(req('finish','{}',{'x-intake-ticket':ticket}),env)).status,200);
 assert.equal(calls.at(-1).url.searchParams.get('action'),'finish');
 restore();
});
test('intake reports a Drive failure without leaking details',async()=>{
 mock(()=>({ok:false,error:'boom'}));
 const res=await handleIntake(startReq(),env);assert.equal(res.status,502);assert.doesNotMatch((await res.json()).error,/boom/);
 restore();
});
test('file names are stripped of paths and unsafe characters',()=>{
 assert.equal(safeName('C:\\Users\\a\\rec<1>.pdf'),'rec_1_.pdf');assert.equal(safeName('../../x.pdf'),'x.pdf');
});
