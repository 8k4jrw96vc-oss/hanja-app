import { createHanjaData } from './hanja-data-loader.mjs';
'use strict';
const db=createHanjaData(window.HANJA_PREVIEW_FETCH?{fetcher:window.HANJA_PREVIEW_FETCH}:{});
const $=id=>document.getElementById(id), app=$('app'), card=$('card'), stage=$('stage');
const KEY='hanja-card-demo-v1';
const norm=v=>String(v??'').normalize('NFKC').trim();
let cards=[], dataName='통합 데이터 v1.6', manifest=null, loading=false, loadError='', modeRequest=0;
let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
let ratings=Object.fromEntries(Object.entries(saved.ratings||{}).filter(([k,v])=>['known','unknown'].includes(v)).map(([k,v])=>[norm(k),v])), back=!!saved.back, theme=saved.theme==='light'?'light':'dark';
if(!ratings['煕']&&ratings['熙']) ratings['煕']=ratings['熙'];
let favorites=new Map((Array.isArray(saved.favorites)?saved.favorites:[]).filter(x=>x&&typeof x.id==='string').map(x=>[x.id,x]));
let homeChoice=saved.homeChoice||{char:'孟',hun:'맏',eum:'맹'}, homeActive=true, symbolMode=saved.symbolMode||'manual';
const gradeLists={kue:['8급','7급Ⅱ','7급','6급Ⅱ','6급','5급Ⅱ','5급','4급Ⅱ','4급','3급Ⅱ','3급','2급','1급'],kgh:['8급','7급','6급','준5급','5급','준4급','4급','준3급','3급','준2급','2급','준1급','1급']};
const kghMap=new Map(await (await window.HANJA_PREVIEW_FETCH(new URL("./generated/data/private-kgh-map.json",import.meta.url))).json());
let institution=saved.institution==='kgh'?'kgh':'kue';
const ranges=saved.ranges||{};
const orgName=()=>institution==='kgh'?'대한검정회':'한국어문회';
function rangeKey(){const max=gradeLists[institution].length-1;const r=ranges[institution]||[0,institution==='kgh'?8:10];const a=Math.max(0,Math.min(max,Number(r[0])||0)),b=Math.max(a,Math.min(max,Number(r[1])||0));return `${institution}:${a}:${b}`;}
let grade=rangeKey();
function gradeLabel(key){const [org,a,b]=key.split(':');return gradeLists[org][a]+' ~ '+gradeLists[org][b];}
function cardGrade(c,org=institution){return org==='kgh'?(kghMap.get(norm(c.char))||'미분류'):c.grade;}
function filterRange(all,key){const [org,a,b]=key.split(':');return all.filter(c=>{const n=gradeLists[org].indexOf(cardGrade(c,org));return n>=Number(a)&&n<=Number(b);});}
const gradeCards=()=>cards;
const hydrateCard=c=>({...c,key:norm(c.legacyStudyKey||c.char),extra:c.additionalReadings.map(x=>[x.hun,x.eum]),writeGrade:c.gradeInfo['1~3급 최초 쓰기 확인']});
const searchFields=c=>[c.char,c.key,c.hun,c.eum,c.hun+c.eum,c.hun+' '+c.eum,...c.extra.flat(),...c.extra.flatMap(p=>[p.join(' '),p.join('')])].map(norm);
const compactSearch=v=>norm(v).replace(/\s+/g,'');
let allSearchCards=null, searchLoad=null, allSearchVocabulary=null, vocabularyLoad=null, vocabularyError=false, searchResults=[], searchDeck=null, normalSession=null;
const activeRange=()=>searchDeck?searchDeck.cards:gradeCards();
const detailGrade=c=>String(c.mode)[0];
const dismissed=new Set(Array.isArray(saved.reviewDismissed)?saved.reviewDismissed:[]), seenReviews=new Set();
async function loadGrade(next){
 searchDeck=null;normalSession=null;const token=++modeRequest;loading=true;loadError='';grade=next;cards=[];queue=[];index=0;history=[];render();
 try{const raw=filterRange((await ensureSearchCards()).map(x=>x.card),next);if(token!==modeRequest)return;cards=raw;loading=false;setQueue();}
 catch(err){if(token!==modeRequest)return;loading=false;loadError='데이터 읽기 실패 · 다시 학습을 눌러 재시도';$('importStatus').textContent=String(err.message);render();}
}
const SENSITIVITY={high:{move:6,show:9,open:32,close:6,extra:12},normal:{move:9,show:14,open:55,close:10,extra:0},low:{move:14,show:24,open:85,close:16,extra:-10}};
let sensitivity=Object.hasOwn(SENSITIVITY,saved.sensitivity)?saved.sensitivity:'normal';
let zoneSize=['small','normal','large'].includes(saved.zoneSize)?saved.zoneSize:'normal';
let preferredWriteMode=saved.writeMode==='free'?'free':'trace', writeMode=preferredWriteMode;
app.dataset.zoneSize=zoneSize;
let maskMode=[0,1,2].includes(saved.maskMode)?saved.maskMode:1;
const gesture=()=>SENSITIVITY[sensitivity];
let queue=[], index=0, history=[], detail=false, drag=null, busy=false, traceDrag=null, traceIndex=0, traceProgress=0;
const current=()=>queue[index];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const RECOVERY=KEY+'-recovery', BACKUP_META=KEY+'-backup-meta';
let ratingTimes=Object.assign(Object.create(null),saved.ratingTimes||{}), lastRatings={...ratings};
function snapshot(){return {ratings,back,theme,sensitivity,maskMode,grade,institution,ranges,zoneSize,writeMode:preferredWriteMode,reviewDismissed:[...dismissed],favorites:[...favorites.values()],homeChoice,symbolMode,ratingTimes};}
function save(){try{for(const k of new Set([...Object.keys(lastRatings),...Object.keys(ratings)])){if(lastRatings[k]!==ratings[k])ratingTimes[k]=Date.now();}lastRatings={...ratings};localStorage.setItem(KEY,JSON.stringify(snapshot()));}catch{const status=$('backupStatus');if(status)status.textContent='저장 실패: 저장 공간을 확인해 주세요.';}}
function protectRecords(){localStorage.setItem(RECOVERY,JSON.stringify({format:'hanja-study',version:1,createdAt:new Date().toISOString(),data:snapshot()}));}
function setTheme(){document.documentElement.dataset.theme=theme;$('theme').textContent=theme==='dark'?'☀':'☾';save()}
function zones(show,target,up=false){for(const side of ['unknown','known']){const z=$(side+'Zone');z.classList.toggle('visible',show&&!up);z.classList.toggle('active',show&&!up&&target===side)}const z=$('detailZone');z.classList.toggle('visible',show&&up);z.classList.toggle('active',show&&up&&target==='detail');app.classList.toggle('upward',show&&up);} 
function resetCardFeedback(){card.style.removeProperty('--drag-tint');card.style.removeProperty('--drag-tint-alpha');}
function zoneMetrics(kind){
 const r=app.getBoundingClientRect(), z=$(kind+'Zone'), radius=z.offsetWidth/2;
 return {x:kind==='detail'?r.left+r.width/2:kind==='unknown'?r.left:r.right,
 y:kind==='detail'?r.top+z.offsetTop+radius:r.bottom,radius,reach:Math.max(1,radius+gesture().extra)};
}
function proximityFor(kind,p){const m=zoneMetrics(kind),d=circleDistance(p,m.x,m.y),approach=Math.max(105,m.radius*.85);return clamp((m.radius+approach-d)/(approach+m.radius),0,1);}
function feedbackScale(proximity){return 1-proximity*.14;}
function applyCardFeedback(kind,proximity){const tint={known:'#41c171',unknown:'#e64e4e',detail:'#9bcbab'}[kind]||'transparent';card.style.setProperty('--drag-tint',tint);card.style.setProperty('--drag-tint-alpha',String(.58*(1-Math.pow(1-proximity,2))));}
function hitGap(kind,p){const m=zoneMetrics(kind);return circleDistance(p,m.x,m.y)-m.reach;}
function dragFeedback(d,dx,dy,up){const p=poseFor(d,dx,dy,up);let kind=null,amount=0;if(up){kind='detail';amount=proximityFor(kind,p);}else if(dy>gesture().show){const l=proximityFor('unknown',p),r=proximityFor('known',p);kind=r>l?'known':l>r?'unknown':dx>0?'known':dx<0?'unknown':null;amount=kind?Math.max(l,r):0;}const scale=feedbackScale(amount);return {kind,amount,scale,pose:{...p,w:p.w*scale,h:p.h*scale}};}

// 카드 중심과 회전된 내부 사각형을 기준으로 원과의 교차 여부를 계산한다.
// 손가락 위치는 카드 이동량 계산에만 쓰고 드롭 영역 판정에는 쓰지 않는다.
const HIT_INSET=.10;
function poseFor(d,dx,dy,up){return {x:d.cx+(up?dx*.22:dx),y:d.cy+(up?Math.max(dy,detailOffset()):dy),w:d.w,h:d.h,angle:up?0:clamp(dx/13,-19,19)*Math.PI/180};}
function circleDistance(p,x,y){const c=Math.cos(p.angle),s=Math.sin(p.angle),dx=x-p.x,dy=y-p.y;const lx=dx*c+dy*s,ly=-dx*s+dy*c;return Math.hypot(Math.max(0,Math.abs(lx)-p.w*(.5-HIT_INSET)),Math.max(0,Math.abs(ly)-p.h*(.5-HIT_INSET)));}
function upTarget(d,dx,dy){if(!(dy < -gesture().show&&-dy>Math.abs(dx)*.65))return false;return hitGap('detail',dragFeedback(d,dx,dy,true).pose)<=0;}

