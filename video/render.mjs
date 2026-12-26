import * as T from 'three'
import {Reflector} from 'three/addons/objects/Reflector.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createCanvas,loadImage,Image} from '@napi-rs/canvas'
import fs from 'node:fs'
import gles from 'node-gles-webgl2'
const W=Number(process.argv[2]||1080),H=Number(process.argv[3]||1920)
const first=Number(process.argv[4]||0),last=Number(process.argv[5]||480)
if(![W,H,first,last].every(Number.isInteger)||W<=0||H<=0||first<0||last>480||first>=last)
 throw Error("Usage: node video/render.mjs width height start end (0 <= start < end <= 480)")
const gl=gles.createWebGLRenderingContext({width:W,height:H,majorVersion:3,minorVersion:0})
const canvas={width:W,height:H,addEventListener(){},removeEventListener(){},style:{},getContext(){return gl},setAttribute(){}}
gl.canvas=canvas;
globalThis.document={createElementNS(){return createCanvas(2,2)},createElement(){return createCanvas(2,2)}}
globalThis.HTMLCanvasElement=createCanvas(1,1).constructor
globalThis.HTMLImageElement=Image
const ctx= new Proxy(gl,{get(t,k){
if(k==="createFramebuffer")return ()=>({id:gl.createFramebuffer()});if(k==="bindFramebuffer")return (a,b)=>gl.bindFramebuffer(a,b?.id??b);if(k==="deleteFramebuffer")return f=>gl.deleteFramebuffer(f.id);
if(k==='texSubImage2D')return (...a)=>{if(a.length===7){let tex=a.pop();let c=createCanvas(tex.width,tex.height);let p=c.getContext('2d');p.translate(0,c.height);p.scale(1,-1);p.drawImage(tex,0,0);let bytes=new Uint8Array(p.getImageData(0,0,c.width,c.height).data.buffer);
a.splice(4,0,c.width,c.height);a.push(bytes);}return gl.texSubImage2D(...a)}
if(k==='pixelStorei')return (p,v)=>{if(p<37440||p>37443)gl.pixelStorei(p,v)}
let v=t[k]; return typeof v==='function'?v.bind(t):v}})
const assets={}
for(let f of ['ads.webp','fuji.webp','shelf.webp','road.webp'])assets[f.split('.')[0]]=await loadImage('art/'+f)

const boot= new Function('T','Reflector','RoundedBoxGeometry','mergeGeometries','canvas','ctx','assets','filmIntro',fs.readFileSync('scene.js','utf8')+'\nreturn {draw,resize,views,renderer}')
let app=boot(T,Reflector,RoundedBoxGeometry,mergeGeometries,canvas,ctx,assets,first<120)
app.resize(W,H,1)
import {path} from './path.mjs'
const pixels=new Uint8Array(W*H*4)
for(let i=first;i<last;i++){
 app.draw(path(i),i/24+1.7,true)
 gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
 if(gl.getError())throw Error('WebGL error at frame '+i)
 if(!process.stdout.write(Buffer.from(pixels)))await new Promise(r=>process.stdout.once('drain',r))
 if(!(i%24))console.error('Frame',i)
}
gl.destroy()
