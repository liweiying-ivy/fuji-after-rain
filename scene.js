// 雨上がり | Coordinates in metres. +Z faces the road. All shading is linear until the final pass.
const renderer=new T.WebGLRenderer({canvas,context:ctx,antialias:false,powerPreference:"high-performance"});
const scene=new T.Scene(), camera=new T.PerspectiveCamera(40,1,.055,450);
const V=T.Vector3, PI=Math.PI, C=(c,k=1)=>new T.Color(c).multiplyScalar(k), clamp=T.MathUtils.clamp;
let seed=791901;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const range=(a,b)=>a+(b-a)*random(),pick=a=>a[Math.floor(random()*a.length)];
scene.background=C(0x433861); scene.fog=new T.FogExp2(0x797594,.0056)
const mobile=Math.min(canvas.width,canvas.height)<600;
const half=ctx.getExtension("EXT_color_buffer_float")||ctx.getExtension("EXT_color_buffer_half_float");
const type=half?T.HalfFloatType:T.UnsignedByteType;
const lit=(color,power=1,map=null)=>new T.MeshBasicMaterial({color:C(color,power),map});
function tex(source,srgb=true,repeat=false){
  const t=new T.Texture(source);if(srgb)t.colorSpace=T.SRGBColorSpace;
  if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;t.needsUpdate=true;return t
}
function paint(w,h,fn,srgb=true,repeat=false){
 let c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'),w,h);return tex(c,srgb,repeat)
}
function rect(c,x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function label(c,s,x,y,size,color='white',width=2000,font='sans-serif'){
 c.fillStyle=color;c.font='bold '+size+'px '+font;c.textAlign='center';c.textBaseline='middle';c.fillText(s,x,y,width)
}
function part(img,x,y,w,h){return paint(w,h,c=>c.drawImage(img,x,y,w,h,0,0,w,h))}
const noise=paint(256,256,(c,w,h)=>{let d=c.createImageData(w,h);for(let i=0;i<d.data.length;i+=4){for(let j=0;j<3;j++)d.data[i+j]=random()*256;d.data[i+3]=255}c.putImageData(d,0,0)},false,true)
noise.minFilter=T.LinearFilter;
const stone=tex(assets.road,false,true);
const unit=new T.BoxGeometry(), quad=new T.PlaneGeometry(),pipe=new T.CylinderGeometry(1,1,1,12),orb=new T.SphereGeometry(1,16,10);
const materialCache=new Map(), statics=new T.Group();scene.add(statics);
function standard(color,r=.68,m=.06,map=null){
 const mat=new T.MeshStandardMaterial({color,roughness:r,metalness:m,map});
 mat.onBeforeCompile=s=>{
 s.uniforms.bounce={value:bounce};
 s.vertexShader='varying vec3 vW;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvW=(modelMatrix * vec4(transformed,1.)).xyz;');
 s.fragmentShader='varying vec3 vW; uniform highp sampler3D bounce;\n'+s.fragmentShader.replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
 vec3 uvw=(vW+vec3(16.,0.,10.))/vec3(32.,6.,28.);
 vec3 gi=texture(bounce,clamp(uvw,0.,1.)).rgb;
 float fade=1.-smoothstep(.45,.5,max(abs(uvw.x-.5),abs(uvw.z-.5)));
 irradiance+=gi*fade*(1.-smoothstep(.85,1.,uvw.y));`);
 };return mat
}
function obj(g,m,x,y,z,w=1,h=1,d=1,parent=statics){
 if(!m.isMaterial){if(!materialCache.has(m))materialCache.set(m,standard(m));m=materialCache.get(m)}
 const a=new T.Mesh(g,m);a.position.set(x,y,z);a.scale.set(w,h,d);parent.add(a);return a
}
const box=(x,y,z,w,h,d,m,p)=>obj(unit,m,x,y,z,w,h,d,p),
 plate=(x,y,z,w,h,m,p)=>obj(quad,m,x,y,z,w,h,1,p),
 cyl=(x,y,z,r,h,m,p)=>obj(pipe,m,x,y,z,r,h,r,p),
 ball=(x,y,z,w,h,d,m,p)=>obj(orb,m,x,y,z,w,h,d,p),
 rounded=(x,y,z,w,h,d,r,m,p)=>obj(new RoundedBoxGeometry(w,h,d,2,r),m,x,y,z,1,1,1,p)
function group(x,y,z,yaw=0,p=statics){let a=new T.Group();a.position.set(x,y,z);a.rotation.y=yaw;p.add(a);return a}
function bar(a,b,r,m,p){
 let A=new V(...a),B=new V(...b),M=A.clone().lerp(B,.5);
 let o=cyl(M.x,M.y,M.z,r,A.distanceTo(B),m,p);o.quaternion.setFromUnitVectors(new V(0,1,0),B.sub(A).normalize());return o
}
function curve(points,r,m,p){return obj(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(q=>new V(...q))),20,r,5,false),m,0,0,0,1,1,1,p)}
function point(x,y,z,color,intensity,dist){const l=new T.PointLight(color,intensity,dist,2);l.position.set(x,y,z);scene.add(l);return l}
const shadowTex=paint(128,128,c=>{let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#000');g.addColorStop(.48,'#000c');g.addColorStop(1,'#0000');rect(c,0,0,128,128,g)})
const shadow=new T.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:.85})
function ao(x,z,w,d,y=.016,p){plate(x,y,z,w,d,shadow,p).rotation.x=-PI/2}
// Finite diffuse patches. Form factors transfer power from the luminous ceiling and
// fascia to walls/floor and between receivers. Cache the resulting irradiance field.
function bake(){
 const patches=[];
 function patch(x,y,z,n,area,rgb,energy=0){
  patches.push({p:new V(x,y,z),n:new V(...n),a:area,r:C(rgb),e:C(rgb,energy),sum:new T.Color(0)})
 }
 const down=[0,-1,0],up=[0,1,0],forward=[0,0,1]
 for(let x=-8;x<=10;x+=2){
   for(let z=-7;z<1;z+=2){
    patch(x,3.19,z,down,3.9,0xfff0d5,1.75)
    patch(x,.16,z,up,3.9,0xc8b8a4)
   }
   patch(x,1.65,-8,forward,6,0xf3e8dc)
   patch(x,3.78,.87,forward,1.7,x<0?0x55d8ff:0x70e4ff,2)
   patch(x,3.22,.64,down,1.8,0xffe3b3,1.9)
   for(let z=1;z<11;z+=2)patch(x,.04,z,up,4,z<2?0xa8a09a:0x423b3d)
 }
 patch(-7.6,1.43,.85,forward,1.3,0xfff5d8,3.1)
 for(let k=0;k<3;k++){
   let next=patches.map(a=>{let e=C(0),d=new V();
    for(let b of patches){
      d.subVectors(a.p,b.p);let rr=d.lengthSq();if(rr<.01)continue;
      let f=-d.dot(a.n),g=d.dot(b.n);if(f<=0||g<=0)continue;
      let t=b.a*f*g/(rr*(PI*rr+b.a));e.r+=b.e.r*t;e.g+=b.e.g*t;e.b+=b.e.b*t
    }return e.multiply(a.r)})
   patches.forEach((a,i)=>{a.e=next[i];a.sum.add(a.e)})
 }
 let X=48,Y=10,Z=44,buf=new Float32Array(X*Y*Z*4),i=0;
 for(let z=0;z<Z;z++)for(let y=0;y<Y;y++)for(let x=0;x<X;x++){
  let v=new V((x+.5)*32/X-16,(y+.5)*6/Y,(z+.5)*28/Z-10),d=new V(),col=C(0);
  for(let a of patches){
    d.subVectors(v,a.p);let l=d.lengthSq()+.35;
    let f=Math.max(0,d.dot(a.n))*a.a/(Math.sqrt(l)*(l+a.a*.25));
    col.r+=f*a.sum.r;col.g+=f*a.sum.g;col.b+=f*a.sum.b
  }
  buf[i++]=col.r;buf[i++]=col.g;buf[i++]=col.b;buf[i++]=1
 }
 let vol=new T.Data3DTexture(Uint16Array.from(buf,T.DataUtils.toHalfFloat),X,Y,Z);
 vol.type=T.HalfFloatType;vol.minFilter=vol.magFilter=T.LinearFilter;vol.needsUpdate=true;return vol
}
const bounce=bake();
const sky=new T.Mesh(new T.SphereGeometry(330,60,36),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,uniforms:{image:{value:tex(assets.fuji)}},
 vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 dir;uniform sampler2D image;
 void main(){vec3 d=normalize(dir);
 float az=atan(d.x,-d.z)-.27;
 float u=.5+az/1.52;
 float v=(asin(d.y)+.036)/.486;
 vec3 c=texture2D(image,vec2(u,v)).rgb;
 float side=smoothstep(.455,.58,abs(u-.5));
 vec3 sideSky=mix(vec3(.85,.275,.18),vec3(.021,.044,.209),smoothstep(.13,1.,v));
 c=mix(c,sideSky*mix(.12,1.,smoothstep(.09,.21,v)),side);
 c=mix(c,vec3(.012,.022,.087),smoothstep(.992,1.35,v));
 c=mix(c,vec3(.072,.085,.16),1.-smoothstep(-.13,.02,v));
 c=mix(c,vec3(.29,.22,.33),.215*(1.-smoothstep(.1,.415,v)));
 c*=1.05+max(0.,c.r-.4)*.95;
 gl_FragColor=vec4(c,1.);}`}))
