import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join, dirname} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const wordsToIgnore = new Set(['di','mana','kat','ke','apa','apakah','bagaimana','macam','hukum','huruf','keluar','tentang','untuk','yang','dari','daripada','dan','pada','ketika','bacaan','boleh','tak','jelaskan','terangkan','sila','tolong','saya','aku','jumpa','bertemu','dengan','bila','kalau','cara','baca','dibaca','sebut','sebutan']);
const equivalent = new Map([
  ['nun sakinah','nun mati'],['nun sukun','nun mati'],['mim sakinah','mim mati'],['mim sukun','mim mati'],
  ['ba','ب'],['ta','ت'],['tha','ث'],['jim','ج'],['jeem','ج'],['dal','د'],['dhal','ذ'],['zal','ذ'],
  ['zai','ز'],['sin','س'],['syin','ش'],['sad','ص'],['sod','ص'],['dad','ض'],['dhad','ض'],
  ['to','ط'],['tho','ط'],['za','ظ'],['fa','ف'],['qaf','ق'],['kaf','ك'],['lam','ل'],
  ['wau','و'],['waw','و'],['ya','ي'],['hamzah','ء'],['ha','ه'],['ain','ع'],['kha','خ'],['ghain','غ'],
  ['pelafalan','sebutan'],['penjelasan','penerangan'],['ikhfa haqiqi','ikhfa hakiki'],
]);

export function normalizeQuery(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').toLowerCase().trim().replace(/\s+/g, ' ');
}
function canonical(value) {
  let q = normalizeQuery(value);
  for (const [from,to] of equivalent) q=q.replace(new RegExp(`(^| )${from}(?= |$)`,'g'),(_,space)=>space+to);
  return q;
}

export async function loadKnowledge() {
  const [factsRaw, visualsRaw] = await Promise.all([
    readFile(join(root, 'data/eztajwid-ilmu-dengan-visual.jsonl'), 'utf8'),
    readFile(join(root, 'data/eztajwid-visuals.jsonl'), 'utf8'),
  ]);
  const parse = (raw,name) => raw.split(/\r?\n/).flatMap((line,index) => {
    if (!line.trim()) return [];
    try { return [JSON.parse(line)]; }
    catch (error) { throw Error(`${name}: baris ${index+1}: ${error.message}`); }
  });
  const rows=parse(factsRaw,'ilmu');
  const facts=rows.filter(row=>row.jenis_rekod==='fakta');
  const ids=new Set();
  for(const fact of facts){
    if(!fact.id||ids.has(fact.id)||!fact.rujukan_kitab?.muka_surat_cetak||!fact.jawapan_ringkas_bm)throw Error(`Rekod ilmu tidak sah atau berulang: ${fact.id}`);
    ids.add(fact.id);
  }
  const visuals = new Map(parse(visualsRaw,'visual').filter(row => row.jenis_rekod === 'visual').map(row => [row.visual_id, row]));
  return {facts, visuals};
}

export function findKnowledge(facts, question) {
  const q = canonical(question);
  if (!q) return null;
  const situation=q.match(/(?:^| )(nun mati|tanwin|mim mati) (?:jumpa|bertemu) ([ء-ي]|mim|nun|ra)(?: |$)/);
  if(situation){
    const type=situation[1]==='mim mati'?'mim_mati':'nun_mati_tanwin';
    const letter={mim:'م',nun:'ن',ra:'ر'}[situation[2]]||situation[2];
    const rule=facts.find(f=>f.pola_situasi===type&&f.huruf_selepas?.includes(letter));
    if(rule)return rule;
  }
  const terms = q.split(' ').filter(w => !wordsToIgnore.has(w));
  if (!terms.length) return null;
  const focused = terms.join(' ');
  const ranked = facts.map(fact => {
    const title = canonical(fact.topik);
    const aliases = (fact.kata_carian_alternatif || []).map(canonical);
    const fields = [title, ...aliases];
    let score = 0;
    if (fields.includes(q)) score += 220;
    else if (fields.includes(focused)) score += 120;
    if (focused.length > 2 && fields.some(field => field.includes(focused))) score += 50;
    if (focused.length > 2 && fields.some(field => focused.includes(field) && field.length > 3)) score += 24;
    for (const term of terms) {
      if (aliases.includes(term) || title.split(' ').includes(term)) score += 24;
      else if ((term.length > 2 || /^[ء-ي]$/.test(term)) && fields.some(field => field.split(' ').includes(term))) score += 14;
    }
    // A one-word overlap must not turn a situational question into a different ruling.
    if (terms.some(t=>/^[ء-ي]$/.test(t)) && !fields.some(f=>terms.some(t=>/^[ء-ي]$/.test(t)&&f.split(' ').includes(t))))score=0;
    return {fact, score};
  }).filter(row => row.score >= 24).sort((a,b) => b.score-a.score || a.fact.id.localeCompare(b.fact.id));
  // A query containing multiple meaningful words must not match a record on one generic term alone.
  if (terms.length > 1 && ranked[0] && ranked[0].score < 45) return null;
  return ranked[0]?.fact || null;
}

