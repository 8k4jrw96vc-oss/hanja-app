// v1.6 app data access layer. No UI, no external network, no mutation of source data.
// Place this module next to generated/ or pass a custom base URL.
export function createHanjaData({baseURL = new URL('./generated/', import.meta.url), fetcher = globalThis.fetch} = {}) {
  const root = new URL(baseURL, import.meta.url);
  const cache = new Map();
  const get = path => {
    if (!cache.has(path)) {
      const task = Promise.resolve().then(async () => {
        const res = await fetcher(new URL(path, root));
        if (!res.ok) throw new Error(`데이터 읽기 실패: ${path} (${res.status})`);
        return res.json();
      });
      cache.set(path, task);
      task.catch(() => { if (cache.get(path) === task) cache.delete(path); });
    }
    return cache.get(path);
  };
  const getMode = grade => {
    const g = String(grade).replace(/급$/, '');
    if (!['1','2','3'].includes(g)) throw new Error('1, 2, 3급 중 선택하세요.');
    return get(`data/mode-${g}.json`);
  };
  const lookup = (items, ids) => ids.map(id => {
    if (!Object.hasOwn(items,id)) throw new Error(`연결 ID 누락: ${id}`);
    return {id,...items[id]};
  });
  const examSort = grade => (a,b) => (b.frequency[grade]||0)-(a.frequency[grade]||0) || b.totalFrequency-a.totalFrequency || a.text.localeCompare(b.text,'ko');
  async function getDetails(card, {grade=card.mode}={}) {
    const {dictionary,exams} = await get(card.detailFile);
    const exam = lookup(exams, card.examIds).sort(examSort(String(grade).replace(/급$/, '')));
    const dict = lookup(dictionary, card.dictionaryIds);
    const examCandidates = exam.filter(x => x.policy==='일반 학습 후보');
    const examReview = exam.filter(x => ['참고·추가 검수','참고만'].includes(x.policy));
    const examHeld = exam.filter(x => ['뜻풀이 보류','학습 제외·보류'].includes(x.policy));
    const seen = new Set(examCandidates.map(x=>x.text+'\0'+(x.reading||x.dictionaryReading)));
    const dictionaryCandidates = [], dictionaryReview = [], dictionaryHeld = [];
    for (const w of dict) {
      if(w.policy==='hold') {dictionaryHeld.push(w);continue;}
      if(w.policy==='reference') {dictionaryReview.push(w);continue;}
      const key=w.text+'\0'+w.reading;
      if(!seen.has(key)) {dictionaryCandidates.push(w);seen.add(key);}
    }
    // Keep review and held arrays separate. The UI must not render held items as study cards.
    return {examCandidates,dictionaryCandidates,examReview,dictionaryReview,examHeld,dictionaryHeld};
  }
  async function getStroke(card) {
    if (!card.stroke) return null;
    const shard = await get(card.stroke.file);
    const entry=shard[card.stroke.key];
    if (!entry || entry.strokes.length!==card.strokes || entry.country.toUpperCase()!==card.stroke.country) throw new Error(`획순 연결 오류: ${card.char}`);
    return { ...entry, displayChar:card.char, sourceKey:card.stroke.sourceKey,
      viewBox:'0 0 1024 1024', outlineTransform:entry.flip?'matrix(1 0 0 -1 0 900)':'',
      // m = screen-direction coordinates; never flip medians.
      referenceOnly:true, countryNotice:entry.country!=='kr'?'타국 참고 획순 · 한국어문회 필순 미검증':'한국식 참고 획순 · 공식 필순 미검증'};
  }
  // Optional mismatched-count references are never returned by getStroke().
  async function getAlternativeStroke(card) {
    const ref=card.strokeAlternative;
    if (card.stroke || !ref) return null;
    const entry=(await get(ref.file))[ref.key];
    if (!entry || entry.char!==card.char || ref.sourceKey!==card.char || entry.countMismatch!==true || entry.dictionaryStrokes!==card.strokes || !Array.isArray(entry.strokes) || entry.strokes.length!==ref.strokeCount || entry.strokes.length===card.strokes || entry.country.toUpperCase()!==ref.country) throw new Error(`참고 획순 연결 오류: ${card.char}`);
    return {...entry,displayChar:card.char,sourceKey:ref.sourceKey,referenceOnly:true,viewBox:'0 0 1024 1024',outlineTransform:entry.flip?'matrix(1 0 0 -1 0 900)':''};
  }
  async function getExamHistory(text) {
    return (await get('data/exam-occurrences.json')).filter(x=>x['한자어']===text);
  }
  return {getManifest:()=>get('data/manifest.json'),getSearchVocabulary:()=>Promise.all([get('data/dictionary.json'),get('data/exam-words.json')]),getMode,getKghExtra:()=>get('data/kgh-extra.json'),getDetails,getStroke,getAlternativeStroke,getExamHistory,clearCache:()=>cache.clear()};
}