sky.renderOrder=-5;scene.add(sky)
const hemi=new T.HemisphereLight(0xadcaff,0x66546d,.58);scene.add(hemi)
const sunset=new T.DirectionalLight(0xffaa80,.805);sunset.position.set(-9,5,-4);scene.add(sunset)
const steel=standard(0x868b96,.34,.68),ink=standard(0x1a1e2a,.38,.5),black=0x11141e,white=0xd7d5d0;
const light=lit(0xffefd3,4.1),led=lit(0xd5ffff,4.8),red=lit(0xff2010,6),orange=lit(0xff9a39,3.5);
const glass=new T.MeshStandardMaterial({color:0x93b6c9,roughness:.055,metalness:.77,transparent:true,opacity:.178,depthWrite:false,side:T.DoubleSide});

// Store identity and merchandising
function emblem(c,x,y,r){
 c.save();c.translate(x,y);c.scale(r,r);c.fillStyle='#ff5134';c.beginPath();c.arc(.4,-.37,.51,0,PI*2);c.fill();
 c.fillStyle='#fff';c.beginPath();c.moveTo(-1.16,.65);c.lineTo(-.3,-.6);c.lineTo(.19,-.6);c.lineTo(1.1,.65);c.lineTo(.58,.65);c.lineTo(.06,-.02);c.lineTo(-.14,.21);c.lineTo(-.32,.035);c.lineTo(-.74,.65);c.fill();c.restore()
}
function brand(big){
 return lit(0xffffff,2.25,paint(big?4096:768,big?192:768,(c,w,h)=>{
 rect(c,0,0,w,h,'#005295');rect(c,0,0,w,h*.052,'#08daff');rect(c,0,h*.89,w,h*.05,'#26e7ff');rect(c,0,h*.954,w,h*.046,'#fff1cb')
 if(big){emblem(c,w*.419,91,77);label(c,'FUJI MART',w*.523,95,132,'#fbffff',663);label(c,'24 H',w-112,94,60,'#fff',148)}
 else{emblem(c,w/2,226,171);label(c,'FUJI MART',384,462,127,'#fff',678);label(c,'富 士 マ ー ト',384,601,72,'#d9ffff')}
 }))
}
function sign(s,bg,fg,k=1,w=512,h=128){
 return lit(0xffffff,k,paint(w,h,(c,w,h)=>{rect(c,0,0,w,h,bg);label(c,s,w/2,h*.52,h*.73,fg,w*.92)}))
}
const posters=[0,1,2,3].map(i=>lit(0xffffff,1.07,part(assets.ads,i*443+3,2,437,882)))
const drinks=lit(0xffffff,1.35,part(assets.shelf,0,0,1254,661)),crisps=lit(0xfff1d7,1.22,part(assets.shelf,0,674,1254,580))
const siding=standard(0xd0c2b0,.74,.14,paint(512,768,(c,w,h)=>{
 rect(c,0,0,w,h,'#ddd9d8')
 for(let y=0;y<h;y+=192){rect(c,0,y,w,6,'#615b59');rect(c,0,y+6,w,2,'white')}
 for(let x=0;x<w;x+=256){rect(c,x,0,4,h,'#605e59');for(let n=0;n<80;n++){
  let a=x+range(-16,18),b=pick([5,197,389,581]),l=range(16,216);
  let g=c.createLinearGradient(a,b,a,b+l);g.addColorStop(0,'#38261723');g.addColorStop(1,'#57432400');rect(c,a,b,range(.5,5),l,g)}}
 for(let i=0;i<6500;i++)rect(c,random()*w,random()*h,1,range(1,9),'#56433224')
}))
const tiles=standard(0xede9da,.42,.09,paint(128,128,c=>{rect(c,0,0,128,128,'#949187');rect(c,1,1,126,126,'#fff')},true,true))
tiles.map.repeat.set(34,16)
box(1,.07,-3.33,20.4,.14,9.86,0x918777);box(1,.14,-4,19.95,.025,8,tiles)
box(1,1.7,-8.1,20,3.2,.18,white);box(1,3.37,-3.76,20, .32,9.3,white)
for(let x of [-8.98,10.98]){
 for(let z=-7;z<=0;z+=2)box(x,1.74,z,.19,3.4,2,siding)
 cyl(x,1.83,.23,.067,3.6,steel)
}
for(let x of [-8.05,10.05])box(x,1.75,-.04,1.94,3.3,.25,siding)
for(let x=-8;x<=10;x+=2){
 box(x,.22,1.48,1.992,.09,.23,0xaaa298)
 for(let z=-7;z<=-.5;z+=2){
  box(x,3.185,z,1.98,.04,1.98,0xeae7dd)
  box(x,3.12,z,1.56,.045,.22,white);box(x,3.085,z,1.5,.04,.144,light)
 }
 box(x,3.17,.53,.74,.052,.19,light)
 box(x,1.41,-7.51,1.99,2.47,.88,steel)
 plate(x,1.42,-7.052,1.96,2.04,drinks)
 for(let dx of [-.97,0,.97]){
 box(x+dx,1.43,-7,.045,2.19,.075,ink);box(x+dx+.047,1.54,-6.935,.024,.55,.05,steel)}
 box(x,2.47,-6.99,1.94,.027,.083,led)
 plate(x,2.68,-7.03,1.97,.23,sign(x<2?'冷たい飲み物':'お弁当 ・ おにぎり','#884d35','white',1.35,512,70))
}
for(let x of [-5.7,5.6])point(x,2.63,-2.3,0xffebc9,7.5,7.6)
point(.2,2.6,.33,0xffe2b1,4,6.2)
point(-7.67,1.61,1.18,0xffe5bc,4.9,3.3)
const packs=[0,1,2,3,4,5,6].map(i=>lit(0xfff3db,1.055,part(assets.shelf,4+80*i,680,78,113)))
function shelf(x,z,yaw){
 let a=group(x,0,z,yaw)
 box(0,.94,0,2.61,1.57,.82,0xaca28d,a)
 for(let s of [-1,1]){
 plate(0,.99,s*.42,2.58,1.43,crisps,a).rotation.y=s>0?0:PI
 for(let j=0;j<=5;j++)box(0,.275+j*.286,.432*s,2.6,.024,.1,j===5?0xfbb043:white,a)
 plate(s*1.314,.95,0,.81,1.5,posters[pick([0,1,2,3])],a).rotation.y=s*PI/2
 }
 for(let j=0;j<13;j++){let h=range(.12,.33);box(-1.19+j*.196,1.725+h/2,0,.18,h,.29,pick([0xff8432,0xf1cb91,0xb13c24,0xdccba8,0x6e95ac]),a)
  for(let side of [-1,1])plate(-1.19+j*.196,1.725+h/2,side*.148,.18,h,packs[(Math.floor(j/3)+Math.floor(x+8))%7],a).rotation.y=side===1?0:PI
 }
 ao(0,0,3.8,1.7,.158,a)
}
for(let x of [-6,-3,0,3.15,6.4,8.45])shelf(x,-4.33,PI/2)
for(let x of [-5.42,4.53,7.42])shelf(x,-1.55,0)
// Cash desk, twin POS terminals and hot case
box(-1.73,.63,-1.52,3.54,.98,.83,0xaf7544);box(-1.73,1.14,-1.5,3.64,.086,.99,white)
box(-1.73,.94,-1.087,3.51,.091,.047,orange)
for(let x of [-2.72,-1.39]){
 box(x,1.29,-1.48,.46,.24,.35,steel);box(x,1.54,-1.48,.51,.29,.1,ink).rotation.x=.14
 plate(x,1.56,-1.414,.42,.19,lit(0x389aac,1.9));box(x,2.94,-1.46,.02,.32,.02,ink)
 plate(x,2.63,-1.44,.82,.29,sign('お会計  '+(x<-2?'1':'2'),'#00628e','#fff',1.6))
}
box(-.52,1.5,-1.5,.82,.64,.47,steel);plate(-.52,1.5,-1.25,.76,.56,posters[1])
// Magazine rack with individual staggered covers
for(let x of [2.93,4.24]){
 box(x,.71,-.51,1.29,1.12,.42,0xae9d82)
 for(let j=0;j<3;j++)for(let i=0;i<5;i++){
 let u=x-.492+.246*i,y=.56+j*.273,z=-.152-j*.062
 box(u,y,z,.232,.334,.07,white).rotation.x=-.22
 plate(u,y,z+.04,.229,.324,posters[(j+i*3)%4]).rotation.x=-.22
 }
}
plate(3.57,1.51,-.36,1.22,.18,sign('雑誌・コミック','#cb3424','#fff',1.1,512,90))
// Curtain wall, sliding doors, safety stickers and entry hardware
for(let x=-7;x<=9;x+=2){
 box(x,1.71,.052,.073,3.08,.101,steel)
 box(x,1.71,.109,.018,3.08,.012,white)
 if(x===9)break
 if(x===1)continue
 plate(x+1,1.68,.036,1.929,3.0,glass)
 box(x+1,.28,.025,2,.21,.116,x===1?steel:0x716e6b)
 box(x+1,2.69,.062,2,.064,.089,steel)
 box(x+1,1.052,.09,2,.03,.01,0x41a8c2)
}
box(2,2.746,.137,3.41,.193,.16,steel)
let doors=[];
for(let side of [-1,1]){
 let d=group(2,0,.187,0,scene);doors.push(d)
 let x=side*.15
 box(.021*side,1.4,0,.042,2.44,.071,steel,d)
 box(.971*side,1.4,0,.04,2.44,.064,steel,d)
 box(.502*side,.217,0,1,.112,.055,steel,d)
 box(.502*side,2.597,0,1,.082,.055,steel,d)
 plate(.5*side,1.4,.008,.947,2.324,glass,d)
 box(.5*side,1.052,.022,.945,.023,.01,0x41a8c2,d)
 cyl(x,1.21,.061,.019,.44,steel,d);plate(x,1.6,.06,.22,.12,sign('自動','#1869a2','white',1,200,89),d)
}
plate(2,2.77,.226,.88,.124,sign('24時間営業','#f3f2e6','#13416b',1,640,108))
for(let [x,i] of [[-6.46,2],[-5.78,0],[-3.49,1],[.52,3],[5.48,2],[8.42,0]]){
 plate(x,1.98,.126,.61,1.14,posters[i]);plate(x,1.267,.126,.6,.19,sign('おすすめ！','#eb3723','#fff',1,300,100))
}
box(1,3.84,-3.58,20.37,1.06,9.09,0x2f3641)
box(1,4.393,-3.6,20.54,.1,9.27,steel)
box(1,3.29,.905,20.5,.086,.24,ink)
plate(1,3.845,1.018,20.33,.959,brand(true))
for(let x of [-9.2,11.2]){
 let s=x<0?-1:1;
 for(let [y,h,m] of [[3.84,.96,lit(0x005295,2)],[4.3,.042,led],[3.445,.07,led],[3.385,.025,light]])box(x+s*(h>.2?0:.025),y,-3.58,.035,h,9.14,m)
}
const introShot=typeof filmIntro!=="undefined" && filmIntro;
const signX=introShot?-8.4:-9.65;
let pole=group(signX,0,6.98,.18)
box(0,.26,0,.8,.52,.82,0x8c8984,pole);cyl(0,3.22,-.126,.139,6.32,steel,pole)
box(0,6.36,0,2.18,2.18,.41,steel,pole);plate(0,6.36,.227,2.1,2.1,brand(false),pole)
for(let [y,s,col,fg] of [[4.93,'酒 ・ たばこ','#fffdeb','#ce3327'],[4.37,'ATM    24 h','#cd2226','#fff'],[3.81,'Ｐ   駐車場','#005196','#fff']]){
 box(0,y,0,2.09,.536,.27,ink,pole);plate(0,y,.142,2.04,.48,sign(s,col,fg,1.62),pole)
}
ao(signX,6.98,2,1.8)
// Vending machines & waste sorting
for(let i=0;i<2;i++){
 let x=-8.44+i*1.12,m=i?0xd72a21:0xece7e0;
 rounded(x,1.18,.581,1.092,2.034,.795,.052,m)
 plate(x,1.677,.989,.961,.753,drinks)
 box(x,2.094,.993,.94,.049,.033,led)
 for(let y of [1.319,1.565,1.817]){
  box(x,y,1,.96,.051,.044,ink);for(let j=-4;j<=4;j++)box(x+j*.1,y,1.024,.051,.018,.012,j%3?led:orange)}
 box(x+.29,1.027,.99,.265,.345,.052,ink);box(x+.283,1.118,1.019,.17,.043,.022,lit(0x27eb95,1.23))
 plate(x-.17,1.04,1.01,.553,.228,sign(i?'COFFEE':'天然水',i?'#cb2620':'#086ca2','#fff',1.4))
 box(x,.568,.99,.76,.241,.075,black);box(x,.61,1.036,.662,.102,.02,steel)
 ao(x,.71,1.38,1.53,.155)
}
for(let j=0;j<3;j++){
 let x=-6.575+j*.47
 rounded(x,.645,.633,.461,.96,.53,.038,0xbfb7a4)
 box(x,.98,.902,.29,.123,.031,ink)
 plate(x,.74,.903,.36,.103,sign(['もえるごみ','ペットボトル','カン・ビン'][j],['#ce4323','#1877b5','#157b60'][j],'#fff',.9))
 ao(x,.65,.86,1.1,.157)
}
for(let x of [9.58,10.62]){
 box(x,.646,.49,.982,.882,.494,0xb9b3a6)
 cyl(x,.66,.749,.353,.039,ink).rotation.x=PI/2
 for(let j=-7;j<=7;j++)box(x,.662+j*.044,.777,.728,.015,.013,steel)
}
const flags=[]
for(let [x,i] of [[-8.98,0],[-4.77,1],[5.94,0],[10.77,3]]){
 let p=group(x,0,1.264,-.315,scene)
 box(0,.27,0,.365,.23,.37,0xaaa198,p);cyl(0,1.58,0,.018,2.62,white,p);box(.304,2.84,0,.66,.025,.025,white,p)
 let m=posters[i].clone();m.side=T.DoubleSide
 let a=obj(new T.PlaneGeometry(.578,1.79,12,16),m,.317,1.895,0,1,1,1,p);flags.push(a.geometry.attributes.position)
}