// Keep the detail panel visible during the card's return, but never interactive.
let detailFade=null;
function stopDetailFade(){if(detailFade){detailFade.cancel();detailFade=null;}}
function resetDetailPanel(){const panel=$('details');stopDetailFade();panel.classList.remove('preview');panel.style.removeProperty('--detail-preview');panel.style.removeProperty('opacity');panel.inert=false;}
function previewDetails(dy){const panel=$('details');stopDetailFade();panel.inert=true;panel.style.removeProperty('opacity');if(panel.hidden){populateDetails();panel.hidden=false;panel.scrollTop=0;}panel.classList.add('preview');panel.style.setProperty('--detail-preview',String(clamp((-dy-gesture().show)/Math.max(1,-detailOffset()*.72),0,.85)));}
function clearDetailPreview(fade=false){const panel=$('details');if(detail){resetDetailPanel();return;}if(fade&&detailFade)return;const opacity=panel.hidden?0:Number(getComputedStyle(panel).opacity);resetDetailPanel();if(!fade||opacity<=0||panel.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches||!panel.animate){panel.hidden=true;return;}panel.inert=true;panel.classList.add('preview');panel.style.opacity=String(opacity);const animation=panel.animate([{opacity},{opacity:0}],{duration:280,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});detailFade=animation;animation.onfinish=()=>{if(detailFade!==animation)return;detailFade=null;panel.hidden=true;animation.cancel();resetDetailPanel();};}
function detailDragOpacity(dy){$('details').style.opacity=String(1-clamp(dy/Math.max(1,-detailOffset()),0,1));}
function setQueue(){closeDetails(false);const scope=$('scope').value;queue=searchDeck?[...searchDeck.cards]:gradeCards().filter(c=>scope==='all'||(scope==='new'?!ratings[c.key]:ratings[c.key]===scope));index=0;history=[];render();save()}
function syncDataInfo(){$('gradeTitle').textContent=orgName()+' '+gradeLabel(grade);$('dataInfo').textContent=`${dataName} · 전체 검색 3,984자 / 선택 범위 ${gradeCards().length.toLocaleString()}자${searchDeck?' · 검색 카드 '+searchDeck.cards.length+'자':''}`;app.classList.toggle('search-deck-active',!!searchDeck);$('exitSearchDeck').hidden=!searchDeck;$('searchDeckLabel').textContent=searchDeck?`${searchDeck.label||'검색: '+searchDeck.query} · ${searchDeck.cards.length}자`:'';$('shuffleButton').disabled=loading||queue.length-index<2||busy;}
function canSearch(){return !loading&&!busy&&!drag&&!detail&&!writeTransition&&!pinch&&writing.hidden&&!reviewDialog.open&&!moreDialog.open&&!sensitivityDialog.open;}
function ensureSearchCards(){if(allSearchCards)return Promise.resolve(allSearchCards);if(!searchLoad){searchLoad=Promise.all([...['3','2','1'].map(g=>db.getMode(g)),db.getKghExtra()]).then(groups=>{allSearchCards=groups.flat().map(hydrateCard).map(c=>({card:c,fields:searchFields(c).map(compactSearch)}));return allSearchCards;}).finally(()=>{searchLoad=null;});}return searchLoad;}
// Keep the existing learning policy: review/held entries are not promoted to study results.
function ensureSearchVocabulary(){
 if(allSearchVocabulary)return Promise.resolve(allSearchVocabulary);
 if(!vocabularyLoad){vocabularyError=false;vocabularyLoad=db.getSearchVocabulary().then(([dictionary,exams])=>{
  const groups=new Map();
  const add=w=>{const reading=w.reading||w.dictionaryReading||'', key=compactSearch(w.text)+'\0'+compactSearch(reading);let item=groups.get(key);
   if(!item){item={text:w.text,reading,kind:w.kind,terms:new Set(),meanings:new Map()};groups.set(key,item);}
   if(w.kind==='idiomCandidate')item.kind='idiomCandidate';
   for(const term of [w.text,w.reading,w.dictionaryReading])if(term)item.terms.add(compactSearch(term));
   if(w.meaning&&!item.meanings.has(compactSearch(w.meaning)))item.meanings.set(compactSearch(w.meaning),w.meaning);
  };
  Object.values(exams).filter(w=>w.policy==='일반 학습 후보').forEach(add);
  Object.values(dictionary).filter(w=>w.policy==='candidate').forEach(add);
  allSearchVocabulary=[...groups.values()].map(w=>({...w,textKey:compactSearch(w.text),terms:[...w.terms],meanings:[...w.meanings.values()],meaningKeys:[...w.meanings.keys()]}));
  return allSearchVocabulary;
 }).catch(err=>{vocabularyError=true;throw err;}).finally(()=>{vocabularyLoad=null;});}
 return vocabularyLoad;
}
function matchScore(fields,q){let score=Infinity;for(const f of fields){if(f===q)return 0;if(f.startsWith(q))score=Math.min(score,1);else if(f.includes(q))score=Math.min(score,2);}return score;}
function makeCharacterResult(c){const row=el('button',undefined,'search-result');row.type='button';row.dataset.key=c.key;const text=el('span',undefined,'search-result-text');text.append(el('strong',c.hun+' '+c.eum),el('small',`${cardGrade(c)} · ${c.strokes}획`));row.append(el('span',c.char,'search-glyph'),text,el('span','›','search-chevron'));row.setAttribute('aria-label',`${c.char}, ${c.hun} ${c.eum}, ${cardGrade(c)}, ${c.strokes}획. 상세 정보 보기`);row.onclick=()=>activateSearchDeck([c],true);return swipeRow(row,characterFavorite(c));}
function makeVocabularyResult(w){const row=el('article',undefined,'search-vocab-result'),heading=el('div',undefined,'search-vocab-heading');heading.append(el('strong',w.text,'search-vocab-glyph'));if(w.reading)heading.append(el('span',w.reading,'search-vocab-reading'));row.append(heading);for(const meaning of w.meanings)row.append(el('p',meaning,'search-vocab-meaning'));return swipeRow(row,vocabularyFavorite(w));}
function appendSearchSection(root,id,title,entries,makeRow,note=''){
 const section=el('section',undefined,'search-section');section.dataset.section=id;const headingId=root.id+'-section-'+id;section.setAttribute('aria-labelledby',headingId);
 const head=el('div',undefined,'search-section-head'),h=el('h3',title);h.id=headingId;head.append(h,el('span',entries.length.toLocaleString()+(id==='hanja'?'자':'개'),'search-section-count'));section.append(head);
 if(note)section.append(el('p',note,'search-section-note'));
 if(!entries.length){section.append(el('p','검색 결과가 없어요.','search-section-empty'));root.append(section);return;}
 const list=el('div',undefined,'search-section-list');section.append(list);let displayed=0;const more=el('button',undefined,'search-more');more.type='button';
 function showNext(count){const fragment=document.createDocumentFragment();entries.slice(displayed,displayed+count).forEach(w=>fragment.append(makeRow(w)));list.append(fragment);displayed=Math.min(displayed+count,entries.length);more.hidden=displayed===entries.length;more.textContent=`${title} 더 보기 · ${displayed.toLocaleString()} / ${entries.length.toLocaleString()}`;}
 showNext(6);more.onclick=()=>showNext(30);section.append(more);root.append(section);
}
function renderSearch(){
 const input=$('search'),q=compactSearch(input.value),root=$('searchResults');$('clearSearch').hidden=!input.value;$('viewSearchCards').disabled=true;searchResults=[];root.replaceChildren();root.scrollTop=0;
 if(!allSearchCards){$('searchCount').textContent='데이터 불러오는 중…';return;}
 if(!q){$('searchCount').textContent='전체 한자 · 단어 · 사자성어';root.append(el('p','한자, 훈음, 단어, 사자성어 또는 뜻을 입력하세요.','search-empty'));return;}
 const found=[];for(const item of allSearchCards){const score=matchScore(item.fields,q);if(score!==Infinity)found.push({card:item.card,score});}found.sort((a,b)=>a.score-b.score);searchResults=found.map(x=>x.card);$('viewSearchCards').disabled=!searchResults.length;
 // A literal Han character searches the spelling itself. A uniquely matched full
 // Korean reading/meaning can also bring up compounds containing that character.
 const hanQuery=/^\p{Script=Han}+$/u.test(q), exact=found.filter(x=>x.score===0), related=!hanQuery&&exact.length===1?compactSearch(exact[0].card.char):'';
 const words=[],idioms=[];
 if(allSearchVocabulary){for(const w of allSearchVocabulary){let score=hanQuery?matchScore([w.textKey],q):matchScore(w.terms,q);if(!hanQuery){if(related&&w.textKey.includes(related))score=Math.min(score,3);if(w.meaningKeys.some(m=>m.includes(q)))score=Math.min(score,4);}if(score!==Infinity)(w.kind==='idiomCandidate'?idioms:words).push({w,score});}for(const arr of [words,idioms])arr.sort((a,b)=>a.score-b.score||a.w.text.length-b.w.text.length||a.w.reading.localeCompare(b.w.reading,'ko'));}
 $('searchCount').textContent=`한자 ${searchResults.length.toLocaleString()} · 단어 ${allSearchVocabulary?words.length.toLocaleString():'—'} · 사자성어 ${allSearchVocabulary?idioms.length.toLocaleString():'—'}`;
 appendSearchSection(root,'hanja','한자',searchResults,makeCharacterResult);
 if(allSearchVocabulary){appendSearchSection(root,'word','단어',words.map(x=>x.w),makeVocabularyResult);appendSearchSection(root,'idiom','사자성어',idioms.map(x=>x.w),makeVocabularyResult,'기존 데이터의 성어 후보 분류 기준 · 최종 검수 전');}
 else{const message=el('p',vocabularyError?'단어·사자성어를 불러오지 못했어요.':'단어·사자성어 불러오는 중…','search-empty');root.append(message);if(vocabularyError){const retry=el('button','다시 불러오기','search-more');retry.type='button';retry.onclick=loadSearchVocabulary;root.append(retry);}}
 root.append(favoriteHint());
}
function loadSearchVocabulary(){const task=ensureSearchVocabulary();if(searchDialog.open)renderSearch();task.then(()=>{if(searchDialog.open)renderSearch();}).catch(()=>{if(searchDialog.open)renderSearch();});}
function openSearch(){if(!canSearch()||searchDialog.open)return;searchDialog.showModal();renderSearch();$('search').focus();ensureSearchCards().then(()=>{if(searchDialog.open)renderSearch();}).catch(()=>{if(!searchDialog.open)return;$('searchCount').textContent='한자 검색 데이터 불러오기 실패';$('searchResults').replaceChildren();const retry=el('button','다시 불러오기','quiet');retry.type='button';retry.onclick=()=>{searchDialog.close();openSearch();};$('searchResults').append(retry);});loadSearchVocabulary();}
function activateSearchDeck(results,showDetail=false){if(!results.length||busy||loading)return;if(!normalSession)normalSession={queue,index,history,back,ratingsBefore:{...ratings}};searchDeck={cards:[...results],query:norm($('search').value),fromHome:homeActive||!!searchDeck?.fromHome};closeDetails(false);queue=[...results];index=0;history=[];searchDialog.close();leaveHome();render();if(showDetail)openDetails();$('announce').textContent=`검색 카드 ${results.length}자`;
}
function restoreNormalSession(){if(!normalSession||busy||drag||detail||writeTransition||!writing.hidden)return;const state=normalSession;searchDeck=null;normalSession=null;closeDetails(false);queue=state.queue;index=state.index;history=state.history.filter(h=>state.ratingsBefore[h.char]===ratings[h.char]);back=state.back;render();save();$('announce').textContent='기존 학습으로 돌아왔어요.';}

