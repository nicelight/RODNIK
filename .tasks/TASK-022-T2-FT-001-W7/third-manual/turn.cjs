const {chromium,devices}=require(process.cwd()+'/node_modules/playwright')
const names=['Аня','Борис','Яна','Али']
const tree={treeId:'family',personId:'Али',marriages:[],
 cards:names.map(name=>({name,personId:name,id:'c'+name,revision:1,variants:[]})),
 links:names.slice(0,3).map(childId=>({childId,parentId:'Али'}))}
;(async()=>{
 const browser=await chromium.launch()
 const context=await browser.newContext(devices['Pixel 5'])
 try {
  await context.route('**/*',route=>{
   const url=new URL(route.request().url())
   if(url.origin!=='https://family.test')return route.abort()
   if(url.pathname==='/api/tree')return route.fulfill({json:{tree}})
   if(url.pathname.startsWith('/api/access/'))return route.fulfill({status:204})
   return route.fulfill({path:'dist-stage'+(url.pathname==='/'?'/index.html':url.pathname)})
  })
  const page=await context.newPage()
  const button=name=>page.getByRole('button',{name,exact:true})
  const read=async label=>{
    const data=await page.locator('.family-tree').evaluate(el=>({
     selected:[...el.querySelectorAll('button.in-group')].map(b=>b.dataset.person),
     portraits:[...el.querySelectorAll('button[data-person]')].map(b=>{const r=b.getBoundingClientRect();return[b.dataset.person,r.x+r.width/2,r.y+r.height/2]}),
     paths:[...el.querySelectorAll('svg path')].map(p=>[0,p.getTotalLength()].map(t=>{const {x,y}=p.getPointAtLength(t).matrixTransform(p.getScreenCTM());return[x,y]})),
    }))
    console.log(JSON.stringify({label,...data}))
    if(label==='end')await page.screenshot({path:process.argv[2]+'/verify-turn-end.png',scale:'css'})
    return data
  }
  await page.goto('https://family.test')
  await button('Али').waitFor()
  await page.evaluate(()=>document.fonts.ready)
  for(const name of ['Выбрать','Аня','Борис']) await button(name).tap()
  const session=await context.newCDPSession(page)
  const {portraits:initial}=await read('initial')
  const [,sx,sy]=initial.find(p=>p[0]==='Борис')
  for (const [type,touchPoints] of [['touchStart',[{x:sx,y:sy}]],['touchMove',[{x:sx+12,y:sy+8}]],['touchEnd',[]]]) await session.send('Input.dispatchTouchEvent',{type,touchPoints})
  const {portraits}=await read('start')
  const [,x,y]=portraits.find(p=>p[0]==='Борис')
  const [,ox,oy]=portraits.find(p=>p[0]==='Али')
  for(const [type,touchPoints] of [['touchStart',[{x,y}]],['touchMove',[{x:ox,y:oy}]],['touchEnd',[]]])await session.send('Input.dispatchTouchEvent',{type,touchPoints})
  await page.waitForTimeout(120)
  await read('return')
  if(!process.argv[3])await page.setViewportSize({width:727,height:393})
  await page.waitForTimeout(200)
  await read('after')
  await page.waitForTimeout(1900)
  await read('end')
 }finally{await context.close();await browser.close()}
})()
