const {chromium,devices}=require(process.cwd()+'/frontend/node_modules/@playwright/test')
const assert=require('node:assert/strict')
const close=(a,b)=>assert(Math.abs(a-b)<1, a+' != '+b)
;(async()=>{
const browser=await chromium.launch()
const failures=[]
try {
for(const [touch,m] of [[false,1],[false,2],[true,1],[true,2]]) {
 const context=await browser.newContext(touch?devices['Pixel 5']:{viewport:{width:1440,height:900}})
 try {
 const ids=['a','l','v','u','g','z'].slice(0,m+4)
 const tree={treeId:'x',personId:'a',cards:ids.map((id,i)=>({name:['Али','Лола','Вера','Умар','Нина','Зоя'][i],personId:id,id:'card'+id,revision:1,variants:[]})),
 marriages:['l','z'].slice(0,m).map((id,i)=>({id:'s'+i,firstId:id,secondId:'a',active:true})),
 links:['av','au','vg'].map(([childId,parentId])=>({childId,parentId}))}
 let writes=0
 await context.route('**/*',route=>{
 const u=new URL(route.request().url())
 if(u.origin!=='https://family.test')return route.abort()
 if(u.pathname.startsWith('/api/tree')){if(route.request().method()!=='GET')writes++;return route.fulfill({json:{tree}})}
 if(u.pathname.startsWith('/api/access/'))return route.fulfill({status:204})
 return route.fulfill({path:'frontend/dist-stage'+(u.pathname==='/'?'/index.html':u.pathname)})})
 const p=await context.newPage()
 const s=await context.newCDPSession(p)
 await p.goto('https://family.test')
 const btn=id=>p.locator('button[data-person="'+id+'"]')
 await btn('v').waitFor()
 await p.evaluate(()=>document.fonts.ready)
 const tick=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
 await tick()
 console.log(browser.version(),p.viewportSize(),{m,touch})
 const snapshot=()=>p.evaluate(()=>{
 const nodes=Object.fromEntries([...document.querySelectorAll('article button')].map(el=>{
 const r=el.getBoundingClientRect();return [el.dataset.person,{x:r.x+r.width/2,y:r.y+r.height/2,d:r.width}]}))
 const edges=[...document.querySelectorAll('svg path')].map(el=>[0,el.getTotalLength()].map(l=>{
 const q=el.getPointAtLength(l).matrixTransform(el.getScreenCTM());return {x:q.x,y:q.y}}))
 return {nodes,edges}
 })
 const checked=async()=>{
 const {nodes,edges}=await snapshot()
 assert.equal(edges.length,tree.links.length)
 tree.links.forEach(({childId,parentId},i)=>[childId,parentId].forEach((id,j)=>{close(nodes[id].x,edges[i][j].x);close(nodes[id].y,edges[i][j].y)}))
 return nodes
 }
 const drag=async(id,dx,dy,fixed=false,via=null)=>{
 const before=await checked(),a=before[id]
 const move=async(type,x,y)=>{if(touch)return s.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:type==='End'?[]:[{x,y}]})
 if(type==='End')return p.mouse.up()
 await p.mouse.move(x,y);if(type==='Start')await p.mouse.down()}
 await move('Start',a.x+6,a.y-3)
 if(via) await p.evaluate(()=>{
 const orig=Intl.Segmenter.prototype.segment
 window.calls=[]
 Intl.Segmenter.prototype.segment=function(value){window.calls.push(value);return orig.call(this,value)}
 })
 if(via){const b=before[via];await move('Move',b.x+6,b.y-3);await tick();const n=await checked(); close(n[id].x,b.x);close(n[id].y,b.y)
 console.log('via',via,n[id], 'initial() names on one move',await p.evaluate(()=>window.calls.splice(0)))}
 await move('Move',a.x+dx+6,a.y+dy-3)
 await tick()
 const during=await checked()
 if(via){const calls=await p.evaluate(()=>window.calls.splice(0));console.log('next move',calls);if(calls.some(name=>name!=='Вера'))failures.push({m,touch,unrelatedNames:calls.filter(name=>name!=='Вера')})}
 await move('End')
 await tick()
 const after=await checked()
 for(const nodes of [during,after])for(const i of ids){
 const shift=id===i&&!fixed
 close(nodes[i].x,before[i].x+(shift?dx:0));close(nodes[i].y,before[i].y+(shift?dy:0));close(nodes[i].d,before[i].d)
 }
 console.log(id,a,'=>',after[id],tree.links.map(e=>e.childId+e.parentId))
 }
 
    for (let i=0; i<2; i++) {
      await p.locator('nav button').filter({hasText:'+'}).click()
      await tick()
    }
    const initial=await checked()
    close(initial.a.d, touch?84:120)
    console.log('initial 120%',initial)
  
 await drag('v',(touch?42:80)-initial.v.x,-30,false,'u')
 for(const id of ids.filter(i=>['a','z','l'].includes(i))){
 const fixed=id==='a'||m===1
 await drag(id,0,68,fixed)
 if(!touch){
 const b=(await checked())[id]
 await btn(id).hover()
 await p.keyboard.down('Control');await p.mouse.wheel(0,-100);await p.keyboard.up('Control');await tick()
 const a=(await checked())[id];console.log('Ctrl',id,b.d,'=>',a.d)
 close(a.d,b.d*(fixed?1:1.1))
 }}
 assert.equal(writes,0)
 if(!touch){
 const before=await checked()
 await btn('a').hover();await p.mouse.wheel(0,-1200);await tick()
 await btn('a').click()
 await p.getByRole('button',{name:'Перейти — Вера'}).click()
 await tick()
 const after=await checked()
 const stats=await p.locator('.family-tree').evaluate(el=>({scrollLeft:el.scrollLeft,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth, active:document.activeElement.dataset.person}))
 const visible=await btn('v').evaluate(el=>new Promise(resolve=>{const o=new IntersectionObserver(([e])=>{resolve(e.intersectionRatio);o.disconnect()});o.observe(el)}))
 console.log('after tree zoom, go to Vera',before.v,after.v,after.a,stats,{visible})
 assert.equal(stats.active,'v'); if(visible < .99)failures.push({m,touch,afterFocus:'Вера',visible})
 }
 }finally{await context.close()}
}
assert.deepEqual(failures,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
