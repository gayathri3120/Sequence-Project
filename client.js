const BOARD="** TS QS KS AS 2D 3D 4D 5D ** 9S TH 9H 8H 7H 6H 5H 4H 3H 6D 8S QH 7D 8D 9D TD QD KD 2H 7D 7S KH 6D 2C AH KH QH AD 2S 8D 6S AH 5D 3C 4H 3H TH AC 3S 9D 5S 2C 4D 4C 5H 2H 9H KC 4S TD 4S 3C 3D 5C 6H 7H 8H QC 5S QD 3S 4C 2D 6C 7C 8C 9C TC 6S KD 2S 5C AS KS QS TS 9S 8S 7S AD ** 6C 7C 8C 9C TC QC KC AC **".split(' ');
const TEAMS=['blue','purple','pink'],COUNTS={2:[2,4,6,8,10,12],3:[3,6,9,12]};
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
const get=k=>{try{return localStorage.getItem(k)||''}catch{return ''}},put=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const token=get('sq-token')||Math.random().toString(36).slice(2)+Date.now().toString(36);put('sq-token',token);
const nice=c=>(c[0]=='T'?'10':c[0])+{S:'♠',H:'♥',D:'♦',C:'♣'}[c[1]],red=c=>/[HD]/.test(c[1])?'red':'';
let ws,S,screen,card=null,cell=null,hl=null,zoom=1,tab='log',muted=get('sq-mute')=='1',seen=null,wasMine=false,code=get('sq-code'),replaced=false;
const send=o=>ws&&ws.readyState==1&&ws.send(JSON.stringify({token,name:get('sq-name'),...o}));
function connect(){ws=new WebSocket((location.protocol=='https:'?'wss://':'ws://')+location.host);
 ws.onopen=()=>{if(code)send({t:'join',code,hidden:document.hidden});else home();};
 ws.onclose=()=>{if(!replaced){toast('Reconnecting…');setTimeout(connect,1500);}};
 ws.onmessage=e=>{const d=JSON.parse(e.data);
  if(d.t=='state'){S=d;code=d.code;put('sq-code',code);render();}
  else if(d.t=='error')toast(d.error);
  else if(d.t=='choose')choose(d);
  else{if(d.keep)replaced=true;else{code='';put('sq-code','');}home();if(d.error)toast(d.error);}};}
document.addEventListener('visibilitychange',()=>send({t:'vis',hidden:document.hidden}));
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(tt);tt=setTimeout(()=>t.style.display='none',3000);}
const opts=(list,v)=>list.map(x=>`<option ${x==v?'selected':''}>${x}</option>`).join('');
function settings(c,dis){const f=(id,label,list,v)=>`<label class="row">${label}<select id="${id}" data-cfg ${dis?'disabled':''}>${opts(list,v)}</select></label>`;
 return f('teams','Number of teams',[2,3],c.teams)+f('players','Number of players',COUNTS[c.teams],c.players)+f('seqs','Sequences to win',[1,2,3,4],c.seqs)+f('bot','Bot difficulty',['medium','hard'],c.bot);}
const readCfg=()=>({teams:+$('#teams').value,players:+$('#players').value,seqs:+$('#seqs').value,bot:$('#bot').value});
function home(){screen='home';S=null;$('#top').textContent='';
 $('#app').innerHTML=`<div class="home"><div class="panel"><h3>Your nickname</h3><input id="name" maxlength="16" value="${esc(get('sq-name'))}" aria-label="Nickname"></div>
 <div class="panel"><h3>Join a room</h3><input id="code" maxlength="4" placeholder="Room code" aria-label="Room code"><button class="main" data-a="join">Join room</button></div>
 <div class="panel"><h3>Create a room</h3><div id="newcfg">${settings({teams:2,players:4,seqs:2,bot:'medium'})}</div><button class="main" data-a="create">Create room</button></div></div>`;}
