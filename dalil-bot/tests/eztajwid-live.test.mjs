import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/telegram.js';
import {answerKnowledge,loadKnowledge} from '../lib/eztajwid.js';

const corpus=await loadKnowledge();
const originalFetch=globalThis.fetch;
const originalEnv={token:process.env.TELEGRAM_BOT_TOKEN,secret:process.env.TELEGRAM_WEBHOOK_SECRET,url:process.env.SUPABASE_URL,key:process.env.SUPABASE_PUBLISHABLE_KEY};
process.env.TELEGRAM_BOT_TOKEN='test-only-token';
process.env.TELEGRAM_WEBHOOK_SECRET='test-only-secret';
process.env.SUPABASE_URL='https://example.invalid';
process.env.SUPABASE_PUBLISHABLE_KEY='test-only-key';
const entries=[{
 slug:'ikhfa',category:'tajwid',topic:'Ikhfa haqiqi',aliases:['ikhfa'],verification_status:'reviewed',
 arabic_text:'صِفْ ذَا ثَنَا',meaning_ms:'Lima belas huruf',source_title:'تحفة الأطفال',
 source_author:'الجمزوري',source_verse:'16',source_url:'https://example.invalid/source'
}];
const calls=[];
let databaseUnavailable=false;
globalThis.fetch=async (url,options={})=>{
 const u=String(url);
 if(u.startsWith('https://api.telegram.org/bot')){
  calls.push({method:u.split('/').at(-1),payload:JSON.parse(options.body)});
  return {ok:true,status:200,json:async()=>({ok:true})};
 }
 if(u.startsWith('https://example.invalid/rest/v1/')){
  if(databaseUnavailable)throw Error('fetch failed');
  return {ok:true,status:200,json:async()=>entries};
 }
 throw Error('Unexpected network call');
};
async function ask(text){
 calls.length=0;
 const req={method:'POST',headers:{'x-telegram-bot-api-secret-token':'test-only-secret'},body:{message:{chat:{id:123,type:'private'},text}}};
 const res={status(code){this.code=code;return this},json(body){this.body=body;return this}};
 await handler(req,res);
 return {res,calls:[...calls]};
}

