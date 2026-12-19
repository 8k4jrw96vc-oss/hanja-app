const panel=document.querySelector('#privateSetup'), status=document.querySelector('#privateStatus'), input=document.querySelector('#privateFile'), app=document.querySelector('#app');
const openDB=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('hanja-private-r6',1);r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const db=await openDB().catch(e=>{panel.hidden=false;panel.style.display='grid';app.hidden=true;status.textContent='기기 저장소를 열 수 없어요: '+e.message;throw e;});
const read=key=>new Promise((resolve,reject)=>{const r=db.transaction('files').objectStore('files').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const root=new URL('./generated/',import.meta.url);
window.HANJA_PREVIEW_FETCH=async url=>{const u=new URL(url);if(!u.href.startsWith(root.href))throw Error('외부 데이터 요청 차단');const value=await read(u.href.slice(root.href.length));return value===undefined?new Response('',{status:404}):new Response(value,{headers:{'Content-Type':'application/json'}});};
async function start(){await import('./script.js');}
if(await read('__ready__')==='r6'){await start();}else{
 panel.hidden=false;panel.style.display='grid';app.hidden=true;
 input.onchange=async()=>{const f=input.files[0];if(!f)return;input.disabled=true;try{
 if(f.size>130000000)throw Error('파일 크기가 너무 커요.');status.textContent='데이터 확인 중… 화면을 유지해 주세요.';
 const expected=await (await fetch('./data-integrity.json')).json();const pack=JSON.parse(await f.text());if(pack.format!=='hanja-private-r6'||!pack.files||Object.keys(pack.files).length!==Object.keys(expected).length)throw Error('R6 개인용 데이터 파일을 선택해 주세요.');
 for(const [key,hash] of Object.entries(expected)){const value=pack.files[key];if(typeof value!=='string')throw Error('누락된 데이터: '+key);const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==hash)throw Error('데이터가 손상되었어요: '+key);}
 status.textContent='기기에 저장 중…';await new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');const store=tx.objectStore('files');store.clear();for(const key of Object.keys(expected))store.put(pack.files[key],key);store.put('r6','__ready__');tx.oncomplete=resolve;tx.onabort=tx.onerror=()=>reject(tx.error||Error('저장 실패'));});
 if(navigator.storage?.persist)await navigator.storage.persist().catch(()=>false);location.reload();
 }catch(e){status.textContent='등록 실패: '+e.message;input.disabled=false;input.value='';}};
}
