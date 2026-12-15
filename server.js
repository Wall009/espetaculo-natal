const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000,CODE=process.env.ACCESS_CODE,DIR=process.env.DATA_DIR||'/data';
if(!CODE){console.error('Defina a variável ACCESS_CODE');process.exit(1)}
const FILE=path.join(DIR,'state.json'),TOKEN=crypto.createHmac('sha256',CODE).update('auto-de-natal').digest('hex');
// todas as falas em áudio, num arquivo só
const PACK=fs.readFileSync(path.join(__dirname,'public','falas.pack')),HL=PACK.readUInt32BE(0),IDX=JSON.parse(PACK.subarray(4,4+HL));
// vozes do Google (opcional): com GOOGLE_TTS_KEY o servidor gera os áudios e guarda em DATA_DIR/google
const KEY=(process.env.GOOGLE_TTS_KEY||'').trim(),GDIR=path.join(process.env.DATA_DIR||'/data','google'),GOOGLE={},G={total:0,erro:''};
const VOZES={'Narrador':'Charon','Narração (vídeo)':'Iapetus','Jesus':'Orus','José':'Achird','Pedro':'Puck','Pilatos':'Algieba','Herodes':'Algenib','Acaz':'Alnilam','Isaías':'Rasalgethi','Medo':'Enceladus','Anjo':'Umbriel','Pai':'Schedar','Soldado':'Fenrir','Soldado 1':'Fenrir','Soldado 2':'Sadachbia','Soldados':'Fenrir','Homem 1':'Zubenelgenubi','Povo':'Sadaltager',
 'Maria':'Leda','Esperança':'Aoede','Mulher sem esperança':'Kore','Mulher 1':'Despina','Mulher 2':'Erinome','Mulher com a filha':'Callirrhoe','Mãe 1':'Sulafat','Esposa':'Autonoe','1ª acusadora':'Zephyr','2ª acusadora':'Gacrux','3ª acusadora':'Pulcherrima'};