test('three Jim spellings reach one checked book record, without an image',async()=>{
 for(const q of ['Di mana makhraj Jim?','Jeem keluar kat mana?','مخرج الجيم']){
  const {res,calls}=await ask(q);
  assert.equal(res.code,200);assert.equal(res.body.record_id,'annuri-p139-0038');
  assert.deepEqual(calls.map(x=>x.method),['sendMessage']);
  const text=calls[0].payload.text;
  assert.match(text,/وَسَطُ اللِّسَانِ/);assert.match(text,/Terjemahan:/);
  assert.match(text,/Ahmad Annuri/);assert.match(text,/hlm\. 139/);
 }
});
test('other letter and another chapter answer with their verified available content',async()=>{
 const qaf=await ask('Di mana makhraj Qaf?');
 assert.equal(qaf.res.body.record_id,'annuri-p138-0036');
 assert.match(qaf.calls[0].payload.text,/hlm\. 138/);
 assert.doesNotMatch(qaf.calls[0].payload.text,/Kaedah Arab:|Sandaran \(/);
 const washal=await ask('Hamzah washal ketika mula dan sambung');
 assert.equal(washal.res.body.record_id,'annuri-p406-0046');
 assert.match(washal.calls[0].payload.text,/hlm\. 406/);
 assert.deepEqual(washal.calls.map(x=>x.method),['sendMessage']);
});
test('the current menu and explicit dalil command remain available',async()=>{
 const start=await ask('/start');assert.equal(start.res.code,200);
 assert.match(start.calls[0].payload.text,/\/start \/bantuan \/kategori \/sumber/);
 const category=await ask('/kategori');assert.match(category.calls[0].payload.text,/Matan tajwid: 1/);
 const dalil=await ask('/dalil ikhfa');assert.match(dalil.calls[0].payload.text,/📜 MATAN ARAB/);
 const source=await ask('/sumber');assert.match(source.calls[0].payload.text,/Ahmad Annuri/);
});
test('reviewed matan fallback and book count remain available when database is down',async()=>{
 databaseUnavailable=true;
 try{
  const category=await ask('/kategori');
  assert.equal(category.res.code,200);
  assert.match(category.calls[0].payload.text,/97 rekod berperingkat/);
  assert.match(category.calls[0].payload.text,/salinan bersumber/);
  const book=await ask('nun mati jumpa ب');
  assert.equal(book.res.body.record_id,'annuri-p234-0080');
  const dalil=await ask('/dalil ikhfa');
  assert.match(dalil.calls[0].payload.text,/📜 MATAN ARAB/);
  assert.match(dalil.calls[0].payload.text,/Salinan matan bersumber/);
  assert.doesNotMatch(dalil.calls.map(call=>call.payload.text).join('\n'),/📖 Iqlab/);
 }finally{databaseUnavailable=false;}
});
test('every checked fact and alternative spelling resolves to its own record',()=>{
 let checked=0;
 for(const fact of corpus.facts){
  for(const q of [fact.topik,...fact.kata_carian_alternatif]){
   assert.equal(answerKnowledge(corpus,q).record_id,fact.id,`Carian gagal: ${q}`);
   checked++;
  }
 }
 assert.equal(corpus.facts.length,97);
 assert.ok(checked>=380);
});
test('situational questions, unclear question, and unrelated question',async()=>{
 for(const [q,id] of [['nun mati jumpa ب','annuri-p234-0080'],['nun sakinah bertemu ba','annuri-p234-0080'],['mim mati jumpa ب','annuri-p244-0082'],['nun mati jumpa ت','annuri-p235-0081'],['nun mati bertemu jim','annuri-p235-0081'],['nun mati bertemu lam','annuri-p233-0097'],['nun mati bertemu mim','annuri-p231-0096'],['nun mati jumpa hamzah','annuri-p230-0079']]){
  const {res,calls}=await ask(q);assert.equal(res.body.record_id,id,q);
  assert.match(calls[0].payload.text,/Dr\. H\. Ahmad Annuri/);
 }
 const unclear=await ask('nun mati jumpa apa?');assert.match(unclear.calls[0].payload.text,/Huruf apa/);
 assert.equal(unclear.res.body.record_id,null);
 const context=await ask('Ra tebal ke nipis?');assert.match(context.calls[0].payload.text,/kalimah atau keadaan baris/);
 const unrelated=await ask('siapa presiden Malaysia?');assert.match(unrelated.calls[0].payload.text,/belum ada rekod/);
});
test('every chapter has a checked fact and a reader-friendly question',()=>{
 const questions=['apa itu al-Quran','apa itu tahsin','apa itu tajwid','tempo bacaan','istiazah','makhraj Jim','sifat huruf','iqlab','mim mati jumpa ب','mim tasydid','idgham','lam takrif','apa itu mad','huruf tebal','waqaf','qalqalah','sujud tilawah','hamzah washal','riwayat hafsh','dhabt'];
 for(let n=1;n<=20;n++){
  assert.ok(corpus.facts.some(f=>f.rujukan_kitab.bab.startsWith(`Bab ${n}:`)),`Bab ${n} tiada rekod`);
  const result=answerKnowledge(corpus,questions[n-1]);
  assert.ok(result.found,`Bab ${n}: ${questions[n-1]}`);
  assert.ok(result.reference?.muka_surat_cetak,`Bab ${n} tiada halaman`);
 }
});
test('all public visual assets are absent and never selected',()=>{
 for(const visual of corpus.visuals.values()){
  assert.equal(visual.boleh_dipapar_bot,false);
  assert.equal(visual.aset,null);
 }
 assert.equal(answerKnowledge(corpus,'Di mana makhraj Jim?').visual,null);
});
test.after(()=>{
 globalThis.fetch=originalFetch;
 for(const [key,value] of [['TELEGRAM_BOT_TOKEN',originalEnv.token],['TELEGRAM_WEBHOOK_SECRET',originalEnv.secret],['SUPABASE_URL',originalEnv.url],['SUPABASE_PUBLISHABLE_KEY',originalEnv.key]]){
  if(value===undefined)delete process.env[key];else process.env[key]=value;
 }
});