// MARKS
// Kei wagon & compact crossover
const tire=standard(0x13141a,.95,0),chrome=standard(0xb0b4bf,.22,.86),windowMat=standard(0x172337,.093,.66)
const hot=lit(0xfff5dc,14),tail=lit(0xff1704,10.8)
const flareMap=paint(256,256,c=>{
 let g=c.createRadialGradient(128,128,0,128,128,128)
 for(let [p,a] of [[0,1],[.035,.77],[.119,.288],[.3,.088],[.68,.022],[1,0]])g.addColorStop(p,'rgba(255,255,255,'+a+')')
 rect(c,0,0,256,256,g)
})
function glow(x,y,z,color,w,h,opacity,p=scene){
 let a=new T.Sprite(new T.SpriteMaterial({map:flareMap,color,blending:T.AdditiveBlending,opacity,transparent:true,depthWrite:false}))
 a.position.set(x,y,z);a.scale.set(w,h,1);p.add(a)
}
// Cross-sections use rounded plan contours and sloped windshield pillars.
function shell(rows,m,p){
 let pos=[],ix=[],segments=32
 rows.forEach(([y,w,back,front,r],j)=>{
 for(let i=0;i<segments;i++){
 let a=i*PI/16,s=Math.sin(a),c=Math.cos(a);
 pos.push(Math.sign(s)*Math.min(w-r,w*8*Math.abs(s))+r*s,y,(front+back)/2+Math.sign(c)*Math.min((front-back)/2-r,(front-back)*4*Math.abs(c))+r*c)
 if(j){let a=segments*j+i,b=segments*j+(i+1)%segments;ix.push(a-segments,b-segments,b,a-segments,b,a)}
 }})
 for(let j=2,last=(rows.length-1)*segments;j<segments;j++)ix.push(last,last+j-1,last+j)
 let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();obj(g,m,0,0,0,1,1,1,p)
}
function car(x,z,yaw,col,kei){
 let p=group(x,0,z,yaw),body=standard(col,.235,.42),H=kei?1.79:1.52,F=kei?.8:.41
 if(!kei)p.scale.set(1.08,1,1.13)
 ao(0,0,3.4,5.6,.021,p);ao(0,0,2.5,4.8,.026,p)
 shell([[.16,.71,-1.72,1.67,.25],[.23,.79,-1.81,1.8,.19],[.43,.823,-1.84,1.84,.168],[.8,.818,-1.81,1.79,.194],[.93,.789,-1.79,1.64,.24],[1.01,.773,-1.72,1.22,.22]],body,p)
 shell([[.97,.782,-1.718,1.24,.19],[1.04,.791,-1.722,1.21,.159],[H-.115,.725,-1.51,F,.176],[H-.045,.708,-1.43,F-.047,.165]],windowMat,p)
 shell([[H-.09,.739,-1.549,F+.02,.19],[H-.02,.707,-1.487,F-.012,.187],[H+.03,.621,-1.38,F-.14,.211]],kei?white:body,p)
 rounded(0,.318,1.794,1.424,.18,.102,.043,ink,p)
 rounded(0,.722,1.801,.97,.274,.089,.044,black,p)
 for(let i=0;i<5;i++)box(0,.63+i*.052,1.848,.831,.011,.014,chrome,p)
 ball(0,.766,1.869,.07,.049,.018,chrome,p)
 for(let s of [-1,1]){
  bar([.729*s,1,1.183],[.649*s,H-.043,F-.018],.048,body,p)
  bar([.739*s,1.004,-1.61],[.682*s,H-.075,-1.446],.079,body,p)
  for(let z0 of [-.98,-.035])bar([.797*s,1,z0],[.73*s,H-.082,z0-.054],.04,ink,p)
  bar([.786*s,1.009,-1.501],[.786*s,1.009,1.087],.014,chrome,p)
  for(let z0 of [-1.13,-.082,1.02]){
    box(.822*s,.67,z0,.009,.549,.011,ink,p)
    if(z0<.1)rounded(.83*s,.898,z0+.16,.043,.045,.213,.018,chrome,p)
  }
  box(.822*s,.279,0,.044,.102,1.77,ink,p)
  bar([.763*s,1.02,.904],[.938*s,1.134,.839],.026,ink,p);rounded(.93*s,1.144,.855,.217,.133,.165,.06,body,p)
  for(let z0 of [-1.189,1.19]){
    let wheel=group(.781*s,.337,z0,0,p)
    cyl(0,0,0,.353,.196,tire,wheel).rotation.z=PI/2
    cyl(.102*s,0,0,.242,.032,chrome,wheel).rotation.z=PI/2
    cyl(.122*s,0,0,.193,.016,ink,wheel).rotation.z=PI/2
    for(let i=0;i<6;i++)box(.134*s,0,0,.025,.039,.413,chrome,wheel).rotation.x=i*PI/6
    cyl(.149*s,0,0,.075,.043,steel,wheel).rotation.z=PI/2
    let a=obj(new T.TorusGeometry(.365,.037,6,30,PI),ink,s*.05,0,0,1,1,1,wheel);a.rotation.y=PI/2
    ao(0,0,.75,1.15,-.31,wheel)
  }
  rounded(.608*s,.766,1.798,.367,.202,.108,.05,chrome,p).rotation.y=.11*s
  rounded(.61*s,.78,1.852,.294,.134,.043,.019,hot,p)
  box(.771*s,.777,1.818,.041,.122,.053,orange,p)
  rounded(.621*s,.345,1.85,.168,.051,.021,.014,led,p)
  rounded(.617*s,.897,-1.797,.331,.181,.112,.047,0x931814,p)
  rounded(.625*s,.955,-1.86,.298,.055,.021,.015,tail,p)
  rounded(.765*s,.85,-1.821,.064,.272,.065,.019,red,p)
  let w=new V(s*.608,.777,1.928).applyMatrix4((p.updateMatrix(),p.matrix));glow(w.x,w.y,w.z,0xffdfab,2.66,1.93,.83)
  w.set(s*.626,.946,-1.937).applyMatrix4(p.matrix);glow(w.x,w.y,w.z,0xff1f08,2.23,1.77,.7)
  plate(0,.514,s*1.872,.416,.218,lit(0xfff9dc,.89,paint(320,160,c=>{
   rect(c,0,0,320,160,kei?'#ffcc32':'#fcf8e9');label(c,'富士山  580',160,33,43,'#103528');label(c,kei?'な  37-76':'ゆ  25-12',158,108,78,'#052c21',293)
  })),p).rotation.y=s>0?0:PI
 }
 box(0,1.058,-1.739,1.14,.028,.04,chrome,p);box(0,H-.105,-1.553,.513,.038,.041,red,p)
 box(0,.27,-1.828,1.454,.095,.048,ink,p)
}
car(-4.5,4.47,-.094,0xe5e2d6,true)
car(7.53,4.68,PI+.11,0x364656,false)
point(-4.65,.68,6.76,0xffdea2,3.4,4.5);point(7.77,.63,7.1,0xff1b09,4.35,3.9)
for(let x=-7.5;x<12;x+=3)for(let s of [-1,1]){
 let u=x+.706*s
 rounded(u,.083,2.665,.641,.171,.214,.037,0xaaa294)
 for(let n of [-1,1])box(u+.207*n,.093,2.774,.095,.048,.014,0xffb135)
 ao(u,2.695,1.11,.52)
}
// Bicycles, stand & wire baskets
for(let j=0;j<3;j++){
 let p=group(11.89+j*.746,0,1.93+j*.21,-1.135+j*.14),m=[0x839590,0xb24027,0xb3b1a7][j]
 for(let x of [-.57,.57]){
  for(let [r,b,mat]of [[.333,.022,black],[.304,.009,chrome]])obj(new T.TorusGeometry(r,b,5,32),mat,x,.37,0,1,1,1,p)
  for(let k=0;k<10;k++)box(x,.37,0,.007,.61,.006,steel,p).rotation.z=PI*k/10
  ao(x,0,.82,.33,.012,p)
 }
 for(let [a,b] of [[[-.57,.37],[-.11,.34]],[[-.57,.37],[-.18,.86]],[[-.14,.69],[.399,.78]],[[-.11,.34],[-.2,.969]],[[-.11,.34],[.405,.81]],[[.57,.37],[.36,1.116]]])bar([...a,0],[...b,0],.019,m,p)
 box(-.21,.97,0,.243,.068,.161,black,p);box(.36,1.117,0,.036,.036,.57,steel,p)
 for(let y of [.734,.943])for(let s of [-1,1]){box(.605,y,.155*s,.294,.014,.013,steel,p);box(.605+s*.147,y,0,.013,.013,.31,steel,p)}
 for(let j=0;j<6;j++)for(let s of [-1,1])box(.46+j*.059,.84,s*.155,.009,.21,.009,steel,p)
}
for(let x of [11.5,12.5,13.5,14.5])cyl(x,.328,1.01,.038,.652,white)
box(13,.644,1,3.1,.069,.073,white)

