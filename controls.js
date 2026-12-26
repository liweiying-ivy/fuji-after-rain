const el=id=>document.getElementById(id),canvas=el('world'),stage=document.querySelector('main'),still=el('still');
const buttons=Array.from(document.querySelectorAll('nav button'));
const bound=(v,min,max)=>Math.max(min,Math.min(max,v));
let current=0,app=null,view,goal,prev=0,resolution=1,quality=1,dirty=true,activeUntil=0;
let zoom=1,sx=0,sy=0,dx=0,dy=0;
let start=0,from=null,duration=0,nextQualityCheck=0,frames=0;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function panel(show){el('panel').hidden=!show;el('info').setAttribute('aria-expanded',String(show))}
el('info').onclick=()=>panel(el('panel').hidden)
function cinematic(){panel(false);document.body.classList.toggle('clean')}
el('full').onclick=async()=>{
 try{
  if(document.fullscreenElement)await document.exitFullscreen();
  else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
  else cinematic()
 }catch{cinematic()}
}
document.addEventListener('fullscreenchange',()=>{
 const title=document.fullscreenElement?'退出全屏':'全屏';el('full').title=title;el('full').setAttribute('aria-label',title)
})
function setStill(){
 const aspect=innerWidth/innerHeight
 still.src=current===0&&aspect<1.61?(aspect<.89?responsive.phone:responsive.tablet):pictures[current]
}
function fitStill(){
 const w=innerWidth,h=innerHeight,aspect=w/h;
 const ratio=current===0&&aspect<1.61?(aspect<.89?9/16:4/3):16/9;
 const scale=Math.max(w/ratio,h)*zoom;
 const left=Math.max(0,(ratio*scale-w)*.5),top=Math.max(0,(scale-h)*.5)
 sx=bound(sx,-left,left);sy=bound(sy,-top,top)
 still.style.width=ratio*scale+'px';still.style.height=scale+'px'
 still.style.left=(w-ratio*scale)/2+sx+'px';still.style.top=(h-scale)/2+sy+'px'
}
function updateCamera(){
 if(!app){fitStill();return}
 const a=app.views[current].slice(),range=[6.2,3,1.4,.76][current];
 a[0]+=dx*range; a[3]-=dx*range*.34;a[4]+=dy*[4.4,3.25,2.15,2.92][current];
 a[6]/=zoom;
 goal=a;dirty=true;activeUntil=performance.now()+600;
}
function select(i){
 panel(false);document.body.classList.remove('clean')
 const old=current;current=i;zoom=1;sx=sy=dx=dy=0
 buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 still.alt=['雨后的富士山与便利店','积水中的招牌倒影','玻璃入口与收银台','店内的货架和冷柜'][i]
 setStill();fitStill()
 if(app&&view){
  from=view.slice();start=performance.now();
  duration=reduced||i===3||old===3?0:(i===old?400:1150);if(!duration)view=app.views[i].slice()
 }
 updateCamera()
}
buttons.forEach((b,i)=>b.onclick=()=>select(i))
function resize(){
 setStill();fitStill()
 if(app){
 resolution=Math.min(devicePixelRatio||1,Math.sqrt(2350000/(innerWidth*innerHeight)),2)*quality;
 app.resize(innerWidth,innerHeight,resolution);dirty=true
 }
}
addEventListener('resize',resize)
const fingers=new Map();let travelled=0,lastGap=0;
function gap(){let [a,b]=fingers.values();return Math.hypot(a[0]-b[0],a[1]-b[1])}
stage.onpointerdown=e=>{
 if(e.button!==0)return;
 stage.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY]);
 if(fingers.size===1)travelled=0
 if(fingers.size===2){lastGap=gap();travelled=100}
}
function magnify(factor){zoom=bound(zoom*factor,1,app?2.35:3.6);duration=0;updateCamera()}
stage.onpointermove=e=>{
 const p=fingers.get(e.pointerId);if(!p)return
 let x=e.clientX-p[0],y=e.clientY-p[1];travelled+=Math.abs(x)+Math.abs(y)
 fingers.set(e.pointerId,[e.clientX,e.clientY])
 if(fingers.size===2){let g=gap();magnify(g/Math.max(lastGap,1));lastGap=g;return}
 if(travelled<4)return
 panel(false);duration=0
 if(!app){sx+=x;sy+=y}
 else{dx=bound(dx+x*2.42/innerWidth/zoom,-1,1);dy=bound(dy+y*2.5/innerHeight/zoom,-1,1)}
 updateCamera()
}
stage.onpointerup=e=>{
 if(!fingers.has(e.pointerId))return;fingers.delete(e.pointerId);
 if(travelled<5){if(!el('panel').hidden)panel(false);else cinematic()}
}
stage.onpointercancel=e=>fingers.delete(e.pointerId)
stage.onwheel=e=>{e.preventDefault();magnify(Math.exp(-bound(e.deltaY,-250,250)*.00149))};
addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey)return
 if(/^[1-4]$/.test(e.key))select(+e.key-1)
 if(e.key==='ArrowRight')select((current+1)%4)
 if(e.key==='ArrowLeft')select((current+3)%4)
 if(e.key==='Escape'){panel(false);document.body.classList.remove('clean')}
 if(e.key==='h'||e.key==='H')cinematic()
 if(e.key==='+'||e.key==='=')magnify(1.12)
 if(e.key==='-')magnify(.88)
})
function fallback(){
 app=null;document.body.classList.remove('live')
 el('mode').textContent='静帧模式 · 四个机位'
 el('help').textContent='当前环境未启用实时 3D，显示同一场景的预渲染画面。用滚轮或双指放大，拖动查看细节。'
 select(current)
}
function animate(now){
 if(!app)return
 const moving=dirty||now<activeUntil||now<start+duration;
 if(!document.hidden&&(moving||(!reduced&&now-prev>65))){
  let dt=Math.min(150,Math.max(1,now-prev));prev=now;
  if(duration&&now<start+duration){
   let t=bound((now-start)/duration,0,1);t=t*t*(3-2*t);
   view=from.map((v,j)=>v*(1-t)+goal[j]*t);dirty=true
  }else{
   let delta=0
   for(let j=0;j<7;j++){let d=goal[j]-view[j];view[j]+=d*(1-Math.exp(-dt/67));delta+=Math.abs(d)}
   dirty=delta>.001
  }
  try{app.draw(view,now*.001)}catch(err){console.error(err);fallback();return}
  if(moving&&dt>52&&now>nextQualityCheck&&++frames>=7&&quality>.61){
   quality=Math.max(.6,quality*.82);nextQualityCheck=now+2600;frames=0;resize()
  }
 }
 requestAnimationFrame(animate)
}
async function init(){
 setStill();fitStill()
 const ctx=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'high-performance'})
 if(!ctx){fallback();return}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()})
 canvas.addEventListener('webglcontextrestored',()=>location.reload())
 const assets={}
 await Promise.all(Object.entries(textures).map(async([k,src])=>{
  const img=new Image();img.src=src;await img.decode();assets[k]=img
 }))
 canvas.width=innerWidth;canvas.height=innerHeight
 app=createScene(canvas,ctx,assets)
 view=app.views[current].slice();updateCamera();resize()
 app.draw(view,0);document.body.classList.add('live')
 el('mode').textContent=ctx.getExtension('EXT_color_buffer_float')?'Three.js · 实时 HDR':'Three.js · 实时 3D'
 el('help').textContent='拖动调整视角，滚轮或双指缩放。用数字键 1–4 切换机位。'
 nextQualityCheck=performance.now()+2500
 requestAnimationFrame(animate)
}
init().catch(err=>{console.error(err);fallback()})
