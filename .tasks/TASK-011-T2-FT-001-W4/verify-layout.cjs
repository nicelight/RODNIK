const { chromium,devices,expect }=require(process.cwd()+'/frontend/node_modules/@playwright/test')
async function run(browser,profile,long) {
  const names=['Али','Лола','Вера',long?'Евгения Миронова':'Ева','Умар','Саида','Исмаил']
  const tree={treeId:'f',personId:'p0',marriages:[],
    cards:names.map((name,i)=>({id:'c'+i,revision:1,personId:'p'+i,name,variants:[]})),
    links:[0,1,2,0,4,5].map((p,i)=>({parentId:'p'+(i+1),childId:'p'+p}))}
  const ctx=await browser.newContext(profile)
  try {
    await ctx.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!=='https://verify.test') return route.abort()
      if(url.pathname==='/api/tree') return route.fulfill({json:{tree}})
      if(url.pathname.startsWith('/api/access/')) return route.fulfill({status:204})
      return route.fulfill({path:'frontend/dist-stage'+(url.pathname==='/'?'/index.html':url.pathname)})
    })
    const page=await ctx.newPage()
    const button=name=>page.getByRole('button',{name,exact:true})
    const press=async name=>profile.hasTouch?button(name).tap():button(name).press('Enter')
    const frames=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))))
    await page.goto('https://verify.test')
    await button('Вера').waitFor()
    await page.evaluate(()=>document.fonts.ready)
    await press('Вера')
    await frames()
    await expect(button(names[3])).toHaveCount(0)
    await page.coverage.startJSCoverage({resetOnNavigation:false})
    await press('Раскрыть ветвь')
    await frames()
    const entries=await page.coverage.stopJSCoverage()
    const entry=entries.find(e=>e.url.includes('/assets/index-'))
    const counts=entry.functions.map(f=>({...f.ranges[0],code:entry.source.slice(f.ranges[0].startOffset,f.ranges[0].endOffset)}))
    const layout=counts.find(f=>f.code.startsWith('function ')&&f.code.slice(0,120).includes('labelHeights:')&&f.code.includes('neighbors:'))
    const bezier=counts.find(f=>f.code.startsWith('({parentId:')&&f.code.includes('left:Math.min(')&&f.code.includes('bottom:Math.max('))
    if(long && (!layout || !bezier)) throw Error("Cannot identify layout or edge callbacks")
    console.log(JSON.stringify({viewport:profile.viewport,name:names[3],height:(await page.locator('h2[data-person=p3]').boundingBox()).height,layout:layout?.code.slice(0,75),calls:layout?.count ?? 0,bezier:bezier?.code.slice(0,75),curves:bezier?.count ?? 0,allEdges:tree.links.length}))
    await expect(button('Вера')).toBeFocused()
    await expect(button('Исмаил')).toHaveCount(0)
  }finally{await ctx.close()}
}
;(async()=>{
 const browser=await chromium.launch()
 console.log(browser.version())
 try {
   for(const profile of [devices['Pixel 5'],{viewport:{width:1440,height:900},hasTouch:false}]) for(const long of [false,true]) await run(browser,profile,long)
 } finally {await browser.close()}
})()
