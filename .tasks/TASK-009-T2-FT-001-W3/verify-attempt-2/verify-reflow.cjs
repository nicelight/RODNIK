const {chromium}=require(process.cwd()+'/frontend/node_modules/playwright')
const assert=require('node:assert/strict')
const names=['Александр Владимирович Миронов','Александра Сергеевна Миронова','Елизавета Николаева','Виктория Кузнецова','Ҷамшед','Елена','Умар','Саида']
const tree={treeId:'test',personId:'0',
 cards:names.map((name,i)=>({name,id:'c'+i,personId:String(i),revision:1,variants:[]})),
 links:[[0,4],[1,4],[5,0],[6,0],[7,5]].map(([p,c])=>({parentId:String(p),childId:String(c)})),
 marriages:[1,2,3].map(i=>({id:'m'+i,firstId:String(i),secondId:'0',active:i===1}))};
(async()=>{
 const browser=await chromium.launch()
 try{
  console.log({chromium:browser.version(),node:process.version})
  const context=await browser.newContext({viewport:{width:1440,height:900}})
  try{
   const calls=[]
   await context.route('**/*',route=>{
    const req=route.request(), u=new URL(req.url())
    if (u.origin!=='https://reflow.test')return route.abort()
    if (u.pathname==='/api/tree') {calls.push(req.method());return route.fulfill({json:{tree}})}
    if (u.pathname.startsWith('/api/access/'))return route.fulfill({status:204})
    return route.fulfill({path:'frontend/dist-stage'+(u.pathname==='/'?'/index.html':u.pathname)})
   })
   const page=await context.newPage()
   await page.goto('https://reflow.test')
   await page.getByRole('button',{name:names[1],exact:true}).press('Enter')
   for(const width of [1440,393,1440]){
    await page.setViewportSize({width,height:width===393?727:900})
    const result=await page.evaluate(async()=>{
     await document.fonts.ready
     for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
     const names=[...document.querySelectorAll('article h2')], portraits=[...document.querySelectorAll('article button')]
     const lines=names.map(n=>{const r=document.createRange();r.selectNodeContents(n);return [...r.getClientRects()]})
     const gap=Math.min(...[5,6].map(i=>portraits[i].getBoundingClientRect().top))-Math.max(...lines.slice(0,2).flat().map(l=>l.bottom))
     const collisions=[]
     for (const [i,rects] of lines.entries()) for(const a of rects) for(const el of [...names,...portraits]){
      if(el===names[i])continue
      const b=el.getBoundingClientRect()
      if(a.top<b.bottom && a.bottom>b.top && a.left<b.right && a.right>b.left)collisions.push([i,el.textContent])
     }
     return {width:innerWidth,gap,collisions,lines:lines.map(l=>l.length),names:names.map(n=>n.textContent),
      selected:portraits.filter(p=>p.ariaPressed==='true').map(p=>p.ariaLabel),pairVisible:lines.slice(0,2).flat().every(r=>r.top>=0&&r.left>=0&&r.bottom<=innerHeight&&r.right<=innerWidth)}
    })
    console.log(JSON.stringify(result))
    assert.equal(result.width,width);assert.ok(result.gap>0);assert.deepEqual(result.collisions,[]);assert.equal(result.pairVisible,true)
    assert.deepEqual(result.names,names);assert.deepEqual(result.selected,[names[1]])
   }
   console.log({calls});assert.deepEqual(calls,['GET'])
  }finally{await context.close()}
 }finally{await browser.close()}
})()
