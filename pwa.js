(() => {
 if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
 const status = document.createElement('p');
 status.setAttribute('role','status');
 status.textContent='오프라인 학습 준비 중… 처음에는 인터넷 연결을 유지해 주세요.';
 document.querySelector('.menu-data')?.append(status);
 navigator.serviceWorker.register('./sw.js').then(async reg => {
   const ready = () => {status.textContent='오프라인 학습 준비 완료 · 외부 사전은 인터넷이 필요해요.';};
   const watch = worker => worker?.addEventListener('statechange', () => {
     if(worker.state==='activated') ready();
     if(worker.state==='redundant' && !reg.active) status.textContent='오프라인 준비 실패 · 인터넷 연결 후 앱을 다시 열어 주세요.';
   });
   watch(reg.installing); reg.addEventListener('updatefound',()=>watch(reg.installing));
   if(reg.active) ready();
   navigator.serviceWorker.ready.then(ready);
 }).catch(()=>{status.textContent='오프라인 준비 실패 · 인터넷 연결 후 앱을 다시 열어 주세요.';});
})();
