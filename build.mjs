import fs from 'node:fs'
import vm from 'node:vm'
const read=f=>fs.readFileSync(f,'utf8')
const url=f=>'data:image/webp;base64,'+fs.readFileSync(f+'.webp').toString('base64')
const vars={engine:read('engine.js'),scene:read('scene.js'),controls:read('controls.js'),license:read('LICENSE')+'\n'+read('THREE-LICENSE.txt'),tablet:url('still/tablet'),phone:url('still/phone'),hero:url('still/0'),stills:[1,2,3].map(i=>JSON.stringify(url('still/'+i))).join(','),art:JSON.stringify(Object.fromEntries(['fuji','shelf','ads','road'].map(t=>[t,url('art/'+t)])))}
let html=read('page.html').replace(/@@(\w+)@@/g,(_,key)=>vars[key])
for(let [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(script)
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/index.html',html)