// Pavement apron and road furniture
const concrete=standard(0x8b8784,.81,.04,stone)
for(let x=-17;x<=17;x+=1){
 box(x,.005,11.165,.996,.027,.301,concrete)
 if(x%4===1||x%4===-3){
  box(x,.023,11.165,.853,.025,.247,black)
  for(let i=-8;i<=8;i++)box(x+i*.049,.039,11.17,.015,.012,.228,steel)
 }
 for(let i=0;i<16;i++)box(x+range(-.46,.46),.026,11.165+range(-.136,.136),range(.012,.073),.009,range(.01,.039),pick([0x836b54,0x504335,0xafa190]))
}
for(let [x,b] of [[7.85,18],[-20,-10.97]]){
 for(let i=x;i<b;i+=1.95){
  cyl(i,.386,10.74,.069,.776,white);ao(i,10.74,.7,.53)
  cyl(i,.813,10.74,.087,.06,orange)
 }
 for(let y of [.483,.671]){
  box((x+b)/2,y,10.785,b-x,.146,.088,0xbac0c2)
  box((x+b)/2,y-.045,10.836,b-x,.024,.03,steel)
 }
}
function disk(x,y,z,r,m,p){return obj(new T.CircleGeometry(r,52),m,x,y,z,1,1,1,p)}
let speed=group(8.177,0,10.567,-.365)
cyl(0,1.35,0,.043,2.7,steel,speed)
disk(0,2.68,.055,.422,lit(0xffffff,.84,paint(384,384,c=>{
 rect(c,0,0,384,384,'#e32924');c.fillStyle='#f5f1e6';c.beginPath();c.arc(192,192,154,0,PI*2);c.fill()
 label(c,'40',192,202,189,'#12366a',253)
})),speed)
plate(0,2.08,.067,.726,.213,sign('ここから','#fff','#262932',.65,400,130),speed)
let mirror=group(-9.875,0,9.314,.44)
cyl(0,1.53,0,.062,3.06,0xe35c15,mirror)
box(.31,2.62,0,.673,.081,.082,0xd1561b,mirror)
disk(.468,2.81,.12,.434,0xe76a18,mirror)
ball(.468,2.81,.121,.387,.387,.141,standard(0xc8d5dd,.085,.93),mirror)
plate(0,1.557,.071,.184,.607,lit(0xffffff,.85,paint(100,350,c=>{
 rect(c,0,0,100,350,'#fff');label(c,'▲',50,73,79,'#e53324');label(c,'注',50,173,85,'#151515');label(c,'意',50,266,85,'#151515')
})),mirror)