function render(){const c=current();card.hidden=!c;$('empty').hidden=!!c;card.classList.toggle('backside',back);syncFaces();syncWriteButton();card.style.opacity='1';if(!detail)card.style.transform='';resetCardFeedback();zones(false);$('progress').textContent=queue.length?`${Math.min(index+1,queue.length)} / ${queue.length}`:'0 / 0';$('bar').style.width=(queue.length?index/queue.length*100:0)+'%';const range=activeRange();$('counts').textContent=`모름 ${range.filter(c=>ratings[c.key]==='unknown').length} · 앎 ${range.filter(c=>ratings[c.key]==='known').length} · 미분류 ${range.filter(c=>!ratings[c.key]).length}`;syncDataInfo();$('undo').disabled=!history.length||busy;$('emptyTitle').textContent=loading?'데이터 불러오는 중…':loadError|| (queue.length?'분류 완료':'보관함이 비어 있어요');$('restart').disabled=loading;if(c){$('character').textContent=c.char;$('hun').textContent=c.hun;$('hun').style.setProperty('--hun-fit',Math.min(46,Math.floor(205/Math.max(1,[...c.hun].length)))+'px');$('eum').textContent=c.eum;card.setAttribute('aria-label',`${back?c.hun+' '+c.eum:c.char} 카드. 터치하여 뒤집기, 위로 밀어 상세 보기, 아래 모서리로 분류`)}$('instruction').hidden=detail||!c;syncMask();syncReview();}
const lever=$('maskLever'),maskLabels=['뜻 가리기','뜻과 음 모두 표시','음 가리기'];
function syncMask(){
 const c=current();lever.hidden=!c||!back||detail;card.dataset.mask=String(maskMode);
 lever.style.setProperty('--lever-stop',maskMode);lever.setAttribute('aria-valuenow',String(maskMode));lever.setAttribute('aria-valuetext',maskLabels[maskMode]);lever.title=maskLabels[maskMode];
 [...lever.querySelectorAll('span')].forEach((e,i)=>e.classList.toggle('selected',i===maskMode));
 for(const [id,hide] of [['hun',maskMode===0],['eum',maskMode===2]]){$(id).classList.toggle('masked',hide);$(id).setAttribute('aria-hidden',String(hide));}
 if(c&&back)card.setAttribute('aria-label',`${maskMode===0?'뜻 가림':c.hun} ${maskMode===2?'음 가림':c.eum} 카드. 터치하여 뒤집기, 위로 밀어 상세 보기, 아래 모서리로 분류`);
}
function setMask(value){const next=clamp(value,0,2);if(next===maskMode)return;maskMode=next;syncMask();save();}
let leverPointer=null;
function leverMove(e){const r=lever.getBoundingClientRect();setMask(clamp(Math.floor((e.clientY-r.top)/r.height*3),0,2))}
lever.addEventListener('pointerdown',e=>{if(leverPointer!==null||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();leverPointer=e.pointerId;lever.setPointerCapture(e.pointerId);leverMove(e);});
lever.addEventListener('pointermove',e=>{if(leverPointer===e.pointerId)leverMove(e)});
for(const type of ['pointerup','pointercancel','lostpointercapture'])lever.addEventListener(type,e=>{if(leverPointer===e.pointerId){if(type==='pointerup')leverMove(e);leverPointer=null;}});
lever.addEventListener('keydown',e=>{const k=e.key;let n=maskMode;if(k==='ArrowUp'||k==='ArrowLeft')n--;else if(k==='ArrowDown'||k==='ArrowRight')n++;else if(k==='Home')n=0;else if(k==='End')n=2;else return;e.preventDefault();setMask(n)});
function syncFaces(){card.querySelector('.front').hidden=back;card.querySelector('.back').hidden=!back;}
function flip(){if(!current()||busy||detail)return;const f=$('flip');back=!back;save();render();if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&f.animate){f.getAnimations().forEach(a=>a.cancel());f.animate([{transform:'scaleX(.08)',opacity:.65},{transform:'scaleX(1)',opacity:1}],{duration:155,easing:'cubic-bezier(.2,.75,.25,1)'});}}
function el(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function dictLink(url,label='네이버 한자사전에서 더 알아보기 ↗'){const link=el('a',label,'dictionary-link');link.href=url;link.target='_blank';link.rel='noopener noreferrer';return link;}
function alertRow(a){const row=el('div',undefined,'review-row');row.append(el('strong',a.field+' · '+a.status),el('p','현재: '+(a.current||'미등록')),el('p','비교: '+(a.comparison||'미확인')));if(a.basis)row.append(el('small',a.basis));return row;}
const reviewDialog=$('reviewDialog');let reviewing=null;
function showReview(c){if(!c||reviewDialog.open||current()!==c)return;const list=c.alerts.filter(a=>a.location==='card');if(!list.length)return;reviewing=c;seenReviews.add(c.key);const root=$('reviewContent');root.replaceChildren(el('h3',c.char+' · '+c.hun+' '+c.eum),el('p','자료 간 차이 또는 추가 확인이 필요한 정보예요. 오류로 확정된 것은 아닙니다.'));list.forEach(a=>root.append(alertRow(a)));$('reviewLink').href=c.dictionaryUrl;$('reviewMute').checked=dismissed.has(c.key);reviewDialog.showModal();}
function syncReview(){if(homeActive)return;const c=current(), has=!!c?.alerts.some(a=>a.location==='card');$('reviewButton').hidden=!has||detail||!$('writing').hidden;if(has&&!seenReviews.has(c.key)&&!dismissed.has(c.key))requestAnimationFrame(()=>{if(!homeActive&&current()===c&&!busy&&!detail&&!drag&&$('writing').hidden&&!$('moreDialog').open&&!$('sensitivityDialog').open&&!$('searchDialog').open)showReview(c)});}
$('reviewButton').onclick=()=>showReview(current());
function finishReview(){if(reviewing){if($('reviewMute').checked)dismissed.add(reviewing.key);else dismissed.delete(reviewing.key);save();}reviewing=null;}
$('reviewClose').onclick=()=>reviewDialog.close();reviewDialog.addEventListener('close',finishReview);
function appendWord(parent,w){const row=el('div',undefined,'word'), title=el('strong',w.text);row.append(title,el('p',[w.reading||w.dictionaryReading,w.meaning].filter(Boolean).join(' · ')));if(w.frequency){const g=detailGrade(current()),n=w.frequency[g]||0;row.append(el('small',`${n?g+'급 기출 '+n+'회 · ':''}전체 기출 ${w.totalFrequency}회 · 한국어문회 추출 기록 기준`,'word-meta'));}parent.append(swipeRow(row,vocabularyFavorite(w)));}
function appendGroup(parent,title,entries){parent.append(el('h3',title));if(!entries.length){parent.append(el('p','등록된 학습 후보가 없어요.'));return;}const head=entries.slice(0,8);head.forEach(w=>appendWord(parent,w));if(entries.length>head.length){const rest=el('details',undefined,'word-more');rest.append(el('summary',`나머지 ${entries.length-head.length}개 보기`));rest.addEventListener('toggle',()=>{if(rest.open&&!rest.dataset.loaded){entries.slice(head.length).forEach(w=>appendWord(rest,w));rest.dataset.loaded='1'}});parent.append(rest);}}
let detailsRequest=0;
function populateDetails(){const c=current(),root=$('detailsContent'),token=++detailsRequest;root.replaceChildren();if(!c)return;const head=el('div',undefined,'detail-heading'), info=el('div');head.append(el('span',c.char,'detail-glyph'),info);info.append(el('h2',c.hun+' '+c.eum),el('p',`${c.radical}부 · ${c.strokes||"미확인"}획`),el('p',`최초 읽기 ${cardGrade(c)}${institution==='kue'&&c.writeGrade?' · 쓰기 '+(c.writeGrade==='3급'?'3급 이하':c.writeGrade):''}`));root.append(head);if(c.extra.length){root.append(el('h3','추가 음훈'));for(const [hun,eum] of c.extra)root.append(el('p',hun+' '+eum));}root.append(el('h3','한자의 구성'));if(c.components)root.append(el('div',c.components,'components'));if(c.note)root.append(el('p',c.note));if(!c.components&&!c.note)root.append(el('p','아직 등록된 정보가 없어요.'));const alerts=c.alerts.filter(a=>a.location==='detail'||a.location==='card');if(alerts.length){const notice=el('details',undefined,'word-more');notice.append(el('summary','정보 확인 안내 ('+alerts.length+'건)'));alerts.forEach(a=>notice.append(alertRow(a)));root.append(notice);}const words=el('div');words.append(el('p','활용 단어 불러오는 중…'));root.append(words,favoriteHint(),dictLink(c.dictionaryUrl));
 db.getDetails(c,{grade:detailGrade(c)}).then(d=>{if(token!==detailsRequest||current()!==c)return;words.replaceChildren();const list=[...d.examCandidates,...d.dictionaryCandidates];appendGroup(words,'활용 단어',list.filter(w=>w.kind!=='idiomCandidate'));appendGroup(words,'관련 사자성어 후보',list.filter(w=>w.kind==='idiomCandidate'));const refs=d.examReview.length+d.dictionaryReview.length,held=d.examHeld.length+d.dictionaryHeld.length;if(refs||held)words.append(el('p',`추가 검수 또는 보류된 ${refs+held}건은 일반 학습 목록에서 제외했어요.`,'word-meta'));}).catch(err=>{if(token!==detailsRequest||current()!==c)return;words.replaceChildren(el('p','상세 정보 읽기 실패 · 다시 열어 주세요.'));});
}
function detailOffset(){const h=card.offsetHeight;return 51-(stage.clientHeight+h)/2}
function openDetails(){if(!current()||busy)return;detail=true;clearDetailPreview();app.classList.add('detail');populateDetails();$('details').hidden=false;$('details').scrollTop=0;$('write').hidden=true;$('reviewButton').hidden=true;syncMask();$('instruction').hidden=true;card.style.transform=`translateY(${detailOffset()}px)`;zones(true,'detail',true);setTimeout(()=>{if(detail)zones(false)},220);$('announce').textContent='상세 정보 열림'}
function closeDetails(animate=true){detail=false;zones(false);clearDetailPreview(animate);resetCardFeedback();app.classList.remove('detail');card.style.transform='';syncWriteButton();syncMask();$('instruction').hidden=!current();if(animate){$('announce').textContent='카드로 돌아옴';syncReview()}}
// Return to the current study card before leaving for the dictionary.
let dictionaryReturnPending=false;
function restoreDictionaryCard(){
 if(!dictionaryReturnPending)return;
 if(drag){const id=drag.id;drag=null;if(card.hasPointerCapture(id))card.releasePointerCapture(id);}
 card.classList.remove('dragging');
 closeDetails(false);
 card.style.transform='';
}
$('details').addEventListener('click',e=>{
 if(e.defaultPrevented||!e.target.closest('a.dictionary-link'))return;
 dictionaryReturnPending=true;
 restoreDictionaryCard();
});
function finishDictionaryReturn(){
 if(!dictionaryReturnPending||document.hidden)return;
 restoreDictionaryCard();dictionaryReturnPending=false;
}
window.addEventListener('focus',finishDictionaryReturn);
window.addEventListener('pageshow',finishDictionaryReturn);
document.addEventListener('visibilitychange',finishDictionaryReturn);
function targetAt(d,dx,dy){if(dy<=gesture().show)return null;const p=dragFeedback(d,dx,dy,false).pose,left=hitGap('unknown',p),right=hitGap('known',p);if(left>0&&right>0)return null;if(Math.abs(left-right)<.015)return dx<0?'unknown':dx>0?'known':null;return left<right?'unknown':'known';}
function rate(side){const c=current();if(!c||busy||detail)return;busy=true;const a=app.getBoundingClientRect(), b=stage.getBoundingClientRect(), cx=b.left+b.width/2, cy=b.top+b.height/2;const dx=(side==='known'?a.right:a.left)-cx,dy=a.bottom-cy;zones(true,side);card.style.transform=`translate(${dx}px,${dy}px) rotate(${side==='known'?25:-25}deg) scale(.12)`;card.style.opacity='0';applyCardFeedback(side,1);history.push({char:c.key,old:ratings[c.key],index});ratings[c.key]=side;save();$('announce').textContent=`${c.char}, ${side==='known'?'아는':'모르는'} 한자로 분류`;setTimeout(()=>{index++;busy=false;card.classList.add('dragging');render();requestAnimationFrame(()=>requestAnimationFrame(()=>card.classList.remove('dragging')))},280)}
function undo(){if(busy||!history.length)return;closeDetails(false);const h=history.pop();if(h.old)ratings[h.char]=h.old;else delete ratings[h.char];index=h.index;save();render()}
card.addEventListener('pointerdown',e=>{dictionaryReturnPending=false;if(!current()||busy||writeTransition||pinch||!$('writing').hidden||drag||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();const r=card.getBoundingClientRect();drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:r.left+r.width/2,cy:r.top+r.height/2,w:card.offsetWidth,h:card.offsetHeight,dx:0,dy:0,moved:false,wasDetail:detail};card.setPointerCapture(e.pointerId);card.classList.add('dragging')});
card.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;Object.assign(drag,{dx,dy,moved:drag.moved||Math.hypot(dx,dy)>gesture().move});if(drag.wasDetail){detailDragOpacity(dy);card.style.transform=`translateY(${detailOffset()+clamp(dy,0,-detailOffset())}px)`;return}if(!drag.moved)return;
 const up=dy < -gesture().show && -dy>Math.abs(dx)*.65;
 if(up){const target=upTarget(drag,dx,dy),f=dragFeedback(drag,dx,dy,true);zones(true,target?'detail':null,true);previewDetails(dy);applyCardFeedback(f.kind,f.amount);const y=Math.max(dy,detailOffset());card.style.transform=`translate(${dx*.22}px,${y}px) scale(${f.scale})`;return;}
 clearDetailPreview();const show=dy>gesture().show,target=show?targetAt(drag,dx,dy):null,f=dragFeedback(drag,dx,dy,false);if(f.kind&&f.amount>0)applyCardFeedback(f.kind,f.amount);else resetCardFeedback();zones(show,target);card.style.transform=`translate(${dx}px,${dy}px) rotate(${clamp(dx/13,-19,19)}deg) scale(${f.scale})`;
});
function finishDrag(e,cancel){if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;card.classList.remove('dragging');if(cancel){zones(false);clearDetailPreview();resetCardFeedback();card.style.transform=d.wasDetail?`translateY(${detailOffset()}px)`:'';return}const dx=e.clientX-d.x,dy=e.clientY-d.y,moved=d.moved||Math.hypot(dx,dy)>gesture().move;if(d.wasDetail){if(dy>=gesture().close||Math.hypot(dx,dy)<4)closeDetails();else {resetDetailPanel();card.style.transform=`translateY(${detailOffset()}px)`;}return}
 if(moved&&upTarget(d,dx,dy)){resetCardFeedback();openDetails();return;}clearDetailPreview(true);const target=dy>gesture().show?targetAt(d,dx,dy):null;if(moved&&target){rate(target);return}zones(false);resetCardFeedback();card.style.transform='';if(!moved)flip();}