function choose(d){screen='choose';$('#app').innerHTML=`<div class="home panel"><h3>A game is in progress in room ${esc(d.code)}</h3>${d.rejoin?`<button class="main" data-a="mode" data-v="rejoin" data-code="${d.code}">Rejoin</button>`:''}<button data-a="mode" data-v="watch" data-code="${d.code}">Watch game</button><button data-a="home">Back to lobby</button></div>`;}
const chat=()=>`<div class="panel"><h3>Chat</h3><div class="scroll" id="chat"></div><form id="chatform"><input id="msg" maxlength="200" placeholder="Message everyone" aria-label="Message"><button>Send</button></form></div>`;
function fill(id,html,stick){const e=$(id);if(!e||e.dataset.h===html)return;e.dataset.h=html;e.innerHTML=html;if(stick)e.scrollTop=e.scrollHeight;}
function render(){const g=S.game,want=g?'game':'room';
 if(screen!=want){screen=want;card=cell=hl=seen=null;wasMine=false;
  $('#app').innerHTML=g?`<div class="game"><div><div class="row"><b id="status"></b><span><button data-a="zoom" data-v="-1" aria-label="Zoom out">−</button> <button data-a="zoom" data-v="1" aria-label="Zoom in">+</button></span></div><div id="scroll"><div id="board"></div></div><div id="hand"></div><div id="actions" class="row"></div></div>
   <div class="side"><div class="tabs">${['log','chat','players'].map(t=>`<button data-a="tab" data-v="${t}">${t[0].toUpperCase()+t.slice(1)}</button>`).join('')}</div>
   <section id="s-players"><div class="panel" id="players"></div></section><section id="s-log"><div class="panel"><h3>Game log</h3><div class="scroll log" id="log"></div></div></section><section id="s-chat">${chat()}</section></div></div>`
  :`<div id="room"></div>${chat()}`;
  if(g)pinch();}
 $('#top').innerHTML=`Room <b>${S.code}</b>`;
 g?game():room();
 fill('#chat',S.chat.map(c=>`<div><b class="tag ${c.team||''}">${esc(c.name)}</b> ${esc(c.text)}</div>`).join(''),true);}
function room(){const host=S.you.id==S.host,per=S.cfg.players/S.cfg.teams;
 const who=m=>`<div class="row"><span>${esc(m.name)}${m.id==S.host?' (host)':''}${m.id==S.you.id?' (you)':''}${m.away?' (away)':''}</span>${host&&!S.running?`<span><select data-move="${m.id}" aria-label="Move ${esc(m.name)}"><option value="">Move…</option>${opts(TEAMS)}</select>${m.id!=S.you.id?` <button data-a="kick" data-v="${m.id}" aria-label="Remove">✕</button>`:''}</span>`:''}</div>`;
 const free=S.members.filter(m=>m.spec||!m.team);
 fill('#room',`<div class="panel"><h3>Room code: ${S.code}</h3>Share this code with friends.${S.running?' <b>A game is in progress; you are watching.</b>':''}${settings(S.cfg,!host||S.running)}</div>
 <div class="cols">${TEAMS.map(t=>{const l=S.members.filter(m=>!m.spec&&m.team==t);return `<div class="panel team ${t}"><h3>${t[0].toUpperCase()+t.slice(1)} (${l.length}/${per})</h3>${l.map(who).join('')}<div class="row"><button data-a="team" data-v="${t}">Join</button>${host?`<button data-a="bot" data-v="${t}">Add bot</button>`:''}</div></div>`}).join('')}</div>
 ${free.length?`<div class="panel"><h3>No team or watching</h3>${free.map(who).join('')}</div>`:''}
 <div class="row panel">${host?`<button class="main" data-a="start" ${S.running?'disabled':''}>Start game</button>`:'Waiting for the host to start.'}<button data-a="leave">Back to lobby</button></div>`);}
