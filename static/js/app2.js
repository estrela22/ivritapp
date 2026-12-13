(function(){
var P={m:1,s:1,v:1};try{Object.assign(P,JSON.parse(localStorage.getItem('hbaud')||'{}'))}catch(e){}
var AC,mg,sg,duck=false,mt=null,nt=0,stp=0,RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
function sv(){try{localStorage.setItem('hbaud',JSON.stringify(P))}catch(e){}}
function ctx(){if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();mg=AC.createGain();sg=AC.createGain();mg.connect(AC.destination);sg.connect(AC.destination)}if(AC.state==='suspended')AC.resume();return AC}
var N=function(n){return 440*Math.pow(2,(n-9)/12)};
function tone(f,t,d,ty,v,o){var a=ctx(),s=a.createOscillator(),g=a.createGain();s.type=ty||'sine';s.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(g);g.connect(o||sg);s.start(t);s.stop(t+d+.05)}
var X={click:function(t){tone(N(24),t,.05,'square',.05)},
ok:function(t){[0,4,7,12].forEach(function(n,i){tone(N(n+12),t+i*.07,.2,'triangle',.22)})},
combo:function(t,k){[0,4,7,12,16].forEach(function(n,i){tone(N(n+12+Math.min(k,8)),t+i*.06,.2,'triangle',.22)})},
bad:function(t){tone(N(3),t,.25,'sawtooth',.1);tone(N(-2),t+.14,.35,'sawtooth',.1)},
win:function(t){[0,4,7,12,7,12,16].forEach(function(n,i){tone(N(n+12),t+i*.11,.3,'triangle',.25)})},
coin:function(t){tone(N(19+12),t,.08,'square',.08);tone(N(24+12),t+.08,.3,'square',.08)}};
function play(k,a){if(!P.s)return;try{var c=ctx();X[k](c.currentTime,a)}catch(e){}}
function music(){if(!P.m){clearInterval(mt);mt=null;return}try{ctx()}catch(e){return}if(mt)return;nt=AC.currentTime+.1;mt=setInterval(function(){var R=[0,5,3,7],M=[0,2,4,7,9,12,14];while(nt<AC.currentTime+1.2){var r=R[(stp>>3)&3];if(stp%8===0){[r-12,r-5,r,r+4].forEach(function(n,i){tone(N(n),nt+i*.08,5.2,'sine',.045,mg)})}if(stp%2===1&&Math.random()<.55)tone(N(r+M[Math.floor(Math.random()*7)]+12),nt,2.2,'sine',.03,mg);nt+=.7;stp++}},200)}
setInterval(function(){try{var d=!!(window.speechSynthesis&&(speechSynthesis.speaking||speechSynthesis.pending));if(d!==duck&&mg){duck=d;mg.gain.setTargetAtTime(d?.15:1,AC.currentTime,.15)}}catch(e){}},300);
try{var sp=speechSynthesis.speak.bind(speechSynthesis);speechSynthesis.speak=function(u){if(P.v)return sp(u)}}catch(e){}
var hd=document.querySelector('.hd'),sd=document.getElementById('spd');
[['m','🎵 Música'],['s','🔔 Efeitos'],['v','🗣 Voz']].forEach(function(x){var b=document.createElement('button');b.className='trb';b.onclick=function(){P[x[0]]=P[x[0]]?0:1;sv();ui();if(x[0]==='m')music();if(x[0]==='s')play('coin');if(x[0]==='v'&&!P.v)try{speechSynthesis.cancel()}catch(e){}};b.dataset.k=x[0];b.textContent=x[1];b.setAttribute('aria-pressed',!!P[x[0]]);(sd?sd.parentNode:hd).insertBefore(b,sd?sd.nextSibling:null)});
function ui(){document.querySelectorAll('.trb[data-k]').forEach(function(b){b.classList.toggle('dz',!P[b.dataset.k]);b.setAttribute('aria-pressed',!!P[b.dataset.k])})}ui();
var bn=document.createElement('div');bn.id='dbn';bn.setAttribute('role','status');bn.innerHTML='<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="26" r="18" fill="#58cc02"/><ellipse cx="24" cy="31" rx="11" ry="9" fill="#d7ffb8"/><circle cx="17" cy="21" r="5" fill="#fff"/><circle cx="31" cy="21" r="5" fill="#fff"/><circle id="dp1" cx="17" cy="21" r="2.3" fill="#222"/><circle id="dp2" cx="31" cy="21" r="2.3" fill="#222"/><path d="M21 27l3 4 3-4z" fill="#ffc800"/><path id="dmo" d="M20 36q4 3 8 0" stroke="#58a700" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M12 12l5 4M36 12l-5 4" stroke="#58a700" stroke-width="3" stroke-linecap="round"/></svg><span id="dbt"></span>';document.body.appendChild(bn);
var bt,OK=['Muito bem!','Isso aí!','Perfeito!','Arrasou!','Excelente!'];
function banner(ok,txt){clearTimeout(bt);bn.className='on '+(ok?'ok':'no');bn.querySelector('#dbt').textContent=txt;bn.querySelector('#dmo').setAttribute('d',ok?'M19 35q5 6 10 0':'M20 38q4-4 8 0');bt=setTimeout(function(){bn.classList.remove('on')},2400)}
function conf(){if(RM)return;var c=['#58cc02','#1cb0f6','#ffc800','#ce82ff','#ff4b4b'];for(var i=0;i<40;i++){var d=document.createElement('i');d.className='cf';d.style.left=Math.random()*100+'vw';d.style.background=c[i%5];d.style.setProperty('--dx',(Math.random()*160-80)+'px');d.style.animationDelay=Math.random()*.4+'s';document.body.appendChild(d);setTimeout(function(e){e.remove()},3000,d)}}
var app=document.getElementById('app'),st=0,cb=0,pr=false;
new MutationObserver(function(){var g=app.querySelector('.opt.good'),w=app.querySelector('.opt.wrong'),n=w?2:g?1:0;
if(n!==st){st=n;if(n===1){cb++;var p=document.getElementById('pg');if(p&&p.parentNode){p.parentNode.classList.remove('pulse');void p.offsetWidth;p.parentNode.classList.add('pulse')}if(cb>=3){play('combo',cb);banner(1,'🔥 '+cb+' seguidas! '+OK[cb%5])}else{play('ok');banner(1,OK[Math.floor(Math.random()*5)])}}else if(n===2){cb=0;play('bad');banner(0,'Resposta certa: '+(g?g.textContent.replace(/\s+/g,' ').trim().slice(0,60):''))}}
var h=app.querySelector('h2'),r=!!h&&/Resultado/.test(h.textContent);if(r&&!pr){play('win');conf()}pr=r}).observe(app,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
document.addEventListener('click',function(e){if(P.m&&!mt)music()},true);
})();