card.addEventListener('pointerup',e=>finishDrag(e,false));card.addEventListener('pointercancel',e=>finishDrag(e,true));card.addEventListener('lostpointercapture',e=>finishDrag(e,true));card.addEventListener('keydown',e=>{if(busy||writeTransition||!$('writing').hidden)return;if(['Enter',' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Escape'].includes(e.key))e.preventDefault();if(e.key==='Enter'||e.key===' ')detail?closeDetails():flip();else if(e.key==='ArrowUp')openDetails();else if(e.key==='ArrowDown'||e.key==='Escape')closeDetails();else if(e.key==='ArrowLeft')rate('unknown');else if(e.key==='ArrowRight')rate('known')});
const sensitivityDialog=$('sensitivityDialog');
function syncSensitivity(){for(const input of sensitivityDialog.querySelectorAll('input[type=radio]'))input.checked=input.value===({sensitivity,zoneSize,writeMode:preferredWriteMode}[input.name]);sensitivityDialog.dataset.zoneSize=zoneSize;$('zoneSizeDescription').textContent={small:'작은 판정원 · 더 가까이 끌어야 분류돼요.',normal:'화면에 맞는 기본 크기예요.',large:'넓은 판정원 · 조금 덜 끌어도 분류돼요.'}[zoneSize];$('sensitivityDescription').textContent={high:'짧은 움직임에도 반응하고, 모서리 분류 범위가 조금 넓어져요.',normal:'카드 내부 영역이 원에 닿으면 분류하고, 상세 정보는 10px 아래로 당겨 닫아요.',low:'더 길게 움직여야 반응하고, 모서리 분류 범위가 조금 좁아져요.'}[sensitivity]}
const moreDialog=$('moreDialog');
$('moreButton').onclick=()=>{if(!busy&&!drag&&!detail&&!writeTransition&&writing.hidden)moreDialog.showModal();};
$('closeMore').onclick=()=>{if(!importing)moreDialog.close();};moreDialog.addEventListener('cancel',e=>{if(importing)e.preventDefault();});
moreDialog.addEventListener('click',e=>{if(e.target===moreDialog&&!importing){const r=moreDialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)moreDialog.close();}});
$('sensitivityButton').onclick=()=>{if(moreDialog.open)moreDialog.close();syncSensitivity();syncRecordCounts();syncBackup();$('recordStatus').textContent='';sensitivityDialog.showModal()};
sensitivityDialog.addEventListener('change',e=>{if(e.target.name==='sensitivity')sensitivity=e.target.value;else if(e.target.name==='zoneSize'){zoneSize=e.target.value;app.dataset.zoneSize=zoneSize;}else if(e.target.name==='writeMode'){preferredWriteMode=e.target.value;syncWriteButton();}else return;save();syncSensitivity()});
$('closeSensitivity').onclick=()=>sensitivityDialog.close();
moreDialog.addEventListener('close',()=>syncReview());sensitivityDialog.addEventListener('close',()=>syncReview());
const searchDialog=$('searchDialog');
$('searchButton').onclick=openSearch;$('closeSearch').onclick=()=>searchDialog.close();searchDialog.addEventListener('close',()=>syncReview());$('search').oninput=renderSearch;$('clearSearch').onclick=()=>{$('search').value='';renderSearch();$('search').focus();};$('viewSearchCards').onclick=()=>activateSearchDeck(searchResults);$('exitSearchDeck').onclick=()=>{if(searchDeck?.fromHome){const kind=searchDeck.reviewKind;restoreNormalSession();showHome();if(kind)openReview(kind);}else restoreNormalSession();};
$('search').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('search').blur();}});
let importing=false;
$('undo').onclick=undo;$('scope').onchange=()=>{if(busy){return}searchDeck=null;normalSession=null;setQueue()};$('restart').onclick=()=>loadError?loadGrade(grade):setQueue();$('theme').onclick=()=>{theme=theme==='dark'?'light':'dark';setTheme()};window.addEventListener('resize',()=>{if(detail&&!drag)card.style.transform=`translateY(${detailOffset()}px)`});
// 간편 따라 쓰기: 실제 손가락 선은 그리지 않고 정해진 획의 진행 정도만 채운다.
function syncWriteButton(){const b=$('write'),free=preferredWriteMode==='free';b.hidden=!current()||detail||(back&&!free);b.classList.toggle('recall-write',back&&free);b.setAttribute('aria-label',free?'직접 쓰기':'간편 따라 쓰기');b.title=(free?'직접 쓰기':'간편 따라 쓰기')+' · 두 손가락으로 확대';}
const trace=$('trace'),NS='http://www.w3.org/2000/svg';let live=null;
let activePaths=[], activeStroke=null,traceLoading=false,traceRequest=0;
const pathsNow=()=>activePaths;
const sourceText=text=>{$('traceSource').textContent=text;$('traceLookup').hidden=true;$('alternativeTrace').hidden=true;};
const countryNames={kr:'한국',jp:'일본',cn:'중국',tw:'대만'};
function showAlternativeButton(c,active=false){const b=$('alternativeTrace');b.hidden=!c.strokeAlternative;b.textContent=active?'참고 획순 닫기':'참고 획순으로 연습하기';b.setAttribute('aria-pressed',String(active));}
async function loadTraceData(c,alternative=false){
 const token=++traceRequest;activePaths=[];activeStroke=null;traceLoading=true;sourceText('획순 데이터 불러오는 중…');resetTrace();
 try{const entry=alternative?await db.getAlternativeStroke(c):await db.getStroke(c);if(token!==traceRequest||current()!==c||writing.hidden||writeMode!=='trace')return;
 if(entry){activeStroke=entry;activePaths=entry.strokes.map(s=>s.m.map(([x,y])=>[5+x/1024*90,5+y/1024*90]));const country=countryNames[entry.country]||entry.country;
 if(alternative){sourceText(`${country} 참고 획순 · 등록 총획 ${c.strokes}획 / 참고 필기 ${entry.strokes.length}획 · 한국 공식 필순 미검증`);showAlternativeButton(c,true);}
 else sourceText(`${country} 참고 획순${entry.aliasMapping?` · 호환 자형 ${entry.sourceKey}`:""} · 공식 필순 미검증${entry.family==='bysa-kanjivg'?' · KanjiVG / CC BY-SA 3.0':''}`);
 }else{const a=c.alerts.find(x=>x.location==='trace');const ref=c.strokeAlternative;
 if(ref){sourceText(`따라 쓰기 보류 · 등록 총획 ${c.strokes}획 / ${countryNames[ref.country.toLowerCase()]} 참고 필기 ${ref.strokeCount}획 · 자형·필순 차이 가능, 공식 미검증`);showAlternativeButton(c);}
 else sourceText('따라 쓰기 보류 · '+(a?.basis||c.strokeStatus));$('traceLookup').href=c.dictionaryUrl;$('traceLookup').hidden=false;}}
 catch(err){if(token!==traceRequest||current()!==c||writing.hidden||writeMode!=='trace')return;sourceText('획순 데이터를 불러오지 못했어요. 다시 버튼으로 재시도할 수 있어요.');if(c.strokeAlternative)showAlternativeButton(c);}
 finally{if(token===traceRequest&&current()===c&&!writing.hidden&&writeMode==='trace'){traceLoading=false;resetTrace();}}
}
$('alternativeTrace').onclick=()=>{if(writeTransition||traceLoading||writing.hidden||writeMode!=='trace'||!current()?.strokeAlternative)return;loadTraceData(current(),!activeStroke?.countMismatch);};

