// Client document drop: uploads one file per request through /api/intake (see worker/src/intake.js).
(function(){
  const form=document.querySelector('form[data-intake-form]');
  if(!form)return;
  const MAX_FILES=20,MAX_BYTES=20*1024*1024;
  const EXT=/\.(pdf|jpe?g|png|heic|heif|webp|gif|tiff?|docx?|xlsx?|csv|txt|rtf)$/i;
  const input=form.querySelector('input[type=file]');const list=form.querySelector('[data-file-list]');
  const output=form.querySelector('.form-feedback');const button=form.querySelector('[type=submit]');
  const say=(text,state='')=>{output.textContent=text;output.dataset.state=state;};
  const kb=n=>n>=1048576?`${(n/1048576).toFixed(1)} MB`:`${Math.max(1,Math.round(n/1024))} KB`;
  function render(){
    list.replaceChildren(...[...input.files].map(f=>{const li=document.createElement('li');li.textContent=`${f.name} · ${kb(f.size)}`;return li;}));
  }
  input.addEventListener('change',render);
  const asBase64=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]||'');r.onerror=()=>reject(new Error(`Could not read ${file.name}.`));r.readAsDataURL(file);});
  async function post(step,body,headers={}){
    const res=await fetch(`/api/intake?step=${step}`,{method:'POST',headers,body});
    const out=await res.json().catch(()=>({error:'Unexpected response from the server.'}));
    if(!res.ok)throw new Error(out.error||'Upload failed. Please try again.');
    return out;
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(!form.reportValidity())return;
    const files=[...input.files];
    if(files.length>MAX_FILES)return say(`Please send no more than ${MAX_FILES} files at a time.`,'error');
    const badType=files.find(f=>!EXT.test(f.name));if(badType)return say(`${badType.name} is not a supported file type.`,'error');
    const big=files.find(f=>f.size>MAX_BYTES);if(big)return say(`${big.name} is larger than 20 MB. Email it to hello@tidewaterbid.com instead.`,'error');
    const data=Object.fromEntries(new FormData(form).entries());delete data.files;
    data.files=files.map(f=>({name:f.name,size:f.size}));
    button.disabled=true;input.disabled=true;
    const done=[];
    try{
      say('Starting upload…');
      const {ticket,ignored}=await post('start',JSON.stringify(data),{'content-type':'application/json'});
      if(!ignored){
        for(const [i,f] of files.entries()){
          say(`Uploading ${i+1} of ${files.length}: ${f.name}`);
          await post('file',await asBase64(f),{'content-type':'text/plain','x-intake-ticket':ticket,'x-file-name':encodeURIComponent(f.name),'x-file-type':f.type||'application/octet-stream'});
          done.push(f.name);
        }
        await post('finish','{}',{'content-type':'application/json','x-intake-ticket':ticket});
      }
      say(`Received ${files.length} file${files.length===1?'':'s'}. They're with Tidewater now.`,'success');
      form.reset();render();
      if(typeof window.plausible==='function')window.plausible('intake',{props:{files:String(files.length)}});
    }catch(err){
      const sent=done.length?` ${done.length} of ${files.length} files arrived; please resend the rest.`:'';
      say(`${err.message||'Network error.'}${sent}`,'error');
    }finally{
      button.disabled=false;input.disabled=false;
      try{window.turnstile?.reset();}catch{}
    }
  });
})();
