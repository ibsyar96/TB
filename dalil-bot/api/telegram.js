
import {timingSafeEqual} from 'node:crypto';
import {findEntries,loadDalil,formatDalil} from '../lib/dalil.js';
import {answerKnowledge,loadKnowledge} from '../lib/eztajwid.js';
const HELP='📖 EZTAJWID\n\nTanya tentang tajwid dengan nama hukum, huruf atau keadaan bacaan. Contohnya:\n• nun mati jumpa ب\n• di mana makhraj Jim?\n• maksud waqaf\n• /dalil ikhfa\n\nArahan: /start /bantuan /kategori /sumber\n\nRekod kitab yang sudah disemak dinyatakan bersama bab dan halaman. Petikan Arab hanya dipaparkan apabila disahkan.';
function verify(a,b){if(!a||!b)return false;const aa=Buffer.from(String(a)),bb=Buffer.from(String(b));return aa.length===bb.length&&timingSafeEqual(aa,bb);}
async function send(token,chatId,text){
 const r=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{
 method:'POST',headers:{'content-type':'application/json'},
 body:JSON.stringify({chat_id:chatId,text:text.slice(0,4000),link_preview_options:{is_disabled:true}}),
 signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw Error('TELEGRAM_SEND_'+r.status);
}
export default async function handler(req,res){
 if(req.method!=='POST')return res.status(405).json({error:'Kaedah permintaan tidak disokong'});
 const token=process.env.TELEGRAM_BOT_TOKEN,secret=process.env.TELEGRAM_WEBHOOK_SECRET;
 if(!token||!secret)return res.status(503).json({error:'Sambungan Telegram belum dikonfigurasi'});
 if(!verify(req.headers['x-telegram-bot-api-secret-token'],secret))return res.status(403).json({error:'Akses tidak dibenarkan'});
 const msg=req.body?.message;
 if(!msg?.chat?.id||typeof msg.text!=='string')return res.status(200).json({ok:true,ignored:true});
 const chat=msg.chat.id,txt=msg.text.trim().slice(0,120),cmd=txt.split(' ')[0].toLowerCase().split('@')[0];
 try{
  if(['/start','/bantuan','/help'].includes(cmd))await send(token,chat,HELP);
  else if(cmd==='/sumber')await send(token,chat,'📚 Sumber: Al-Muqaddimah al-Jazariyyah (Ibn al-Jazari), Tuhfatul Atfal (al-Jamzuri), dan Panduan Tahsin Tilawah Al-Qur’an & Ilmu Tajwid (Dr. H. Ahmad Annuri). Jawapan berdasarkan kitab menyatakan bab dan halaman. Liputan kitab masih berperingkat; /kategori menunjukkan jumlah rekod semasa. Matan ulama bukan hadis.');
  else{
   // Existing slash commands keep their matan search. Ordinary questions use the
   // reviewed book corpus first, then the existing matan search if no record fits.
   if(!txt.startsWith('/')){
    const answer=answerKnowledge(await loadKnowledge(),txt);
    if(answer.found || answer.needs_clarification){
     await send(token,chat,answer.text);
     return res.status(200).json({ok:true,record_id:answer.record_id||null});
    }
    if(!/\b(?:dalil|matan|makhraj|sifat|tajwid)\b/i.test(txt)){
     await send(token,chat,answer.text);
     return res.status(200).json({ok:true,record_id:null});
    }
   }
   let entries=[];
   try{entries=await loadDalil();}
   catch(databaseError){
    console.error('EZTAJWID_MATAN_DATABASE_ERROR',JSON.stringify({message:databaseError.message,command:cmd,update_id:req.body?.update_id||null}));
    if(cmd==='/kategori'){
     const book=(await loadKnowledge()).facts;
     await send(token,chat,'📚 REKOD TERSEDIA\n\nKitab Ahmad Annuri: '+book.length+' rekod berperingkat (belum meliputi semua halaman)\nMatan tajwid, makhraj dan sifat: sementara tidak dapat disemak. Cuba lagi sebentar nanti.');
     return res.status(200).json({ok:true,book_records:book.length,matan_unavailable:true});
    }
    throw databaseError;
   }
   if(cmd==='/kategori'){
    const n={tajwid:0,makhraj:0,sifat:0};for(const e of entries){if(e.category in n)n[e.category]++;}
    const book=(await loadKnowledge()).facts;
    await send(token,chat,'📚 REKOD TERSEDIA\n\nKitab Ahmad Annuri: '+book.length+' rekod berperingkat (belum meliputi semua halaman)\nMatan tajwid: '+n.tajwid+'\nMatan makhraj: '+n.makhraj+'\nMatan sifat: '+n.sifat+(entries.some(e=>e.data_status==='salinan_tersimpan')?'\n\nMatan kini dibaca daripada salinan bersumber dalam projek kerana pangkalan utama tidak dapat dicapai.':'')+'\n\nCuba: nun mati jumpa ب, makhraj ض, /dalil ikhfa.');
   }else{
    const search=txt.replace(/^\/dalil(?:@\w+)?\s*/i,'').replace(/^\/(makhraj|tajwid|sifat)(?:@\w+)?\s*/i,'$1 ');
    const found=findEntries(entries,search,3);
    if(!found.length)await send(token,chat,'Saya belum ada rekod yang disemak untuk soalan ini. Cuba nyatakan hukum, huruf atau keadaan bacaan dengan lebih khusus. Saya tidak akan meneka dalil atau halaman.\n\n'+HELP);
    else for(const e of found)await send(token,chat,formatDalil(e));
   }
  }
  return res.status(200).json({ok:true});
 }catch(e){
  console.error('EZTAJWID_TELEGRAM_ERROR',JSON.stringify({message:e.message,command:cmd,update_id:req.body?.update_id||null}));
  if(!String(e.message).startsWith('TELEGRAM_SEND_')){
   try{await send(token,chat,'Maaf, carian tergendala sementara. Cuba lagi sebentar nanti. Ralat ini telah direkodkan.');return res.status(200).json({ok:false,error:'Carian tergendala'});}
   catch(sendError){console.error('EZTAJWID_ERROR_REPLY',sendError.message);}
  }
  return res.status(503).json({error:'Sementara gagal memproses mesej'});
 }
}
