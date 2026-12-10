
const stage=document.querySelector('.stage'),model=document.querySelector('.model'),nav=document.querySelector('nav');
const L=480,H=116,W=120;
let panels=new Set();const redraw=[];
function surface(w,h,transform,paint){
 const c=document.createElement('canvas');c.className='face';c.width=w*2;c.height=h*2;
 Object.assign(c.style,{width:w+'px',height:h+'px',left:-w/2+'px',top:-h/2+'px',transform});
 const ctx=c.getContext('2d');ctx.scale(2,2);const update=()=>paint(ctx,w,h);update();if(redraw.length<6)redraw.push(update);model.append(c);
}
function rect(c,color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
function panel(c,color,x,y,w,h,r){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
function glass(c,x,y,w,h){
 panel(c,'#202e34',x,y,w,h,4);
 const g=c.createLinearGradient(x,y,x+w,y+h);g.addColorStop(0,'#243941');g.addColorStop(.5,'#647f86');g.addColorStop(1,'#34494d');
 panel(c,g,x+2,y+2,w-4,h-4,3);
}
function side(c,left){
 const tint=panels.has('Full Body')||panels.has(left?'Left Body':'Right Body');rect(c,tint?'#ecaa55':'#f6f2df',0,0,L,H);rect(c,'#183c35',0,7,L,48);rect(c,tint?'#c87532':'#146b4e',0,90,L,26);
 c.fillStyle=tint?'#e79041':'#32926a';c.beginPath();c.moveTo(0,95);c.lineTo(480,71);c.lineTo(480,90);c.lineTo(0,100);c.fill();
 for(let x=6;x<L-10;x+=47)glass(c,x,11,43,41);
 rect(c,'#f6f2df',left?104:189,61,102,20);c.fillStyle='#14563f';c.font='italic bold 15px system-ui';c.fillText('Trans Jogja',left?110:195,77);
 if(left)for(const x of [12,233]){
   panel(c,'#162624',x,8,47,108,3);
   for(const d of [3,24]){glass(c,x+d,13,20,86);rect(c,'#35413c',x+d,101,20,10)}
   rect(c,'#e4b84c',x+2,112,43,3);
 }
}
surface(L,H,'translateZ(60px)',c=>side(c,true));
surface(L,H,'rotateY(180deg) translateZ(60px)',c=>side(c,false));
for(const front of [true,false])surface(W,H,'rotateY('+(front?-90:90)+'deg) translateZ(240px)',(c,w,h)=>{
 const tint=!front&&(panels.has('Full Body')||panels.has('Back Body'));rect(c,tint?'#ecaa55':'#f4efdf',0,0,w,h);glass(c,4,5,w-8,front?72:48);
 if(front){rect(c,'#152724',17,9,w-34,14);c.font='bold 8px sans-serif';c.fillStyle='#ffce67';c.fillText('TRANS JOGJA',32,19)}
 rect(c,tint?'#c87532':'#176448',0,91,w,25);for(const x of [6,w-23])panel(c,front?'#fff2bd':'#d95042',x,85,17,7,2);
 rect(c,'#24342e',45,100,30,8);
});
surface(L,W,'rotateX(90deg) translateZ(58px)',(c,w,h)=>{
 rect(c,panels.has('Full Body')?'#ecaa55':'#eae8d9',0,0,w,h);panel(c,'#c8cec2',150,35,116,48,9);
 for(let x=163;x<253;x+=7)rect(c,'#a0ac9f',x,42,3,34);
});
surface(L,W,'rotateX(-90deg) translateZ(58px)',(c,w,h)=>rect(c,'#34413b',0,0,w,h));
function wheel(c){
 for(const [r,col] of [[23,'#192321'],[17,'#2d3734'],[12,'#b4bdb6'],[8,'#88958c'],[4,'#47524d']]){
 c.fillStyle=col;c.beginPath();c.arc(24,24,r,0,2*Math.PI);c.fill()}
}
for(const x of [-143,151])for(const sign of [-1,1]){
 for(let depth=50;depth<=62;depth+=2)surface(48,48,'translate3d('+x+'px,53px,'+sign*depth+'px) rotateY('+(sign===1?0:180)+'deg)',wheel);
}
let yaw=24,pitch=-12,drag=null;
const presets=[['Kiri',24],['Depan',90],['Kanan',180],['Belakang',-90]];
function render(){
 const scale=Math.min(1.55,stage.clientWidth/(L*1.22));model.style.transform='scale3d('+[scale,scale,scale].join(',')+') rotateX('+pitch+'deg) rotateY('+yaw+'deg)';
 for(const [i,button] of [...nav.children].entries())button.setAttribute('aria-pressed',String(Math.abs((yaw-presets[i][1])%360)<1));
}
for(const [label,angle] of presets){const button=document.createElement('button');button.textContent=label;button.onclick=()=>{yaw=angle;pitch=-12;render()};nav.append(button)}
stage.onpointerdown=e=>{if(drag||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};stage.setPointerCapture(e.pointerId)};
stage.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;yaw+=(e.clientX-drag.x)*.55;pitch=Math.max(-64,Math.min(22,pitch-(e.clientY-drag.y)*.3));drag.x=e.clientX;drag.y=e.clientY;render()};
stage.onlostpointercapture=()=>drag=null;
stage.onkeydown=e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();if(e.key==='ArrowLeft')yaw-=10;if(e.key==='ArrowRight')yaw+=10;if(e.key==='ArrowUp')pitch=Math.max(-64,pitch-5);if(e.key==='ArrowDown')pitch=Math.min(22,pitch+5);render()};
window.paintSelection=(chosen,focus)=>{panels=new Set(chosen);redraw.forEach(draw=>draw());const angles={'Full Body':24,'Left Body':8,'Right Body':172,'Back Body':-85};if(focus in angles){yaw=angles[focus];pitch=-12}render()};
new ResizeObserver(render).observe(stage);render();

let down;
stage.addEventListener('pointerdown', e => {down = [e.clientX,e.clientY]});
stage.addEventListener('pointerup', e => {
  if (!down || Math.hypot(e.clientX-down[0],e.clientY-down[1])>5) return;
  const index = [...model.children].indexOf(document.elementFromPoint(e.clientX,e.clientY));
  const placement = ['LEFT_BODY','RIGHT_BODY',null,'BACK_BODY','FULL_BODY'][index];
  if (placement) parent.postMessage({type:'booking-model-pick',placement},location.origin);
});
