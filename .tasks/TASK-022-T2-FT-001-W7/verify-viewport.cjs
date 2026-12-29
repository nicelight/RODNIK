const {chromium,devices}=require(process.cwd()+'/node_modules/playwright')
const kids=Array.from({length:11},(_,i)=>'Д'+i), grand=kids.map((_,i)=>'В'+i)
const tree={treeId:'test',personId:'Али',marriages:[],
 cards:['Али',...kids,...grand].map(name=>({name,personId:name,id:'c'+name,revision:1,variants:[]})),
 links:[...kids.map(childId=>({childId,parentId:'Али'})),...grand.map((childId,i)=>({childId,parentId:kids[i]}))]}
;(async()=>{
const browser=await chromium.launch()
const context=await browser.newContext(devices['Pixel 5'])
try{
await context.route('**/*',route=>{
 const url=new URL(route.request().url())
 if(url.origin!=='https://family.test')return route.abort()
 if(url.pathname==='/api/tree')return route.fulfill({json:{tree}})
 if(url.pathname.startsWith('/api/access/'))return route.fulfill({status:204})
 return route.fulfill({path:'dist-stage'+(url.pathname==='/'?'/index.html':url.pathname)})
})
const page=await context.newPage()
const button=name=>page.getByRole('button',{name,exact:true})
const el=page.locator('.family-tree')
const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
const read=async(label)=>{
 await wait()
 const data=await el.evaluate(el=>{
  const people=Object.fromEntries([...el.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return[b.dataset.person,[r.x+r.width/2,r.y+r.height/2,b.className]]}))
  const edges=[...el.querySelectorAll('svg path')].map(p=>[0,p.getTotalLength()].map(t=>{const {x,y}=p.getPointAtLength(t).matrixTransform(p.getScreenCTM());return[x,y]}))
  return{scroll:el.scrollLeft,people,edges}
 })
 console.log(JSON.stringify({label,...data}))
 await page.screenshot({path:(process.argv[2]||__dirname)+'/verify-'+label+'.png',scale:'css'})
 return data
}
await page.goto('https://family.test')
await button('Али').waitFor()
await page.evaluate(()=>document.fonts.ready)
const baseline=await read('baseline')
await button('Выбрать').tap()
await el.evaluate(e=>e.scrollLeft=0)
await wait()
await button('Д1').tap()
await read('left')
await el.evaluate((e,w)=>e.scrollLeft=w,baseline.scroll)
await wait()
await button('Д4').tap()
const pos=await read('selected')
const session=await context.newCDPSession(page)
const [x,y]=pos.people.Д4
for(const [type,touchPoints] of [['touchStart',[{x,y}]],['touchMove',[{x:x+264,y:y-61}]],['touchEnd',[]]]){
 await session.send('Input.dispatchTouchEvent',{type,touchPoints})
 await read(type)
}
await page.waitForTimeout(2100)
await read('rest')
await el.evaluate(e=>e.scrollLeft+=1)
await read('scrolled')
}finally{await context.close();await browser.close()}
})()