// Telephone lines, transformers, lamps
const cable=standard(0x10121b,.88,.1),porcelain=0xbac0bd
function utility(x,z,h,near=false){
 let p=group(x,0,z)
 obj(new T.CylinderGeometry(.105,.191,h,14),concrete,0,h/2,0,1,1,1,p)
 for(let y of [.23,1.83,2.5,h-2.52,h-1.5,h-.5])cyl(0,y,0,.177,.063,ink,p)
 for(let y of [h-.41,h-1.73]){
 box(0,y,0,1.91,.085,.105,steel,p)
 for(let d of [-.81,-.23,.77]){
 cyl(d,y+.129,0,.044,.269,steel,p)
 for(let k=0;k<3;k++)cyl(d,y+.116+k*.064,0,.077,.031,porcelain,p)}
 for(let s of [-1,1])bar([0,y-.589,0],[s*.69,y,0],.022,steel,p)
 }
 for(let s of [-1,1]){
 cyl(.349*s,h-1.125,.076,.227,.709,steel,p)
 for(let y of [h-1.43,h-.783])cyl(.349*s,y,.076,.249,.046,ink,p)
 curve([[.353*s,h-.79,.076],[.569*s,h-.51,.01],[.669*s,h-1.01,.04],[.657*s,h-1.69,.11],[.123*s,h-2.11,.17]],.016,cable,p)
 }
 for(let j=0;j<8;j++)box(.126*(j%2?1:-1),3.21+j*.426,0,.298,.021,.038,ink,p)
 box(.193,h-2.37,.11,.248,.446,.244,0x41434d,p)
 if(near){
 for(let j=0;j<7;j++)cyl(0,1.06+j*.122,0,.195,.123,j%2?0xf9a314:black,p)
 plate(0,2.153,.192,.293,.402,sign('山梨  73','#e4e9ea','#122949',.53,220,240),p)
 curve([[0,h-2.87,0],[-.466,h-2.43,0],[-1.12,h-2.28,0],[-1.57,h-2.26,0]],.049,steel,p)
 box(-1.536,h-2.26,0,.821,.138,.353,ink,p)
 box(-1.54,h-2.339,0,.705,.068,.31,hot,p)
 glow(x-1.54,h-2.44,z+.01,0xffaf62,4.6,4,.97)
 point(x-1.54,h-2.57,z,0xffb258,15,10)
 }
 ao(x,z,1.35,1.19)
}
function span(a,b,sag,r){
 let pts=[]
 for(let i=0;i<=8;i++){let t=i/8;pts.push(a.map((v,j)=>v+(b[j]-v)*t-(j===1?4*sag*t*(1-t):0)))}
 curve(pts,r,cable)
}
utility(9.46,9.11,9.56,true);utility(15.2,-4.5,9.23);utility(21,-17,8.86);utility(-14.61,4.65,9.6);utility(-21,-13,9.6)
for(let [a,b]of [[[9.46,9.11,9.56],[15.2,-4.5,9.23]],[[15.2,-4.5,9.23],[21,-17,8.86]],[[-14.61,4.65,9.6],[-21,-13,9.6]]]){
 for(let [dx,v]of [[-.81,-.17],[-.23,-.17],[.77,-.17],[-.81,-1.48],[.77,-1.49],[0,-2.22],[0,-2.29],[.09,-2.52]]){
  span([a[0]+dx,a[2]+v,a[1]],[b[0]+dx,b[2]+v,b[1]],range(.32,.92),v<-2?.026:.014)
 }
}
for(let [d,y]of [[0,9.38],[.49,9.391],[-.64,9.36],[.199,8.1],[.247,8.04]]){
 span([9.46+d,y+(introShot?7:0),9.11],[-16.98+d,y+(introShot?10.88:2.88),15.52],y<9?.916:.735,y<9?.024:.016)
}
for(let i=0;i<3;i++)span([9.48,7.4+i*.062,9.14],[25,8+i*.43,11],1+i*.307,.023)
for(let i=0;i<3;i++)span([-14.61,7.61+i*.36,4.65],[-9.04,4.5+i*.09,-1.7],.84+i*.08,.016)
// Wooden and stucco houses in the mist behind the shop
const windowLights=[lit(0xffbb65,1.85),lit(0xffedca,1.23),lit(0x333446),lit(0x192337),lit(0x252139)]
function house(x,z,w,h,yaw){
 let p=group(x,0,z,yaw)
 let wall=pick([0x7d7880,0x8a7d76,0x777381,0xb3a497,0x5b5660]),roof=pick([0x182136,0x282733,0x3d3942])
 box(0,h/2,0,w,h,5.6,wall,p)
 for(let s of [-1,1]){
  let slab=box(w*.257*s,h+.459,0,w*.595,.193,6.54,roof,p);slab.rotation.z=-s*.36
  let gable=new T.BufferGeometry();gable.setAttribute('position',new T.Float32BufferAttribute([-w/2,h-.14,2.805,w/2,h-.14,2.805,0,h+.52+w*.094,2.805],3));gable.computeVertexNormals()
  if(s===1)obj(gable,wall,0,0,0,1,1,1,p)
  cyl(s*(w/2-.11),h/2,2.937,.047,h,steel,p)
 }
 for(let j of [1.54,h-1.22])for(let i of [-1,1]){
  let xx=i*w*.23,ww=w*.27
  box(xx,j,2.813,ww+.11,1.39,.09,ink,p)
  plate(xx,j,2.866,ww,1.3,pick(windowLights),p)
  box(xx,j,2.884,.065,1.39,.063,ink,p)
  box(xx,j+.185,2.884,ww,.045,.063,ink,p)
  box(xx,j+.821,3.01,ww+.47,.073,.53,roof,p)
 }
 box(0,h-2.15,3.12,w*.934,.146,.819,roof,p)
 for(let i=-9;i<=9;i++)box(i*w*.05,h-1.68,3.52,.038,.911,.049,ink,p)
 box(0,h-1.247,3.52,w*.918,.048,.078,ink,p)
 if(random()<.7){
  cyl(-.86,h+1.47,.2,.026,2.83,ink,p)
  for(let i=0;i<4;i++)box(-.86,h+2.43+i*.106,.2,1.02-i*.098,.024,.031,steel,p)
 }
}
for(let x=-50;x<60;x+=7.04)house(x,range(-33,-23),range(5.37,7.21),range(4.39,6.88),range(-.26,.27))
for(let x of [-25,-18,-11.71,13.92,20.5,28])house(x,range(-14,-9),range(5.7,7.2),range(4.85,6.11),range(-.22,.08))
for(let x of [-17.4,18.93])house(x,-.752,6.3,5.54,-.261)
for(let s of [-1,1]){
 for(let i=0;i<15;i++){box(1+s*14,.59,-8+i*1.11,.131,1.16,1.096,0x615e60)
 box(1+s*14,1.18,-8+i*1.11,.189,.098,1.09,0x434651)}
}
// Layered procedural canopies with small gaps between twigs
function foliage(pine){
 let t=paint(512,768,c=>{
 function branch(x,y,l,a,b){
  let u=x+Math.sin(a)*l,v=y-Math.cos(a)*l
  c.strokeStyle='#141625';c.lineWidth=Math.max(1,b*b*.47);c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
  if(b>0){for(let i=-1;i<=1;i++)branch(u,v,range(.55,.85)*l,a+i*range(.26,.83)+range(-.14,.14),b-1)}
  else for(let i=0;i<36;i++){
    let d=range(0,2*PI),r=range(0,36)
    c.fillStyle=pick(['#192331','#0f2028','#253039','#172332','#272739','#0c1823']);c.beginPath();c.ellipse(u+Math.cos(d)*r,v+Math.sin(d)*r,range(2,7),range(2,5),d,0,PI*2);c.fill()
  }
 }
 if(pine){
 rect(c,249,72,13,735,'#191829')
 for(let y=82;y<=621;y+=17)for(let s of [-1,1])branch(256,y,y*.109,1.59*s,3)
 }else branch(256,760,193,.004,5)
 })
 return new T.MeshBasicMaterial({map:t,alphaTest:.39,side:T.DoubleSide})
}
const leaves=[foliage(false),foliage(true),foliage(false)]
for(let i=0;i<108;i++){
 let x=range(-46,54),z=range(-30,-12),h=range(3,9.8)
 if(Math.abs(x-1)<9)h*=.728
 plate(x,h*.5,z,h*range(.51,.796),h,pick(leaves)).rotation.y=range(-.69,.577)
}
for(let x of [-14,-12.39,-11.27,12.6,13.82,16.04,17.2]){
 let h=range(4.262,8.437);plate(x,h/2,-4.12+random(),h*.61,h,pick(leaves))
}
for(let s of [-1,1])for(let i=0;i<21;i++){
 let h=range(1.31,2.46)
 plate(1+s*13.72,h*.235,-4+i*.622,h*.961,h,leaves[0]).rotation.y=-s*.78
}