const mine=()=>{const g=S.game;return !g.over&&!g.paused&&g.hand&&g.seats[g.turn].id==S.you.id};
function legal(i){const g=S.game,c=g.hand[card],team=g.seats[g.turn].team;if(!c||BOARD[i]=='**')return false;
 if(c=='JS'||c=='JH')return g.board[i]&&g.board[i]!=team&&!g.lines.includes(i);
 return !g.board[i]&&(c=='JD'||c=='JC'||BOARD[i]==c);}
function game(){const g=S.game,cur=g.seats[g.turn];if(!mine())card=cell=null;
 $('#status').innerHTML=g.over?(g.winner?`<span class="tag ${g.winner}">${g.winner} team wins!</span>`:'Draw: no moves left'):g.paused?'Paused: all players are away':mine()?'<span class="jack">Your turn</span>':`${esc(cur.name)}’s turn <span class="tag ${cur.team}">${cur.team}</span>`;
 $('#board').style.setProperty('--z',zoom);
 fill('#board',BOARD.map((c,i)=>{const t=g.board[i],star=c=='**';return `<button class="cell ${star?'star':red(c)} ${cell===i?'sel':''} ${(hl??g.last)===i?'hl':''}" data-a="cell" data-v="${i}" aria-label="Row ${(i/10|0)+1} column ${i%10+1} ${star?'corner':nice(c)} ${t||''}">${star?'★':nice(c)}${t?`<span class="chip ${t} ${g.lines.includes(i)?'done':''}">${t=='pink'?'◆':t=='purple'?'▲':'●'}</span>`:''}</button>`}).join(''));
 fill('#hand',(g.hand||[]).map((c,i)=>`<button class="${red(c)} ${card===i?'on':''}" data-a="card" data-v="${i}">${nice(c)}</button>`).join('')||(g.hand?'':'You are watching. Hands are hidden.'));
 fill('#actions',(g.force?'<button data-a="force">Let a bot play this turn</button>':'')+(g.over?'<button class="main" data-a="back">Back to room</button><button data-a="leave">Back to lobby</button>':'<button data-a="leave">Leave game</button>'));
 fill('#players',`<h3>Players (${g.need} to win)</h3>`+Object.entries(g.score).map(([t,n])=>`<span class="tag ${t}">${t}: ${n}</span> `).join('')+g.seats.map((s,i)=>`<div class="row"><span>${i==g.turn?'▶ ':''}<b class="tag ${s.team}">${esc(s.name)}</b>${s.away?' (away)':''}</span><span>${s.last?'last card '+nice(s.last):''}</span></div>`).join(''));
 fill('#log',g.log.map(l=>`<div data-a="log" data-v="${l.i??''}">${esc(l.text)}</div>`).join(''),true);
 document.querySelectorAll('.side>section').forEach(s=>s.classList.toggle('show',s.id=='s-'+tab));
 if(seen!==null&&g.log.length>seen){const k=g.log.slice(seen).map(l=>l.k);
  if(k.includes('place'))sound('place');if(k.includes('remove'))sound('remove');sound('draw',.25);if(k.includes('seq'))sound('seq',.4);
  if(g.over&&g.winner)sound('win',.9);hl=null;}
 seen=g.log.length;if(mine()&&!wasMine)sound('turn',.6);wasMine=mine();}