function svg(tag,attrs){const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e}
const pathD=pts=>pts.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ');
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function traceRender(){
 trace.replaceChildren();const c=current();if(!c)return;const paths=pathsNow();
 // SVG의 뒤에 그려진 요소가 앞에 보인다. 모든 미완료 획을 먼저 배치한다.
 const faint=svg('g',{'data-layer':'unfinished'}),guide=svg('g',{'data-layer':'guide'}),progress=svg('g',{'data-layer':'progress'}),completed=svg('g',{'data-layer':'completed'}),marker=svg('g',{'data-layer':'marker'});
 const solid=(p,color)=>svg('path',{d:pathD(p),fill:'none',stroke:color,'stroke-width':3.5,'stroke-linecap':'round','stroke-linejoin':'round'});
 for(let i=traceIndex;i<paths.length;i++)faint.append(solid(paths[i],'var(--faint)'));
 for(let i=0;i<traceIndex;i++)completed.append(solid(paths[i],'var(--ink)'));
 live=null;
 if(traceIndex<paths.length){
  const p=paths[traceIndex],a=p[0],b=p[1],angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;
  guide.append(svg('path',{d:pathD(p),fill:'none',stroke:'var(--accent)','stroke-width':1.2,'stroke-dasharray':'2 2','stroke-linecap':'round'}));
  live=solid(p,'var(--ink)');live.setAttribute('pathLength','1');live.setAttribute('stroke-dasharray','1 1');live.setAttribute('stroke-dashoffset',1-traceProgress);live.setAttribute('opacity',traceProgress>0?'1':'0');progress.append(live);
  const g=svg('g',{transform:`translate(${a[0]} ${a[1]}) rotate(${angle})`});g.append(svg('circle',{r:4.8,fill:'var(--accent)'}),svg('path',{d:'M-2.5 0H2.5 M.5 -2L2.5 0L.5 2',stroke:'var(--bg)','stroke-width':1.15,fill:'none','stroke-linecap':'round','stroke-linejoin':'round'}));marker.append(g);
 }
 trace.append(faint,guide,progress,completed,marker);
 $('traceCount').textContent=paths.length?`${traceIndex} / ${paths.length}획${activeStroke?.countMismatch?' (참고)':''}`:`총 ${c.strokes}획`;if(!paths.length){const glyph=svg('text',{x:50,y:52,'text-anchor':'middle','dominant-baseline':'middle','font-size':48,fill:'var(--faint)'});glyph.textContent=c.char;trace.append(glyph);}
}
function resetTrace(){traceIndex=0;traceProgress=0;traceDrag=null;$('traceStatus').textContent=traceLoading?'획 데이터를 불러오는 중이에요.':pathsNow().length?'초록색 화살표 방향으로 가볍게 문질러 보세요.':current()?.strokeAlternative?'참고 자료는 선택하여 연습할 수 있어요.':'현재 따라 쓰기 데이터가 없어요. 카드로 돌아가 학습할 수 있어요.';traceRender()}
// 실제 카드 위치에서 앱 전체 영역까지 확장되는 공유 요소 전환.
const writing=$('writing');let writeTransition=false;
function setWritingState(on){app.classList.toggle('write-open',on);for(const e of [app.querySelector('.header'),stage,app.querySelector('.footer')])e.inert=on;}
function localBox(rect,root){return {left:(rect.left-root.left)+'px',top:(rect.top-root.top)+'px',width:rect.width+'px',height:rect.height+'px'}}
async function morphWriting(open,previewRect=null){
 if(writeTransition)return;writeTransition=true;
 const a=app.getBoundingClientRect(),r=card.getBoundingClientRect(),from=localBox(open&&previewRect?previewRect:r,a),full={left:'0px',top:'0px',width:a.width+'px',height:a.height+'px'};
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const duration=reduced?0:420;
 const shell=document.createElement('div');shell.className='morph-shell';shell.setAttribute('aria-hidden','true');
 const glyph=document.createElement('span');glyph.className='character';glyph.textContent=back?current().hun+' '+current().eum:current().char;if(back)glyph.classList.add('morph-meaning');shell.append(glyph);
 const colors=getComputedStyle(document.documentElement),cardColor=colors.getPropertyValue('--card').trim(),bgColor=colors.getPropertyValue('--bg').trim();
 const small={...from,borderRadius:'24px',backgroundColor:cardColor,borderColor:colors.getPropertyValue('--border').trim(),boxShadow:'0 12px 34px '+colors.getPropertyValue('--shadow').trim()},large={...full,borderRadius:'0px',backgroundColor:bgColor,borderColor:'transparent',boxShadow:'none'};
 app.classList.add('write-transition');writing.classList.add('morphing');app.append(shell);setWritingState(true);writing.hidden=false;writing.inert=true;
 const closeStart=!open&&previewRect?{...large,...localBox(previewRect,a),borderRadius:'16px'}:large;
 Object.assign(shell.style,open?small:closeStart);card.style.transform='';writing.style.transform='';glyph.style.opacity=open?'1':'0';
 try{
  if(duration&&typeof shell.animate==='function'){
   const motion=shell.animate(open?[small,large]:[closeStart,small],{duration,easing:'cubic-bezier(.22,.8,.24,1)',fill:'forwards'});
   const symbol=glyph.animate(open?[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(1.15)',offset:.65},{opacity:0,transform:'scale(1.15)'}]:[{opacity:0,transform:'scale(1.15)'},{opacity:0,transform:'scale(1.15)',offset:.35},{opacity:1,transform:'scale(1)'}],{duration,easing:'ease',fill:'forwards'});
   // 열릴 때 뒤쪽 쓰기 UI가 서서히 드러나고, 닫힐 때는 카드 모양으로 돌아간다.
   if(open)shell.animate([{opacity:1},{opacity:1,offset:.72},{opacity:0}],{duration,fill:'forwards'});
   else shell.animate([{opacity:0},{opacity:1,offset:.25},{opacity:1}],{duration,fill:'forwards'});
   if(open)writing.animate([{opacity:0},{opacity:0,offset:.50},{opacity:1}],{duration,fill:'forwards'});
   else writing.animate([{opacity:1},{opacity:0,offset:.65},{opacity:0}],{duration,fill:'forwards'});
   await Promise.allSettled([motion.finished,symbol.finished]);
  }
 }finally{
  shell.remove();for(const anim of writing.getAnimations())anim.cancel();writing.hidden=!open;writing.inert=!open;writing.classList.remove('morphing');app.classList.remove('write-transition');setWritingState(open);writeTransition=false;syncReview();
  (open?$('closeWrite'):card).focus({preventScroll:true});
 }
}
// 직접 쓰기: 고정 좌표계 SVG, 펜/터치/마우스 지원. 필순이나 정확도를 채점하지 않는다.
const freeInk=$('freeInk'),inkLayer=$('inkLayer'),answerLayer=$('answerLayer');
let inkStrokes=[],inkPointer=null,answerShown=false;
function freePoint(e){const matrix=freeInk.getScreenCTM();if(!matrix)return null;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());return [clamp(p.x,0,100),clamp(p.y,0,100)];}
function inkPath(points){return pathD(points.length===1?[points[0],[points[0][0]+.01,points[0][1]]]:points);}
function refreshInk(){inkLayer.replaceChildren(...inkStrokes.map(stroke=>stroke.node));$('undoInk').disabled=!inkStrokes.length;$('checkAnswer').textContent=answerShown?'정답 숨기기':'정답 확인';$('checkAnswer').setAttribute('aria-pressed',String(answerShown));answerLayer.toggleAttribute('hidden',!answerShown);}
function resetInk(){cancelInk();inkStrokes=[];answerShown=false;refreshInk();if(writeMode==='free')$('traceStatus').textContent='기억나는 한자를 직접 쓰고 정답을 확인하세요.';}
function cancelInk(){if(!inkPointer)return;const id=inkPointer.id;inkStrokes=inkStrokes.filter(stroke=>stroke!==inkPointer.stroke);inkPointer=null;if(freeInk.hasPointerCapture(id))freeInk.releasePointerCapture(id);refreshInk();}
freeInk.addEventListener('pointerdown',e=>{if(writeMode!=='free'||writeTransition||pinch||inkPointer||(e.pointerType==='mouse'&&e.button!==0))return;const point=freePoint(e);if(!point)return;e.preventDefault();const stroke={points:[point],node:svg('path',{d:inkPath([point]),class:'ink-stroke'})};inkStrokes.push(stroke);inkPointer={id:e.pointerId,type:e.pointerType,stroke};freeInk.setPointerCapture(e.pointerId);refreshInk();});
function moveInk(e){if(!inkPointer||inkPointer.id!==e.pointerId)return;const stroke=inkPointer.stroke;const samples=e.getCoalescedEvents?.()||[];for(const sample of samples.length?samples:[e]){const p=freePoint(sample);if(p&&dist(p,stroke.points.at(-1))>.04)stroke.points.push(p);}stroke.node.setAttribute('d',inkPath(stroke.points));}
freeInk.addEventListener('pointermove',moveInk);
freeInk.addEventListener('pointerup',e=>{if(inkPointer?.id!==e.pointerId)return;moveInk(e);inkPointer=null;refreshInk();});
for(const type of ['pointercancel','lostpointercapture'])freeInk.addEventListener(type,e=>{if(inkPointer?.id===e.pointerId)cancelInk();});
$('undoInk').onclick=()=>{if(inkPointer)return;inkStrokes.pop();refreshInk();};
$('checkAnswer').onclick=()=>{if(inkPointer)return;answerShown=!answerShown;refreshInk();$('traceStatus').textContent=answerShown?'정답과 직접 쓴 글씨를 비교해 보세요. 자동 채점은 하지 않아요.':'기억나는 한자를 직접 쓰고 정답을 확인하세요.';};
function setWriteMode(mode,load=true){cancelInk();traceDrag=null;traceRequest++;traceLoading=false;writeMode=mode;const free=mode==='free';$('writingTitle').textContent=free?'직접 쓰기':'간편 따라 쓰기';$('traceMode').setAttribute('aria-pressed',String(!free));$('freeMode').setAttribute('aria-pressed',String(free));trace.toggleAttribute('hidden',free);freeInk.toggleAttribute('hidden',!free);$('freeActions').hidden=!free;$('traceCount').hidden=free;writing.classList.toggle('free-writing',free);if(free){$('answerGlyph').textContent=current().char;sourceText('정답은 기기의 한자 글꼴로 표시돼요. 획순 채점 없음.');$('traceStatus').textContent=answerShown?'정답과 직접 쓴 글씨를 비교해 보세요.':'기억나는 한자를 직접 쓰고 정답을 확인하세요.';refreshInk();}else if(load){loadTraceData(current());}else{traceLoading=true;resetTrace();}}
function chooseWriteMode(mode){if(writeTransition||writeMode===mode)return;preferredWriteMode=mode;save();syncWriteButton();setWriteMode(mode);}
$('traceMode').onclick=()=>chooseWriteMode('trace');$('freeMode').onclick=()=>chooseWriteMode('free');
function openWrite(previewRect=null){if(!current()||(back&&preferredWriteMode!=='free')||busy||detail||drag||writeTransition||!writing.hidden)return;$('writeMeaning').textContent=current().hun+' '+current().eum;activePaths=[];activeStroke=null;resetInk();setWriteMode(preferredWriteMode,false);morphWriting(true,previewRect instanceof Event?null:previewRect);if(writeMode==='trace')loadTraceData(current());}
function closeWrite(previewRect=null){if(writeTransition||writing.hidden)return;cancelInk();traceDrag=null;traceRequest++;traceLoading=false;morphWriting(false,previewRect instanceof Event?null:previewRect)}
$('write').onclick=openWrite;$('closeWrite').onclick=closeWrite;$('returnCard').onclick=closeWrite;$('resetTrace').onclick=()=>{if(writeMode==='free'){resetInk();return;}if(!traceLoading&&!pathsNow().length&&current())loadTraceData(current());else resetTrace();};
function tracePoint(e){const r=trace.getBoundingClientRect(),s=Math.min(r.width,r.height);return [(e.clientX-r.left-(r.width-s)/2)/s*100,(e.clientY-r.top-(r.height-s)/2)/s*100]}
function geometry(p){let sum=0;const segments=[];for(let i=1;i<p.length;i++){const length=dist(p[i-1],p[i]);segments.push({a:p[i-1],b:p[i],length,offset:sum});sum+=length}return{segments,sum}}
function projection(p,g){let best={error:Infinity,progress:0};for(const s of g.segments){const dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1],t=clamp(((p[0]-s.a[0])*dx+(p[1]-s.a[1])*dy)/(s.length*s.length||1),0,1),near=[s.a[0]+dx*t,s.a[1]+dy*t],error=dist(p,near);if(error<best.error)best={error,progress:(s.offset+t*s.length)/g.sum}}return best}
trace.addEventListener('pointerdown',e=>{if(writeTransition||pinch||traceLoading||!current()||traceDrag||traceIndex>=pathsNow().length||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();const path=pathsNow()[traceIndex],p=tracePoint(e),g=geometry(path),project=projection(p,g);if(dist(p,path[0])>Math.max(19,Math.min(27,g.sum*.45))||project.progress>.55){$('traceStatus').textContent='화살표 근처에서 시작해 보세요.';return}traceDrag={id:e.pointerId,g,origin:p,start:project.progress,done:false};trace.setPointerCapture(e.pointerId);$('traceStatus').textContent='문지르는 중…'});
function advanceTrace(e){const d=traceDrag;if(!d||d.id!==e.pointerId||d.done)return;const p=tracePoint(e),q=projection(p,d.g);if(q.error>25)return;const progress=clamp((q.progress-d.start)/Math.max(.25,1-d.start),0,1);traceProgress=Math.max(traceProgress,progress/.72);if(live){live.setAttribute('opacity',traceProgress>0?'1':'0');live.setAttribute('stroke-dashoffset',String(1-clamp(traceProgress,0,1)));}if(progress>=.72&&dist(p,d.origin)>=Math.min(9,d.g.sum*.24)){d.done=true;traceIndex++;traceProgress=0;traceRender();$('traceStatus').textContent=traceIndex===pathsNow().length?'완성! 카드로 돌아가서 스스로 분류하세요.':'좋아요. 다음 획을 문질러 보세요.'}}
trace.addEventListener('pointermove',advanceTrace);function finishTrace(e,cancel){if(!traceDrag||traceDrag.id!==e.pointerId)return;if(!cancel)advanceTrace(e);if(!traceDrag.done){traceProgress=0;traceRender();$('traceStatus').textContent='화살표 방향으로 조금 더 문질러 보세요.'}traceDrag=null}trace.addEventListener('pointerup',e=>finishTrace(e,false));trace.addEventListener('pointercancel',e=>finishTrace(e,true));trace.addEventListener('lostpointercapture',e=>finishTrace(e,true));
// 핀치: 터치 두 점의 거리, Safari 트랙패드 GestureEvent, Chromium ctrl+wheel.
// 한 손가락 제스처가 두 손가락 동작으로 전환되면 카드 분류/획 입력을 취소한다.
const fingers=new Map();let pinch=null,blockTouch=false,wheelTimer=0,nativeGesture=false;
function pinchMode(target){if(busy||detail||writeTransition||reviewDialog.open||sensitivityDialog.open||moreDialog.open||searchDialog.open||!current())return null;if(!writing.hidden)return writing.contains(target)?'close':null;return (!back||preferredWriteMode==='free')&&card.contains(target)?'open':null;}
function cancelSingle(){cancelInk();drag=null;card.classList.remove('dragging');card.style.transform='';resetCardFeedback();zones(false);clearDetailPreview();if(traceDrag){if(!traceDrag.done){traceProgress=0;traceRender();}traceDrag=null;}}
function startPinch(mode,source){if(!mode||pinch)return false;cancelSingle();writing.classList.remove('pinch-reset');pinch={mode,source,scale:1};app.classList.add('pinching');return true;}
function previewPinch(scale){if(!pinch||!Number.isFinite(scale))return;pinch.scale=scale;const opening=pinch.mode==='open';const amount=opening?clamp(scale,1,1.4):clamp(scale,.72,1);(opening?card:writing).style.transform=`scale(${amount})`;}
function resetPinchVisual(){card.style.transform='';resetCardFeedback();writing.classList.add('pinch-reset');writing.style.transform='';}
function endPinch(cancel=false){if(!pinch)return;const p=pinch,opening=p.mode==='open',commit=!cancel&&(opening?p.scale>=1.15:p.scale<=.85);const rect=(opening?card:writing).getBoundingClientRect();pinch=null;app.classList.remove('pinching');if(commit){opening?openWrite(rect):closeWrite(rect);}else resetPinchVisual();}
function pairDistance(){const [a,b]=[...fingers.values()];return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0;}
function stopPointer(e){e.preventDefault();e.stopImmediatePropagation();}
app.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch')return;
 if(inkPointer?.type==='pen'&&writing.contains(e.target)){stopPointer(e);return;}
 if(blockTouch){fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,mode:null});stopPointer(e);return;}
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,mode:pinchMode(e.target)});
 if(fingers.size===2){const pair=[...fingers.values()];if(pair[0].mode&&pair[0].mode===pair[1].mode&&startPinch(pair[0].mode,'touch')){pinch.base=Math.max(1,pairDistance());blockTouch=true;for(const id of fingers.keys()){try{app.setPointerCapture(id)}catch{}}stopPointer(e);}}
},true);
app.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'||!fingers.has(e.pointerId))return;const f=fingers.get(e.pointerId);f.x=e.clientX;f.y=e.clientY;if(blockTouch){stopPointer(e);if(pinch?.source==='touch'&&fingers.size===2)previewPinch(pairDistance()/pinch.base);}},true);
function endFinger(e,cancel){if(e.pointerType!=='touch'||!fingers.has(e.pointerId))return;const blocked=blockTouch;if(blocked){stopPointer(e);if(pinch?.source==='touch')endPinch(cancel);}fingers.delete(e.pointerId);if(!fingers.size)blockTouch=false;}
app.addEventListener('pointerup',e=>endFinger(e,false),true);app.addEventListener('pointercancel',e=>endFinger(e,true),true);
// Safari는 트랙패드 핀치를 gesture 이벤트로 전달할 수 있다.
app.addEventListener('gesturestart',e=>{if(blockTouch){e.preventDefault();return;}if(fingers.size){if(pinchMode(e.target))e.preventDefault();return;}const mode=pinchMode(e.target);if(!mode)return;e.preventDefault();if(pinch?.source==='wheel'){clearTimeout(wheelTimer);endPinch(true);}nativeGesture=startPinch(mode,'gesture');},{passive:false});
app.addEventListener('gesturechange',e=>{if(blockTouch){e.preventDefault();return;}if(!nativeGesture)return;e.preventDefault();previewPinch(e.scale);},{passive:false});
app.addEventListener('gestureend',e=>{if(blockTouch){e.preventDefault();return;}if(!nativeGesture)return;e.preventDefault();nativeGesture=false;if(Number.isFinite(e.scale))previewPinch(e.scale);endPinch();},{passive:false});
// Chromium 계열의 트랙패드 확대/축소는 ctrlKey가 있는 wheel 이벤트로 전달된다.
app.addEventListener('wheel',e=>{if(!e.ctrlKey)return;if(nativeGesture||blockTouch){e.preventDefault();return;}if(writeTransition){if(card.contains(e.target)||writing.contains(e.target))e.preventDefault();return;}const mode=pinchMode(e.target);if(!mode&&pinch?.source!=='wheel')return;e.preventDefault();if(!pinch&&!startPinch(mode,'wheel'))return;if(pinch.source!=='wheel')return;const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?app.clientHeight:1);previewPinch(clamp(pinch.scale*Math.exp(-delta*.012),.4,2.5));clearTimeout(wheelTimer);wheelTimer=setTimeout(()=>endPinch(),140);},{passive:false});
window.addEventListener('blur',()=>{cancelInk();clearTimeout(wheelTimer);if(pinch)endPinch(true);fingers.clear();blockTouch=false;nativeGesture=false;resetCardFeedback();});
// v10.11: home, review decks, shared favorites, and shuffle.
const home=$('home'), symbolDialog=$('symbolDialog'), favoritesDialog=$('favoritesDialog');let favoriteRefreshTimer=0;
const favoriteHint=()=>el('p','왼쪽으로 당겨 즐겨찾기에 추가','favorite-hint');
const characterFavorite=c=>({id:'han:'+c.key,kind:'hanja',key:c.key,text:c.char,reading:c.hun+' '+c.eum});
function vocabularyFavorite(w){const reading=w.reading||w.dictionaryReading||'';return {id:'vocab:'+compactSearch(w.text)+'\0'+compactSearch(reading),kind:w.kind==='idiomCandidate'?'idiom':'word',text:w.text,reading,meanings:w.meanings||[w.meaning].filter(Boolean)};}
function paintFavorites(id){for(const row of document.querySelectorAll('.favorite-swipe')){if(id&&row.dataset.favoriteId!==id)continue;const on=favorites.has(row.dataset.favoriteId);row.classList.toggle('is-favorite',on);const action=row.querySelector('.favorite-action');action.setAttribute('aria-label',on?'즐겨찾기 해제':'즐겨찾기 추가');row.querySelector('.favorite-mark').hidden=!on;}}
function toggleFavorite(item){if(favorites.has(item.id))favorites.delete(item.id);else favorites.set(item.id,item);save();paintFavorites(item.id);$('announce').textContent=item.text+(favorites.has(item.id)?' 즐겨찾기 추가':' 즐겨찾기 해제');if(favoritesDialog.open){clearTimeout(favoriteRefreshTimer);favoriteRefreshTimer=setTimeout(()=>{if(favoritesDialog.open)renderFavorites(true);},440);}}
function swipeRow(face,item){const wrap=el('div',undefined,'favorite-swipe');wrap.dataset.favoriteId=item.id;const action=el('button','星','favorite-action');action.type='button';action.tabIndex=-1;const mark=el('span','★','favorite-mark');mark.setAttribute('aria-hidden','true');face.classList.add('favorite-face');face.append(mark);wrap.append(action,face);let pointer=null,axis='',x=0,y=0,d=0,suppressUntil=0;const paint=()=>{const on=favorites.has(item.id);wrap.classList.toggle('is-favorite',on);action.setAttribute('aria-label',on?'즐겨찾기 해제':'즐겨찾기 추가');mark.hidden=!on;};paint();
 const commit=()=>{toggleFavorite(item);paint();};action.onclick=commit;
 face.addEventListener('keydown',e=>{if(e.key==='f'||e.key==='F'){e.preventDefault();commit();}});if(face.tagName!=='BUTTON')face.tabIndex=0;face.setAttribute('aria-keyshortcuts','F');
 face.addEventListener('pointerdown',e=>{if(pointer!==null||e.button!==0)return;pointer=e.pointerId;x=e.clientX;y=e.clientY;axis='';d=0;});
 face.addEventListener('pointermove',e=>{if(pointer!==e.pointerId)return;const dx=x-e.clientX,dy=e.clientY-y;if(!axis&&Math.max(Math.abs(dx),Math.abs(dy))>6){axis=Math.abs(dx)>Math.abs(dy)&&dx>0?'x':'y';if(axis==='x'){face.setPointerCapture(e.pointerId);wrap.classList.add('swiping');}}if(axis!=='x')return;d=Math.max(0,dx);const limit=wrap.clientHeight,offset=Math.min(limit,d),elastic=Math.min(.035,Math.log1p(Math.max(0,d-limit)/30)*.012);face.style.transform=`translateX(${-offset}px) scaleX(${1+elastic})`;wrap.style.setProperty('--reveal',offset+'px');wrap.classList.toggle('swipe-ready',d>=limit*.85);});
 function finish(e,accept){if(pointer!==e.pointerId)return;pointer=null;if(axis==='x'){suppressUntil=performance.now()+500;if(accept&&d>=wrap.clientHeight*.85)commit();wrap.classList.remove('swiping','swipe-ready');face.style.transform='';wrap.style.setProperty('--reveal','0px');}axis='';}
 face.addEventListener('pointerup',e=>finish(e,true));face.addEventListener('pointercancel',e=>finish(e,false));face.addEventListener('lostpointercapture',e=>finish(e,false));face.addEventListener('pointerleave',e=>{if(axis!=='x')finish(e,false);});face.addEventListener('click',e=>{if(performance.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},true);return wrap;
}
function setSplit(target){if(!target||target.id==='reviewSplit')closeRange();for(const split of home.querySelectorAll('.split-menu')){const on=split===target;split.classList.toggle('expanded',on);const trigger=split.querySelector('.split-trigger');trigger.setAttribute('aria-expanded',String(on));trigger.tabIndex=on?-1:0;split.querySelectorAll('.split-piece').forEach(b=>b.disabled=!on);}}
function showHome(){if(busy||drag||writeTransition||!writing.hidden)return;closeDetails(false);homeActive=true;home.hidden=false;app.classList.add('home-active');for(const e of [app.querySelector('.header'),stage,app.querySelector('.footer')])e.inert=true;setSplit(null);$('homeStatus').textContent='';resetHomeMotion();refreshHomeChoice();}
function leaveHome(){resetHomeMotion();homeActive=false;home.hidden=true;app.classList.remove('home-active');for(const e of [app.querySelector('.header'),stage,app.querySelector('.footer')])e.inert=false;setSplit(null);}
function updateHomeSymbol(){ $('homeSymbol').textContent=homeChoice.char;$('homeReading').textContent=homeChoice.hun+' '+homeChoice.eum; }
function renderSymbolResults(){const root=$('symbolResults'),q=compactSearch($('symbolInput').value);root.replaceChildren();if(!allSearchCards){root.append(el('p','한자 불러오는 중…','search-empty'));return;}if(!q){root.append(el('p','원하는 한자 또는 훈음을 입력하세요.','search-empty'));return;}const matches=allSearchCards.map(o=>({c:o.card,score:matchScore(o.fields,q)})).filter(o=>o.score!==Infinity).sort((a,b)=>a.score-b.score);let n=0;const more=el('button','더 보기','search-more');function next(){more.remove();for(const {c} of matches.slice(n,n+50)){const row=el('button',undefined,'search-result');row.append(el('span',c.char,'search-glyph'),el('span',c.hun+' '+c.eum));row.onclick=()=>{symbolMode='manual';symbolRequest++;homeChoice={char:c.char,hun:c.hun,eum:c.eum};updateHomeSymbol();save();symbolDialog.close();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('homeSymbol').animate([{opacity:0,transform:'scale(.96)'},{opacity:1,transform:'scale(1)'}],{duration:300});};root.append(row);}n+=50;if(n<matches.length)root.append(more);}more.onclick=next;next();if(!matches.length)root.append(el('p','검색 결과가 없어요.','search-empty'));}
$('homeCard').onclick=()=>{setSplit(null);symbolDialog.showModal();syncSymbolMode();$('symbolInput').value='';renderSymbolResults();ensureSearchCards().then(renderSymbolResults).catch(()=>{$('symbolResults').textContent='데이터를 불러오지 못했어요.';});if(symbolMode==='manual')$('symbolInput').focus();};$('symbolInput').oninput=renderSymbolResults;$('closeSymbol').onclick=()=>symbolDialog.close();
const gradeSessions=new Map();
function rememberGrade(){if(!searchDeck&&!loading&&cards.length)gradeSessions.set(grade,{cards,queue,index,history,back,scope:$('scope').value});}
async function enterGrade(next){if(loading||busy){$('homeStatus').textContent='데이터를 불러오는 중이에요.';return;}setSplit(null);if(searchDeck)restoreNormalSession();rememberGrade();leaveHome();const prior=gradeSessions.get(next);if(prior){grade=next;cards=prior.cards;queue=prior.queue;index=prior.index;history=prior.history;back=prior.back;$('scope').value=prior.scope;render();save();}else{$('scope').value='all';await loadGrade(next);}}
function launchReview(deck,label){if(loading||busy)return;if(searchDeck)restoreNormalSession();rememberGrade();normalSession={queue,index,history,back,ratingsBefore:{...ratings}};searchDeck={cards:[...deck],query:label,label,fromHome:true,reviewKind:listKind};closeDetails(false);queue=[...deck];index=0;history=[];if(favoritesDialog.open)favoritesDialog.close();leaveHome();render();}
let listKind='favorites', listRequest=0, undoRemoval=null, undoTimer=0;
const listLabels={known:'앎',unknown:'모름',favorites:'즐겨찾기'};
function invalidateRatings(keys){const set=new Set(keys);history=history.filter(h=>!set.has(h.char));for(const session of gradeSessions.values())session.history=session.history.filter(h=>!set.has(h.char));if(normalSession)normalSession.history=normalSession.history.filter(h=>!set.has(h.char));}
function clearListUndo(){clearTimeout(undoTimer);undoRemoval=null;$('listUndo').hidden=true;}
function removeListItem(kind,item,row){const id=kind==='favorites'?item.id:item.key;const old=kind==='favorites'?favorites.get(id):ratings[id];if(!old)return;if(kind==='favorites')favorites.delete(id);else{delete ratings[id];if(id==='煕')delete ratings['熙'];invalidateRatings([id]);}save();paintFavorites();clearListUndo();undoRemoval=()=>{if(kind==='favorites')favorites.set(id,old);else ratings[id]=old;save();paintFavorites();renderFavorites(true);};$('listUndo').hidden=false;undoTimer=setTimeout(clearListUndo,6500);if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&row.animate)row.animate([{opacity:1},{opacity:0,transform:'translateX(12px)'}],{duration:180}).finished.then(()=>{if(favoritesDialog.open)renderFavorites(true);}).catch(()=>{});else renderFavorites(true);}
function removableRow(wrap,item,kind){const row=el('div',undefined,'record-row');const button=el('button','⊖','record-remove');button.type='button';button.setAttribute('aria-label',item.text+' 목록에서 제거');button.onclick=()=>removeListItem(kind,item,row);row.append(wrap,button);return row;}
async function openReview(kind){setSplit(null);listKind=kind;clearListUndo();$('favoritesTitle').textContent=listLabels[kind];if(!favoritesDialog.open)favoritesDialog.showModal();await renderFavorites();}
async function renderFavorites(preserveScroll=false){const token=++listRequest,kind=listKind,root=$('favoriteResults'),scroll=preserveScroll?root.scrollTop:0;if(!preserveScroll)root.replaceChildren(el('p','목록 불러오는 중…','search-empty'));$('favoriteCards').disabled=true;try{const all=await ensureSearchCards();if(!favoritesDialog.open||token!==listRequest)return;const selected=all.map(x=>x.card).filter(c=>kind==='favorites'?favorites.has(characterFavorite(c).id):ratings[c.key]===kind);const vocab=kind==='favorites'?[...favorites.values()].filter(x=>x.kind!=='hanja'):[];root.replaceChildren();$('favoritesCount').textContent=`한자 ${selected.length} · 단어 ${vocab.filter(x=>x.kind==='word').length} · 사자성어 ${vocab.filter(x=>x.kind==='idiom').length}`;$('favoriteCards').disabled=!selected.length;$('favoriteCards').title='한자 카드 학습';$('favoriteCards').onclick=()=>launchReview(selected.filter(c=>kind==='favorites'?favorites.has(characterFavorite(c).id):ratings[c.key]===kind),listLabels[kind]);appendSearchSection(root,'hanja','한자',selected,c=>{const wrap=makeCharacterResult(c);wrap.querySelector('.search-result').onclick=()=>{launchReview([c],listLabels[kind]);openDetails();};return removableRow(wrap,characterFavorite(c),kind);});if(kind==='favorites')for(const [type,title] of [['word','단어'],['idiom','사자성어']])appendSearchSection(root,type,title,vocab.filter(x=>x.kind===type),w=>removableRow(makeVocabularyResult({...w,meanings:w.meanings||[],kind:w.kind==='idiom'?'idiomCandidate':'word'}),w,kind));root.append(favoriteHint());root.scrollTop=scroll;}catch{root.textContent='목록을 불러오지 못했어요.';}}
$('undoListRemoval').onclick=()=>{const undo=undoRemoval;clearListUndo();if(undo)undo();};
favoritesDialog.addEventListener('close',clearListUndo);
function syncRecordCounts(){for(const kind of Object.keys(listLabels))$('recordCount-'+kind).textContent=(kind==='favorites'?favorites.size:Object.values(ratings).filter(v=>v===kind).length)+'개';}
async function resetRecords(kind,rangeOnly){const all=await ensureSearchCards();const allowed=new Set(filterRange(all.map(x=>x.card),rangeKey()).map(c=>c.key));const ids=kind==='favorites'?[...favorites.values()].filter(x=>!rangeOnly||(x.kind==='hanja'&&allowed.has(x.key))).map(x=>x.id):Object.keys(ratings).filter(k=>ratings[k]===kind&&(!rangeOnly||allowed.has(k)));if(!ids.length){$('recordStatus').textContent='초기화할 기록이 없어요.';return;}if(!confirm(`${listLabels[kind]} ${ids.length}개를 초기화할까요? 복구용 사본을 저장해요.`))return;protectRecords();if(kind==='favorites'){ids.forEach(id=>favorites.delete(id));paintFavorites();}else{ids.forEach(id=>delete ratings[id]);if(ids.includes('煕'))delete ratings['熙'];invalidateRatings(ids);gradeSessions.clear();if(!searchDeck)setQueue();}save();syncRecordCounts();$('recordStatus').textContent=`${listLabels[kind]} ${ids.length}개 초기화 완료`;}
for(const button of document.querySelectorAll('[data-reset-record]'))button.onclick=async()=>{button.disabled=true;try{await resetRecords(button.dataset.resetRecord,$('recordRange').value==='range');}catch{$('recordStatus').textContent='초기화하지 못했어요. 다시 시도해 주세요.';}finally{button.disabled=false;}};
$('closeFavorites').onclick=()=>favoritesDialog.close();
for(const split of home.querySelectorAll('.split-menu')){split.querySelector('.split-trigger').onclick=e=>{e.stopPropagation();setSplit(split);};split.querySelectorAll('.split-piece').forEach(b=>b.onclick=e=>{e.stopPropagation();if(b.dataset.grade)enterGrade(b.dataset.grade);else openReview(b.dataset.review);});}
home.onclick=e=>{if(!e.target.closest('.split-menu,#rangeStudy'))setSplit(null);};$('homeSearch').onclick=()=>{setSplit(null);openSearch();};$('goHome').onclick=()=>{if(busy||drag||detail||writeTransition||!writing.hidden)return;const kind=searchDeck?.reviewKind;if(searchDeck)restoreNormalSession();rememberGrade();showHome();if(kind)openReview(kind);};
function shuffleRemaining(){if(busy||drag||detail||writeTransition||!writing.hidden||loading||queue.length-index<2)return;const before=queue.slice(index),next=[...before];for(let i=next.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[next[i],next[j]]=[next[j],next[i]];}if(next.every((c,i)=>c===before[i]))[next[0],next[1]]=[next[1],next[0]];queue.splice(index,next.length,...next);render();$('announce').textContent='남은 카드 순서를 섞었어요.';if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&card.animate){busy=true;$('shuffleButton').disabled=true;const ghosts=[-1,1].map(sign=>{const g=el('div',undefined,'shuffle-ghost');stage.append(g);const a=g.animate([{transform:'translate(0,0) rotate(0deg)',opacity:.8},{transform:`translate(${sign*42}px,${sign*9}px) rotate(${sign*13}deg)`,opacity:1,offset:.42},{transform:'translate(0,0) rotate(0deg)',opacity:0}],{duration:360,easing:'ease-in-out'});a.onfinish=()=>g.remove();return g;});card.animate([{transform:'scale(.96)'},{transform:'rotate(-4deg) scale(.98)',offset:.35},{transform:'rotate(3deg)',offset:.65},{transform:'none'}],{duration:360}).onfinish=()=>{busy=false;ghosts.forEach(g=>g.remove());render();};}}
$('shuffleButton').onclick=shuffleRemaining;
function closeRange(){ $('rangeStudy').classList.remove('open');$('rangePanel').inert=true;$('rangeToggle').tabIndex=0;$('rangeToggle').setAttribute('aria-expanded','false'); }
async function drawRange(){const key=rangeKey(),[,a,b]=key.split(':');for(const [id,v] of [['rangeLow',a],['rangeHigh',b]]){$(id).max=gradeLists[institution].length-1;$(id).value=v;} const max=gradeLists[institution].length-1;$('rangeFill').style.left=(Number(a)/max*100)+'%';$('rangeFill').style.right=(100-Number(b)/max*100)+'%';$('rangeTicks').replaceChildren(...gradeLists[institution].map((g,i)=>{const t=el('i');t.style.left=(i/max*100)+'%';return t;}));$('rangeLow').style.zIndex=Number(a)===max?4:2;$('rangeHigh').style.zIndex=3;$('rangeLabel').textContent=orgName()+' · '+gradeLabel(key);$('rangeCount').textContent='계산 중…';$('rangeStart').disabled=true;try{const all=(await ensureSearchCards()).map(x=>x.card);if(key!==rangeKey())return;const n=filterRange(all,key).length;$('rangeCount').textContent=n.toLocaleString()+'자'+(institution==='kgh'?' · 일부 훈음 검수 전':'');$('rangeStart').disabled=!n;}catch{$('rangeCount').textContent='데이터 읽기 실패';}}
$('rangeToggle').onclick=()=>{const was=!$('rangeStudy').classList.contains('open');setSplit(null);if(was){$('rangePanel').hidden=false;$('rangePanel').inert=false;$('rangeStudy').classList.add('open');$('rangeToggle').tabIndex=-1;$('rangeToggle').setAttribute('aria-expanded','true');drawRange();}};
for(const id of ['rangeLow','rangeHigh'])$(id).oninput=()=>{let a=Number($('rangeLow').value),b=Number($('rangeHigh').value);if(a>b){if(id==='rangeLow')a=b;else b=a;}ranges[institution]=[a,b];save();drawRange();};
$('rangeStart').onclick=()=>enterGrade(rangeKey());
function syncInstitution(){document.querySelectorAll('[name=institution]').forEach(e=>e.checked=e.value===institution);$('institutionNotice').textContent=institution==='kgh'?'8급~1급 3,500자 급수 원문 대조 완료 · 신규 484자 훈음 검수 전, 397자 시각적 획순 미확보. 기출은 한국어문회 자료입니다.':'한국어문회 기준으로 학습합니다.';}
$('homeMore').onclick=()=>{setSplit(null);moreDialog.showModal();};
$('sensitivityButton').addEventListener('click',syncInstitution);
sensitivityDialog.addEventListener('change',async e=>{if(e.target.name!=='institution')return;if(searchDeck)restoreNormalSession();rememberGrade();institution=e.target.value;syncInstitution();save();await loadGrade(rangeKey());});
// v10.14: representative card modes and approved inertial motion.
let symbolRequest=0;
function syncSymbolMode(){document.querySelectorAll('[name=symbolMode]').forEach(e=>e.checked=e.value===symbolMode);$('symbolField').hidden=symbolMode!=='manual';$('symbolResults').hidden=symbolMode!=='manual';$('symbolNotice').textContent='';}
async function refreshHomeChoice(){const req=++symbolRequest;if(symbolMode==='manual')return;try{const all=(await ensureSearchCards()).map(x=>x.card);if(req!==symbolRequest||!homeActive)return;const pool=all.filter(c=>symbolMode==='favorites'?favorites.has('han:'+c.key):ratings[c.key]===symbolMode);if(!pool.length){$('symbolNotice').textContent='해당 한자가 없어 기존 대표 한자를 유지해요.';return;}const c=pool[Math.floor(Math.random()*pool.length)];homeChoice={char:c.char,hun:c.hun,eum:c.eum};updateHomeSymbol();save();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('homeCard').animate([{opacity:.2},{opacity:1}],{duration:300});}catch{$('symbolNotice').textContent='한자 데이터를 불러오지 못했어요.';}}
document.querySelectorAll('[name=symbolMode]').forEach(e=>e.onchange=()=>{symbolMode=e.value;save();syncSymbolMode();refreshHomeChoice();});
const hc=$('homeCard');let hm={x:0,y:0,a:0,vx:0,vy:0,va:0,phase:'idle',raf:0,p:null,last:0};
const hcClamp=(v,l,r)=>Math.max(l,Math.min(r,v));
function homeBounds(){const h=home.getBoundingClientRect(),slot=hc.parentElement.getBoundingClientRect(),cx=slot.left+slot.width/2,cy=slot.top+slot.height/2;return [h.left-cx+hc.offsetWidth*.56,h.right-cx-hc.offsetWidth*.56,h.top-cy+hc.offsetHeight*.56,h.bottom-cy-hc.offsetHeight*.56];}
function paintHomeMotion(){hc.style.transform=`translate(${hm.x}px,${hm.y}px) rotate(${hm.a}deg)`;}
function resetHomeMotion(){cancelAnimationFrame(hm.raf);if(hm.p!==null&&hc.hasPointerCapture(hm.p))hc.releasePointerCapture(hm.p);Object.assign(hm,{x:0,y:0,a:0,vx:0,vy:0,va:0,phase:'idle',p:null,raf:0,last:0});paintHomeMotion();}
function homeFrame(t){const m=hm,dt=m.last?Math.min(2,(t-m.last)/16.67):1;m.last=t;if(m.phase==='glide'){m.x+=m.vx*dt;m.y+=m.vy*dt;m.a+=m.va*dt;m.vx*=.978**dt;m.vy*=.978**dt;m.va*=.983**dt;const [l,r,u,b]=homeBounds();if(m.x<l||m.x>r){m.x=hcClamp(m.x,l,r);m.vx*=-.78;m.va+=m.vx*.06;}if(m.y<u||m.y>b){m.y=hcClamp(m.y,u,b);m.vy*=-.78;m.va-=m.vy*.06;}if(t-m.release>=3000)m.phase='return';}else if(m.phase==='return'){m.vx=(m.vx-m.x*.065*dt)*.82**dt;m.vy=(m.vy-m.y*.065*dt)*.82**dt;m.va=(m.va-m.a*.055*dt)*.80**dt;m.x+=m.vx*dt;m.y+=m.vy*dt;m.a+=m.va*dt;if(['x','y','a','vx','vy','va'].reduce((s,k)=>s+Math.abs(m[k]),0)<.3){resetHomeMotion();return;}}else return;paintHomeMotion();m.raf=requestAnimationFrame(homeFrame);}
hc.addEventListener('pointerdown',e=>{if(hm.p!==null||e.button!==0)return;cancelAnimationFrame(hm.raf);Object.assign(hm,{p:e.pointerId,phase:'drag',vx:0,vy:0,va:0,px:e.clientX,py:e.clientY,downX:e.clientX,downY:e.clientY,pt:performance.now(),moved:false});hc.setPointerCapture(e.pointerId);});
hc.addEventListener('pointermove',e=>{const m=hm;if(m.p!==e.pointerId)return;if(!m.moved&&Math.hypot(e.clientX-m.downX,e.clientY-m.downY)<5)return;m.moved=true;const now=performance.now(),dt=Math.max(8,now-m.pt),dx=e.clientX-m.px,dy=e.clientY-m.py,[l,r,u,b]=homeBounds();m.x=hcClamp(m.x+dx,l,r);m.y=hcClamp(m.y+dy,u,b);m.vx=m.vx*.35+dx/dt*16.67*.65;m.vy=m.vy*.35+dy/dt*16.67*.65;m.a=hcClamp(m.a+dx*.15,-24,24);m.va=hcClamp(m.vx*.07,-4,4);Object.assign(m,{px:e.clientX,py:e.clientY,pt:now});paintHomeMotion();});
let suppressHomeClick=false;
hc.addEventListener('pointerup',e=>{const m=hm;if(m.p!==e.pointerId)return;m.p=null;suppressHomeClick=m.moved;if(!m.moved||matchMedia('(prefers-reduced-motion: reduce)').matches){resetHomeMotion();return;}if(performance.now()-m.pt>100){m.vx*=.2;m.vy*=.2;}m.vx=hcClamp(m.vx,-30,30);m.vy=hcClamp(m.vy,-30,30);m.phase='glide';m.release=performance.now();m.last=0;m.raf=requestAnimationFrame(homeFrame);});
hc.addEventListener('click',e=>{if(suppressHomeClick&&e.detail!==0){e.stopImmediatePropagation();e.preventDefault();}suppressHomeClick=false;},true);
hc.addEventListener('pointercancel',()=>{suppressHomeClick=true;resetHomeMotion();});window.addEventListener('resize',resetHomeMotion);
updateHomeSymbol();showHome();setTheme();syncInstitution();loadGrade(grade);

