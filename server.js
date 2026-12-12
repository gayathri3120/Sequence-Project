const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{WebSocketServer}=require('ws');
const FILES={'/':['index.html','text/html'],'/client.js':['client.js','text/javascript'],'/style.css':['style.css','text/css']};
const server=http.createServer((q,r)=>{const f=FILES[q.url.split('?')[0]];if(!f){r.writeHead(404);return r.end();}
 r.writeHead(200,{'Content-Type':f[1]+'; charset=utf-8'});fs.createReadStream(path.join(__dirname,f[0])).pipe(r);});
const BOARD="** TS QS KS AS 2D 3D 4D 5D ** 9S TH 9H 8H 7H 6H 5H 4H 3H 6D 8S QH 7D 8D 9D TD QD KD 2H 7D 7S KH 6D 2C AH KH QH AD 2S 8D 6S AH 5D 3C 4H 3H TH AC 3S 9D 5S 2C 4D 4C 5H 2H 9H KC 4S TD 4S 3C 3D 5C 6H 7H 8H QC 5S QD 3S 4C 2D 6C 7C 8C 9C TC 6S KD 2S 5C AS KS QS TS 9S 8S 7S AD ** 6C 7C 8C 9C TC QC KC AC **".split(' ');
const TEAMS=['blue','purple','pink'],DEAL={2:7,3:6,4:6,6:5,8:4,9:4,10:3,12:3},COUNTS={2:[2,4,6,8,10,12],3:[3,6,9,12]};
const rooms=new Map(),now=()=>Date.now(),rid=()=>crypto.randomBytes(4).toString('hex');
const nice=c=>(c[0]=='T'?'10':c[0])+{S:'♠',H:'♥',D:'♦',C:'♣'}[c[1]];
const corner=i=>BOARD[i]=='**',wild=c=>c=='JD'||c=='JC',oneEye=c=>c=='JS'||c=='JH';
const away=m=>!m.bot&&(m.left||!m.ws||m.hidden),mark=m=>{m.since=away(m)?m.since||now():0;};
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=crypto.randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;}
function draw(g){if(!g.deck.length){g.deck=shuffle(g.discard);g.discard=[];}return g.deck.pop();}
const locked=(g,i)=>g.lines.some(l=>l.cells.includes(i));
function targets(g,card,team){return BOARD.map((c,i)=>i).filter(i=>!corner(i)&&(oneEye(card)?g.board[i]&&g.board[i]!=team&&!locked(g,i):!g.board[i]&&(wild(card)||BOARD[i]==card)));}
const DIRS=[[0,1],[1,0],[1,1],[1,-1]];
function at(i,d,k){const r=(i/10|0)+d[0]*k,c=i%10+d[1]*k;return r<0||r>9||c<0||c>9?-1:r*10+c;}
function findLines(g,i,team){for(const d of DIRS){const run=[i];for(const s of [-1,1])for(let k=1;;k++){const j=at(i,d,k*s);if(j<0||!(corner(j)||g.board[j]==team))break;s<0?run.unshift(j):run.push(j);}
 for(let a=0;a+5<=run.length;a++){const w=run.slice(a,a+5);if(g.lines.every(l=>l.team!=team||l.cells.filter(x=>w.includes(x)).length<2))g.lines.push({team,cells:w});}}}
function value(g,i,team,scale){let v=0;for(const d of DIRS)for(let a=-4;a<=0;a++){const w=[0,1,2,3,4].map(k=>at(i,d,a+k));if(w.includes(-1))continue;
 let n=0,ok=true;for(const j of w){if(j==i)continue;if(corner(j)||g.board[j]==team)n++;else if(g.board[j])ok=false;}if(ok)v+=scale[n];}return v;}
function botMove(r,seat){const g=r.game,hard=r.cfg.bot=='hard',opp=[...new Set(g.seats.map(s=>s.team))].filter(t=>t!=seat.team),moves=[];
 seat.hand.forEach((card,c)=>{for(const i of targets(g,card,seat.team)){
  const block=Math.max(...opp.map(t=>value(g,i,t,[0,2,12,70,600])));let v;
  if(oneEye(card))v=Math.max(...opp.map(t=>g.board[i]==t?value(g,i,t,[0,2,14,90,700]):0))-(hard?60:20);
  else v=value(g,i,seat.team,[1,4,18,90,2000])+block*(hard?1:.5)-(wild(card)?(hard?90:30):0);
  moves.push({c,i,v:v+Math.random()*(hard?2:20)});}});
 return moves.sort((a,b)=>b.v-a.v)[0];}
function log(g,k,text,i){g.log.push({k,text,i});}
function finish(r,winner){const g=r.game;g.over=true;g.winner=winner;r.members=r.members.filter(m=>!m.left||m.ws);r.members.forEach(m=>m.left=false);passHost(r);}
function beginTurn(r){const g=r.game;for(let n=0;n<g.seats.length;n++){const s=g.seats[g.turn];
  const d=s.hand.findIndex(c=>c[0]!='J'&&BOARD.every((b,i)=>b!=c||g.board[i]));
  if(d>=0){const card=s.hand.splice(d,1)[0];g.discard.push(card);s.last=card;s.hand.push(draw(g));log(g,'swap',`${s.m.name} swapped a dead ${nice(card)}`);}
  if(s.hand.some(c=>targets(g,c,s.team).length)){g.turnAt=now();return;}
  g.turn=(g.turn+1)%g.seats.length;}
 finish(r,null);}