let ac;function sound(k,delay=0){if(muted||!ac)return;const t=ac.currentTime+delay;
 const env=(node,at,dur,vol)=>{const g=ac.createGain();g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.001,at+dur);node.connect(g).connect(ac.destination);node.start(at);node.stop(at+dur);};
 const tone=(f,at,dur,vol=.2,type='sine')=>{const o=ac.createOscillator();o.type=type;o.frequency.value=f;env(o,at,dur,vol);};
 const noise=(f,at,dur,vol=.3)=>{const b=ac.createBuffer(1,ac.sampleRate*dur,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const s=ac.createBufferSource();s.buffer=b;const q=ac.createBiquadFilter();q.type='bandpass';q.frequency.value=f;s.connect(q);const g=ac.createGain();g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.001,at+dur);q.connect(g).connect(ac.destination);s.start(at);};
 if(k=='draw')noise(3500,t,.18,.25);
 if(k=='place'){noise(1800,t,.05,.6);tone(320,t,.09,.3,'triangle');}
 if(k=='remove'){noise(900,t,.25,.5);tone(140,t+.1,.12,.2,'triangle');}
 if(k=='seq')[880,1108,1318].forEach((f,i)=>tone(f,t+i*.12,.8));
 if(k=='turn')[0,.16].forEach(d=>{tone(170,t+d,.09,.4,'triangle');noise(500,t+d,.04,.3);});
 if(k=='win')for(let i=0;i<70;i++)noise(1200+Math.random()*2000,t+Math.random()*2,.05,.25);}
document.addEventListener('pointerdown',()=>{ac=ac||new (window.AudioContext||window.webkitAudioContext)();ac.resume();});
function pinch(){let start=0,z=1;const e=$('#scroll'),dist=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 e.addEventListener('touchstart',v=>{if(v.touches.length==2){start=dist(v.touches);z=zoom;}},{passive:true});
 e.addEventListener('touchmove',v=>{if(v.touches.length==2&&start){v.preventDefault();zoom=Math.min(2.5,Math.max(1,z*dist(v.touches)/start));$('#board').style.setProperty('--z',zoom);}},{passive:false});}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v;
 if(a=='help')$('#help').showModal();else if(a=='close')$('#help').close();
 else if(a=='mute'){muted=!muted;put('sq-mute',muted?'1':'0');b.textContent=muted?'Sound off':'Sound on';}
 else if(a=='create'||a=='join'){const n=$('#name').value.trim();if(!n)return toast('Enter a nickname first.');put('sq-name',n);replaced=false;
  if(a=='create')send({t:'create',cfg:readCfg()});else send({t:'join',code:$('#code').value});}
 else if(a=='mode')send({t:'join',code:b.dataset.code,mode:v});
 else if(a=='home'){code='';put('sq-code','');home();}
 else if(a=='team'||a=='bot')send({t:a,team:v});else if(a=='kick')send({t:a,id:v});
 else if(a=='start'||a=='back'||a=='force')send({t:a});
 else if(a=='leave'){const g=S&&S.game;if(g&&!g.over&&!b.dataset.sure){b.dataset.sure=1;b.textContent='Tap again to leave';}else send({t:'leave'});}
 else if(a=='zoom'){zoom=Math.min(2.5,Math.max(1,zoom+v*.3));game();}
 else if(a=='tab'){tab=v;game();}
 else if(a=='log'&&v!==''){hl=+v;game();}
 else if(a=='card'&&mine()){card=+v;cell=null;game();}
 else if(a=='cell'){const i=+v;if(!mine())return;if(card===null)return toast('Tap a card first.');
  if(!legal(i)){cell=null;toast('That card cannot go there.');}else if(cell===i){send({t:'play',c:card,i});card=cell=null;}else cell=i;game();}});
document.addEventListener('change',e=>{const d=e.target.dataset;
 if('cfg' in d){if($('#newcfg')&&screen=='home'){const c=readCfg();if(e.target.id=='teams'){c.players=c.teams==2?4:6;c.seqs=c.teams==2?2:1;}$('#newcfg').innerHTML=settings(c);}else send({t:'cfg',cfg:readCfg()});}
 else if(d.move&&e.target.value)send({t:'team',id:d.move,team:e.target.value});});
document.addEventListener('submit',e=>{e.preventDefault();const i=$('#msg');send({t:'chat',text:i.value});i.value='';});
if($('#mute')&&muted)$('#mute').textContent='Sound off';
connect();