// World-space masks. Red = paint coverage, green = wear/occlusion, blue = centerline.
// Finishing touches at pedestrian height.
for(let x of [-2.72,-1.39]){
 plate(x,1.552,-1.41,.395,.177,sign('FUJI  Pay','#075077','#d6f7ff',1.36,340,135))
 for(let i=-2;i<=2;i++)box(x+.057*i,1.273,-1.292,.043,.039,.023,ink)
 box(x+.296,1.221,-1.279,.128,.104,.174,ink)
}
for(let i=0;i<24;i++)box(-3.392+i*.143,.576,-1.099,.009,.593,.013,0x90532d)
for(let x of [-3.08,-1.943]){
 plate(x,.663,-1.117,.949,.357,sign(x<-2.5?'挽きたて珈琲':'お支払い','#f2ecda','#75391d',.88,360,122))
}
for(let x of [-5.23,1.47,4.36,7.61]){
 let s=pick(['お得な新商品','本日のおすすめ','お弁当・お惣菜','新発売'])
 plate(x,2.348,-3.058,1.034,.345,sign(s,'#c33b15','#fffacd',1.32,480,162))
 for(let u of [-.43,.43])cyl(x+u,2.809,-3.053,.005,.577,ink)
}
for(let x=-8.96;x<11;x+=2)ao(x+1,.509,3.1,1.27,.149)
for(let x of [-7.58,-5.38,-2.16,5.76,9.95]){
 let p=group(x,0,1.79)
 cyl(0,.355,0,.052,.71,0xd5b887,p);cyl(0,.58,0,.055,.054,0xb6381c,p)
 ball(0,.71,0,.054,.048,.054,0xd5b887,p);cyl(0,.024,0,.11,.048,ink,p);ao(x,1.79,.524,.395)
}
// Windshield blades, headrests, registration disc
for(let u of [-.35,.31]){
 let p=group(-4.5,0,4.47,-.094)
 bar([u-.218,1.028,1.227],[u+.18,1.081,1.196],.013,ink,p)
 bar([u-.183,1.018,1.244],[u-.028,1.081,1.193],.012,steel,p)
 rounded(u,1.209,1.105,.28,.223,.08,.052,standard(0x232332,.83,.06),p)
}
const curb=standard(0x898b8d,.75,.19,stone)
for(let s of [-1,1]){
 let x=1+13.73*s
 for(let i=0;i<11;i++)box(x,.076,-4.22+i*1.19,.19,.165,1.173,curb)
 for(let i=0;i<15;i++)plate(x+range(-.221,.221),.395,-4+i*.726,1.573,.953,leaves[i%3]).rotation.y=-s*1.057
}
for(let x of [-15.08,15.82])for(let y of [1.4,4.39]){
 let p=group(x,y,-.83,x<0?PI/2:-PI/2)
 for(let u of [-1.33,.99]){
  box(u,0,0,1.256,1.407,.076,ink,p);plate(u,0,.044,1.179,1.335,pick(windowLights),p)
  box(u,0,.062,.067,1.33,.031,ink,p);box(u,.771,.116,1.62,.09,.481,ink,p)
 }
}
// Reflective vinyl across the outside of each glass pane.
const sheen=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pano:{value:tex(assets.fuji)}},
vertexShader:`varying vec3 wp;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
fragmentShader:`varying vec3 wp;uniform sampler2D pano;
void main(){vec3 d=normalize(wp-cameraPosition);vec3 c=texture2D(pano,vec2(.5+d.x*.63,.28+d.y*1.42)).rgb;
float g=pow(1.-abs(d.z),2.);
gl_FragColor=vec4(c*1.48+vec3(.03,.056,.084),.092+.19*g+.135*smoothstep(1.66,3.28,wp.y));}`})
for(let x=-6;x<=8;x+=2)if(x!==2)plate(x,1.745,.084,1.926,2.709,sheen)
doors.forEach((d,i)=>plate(i? .5:-.5,1.41,.012,.92,2.312,sheen,d))
let mat=paint(256,256,c=>{rect(c,0,0,256,256,'#485157');for(let i=0;i<256;i+=5)rect(c,0,i,256,2,'#182532')},true,true)
mat.repeat.set(4,1)
plate(2,.155,.818,2.692,1.022,standard(0x8a9bb1,.89,.02,mat)).rotation.x=-PI/2
const markings=paint(3072,1536,(c,w,h)=>{
 c.scale(96,96);c.translate(16,-2)
 rect(c,-16,2,32,16,'#00ff00')
 for(let x=-9;x<=12;x+=3){
  rect(c,x-.055,2.02,.11,5.17,'#ffff00');rect(c,x-.24,7.105,.48,.11,'#ffff00')
 }
 rect(c,-16,11.56,32,.116,'#ffff00');rect(c,-16,14.88,32,.112,'#00ffff')
 for(let j=0;j<9;j++)rect(c,-10.5,11.97+j*.745,3.1,.416,'#ffff00')
 rect(c,-6.72,11.66,.279,3.19,'#ffff00')
 c.lineCap='round'
 for(let j=0;j<25;j++){
  let x=range(-14,12),y=range(2,17),t=range(0,6)
  for(let i=0;i<42;i++){
   c.strokeStyle=pick(['#000a','#0007','#0009']);c.lineWidth=range(.009,.031)
   c.beginPath();c.moveTo(x,y);t+=range(-.73,.73);x+=Math.cos(t)*range(.05,.22);y+=Math.sin(t)*range(.05,.22);c.lineTo(x,y);c.stroke()
   if(random()<.09){c.lineWidth=.009;c.lineTo(x+range(-.26,.26),y+range(-.26,.26));c.stroke()}
  }
 }
 for(let x of [-7.5,-4.5,1.5,7.5])for(let s of [-1,1]){
  for(let i=0;i<23;i++){
   c.strokeStyle='rgba(0,0,0,.09)';c.lineWidth=range(.012,.045);
   c.beginPath();c.moveTo(x+s*.72+range(-.1,.1),range(2.7,5.9));c.quadraticCurveTo(x+s*.72,9,x+4+s*.78+range(-.09,.09),10.4);c.stroke()
  }
 }
 for(let j=0;j<26000;j++)rect(c,range(-15,15),range(2,18),range(.008,.078),range(.01,.053),'#0006')
},false)
const clockUniform={value:0};
const ground=new Reflector(new T.PlaneGeometry(190,135),{textureWidth:mobile?768:1280,textureHeight:mobile?480:768,multisample:0,shader:{
uniforms:{color:{value:null},textureMatrix:{value:null},tDiffuse:{value:null}},
vertexShader:`uniform mat4 textureMatrix;varying vec4 ref;varying vec3 world;
void main(){vec4 p=vec4(position,1.);ref=textureMatrix*p;world=(modelMatrix*p).xyz;gl_Position=projectionMatrix*modelViewMatrix*p;}`,
fragmentShader:`uniform float rainTime;uniform sampler2D tDiffuse,noiseMap,stone,marks;uniform highp sampler3D bounce;varying vec4 ref;varying vec3 world;
float n(vec2 p){return texture2D(noiseMap,p/256.).r;}
float hash(vec2 uv){return fract(52.982*fract(dot(uv,vec2(.06711056,.00583715))));}
void main(){
 vec2 p=world.xz,q=ref.xy/ref.w;
 float rock=texture2D(stone,p*.213).r;
 float grit=texture2D(stone,p.yx*.71).r;
 float fine=hash(gl_FragCoord.xy);
 float f=n(p*.65)*.50+n(p*1.38)*.25+n(p*4.)*.14+n(p*10.)*.08+n(p*26.)*.03;
 f+=.086*exp(-.17*pow(abs(p.x-.8),2.)-.32*pow(abs(p.y-12.6),2.));
 float wet=smoothstep(.38,.66,f+.11*(rock-.4));
 float pool=smoothstep(.535,.572,f+.065*(grit-.45));
 float rough=(1.-pool)*(.85-.49*wet)+.051;
 float grazing=1.-abs(normalize(cameraPosition-world).y);
 vec2 scratches=texture2D(noiseMap,p*vec2(.139,.205)).gb-.5;
 // Sporadic water drops: concentric normals disturb only the specular puddles.
 vec2 cell=floor(p/1.82);
 float phase=fract(rainTime*.415+hash(cell));
 vec2 delta=fract(p/1.82)-.25-.5*texture2D(noiseMap,cell/256.).gb;
 float wave=length(delta)-.334*phase;
 q+=pool*.006*(1.-phase)*exp(-abs(wave)*62.)*sin(wave*173.)*delta/(length(delta)+.02);
 q+=(scratches+vec2(grit-.47,rock-.47))*vec2(.026,.191)*rough;
 vec3 reflection=vec3(0.);
 for(int i=0;i<12;i++){
  float k=(float(i)+fine)/12.-.5;
  reflection+=texture2D(tDiffuse,clamp(q+vec2(k*.005,k*.16)*rough,.001,.999)).rgb;
 }
 reflection/=12.;
 vec2 uv=(p-vec2(-16.,2.))/vec2(32.,16.);
 vec3 mark=texture2D(marks,vec2(uv.x,1.-uv.y)).rgb;
 if(max(abs(uv.x-.5),abs(uv.y-.5))>.5)mark=vec3(0.,1.,0.);
 float paint=max(mark.r,mark.b)*smoothstep(.20,.43,grit*.55+rock*.45+fine*.12);
 vec3 pigment=mix(vec3(.52,.53,.53),vec3(.93,.34,.028),mark.b);
 vec3 albedo=mix(vec3(.049,.056,.076),pigment,paint*.9);
 vec3 incident=vec3(.29,.34,.54)+texture(bounce,clamp((world+vec3(16.,0.,10.))/vec3(32.,6.,28.),0.,1.)).rgb*.55;
 incident+=vec3(1.,.704,.384)*smoothstep(0.,2.,p.y)*exp(-.42*abs(p.y-1.))*(1.-smoothstep(8.,12.,abs(p.x-1.)));
 incident+=vec3(1.,.55,.21)*1.31*exp(-.105*dot(p-vec2(9.,10.),p-vec2(9.,10.)));
 vec2 beam=p-vec2(-4.5,6.45);beam.x+=beam.y*.07;
 incident+=vec3(1.,.94,.75)*4.*exp(-.17*abs(beam.y))*smoothstep(-.3,1.,beam.y)*exp(-pow(abs(beam.x)/(.9+.28*abs(beam.y)),2.));
 float grain=clamp(.15+rock*1.18+grit*.48+(fine-.5)*.43,.08,1.6);
 float reflectance=mix(.038+.14*wet,.47,pool)*(.41+pow(grazing,4.)*1.47);
 vec3 color=albedo*incident*grain*(1.-.72*wet)+reflection*reflectance*mix(grain*grain,1.,pool)*(1.-.48*paint);
 color*=mark.g;
 color=mix(color,vec3(.085,.1,.16),smoothstep(29.,88.,length(p)));
 gl_FragColor=vec4(color,1.);
}`}})
Object.assign(ground.material.uniforms,{rainTime:clockUniform,noiseMap:{value:noise},stone:{value:stone},marks:{value:markings},bounce:{value:bounce}})
ground.rotation.x=-PI/2;scene.add(ground)
if(!half)ground.getRenderTarget().texture.type=T.UnsignedByteType
// Batch static meshes sharing identical materials, keeping glass separate.
statics.updateMatrixWorld(true)
const batches=new Map()
statics.traverse(a=>{
 if(!a.isMesh)return;let g=a.geometry.index?a.geometry.toNonIndexed():a.geometry.clone();
 g.applyMatrix4(a.matrixWorld);for(let name of Object.keys(g.attributes))if(!['position','normal','uv'].includes(name))g.deleteAttribute(name)
 if(!g.attributes.uv)g.setAttribute("uv",new T.BufferAttribute(new Float32Array(g.attributes.position.count*2),2))
 if(!batches.has(a.material))batches.set(a.material,[]);batches.get(a.material).push(g)
})
scene.remove(statics)
for(let [m,gs] of batches)scene.add(new T.Mesh(mergeGeometries(gs),m))
ground.visible=false
// Local HDR environment captured at the apron. Includes real emissive shop geometry.
const probe=new T.WebGLCubeRenderTarget(128,{type,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
const cc=new T.CubeCamera(.15,430,probe);cc.position.set(-1,1.55,5.8);cc.update(renderer,scene)
scene.environment=probe.texture;scene.environmentIntensity=.58
ground.visible=true
// Half-float post pipeline. Extract highlights, blur and combine at two radii.
const target=(d=true)=>new T.WebGLRenderTarget(2,2,{type,depthBuffer:d})
const hdr=target(), bloom=target(false),wide=target(false)
const screen=new T.OrthographicCamera(-1,1,1,-1,.1,10);screen.position.z=1
function pass(uniforms,code){
 return new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,
 vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`varying vec2 v;uniform sampler2D im,blur,big;uniform vec2 stepUV;
 ${code}`}))
}
let lum=pass({im:{value:hdr.texture},stepUV:{value:new T.Vector2()}},`
void main(){vec3 c=vec3(0.);
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec3 a=texture2D(im,v+vec2(x,y)*stepUV).rgb;c+=max(a-.72,0.);}
 gl_FragColor=vec4(c/9.,1.);}`)
let haze=pass({im:{value:bloom.texture},stepUV:{value:new T.Vector2()}},`
void main(){vec3 c=vec3(0.);float n=0.;
 for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++){vec2 p=vec2(i,j);float g=exp(-dot(p,p)*.16);c+=g*texture2D(im,v+p*stepUV).rgb;n+=g;}
 gl_FragColor=vec4(c/n,1.);}`)
let finish=pass({im:{value:hdr.texture},blur:{value:bloom.texture},big:{value:wide.texture},stepUV:{value:new T.Vector2()}},`
void main(){
 vec3 c=texture2D(im,v).rgb;
 vec3 a=texture2D(im,v+stepUV*vec2(.56,.56)).rgb;
 vec3 d=texture2D(im,v+stepUV*vec2(-.56,.56)).rgb;
 vec3 e=texture2D(im,v+stepUV*vec2(.56,-.56)).rgb;
 vec3 f=texture2D(im,v+stepUV*vec2(-.56,-.56)).rgb;
 float edge=length(a-f)+length(d-e);
 c=mix(c,(a+d+e+f)*.25,.39*smoothstep(.13,.49,edge));
 vec3 b=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec2 p=vec2(i,j)*stepUV;
 b+=texture2D(blur,v+p*4.).rgb*.17+texture2D(big,v+p*13.).rgb*.27;}
 c+=b/9.;
 c*=1.025-.51*dot(v-.5,v-.5);
 c=mix(c, .63+.37*(1.-exp(-max(c-.63,0.)/.37)),step(.63,c));
 c=pow(max(c,vec3(0.)),vec3(.99,1.,1.01));
 float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=grain*.009;
}`)
function resize(w,h,scale){
 camera.aspect=w/h;camera.updateProjectionMatrix()
 w=Math.round(w*scale);h=Math.round(h*scale);renderer.setSize(w,h,false)
 hdr.setSize(w,h);bloom.setSize(Math.ceil(w/4),Math.ceil(h/4));wide.setSize(Math.ceil(w/12),Math.ceil(h/12))
 lum.material.uniforms.stepUV.value.set(1.27/w,1.27/h);haze.material.uniforms.stepUV.value.set(7/w,7/h);finish.material.uniforms.stepUV.value.set(1/w,1/h)
 ground.getRenderTarget().setSize(Math.min(1440,Math.ceil(w*.85)),Math.min(960,Math.ceil(h*.85)))
}
const views=[[-5.75,2.24,24.9,.62,3.14,0,39.2],[3.77,1.06,12.65,-.668,1.87,0,48],[-.96,1.64,4.818,1.499,1.75,-2,50],[1.84,1.595,-.523,.783,1.511,-5.5,68]]
function draw(view,t,film=false){
 let opening=film ? T.MathUtils.smoothstep(t-1.7,10.52,11.91)*(1-T.MathUtils.smoothstep(t-1.7,13.2,14.83)) : 0
 doors[0].position.x=2-opening*.935;doors[1].position.x=2+opening*.935;
 clockUniform.value=t;let [x,y,z,u,v,w,fov]=view
 camera.fov=film ? fov : fov*(1+Math.min(.36+.94*clamp((z-13)/11,0,1),Math.max(0,1.75-camera.aspect)*.49+Math.max(0,1.23-camera.aspect)*.48));camera.position.set(x,y,z);camera.lookAt(u,v,w);camera.updateProjectionMatrix()
 for(let attr of flags){
  for(let j=0;j<attr.count;j++){
   let a=attr.getX(j)+.289,b=attr.getY(j)
   attr.setZ(j,.109*a*Math.sin(8*a+3*b+t*1.71)+.05*a*Math.sin(b*5-t*1.2))
  }attr.needsUpdate=true
 }
 renderer.setRenderTarget(hdr);renderer.render(scene,camera)
 renderer.setRenderTarget(bloom);renderer.render(lum,screen)
 renderer.setRenderTarget(wide);renderer.render(haze,screen)
 renderer.setRenderTarget(null);renderer.render(finish,screen)
}