function verified(source) {
  const status=source?.status_semakan || '';
  return /disahkan/i.test(status) && !/(?:belum|tidak|tak)\s+(?:\w+\s+){0,3}disahkan/i.test(status);
}

export function answerKnowledge(corpus, question) {
  const normalized=canonical(question);
  if (/^hukum (?:nun mati|tanwin|mim mati)$/.test(normalized))
    return {question,found:false,needs_clarification:true,text:'Huruf apa yang datang selepas nun mati, tanwin atau mim mati? Hukum bacaannya bergantung pada huruf selepasnya.',reference:null,visual:null};
  if (/\bmad\b/.test(normalized) && /\b(?:berapa|panjang)\b/.test(normalized) && !/\b(?:wajib|jaiz|asli|tabii|badal|lazim|arid|silah)\b/.test(normalized))
    return {question,found:false,needs_clarification:true,text:'Mad yang mana satu? Beritahu jenis mad atau contoh kalimah supaya saya boleh semak kadar panjangnya.',reference:null,visual:null};
  if (/\bra\b/.test(normalized) && /\b(?:tebal|nipis)\b/.test(normalized) && !/[ء-ي]/.test(normalized))
    return {question,found:false,needs_clarification:true,text:'Boleh beri kalimah atau keadaan baris dan waqaf bagi Ra itu? Bacaan tebal atau nipis bergantung pada keadaannya.',reference:null,visual:null};
  if (/\b(nun mati|tanwin|mim mati)\b/.test(normalized) && /\b(jumpa|bertemu)\b/.test(normalizeQuery(question)) && !normalized.split(' ').some(t=>/^[ء-ي]$/.test(t)) && !/\b(?:jumpa|bertemu)\s+(?:mim|nun|ra)\b/.test(normalized))
    return {question,found:false,needs_clarification:true,text:'Huruf apa yang datang selepas nun mati, tanwin atau mim mati? Beritahu huruf itu supaya saya boleh tentukan hukumnya.',reference:null,visual:null};
  const fact = findKnowledge(corpus.facts, question);
  if (!fact) return {question, found:false, record_id:null, text:'Saya belum ada rekod kitab yang disemak untuk soalan ini. Cuba sebut hukum atau huruf yang lebih khusus; saya tidak akan meneka dalil atau halaman.', reference:null, visual:null};
  const source = fact.rujukan_kitab;
  const supports = (fact.sandaran || []).filter(item => verified(item) && item.petikan_arab && item.terjemahan_bm && item.rujukan_asal);
  const principle = verified(fact.kaedah_arab) ? fact.kaedah_arab : null;
  const visual = (fact.visual_ids || []).map(id => corpus.visuals.get(id)).find(item =>
    item?.jenis_visual === 'tangkapan_layar_rajah_asal' &&
    item.status_izin_guna_semula === 'diluluskan' &&
    item.status_semakan_pengguna === 'diluluskan' && item.boleh_dipapar_bot === true &&
    typeof item.aset === 'string' && /^visuals\/[\w.-]+\.(png|svg)$/i.test(item.aset)) || null;
  const parts = [fact.jawapan_ringkas_bm];
  for (const item of supports) parts.push(`Sandaran (${item.jenis_sumber}): ${item.petikan_arab}\nTerjemahan: ${item.terjemahan_bm}\nSumber asal: ${item.rujukan_asal}`);
  if (!supports.length && principle) parts.push(`Kaedah Arab: ${principle.petikan}\nTerjemahan: ${principle.terjemahan_bm}\nNota: Kaedah ini disahkan pada halaman kitab; belum dipastikan sebagai bait matan literal.`);
  if (!supports.length && !principle) parts.push('Petikan Arab dan sandaran asal belum disahkan untuk rekod ini.');
  parts.push(`Rujukan: ${source.pengarang}, ${source.judul}, ${source.bab}, hlm. ${source.muka_surat_cetak}.`);
  return {question, found:true, record_id:fact.id, text:parts.join('\n\n'), reference:{bab:source.bab,muka_surat_cetak:source.muka_surat_cetak}, visual:visual ? {visual_id:visual.visual_id, asset:visual.aset} : null};
}