function play(r,c,i){const g=r.game,s=g.seats[g.turn],card=s.hand[c];
 if(!card||!targets(g,card,s.team).includes(i))return;
 const where=`at row ${(i/10|0)+1}, column ${i%10+1}`;s.hand.splice(c,1);g.discard.push(card);s.last=card;
 if(oneEye(card)){log(g,'remove',`${s.m.name} (${s.team}) used ${nice(card)} to remove a ${g.board[i]} chip ${where}`,i);g.board[i]=null;}
 else{g.board[i]=s.team;log(g,'place',`${s.m.name} (${s.team}) played ${nice(card)} ${where}`,i);
  const before=g.lines.length;findLines(g,i,s.team);if(g.lines.length>before)log(g,'seq',`${s.team} completed a sequence!`,i);}
 const next=draw(g);if(next)s.hand.push(next);g.last=i;
 if(g.lines.filter(l=>l.team==s.team).length>=r.cfg.seqs)return finish(r,s.team);
 g.turn=(g.turn+1)%g.seats.length;beginTurn(r);}
function start(r){const P=r.members.filter(m=>!m.spec),per=P.length/r.cfg.teams,teams=TEAMS.filter(t=>P.some(m=>m.team==t));
 if(P.length!=r.cfg.players||teams.length!=r.cfg.teams||teams.some(t=>P.filter(m=>m.team==t).length!=per))return `Need ${r.cfg.players} players split equally into ${r.cfg.teams} teams.`;
 const deck=[];for(let n=0;n<2;n++)for(const a of 'A23456789TJQK')for(const b of 'SHDC')deck.push(a+b);shuffle(deck);
 const groups=teams.map(t=>P.filter(m=>m.team==t)),seats=[];
 for(let i=0;i<per;i++)for(const gr of groups)seats.push({m:gr[i],team:gr[i].team,hand:deck.splice(0,DEAL[P.length])});
 r.game={deck,discard:[],board:Array(100).fill(null),lines:[],seats,turn:crypto.randomInt(seats.length),log:[],over:false};
 r.members.forEach(m=>m.back=false);beginTurn(r);}
function passHost(r){const ok=r.members.filter(m=>!m.bot&&!away(m));const h=r.members.find(m=>m.id==r.host);
 if((!h||h.left||(away(h)&&now()-h.since>30000))&&ok.length)r.host=ok[0].id;}
const present=g=>g.seats.some(s=>!s.m.bot&&!away(s.m));
function forcer(r){const g=r.game,cur=g.seats[g.turn].m;if(cur.bot||away(cur)||now()-g.turnAt<120000)return null;
 return cur.id!=r.host?r.host:(r.members.find(m=>!m.bot&&!away(m)&&m!=cur)||{}).id;}
function view(r,me){const g=r.game,info=m=>({id:m.id,name:m.name,team:m.team,bot:m.bot,spec:m.spec,away:away(m)});
 const v={t:'state',code:r.code,cfg:r.cfg,host:r.host,you:info(me),members:r.members.map(info),chat:r.chat,running:!!g&&!g.over,game:null};
 if(g&&!me.back){const mine=g.seats.find(s=>s.m===me);
  v.game={board:g.board,lines:g.lines.flatMap(l=>l.cells),turn:g.turn,seats:g.seats.map(s=>({...info(s.m),team:s.team,last:s.last})),hand:mine&&!me.left?mine.hand:null,
  need:r.cfg.seqs,score:Object.fromEntries(g.seats.map(s=>[s.team,g.lines.filter(l=>l.team==s.team).length])),over:g.over,winner:g.winner,last:g.last,log:g.log,paused:!g.over&&!present(g),force:!g.over&&forcer(r)==me.id};}
 return v;}
const send=(ws,o)=>ws.readyState==1&&ws.send(JSON.stringify(o));
function sync(r){for(const m of r.members)if(m.ws){const s=JSON.stringify(view(r,m));if(s!==m.sent&&m.ws.readyState==1){m.sent=s;m.ws.send(s);}}}
function add(r,o){const m={id:rid(),team:null,spec:false,bot:false,back:true,hidden:false,since:0,...o};r.members.push(m);return m;}
function cfg(c,old){const teams=c.teams==3?3:2;let players=+c.players;if(!COUNTS[teams].includes(players))players=COUNTS[teams][teams==2?1:1];
 let seqs=Math.min(4,Math.max(1,Math.round(+c.seqs)||(teams==2?2:1)));if(old&&old.teams!=teams)seqs=teams==2?2:1;
 return {teams,players,seqs,bot:c.bot=='hard'?'hard':'medium'};}