// Backup files are portable across origins and devices; never import arbitrary storage keys.
function backupMeta(){try{return JSON.parse(localStorage.getItem(BACKUP_META)||'{}')||{}}catch{return {}}}
function syncBackup(){const m=backupMeta();$('backupReminder').checked=m.reminder!==false;$('backupLast').textContent=m.last?new Date(m.last).toLocaleString('ko-KR'):'없음';$('backupReminderText').textContent=m.reminder!==false&&(!m.last||Date.now()-m.last>=604800000)?'백업 파일을 저장해 두는 것을 권장해요.':'';$('recoverBackup').disabled=!localStorage.getItem(RECOVERY);}
function validatedBackup(raw){const b=JSON.parse(raw);if(b?.format!=='hanja-study'||b.version!==1||!b.data||typeof b.data!=='object')throw Error('지원하지 않는 백업 파일이에요.');const d=b.data;const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);const str=x=>typeof x==='string'&&x.length<=20000;const key=x=>typeof x==='string'&&/^\p{Script=Han}$/u.test(x);if(!obj(d.ratings)||!Array.isArray(d.favorites)||!Array.isArray(d.reviewDismissed))throw Error('학습 기록 형식이 잘못됐어요.');const ratings=Object.create(null),ratingTimes=Object.create(null);for(const [k,v] of Object.entries(d.ratings)){if(!key(k)||!['known','unknown'].includes(v))throw Error('분류 기록이 잘못됐어요.');ratings[k]=v;}for(const [k,v] of Object.entries(d.ratingTimes||{})){if(key(k)&&Number.isFinite(v)&&v>=0&&v<=Date.now()+86400000)ratingTimes[k]=v;}
const favorites=d.favorites.map(f=>{if(!obj(f)||!str(f.id)||!str(f.text)||!str(f.reading)||!['hanja','word','idiom'].includes(f.kind))throw Error('즐겨찾기 형식이 잘못됐어요.');if(f.kind==='hanja'){if(!key(f.key)||f.id!=='han:'+f.key)throw Error('한자 식별자가 잘못됐어요.');return {id:f.id,kind:f.kind,key:f.key,text:f.text,reading:f.reading};}if(!f.id.startsWith('vocab:')||!Array.isArray(f.meanings)||!f.meanings.every(str))throw Error('단어 형식이 잘못됐어요.');return {id:f.id,kind:f.kind,text:f.text,reading:f.reading,meanings:f.meanings};});
const ranges={};for(const org of ['kue','kgh']){const r=d.ranges?.[org];if(Array.isArray(r)&&r.length===2&&r.every(x=>Number.isInteger(x)&&x>=0&&x<gradeLists[org].length)&&r[0]<=r[1])ranges[org]=r;}
const pick=(v,opts,def)=>opts.includes(v)?v:def;const h=d.homeChoice;return {ratings,ratingTimes,favorites,reviewDismissed:d.reviewDismissed.filter(str),ranges,institution:pick(d.institution,['kue','kgh'],'kue'),theme:pick(d.theme,['dark','light'],'dark'),back:!!d.back,sensitivity:pick(d.sensitivity,['high','normal','low'],'normal'),maskMode:pick(d.maskMode,[0,1,2],1),zoneSize:pick(d.zoneSize,['small','normal','large'],'normal'),writeMode:pick(d.writeMode,['trace','free'],'trace'),homeChoice:h&&key(h.char)&&str(h.hun)&&str(h.eum)?{char:h.char,hun:h.hun,eum:h.eum}:{char:'孟',hun:'맏',eum:'맹'},symbolMode:pick(d.symbolMode,['manual','known','unknown','favorites','random'],'manual')};}
function applyBackup(raw,merge){const incoming=validatedBackup(raw);let result=incoming;if(merge){const now=snapshot(),r={...now.ratings},t={...ratingTimes};for(const [k,v] of Object.entries(incoming.ratings)){if(!r[k]||(incoming.ratingTimes[k]||0)>(t[k]||0)){r[k]=v;t[k]=incoming.ratingTimes[k]||0;}}result={...now,ratings:r,ratingTimes:t,favorites:[...new Map([...incoming.favorites,...now.favorites].map(f=>[f.id,f])).values()],reviewDismissed:[...new Set([...now.reviewDismissed,...incoming.reviewDismissed])]};}protectRecords();localStorage.setItem(KEY,JSON.stringify(result));location.reload();}
$('exportBackup').onclick=()=>{try{const now=new Date(),blob=new Blob([JSON.stringify({format:'hanja-study',version:1,createdAt:now.toISOString(),data:snapshot()},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='hanja-backup-'+now.toISOString().replace(/[:.]/g,'-')+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);localStorage.setItem(BACKUP_META,JSON.stringify({...backupMeta(),last:now.toISOString()}));syncBackup();$('backupStatus').textContent=`백업 저장 요청: 모름 ${Object.values(ratings).filter(v=>v==='unknown').length}개 · 앎 ${Object.values(ratings).filter(v=>v==='known').length}개 · 즐겨찾기 ${favorites.size}개. 파일 저장 여부를 확인해 주세요.`;}catch(e){$('backupStatus').textContent=e.message;}};
$('importBackup').onclick=()=>$('backupFile').click();$('backupFile').onchange=async()=>{try{const f=$('backupFile').files[0];if(!f)return;if(f.size>10000000)throw Error('백업 파일이 너무 커요.');const raw=await f.text(),d=validatedBackup(raw),merge=$('backupMode').value==='merge';if(confirm(`모름 ${Object.values(d.ratings).filter(v=>v==='unknown').length}개, 앎 ${Object.values(d.ratings).filter(v=>v==='known').length}개, 즐겨찾기 ${d.favorites.length}개를 ${merge?'병합':'복원'}할까요? 현재 기록의 복구용 사본을 저장합니다.`))applyBackup(raw,merge);}catch(e){$('backupStatus').textContent=e.message;}finally{$('backupFile').value='';}};
$('recoverBackup').onclick=()=>{try{const raw=localStorage.getItem(RECOVERY);if(raw&&confirm('직전 초기화 또는 복원 이전 기록으로 돌아갈까요?'))applyBackup(raw,false);}catch(e){$('backupStatus').textContent=e.message;}};
$('backupReminder').onchange=()=>{try{localStorage.setItem(BACKUP_META,JSON.stringify({...backupMeta(),reminder:$('backupReminder').checked}));syncBackup();}catch(e){$('backupStatus').textContent=e.message;}};