const frase=t=>(t===t.toUpperCase()?t.toLowerCase().replace(/(^|[.!?…]\s+)(\p{L})/gu,(m,a,b)=>a+b.toUpperCase()):t);
async function gerar(){
  const html=fs.readFileSync(path.join(__dirname,'public','index.html'),'utf8'),a=html.indexOf('const S=')+8;
  const S=JSON.parse(html.slice(a,html.indexOf(';\nconst BASE',a)));
  const falas=[['teste','Narrador','Teste de voz. Se você está ouvindo, está tudo certo.']];
  S.forEach((c,n)=>c.i.forEach((i,k)=>{if(i.x!==undefined)falas.push([(n+1)+'-'+k,i.w,i.x])}));
  G.total=falas.length;G.erro='';fs.mkdirSync(GDIR,{recursive:true});
  for(const [id,quem,texto] of falas){
    const voz='pt-BR-Chirp3-HD-'+(VOZES[quem]||'Charon'),txt=frase(texto);
    const f=path.join(GDIR,id+'-'+crypto.createHash('sha1').update(voz+txt).digest('hex').slice(0,10)+'.mp3');
    if(!fs.existsSync(f)){
      const r=await fetch('https://texttospeech.googleapis.com/v1/text:synthesize',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':KEY},signal:AbortSignal.timeout(90000),
        body:JSON.stringify({input:{text:txt},voice:{languageCode:'pt-BR',name:voz},audioConfig:{audioEncoding:'MP3',speakingRate:0.95}})});
      const d=await r.json();
      if(!r.ok||!d.audioContent)throw new Error(r.status+' '+(d.error?.message||'resposta sem áudio')+' (fala '+id+')');
      fs.writeFileSync(f+'.tmp',Buffer.from(d.audioContent,'base64'));fs.renameSync(f+'.tmp',f);
      await new Promise(ok=>setTimeout(ok,400));
    }
    GOOGLE[id]=f;
  }
  console.log('Vozes do Google prontas: '+G.total);
}
function iniciarVozes(){if(KEY)gerar().catch(e=>{G.erro=e.message;console.error('Vozes do Google:',e.message);setTimeout(iniciarVozes,6e5)})}
const PAGE=fs.readFileSync(path.join(__dirname,'public','index.html'));
let st={v:0,scene:0,done:{},learn:{},extra:{},notices:[],cast:{},custom:[],audio:{},edits:{},added:[]};
try{st={...st,...JSON.parse(fs.readFileSync(FILE,'utf8'))}}catch(e){}
const AUD=path.join(DIR,'audio');fs.mkdirSync(AUD,{recursive:true});
const LINE=/^\d{1,2}-(\d{1,3}|n[a-z0-9]{6,20})$/,ORIG_ID=/^\d{1,2}-\d{1,3}$/;
const persist=()=>{fs.writeFileSync(FILE+'.tmp',JSON.stringify(st));fs.renameSync(FILE+'.tmp',FILE)};
const str=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n&&!['__proto__','constructor','prototype'].includes(s);
function apply(o){
  if((o.op==='done'||o.op==='learn')&&str(o.k,60)){if(o.v)st[o.op][o.k]=true;else delete st[o.op][o.k]}
  else if(o.op==='scene'&&Number.isInteger(o.n)&&o.n>=0&&o.n<=20)st.scene=o.n;
  else if(o.op==='addTask'&&str(o.p,30)&&str(o.id,30)&&str(o.t,200)){const l=st.extra[o.p]||(st.extra[o.p]=[]);if(l.length<60&&!l.some(x=>x.id===o.id))l.push({id:o.id,n:Number(o.n)||1,t:o.t})}
  else if(o.op==='delTask'&&str(o.p,30))st.extra[o.p]=(st.extra[o.p]||[]).filter(x=>x.id!==o.id);
  else if(o.op==='notice'&&str(o.id,30)&&str(o.by,30)&&str(o.text,300)){if(!st.notices.some(x=>x.id===o.id))st.notices=[{id:o.id,by:o.by,text:o.text,at:Date.now()},...st.notices].slice(0,30)}
  else if(o.op==='delNotice')st.notices=st.notices.filter(x=>x.id!==o.id);
  else if(o.op==='cast'&&str(o.r,40)&&typeof o.n==='string'&&o.n.length<=100&&Object.keys(st.cast).length<200)st.cast[o.r]=o.n;
  else if(o.op==='role'&&str(o.r,40)){if(st.custom.length<60&&!st.custom.includes(o.r))st.custom.push(o.r)}
  else if(o.op==='delAudio'&&LINE.test(o.id)){delete st.audio[o.id];fs.rmSync(path.join(AUD,o.id),{force:true})}
  else if((o.op==='edit'||o.op==='off')&&LINE.test(o.id)){const a=st.added.find(a=>a.id===o.id);
    if(a){if(o.op==='edit'&&str(o.x,2500))a.x=o.x}
    else if(ORIG_ID.test(o.id)&&(st.edits[o.id]||Object.keys(st.edits).length<500)){const e={...st.edits[o.id]};
      if(o.op==='off'){if(o.v)e.off=true;else delete e.off}else if(o.x===null)delete e.x;else if(str(o.x,2500))e.x=o.x;
      if(e.x===undefined&&!e.off)delete st.edits[o.id];else st.edits[o.id]=e}}
  else if(o.op==='addLine'&&LINE.test(o.id)&&!ORIG_ID.test(o.id)&&Number.isInteger(o.s)&&o.s>=1&&o.s<=20&&str(o.w,40)&&str(o.x,2500)&&str(o.by,30)&&(o.after===''||LINE.test(o.after))){
    if(st.added.length<300&&!st.added.some(a=>a.id===o.id))st.added.push({id:o.id,s:o.s,after:o.after,w:o.w,x:o.x,by:o.by})}
  else if(o.op==='delLine'&&LINE.test(o.id)){const d=st.added.find(a=>a.id===o.id);if(d){st.added=st.added.filter(a=>a!==d);for(const a of st.added)if(a.after===o.id)a.after=d.after;delete st.audio[o.id];fs.rmSync(path.join(AUD,o.id),{force:true})}}
  else if(o.op==='reset'&&str(o.p,30)){for(const k in st.done)if(k.startsWith(o.p))delete st.done[k]}
}
const body=req=>new Promise((ok,no)=>{let b='';req.on('data',c=>{b+=c;if(b.length>20000){no();req.destroy()}});req.on('end',()=>ok(b))});
const login=msg=>`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icon-180.png"><meta name="theme-color" content="#8A3F24"><meta name="apple-mobile-web-app-capable" content="yes"><title>Auto de Natal</title><body style="background:#F0E8D5;color:#3D261C;font-family:system-ui;padding:32px 20px"><h1>Auto de Natal</h1><form method="post" action="/login"><label>Código do grupo<br><input name="c" type="password" required style="font-size:18px;padding:10px;width:100%;box-sizing:border-box;margin:8px 0"></label><button style="font-size:18px;padding:12px;width:100%;background:#9C4A2B;color:#FBF7EC;border:0;border-radius:10px">Entrar</button></form><p>${msg}</p>`;
let fails=0;setInterval(()=>fails=0,60000).unref();
http.createServer(async(req,res)=>{
  const send=(code,type,data,h={})=>{res.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store',...h});res.end(data)};
  try{
    const url=req.url.split('?')[0];
    if(req.method==='POST'&&url==='/login'){
      if(fails>30)return send(429,'text/html; charset=utf-8',login('Muitas tentativas. Aguarde um minuto.'));
      const c=new URLSearchParams(await body(req)).get('c');
      if(c!==CODE){fails++;return send(401,'text/html; charset=utf-8',login('Código incorreto.'))}
      return send(303,'text/plain','',{Location:'/','Set-Cookie':`adn=${TOKEN}; HttpOnly; SameSite=Lax; Path=/; Max-Age=5184000`})}
    const PUB={'/manifest.webmanifest':'application/manifest+json','/sw.js':'text/javascript','/icon-180.png':'image/png','/icon-192.png':'image/png','/icon-512.png':'image/png'};
    if(req.method==='GET'&&Object.hasOwn(PUB,url))return send(200,PUB[url],fs.readFileSync(path.join(__dirname,'public',url.slice(1))));
    const ok=(req.headers.cookie||'').split(/;\s*/).includes('adn='+TOKEN);
    if(!ok)return url.startsWith('/api')?send(401,'text/plain',''):send(200,'text/html; charset=utf-8',login(''));
    if(url==='/api/state'&&req.method==='GET')return send(200,'application/json',JSON.stringify(st));
    if(url==='/api/op'&&req.method==='POST'){
      if(!(req.headers['content-type']||'').startsWith('application/json'))return send(415,'text/plain','');
      apply(JSON.parse(await body(req)));st.v++;persist();return send(200,'application/json',JSON.stringify(st))}
    const m=url.match(/^\/(api\/)?audio\/(\d{1,2}-(?:\d{1,3}|n[a-z0-9]{6,20}))$/);
    if(m&&m[1]&&req.method==='POST'){
      const type=(req.headers['content-type']||'').slice(0,60);if(!/^audio\/[\w.+-]+(;[\w=,. -]*)?$/.test(type))return send(415,'text/plain','');
      const parts=[];let size=0;for await(const c of req){size+=c.length;if(size>6e6)return send(413,'text/plain','');parts.push(c)}
      if(!size)return send(400,'text/plain','');
      const used=fs.readdirSync(AUD).reduce((t,f)=>t+fs.statSync(path.join(AUD,f)).size,0);if(used>5e8)return send(507,'text/plain','');
      fs.writeFileSync(path.join(AUD,m[2]),Buffer.concat(parts));
      const by=(new URL(req.url,'http://x').searchParams.get('by')||'?').slice(0,30);
      const h=(new URL(req.url,'http://x').searchParams.get('h')||'').replace(/[^a-z0-9]/g,'').slice(0,12);
      st.audio[m[2]]={by,type,at:Date.now(),h};st.v++;persist();return send(200,'application/json','{}')}
    const t=url.match(/^\/tts\/(\d{1,2}-\d{1,3}|teste)\.mp3$/),tf=t&&IDX[t[1]];
    const rec=m&&!m[1]&&st.audio[m[2]];
    const g=t&&GOOGLE[t[1]];
    if(rec||tf){
      const buf=rec?fs.readFileSync(path.join(AUD,m[2])):g?fs.readFileSync(g):PACK.subarray(4+HL+tf[0],4+HL+tf[0]+tf[1]),type=rec?rec.type:'audio/mpeg',r=(req.headers.range||'').match(/^bytes=(\d*)-(\d*)$/);
      const h={'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'};
      if(r&&(r[1]||r[2])){const a=r[1]?+r[1]:Math.max(0,buf.length-+r[2]),z=r[1]&&r[2]?Math.min(+r[2],buf.length-1):buf.length-1;
        if(a>z)return send(416,'text/plain','',{'Content-Range':'bytes */'+buf.length});
        return send(206,type,buf.subarray(a,z+1),{...h,'Content-Range':`bytes ${a}-${z}/${buf.length}`})}
      return send(200,type,buf,h)}
    if(url==='/voz')return send(200,'text/plain; charset=utf-8',!KEY?'Sem chave GOOGLE_TTS_KEY: usando a voz simples.':`Vozes do Google: ${Object.keys(GOOGLE).length} de ${G.total} prontas.`+(G.erro?` Erro: ${G.erro}`:''));
    if(url==='/')return send(200,'text/html; charset=utf-8',PAGE,{'X-App':'1'});
    send(404,'text/plain','Não encontrado');
  }catch(e){console.error(e);if(!res.headersSent)send(400,'text/plain','Erro')}
}).listen(PORT,()=>{console.log('Auto de Natal na porta '+PORT);iniciarVozes()});