function handle(ws,d){const token=String(d.token||'').slice(0,40),name=String(d.name||'').trim().slice(0,16)||'Player';
 if(d.t=='create'||d.t=='join'){if(!token)return;let r;
  if(d.t=='create'){let code;do code=Array.from({length:4},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('');while(rooms.has(code));
   r={code,cfg:cfg(d.cfg||{}),members:[],chat:[],game:null,seen:now()};rooms.set(code,r);}
  else r=rooms.get(String(d.code||'').toUpperCase().trim());
  if(!r)return send(ws,{t:'home',error:'No room with that code. It may have expired.'});
  let m=r.members.find(x=>x.token===token);const running=r.game&&!r.game.over;
  if(running&&(!m&&d.mode!='watch'||m&&m.left&&d.mode!='rejoin'&&d.mode!='watch'))return send(ws,{t:'choose',code:r.code,rejoin:!!m});
  if(!m)m=add(r,{token,name,spec:running||r.members.filter(x=>!x.spec).length>=r.cfg.players});
  if(m.ws&&m.ws!==ws){send(m.ws,{t:'home',error:'This game was opened in another tab.',keep:true});m.ws.who=null;}
  if(running&&!r.members.some(x=>x===m&&x.ws))m.back=false;m.ws=ws;m.left=m.left&&d.mode=='watch';m.hidden=!!d.hidden;m.sent='';mark(m);ws.who={r,m};if(!r.host)r.host=m.id;passHost(r);return sync(r);}
 if(!ws.who)return;const {r,m}=ws.who,g=r.game,running=g&&!g.over,host=m.id==r.host,other=r.members.find(x=>x.id===d.id);
 if(d.t=='vis'){m.hidden=!!d.hidden;mark(m);}
 else if(d.t=='chat'){const text=String(d.text||'').trim().slice(0,200);if(text){r.chat.push({name:m.name,team:m.team,text});r.chat=r.chat.slice(-60);}}
 else if(d.t=='leave'){if(running&&g.seats.some(s=>s.m===m)){m.left=true;m.ws=null;mark(m);}else r.members=r.members.filter(x=>x!==m);ws.who=null;send(ws,{t:'home'});passHost(r);}
 else if(d.t=='play'&&running&&g.seats[g.turn].m===m&&!m.left&&present(g))play(r,d.c|0,d.i|0);
 else if(d.t=='force'&&running&&forcer(r)==m.id){const b=botMove(r,g.seats[g.turn]);if(b)play(r,b.c,b.i);}
 else if(d.t=='back'&&g&&g.over)m.back=true;
 else if(!running){
  if(d.t=='team'&&TEAMS.includes(d.team)){const who=host&&other?other:m,P=r.members.filter(x=>!x.spec&&x!==who),used=new Set(P.map(x=>x.team).filter(Boolean));
   if(who.spec&&P.length>=r.cfg.players)return send(ws,{t:'error',error:'The room is full.'});
   if(!host&&(P.filter(x=>x.team==d.team).length>=r.cfg.players/r.cfg.teams||!used.has(d.team)&&used.size>=r.cfg.teams))return send(ws,{t:'error',error:'That team is not open.'});
   who.team=d.team;who.spec=false;}
  else if(host&&d.t=='cfg')r.cfg=cfg(d.cfg||{},r.cfg);
  else if(host&&d.t=='bot'&&TEAMS.includes(d.team)&&r.members.filter(x=>!x.spec).length<r.cfg.players){const n=['Robo','Chip','Ace','Dot','Max','Bolt','Pip','Zed','Nova','Rex','Juno','Kit'].find(n=>!r.members.some(x=>x.name==n+' (bot)'));add(r,{name:n+' (bot)',bot:true,team:d.team});}
  else if(host&&d.t=='kick'&&other&&other!==m){if(other.ws){send(other.ws,{t:'home',error:'The host removed you from the room.'});other.ws.who=null;}r.members=r.members.filter(x=>x!==other);}
  else if(host&&d.t=='start'){const e=start(r);if(e)return send(ws,{t:'error',error:e});}
 }
 sync(r);}
new WebSocketServer({server,maxPayload:4000}).on('connection',ws=>{ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('error',()=>{});
 ws.on('message',x=>{try{handle(ws,JSON.parse(x));}catch(e){console.error(e);}});
 ws.on('close',()=>{const w=ws.who;if(w&&w.m.ws===ws){w.m.ws=null;mark(w.m);sync(w.r);}});
 const ping=setInterval(()=>{if(!ws.alive)return ws.terminate();ws.alive=false;ws.ping();},15000);ws.on('close',()=>clearInterval(ping));});
setInterval(()=>{for(const [code,r] of rooms){try{if(r.members.some(m=>m.ws))r.seen=now();else if(now()-r.seen>3600000){rooms.delete(code);continue;}
 passHost(r);const g=r.game;
 if(g&&!g.over&&present(g)){const s=g.seats[g.turn],m=s.m,quick=m.bot||m.left;
  if(quick?now()-g.turnAt>1500:away(m)&&now()-Math.max(m.since,g.turnAt)>30000){const b=botMove(r,s);if(b)play(r,b.c,b.i);}}
 sync(r);}catch(e){console.error(e);}}},1000);
server.listen(process.env.PORT||3000,()=>console.log('Sequence running'));
