import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join, dirname} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const wordsToIgnore = new Set(['di','mana','kat','ke','apa','apakah','bagaimana','macam','hukum','huruf','keluar','tentang','untuk','yang','dari','dan','pada','ketika','bacaan','boleh','tak','jelaskan','terangkan','sila','tolong','saya','aku']);

export function normalizeQuery(value) {
  return String(value || '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/ـ/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').toLowerCase().trim().replace(/\s+/g, ' ');
}

export async function loadKnowledge() {
  const [factsRaw, visualsRaw] = await Promise.all([
    readFile(join(root, 'data/eztajwid-ilmu-dengan-visual.jsonl'), 'utf8'),
    readFile(join(root, 'data/eztajwid-visuals.jsonl'), 'utf8'),
  ]);
  const parse = raw => raw.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
  const facts = parse(factsRaw).filter(row => row.jenis_rekod === 'fakta');
  const visuals = new Map(parse(visualsRaw).filter(row => row.jenis_rekod === 'visual').map(row => [row.visual_id, row]));
  return {facts, visuals};
}

export function findKnowledge(facts, question) {
  const q = normalizeQuery(question);
  if (!q) return null;
  const terms = q.split(' ').filter(w => !wordsToIgnore.has(w));
  if (!terms.length) return null;
  const focused = terms.join(' ');
  const ranked = facts.map(fact => {
    const title = normalizeQuery(fact.topik);
    const aliases = (fact.kata_carian_alternatif || []).map(normalizeQuery);
    const fields = [title, ...aliases];
    let score = 0;
    if (fields.includes(q) || fields.includes(focused)) score += 120;
    if (focused.length > 2 && fields.some(field => field.includes(focused))) score += 50;
    if (focused.length > 2 && fields.some(field => focused.includes(field) && field.length > 3)) score += 24;
    for (const term of terms) {
      if (aliases.includes(term) || title.split(' ').includes(term)) score += 24;
      else if (term.length > 2 && fields.some(field => field.split(' ').includes(term))) score += 14;
    }
    return {fact, score};
  }).filter(row => row.score >= 24).sort((a,b) => b.score-a.score || a.fact.id.localeCompare(b.fact.id));
  // A query containing multiple meaningful words must not match a record on one generic term alone.
  if (terms.length > 1 && ranked[0] && ranked[0].score < 45) return null;
  return ranked[0]?.fact || null;
}

function verified(source) {
  return /disahkan/i.test(source?.status_semakan || '');
}

export function answerKnowledge(corpus, question) {
  const fact = findKnowledge(corpus.facts, question);
  if (!fact) return {question, found:false, record_id:null, text:'Belum ada rekod yang disemak untuk soalan ini dalam pangkalan ilmu EZTajwid.', reference:null, visual:null};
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
  parts.push(`Rujukan: ${source.pengarang}, ${source.judul}, ${source.bab}, hlm. ${source.muka_surat_cetak}.`);
  return {question, found:true, record_id:fact.id, text:parts.join('\n\n'), reference:{bab:source.bab,muka_surat_cetak:source.muka_surat_cetak}, visual:visual ? {visual_id:visual.visual_id, asset:visual.aset} : null};
}
