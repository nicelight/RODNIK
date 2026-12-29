const {chromium, devices} = require(process.cwd()+'/frontend/node_modules/@playwright/test')
const assert = require('node:assert/strict')
;(async()=>{
 const browser = await chromium.launch()
 try {
  for(const [mobile, count] of [[false,1],[false,2],[true,1]]) {
   const context = await browser.newContext(mobile?devices['Pixel 5']:{viewport:{width:1366,height:900}})
   try {
    const spouses = ['s','t'].slice(0,count)
    const kids = Array.from({length:mobile?24:4},(_,i)=>'k'+i)
    const tree = {personId:'a',treeId:'tree',
     cards:['a',...spouses,...kids].map(id=>({personId:id,name:({a:'Иван',s:'Катя',t:'Ира'})[id]||'Саша',id:'card-'+id,revision:1,variants:[]})),
     marriages:spouses.map(id=>({id:'m'+id,firstId:id,secondId:'a',active:true})),
     links:kids.map(childId=>({childId,parentId:'a'}))}
    const requests = []
    await context.route('**/*',route=>{
     const url = new URL(route.request().url())
     if(url.origin!=='https://family.test') return route.abort()
     if(url.pathname.startsWith('/api/access/'))return route.fulfill({status:204})
     if(url.pathname.startsWith('/api/')){
      requests.push(route.request().method()+' '+url.pathname)
      return route.fulfill({json:{tree}})
     }
     return route.fulfill({path:'frontend/dist-stage'+(url.pathname==='/'?'/index.html':url.pathname)})
    })
    const p = await context.newPage()
    const tick = ()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    const btn = id=>p.locator('button[data-person="'+id+'"]')
    const center = id=>btn(id).evaluate(el=>{
     const r=el.getBoundingClientRect()
     return {x:r.x+r.width/2,y:r.y+r.height/2,d:r.width}
    })
    const check = async(label,expected)=>{
     await tick()
     const seen = await p.locator('button[data-person]').evaluateAll(nodes=>nodes.filter(el=>{
      const s=getComputedStyle(el)
      return s.outlineStyle==='solid' && parseFloat(s.outlineWidth)===4
     }).map(el=>el.dataset.person).sort())
     console.log(label, seen)
     await p.screenshot({path:__dirname+'/verify-'+label+'.png',scale:'css'})
     assert.deepEqual(seen,[...expected].sort())
     assert.equal(await p.locator('dialog[open],article [aria-pressed=true],form strong').count(),0)
     assert.deepEqual(requests,['GET /api/tree'])
    }
    await p.goto('https://family.test')
    await btn('a').waitFor()
    await p.evaluate(()=>document.fonts.ready)
    await tick()
    console.log(browser.version(),p.viewportSize(),{mobile,count})
    if(mobile){
     await p.getByRole('button',{name:'Выбрать'}).tap()
     for (const id of ['a','s','k11','k12']) await btn(id).tap()
     await check('touch',['k11','k12'])
     const before = await center('k11')
     const scene = p.locator('.family-tree')
     const left = await scene.evaluate(el=>el.scrollLeft)
     await scene.evaluate(el=>el.scrollLeft=0)
     await btn('k11').waitFor({state:'detached'})
     await btn('k12').waitFor({state:'detached'})
     await scene.evaluate((el,x)=>el.scrollLeft=x,left)
     await check('return',['k11','k12'])
     assert.deepEqual(await center('k11'),before)
     await btn('k12').tap()
     await check('untap',['k11'])
     await p.getByRole('button',{name:'Готово'}).tap()
     await check('finish',[])
     await btn('k11').tap()
     assert.equal(await btn('k11').getAttribute('aria-pressed'),'true')
     continue
    }
    const before = await center('a')
    await p.mouse.move(before.x,before.y)
    await p.mouse.wheel(0,-400)
    await p.waitForFunction(()=>document.querySelector('.portraits').style.transform==='scale(1.2)')
    await tick()
    const a=await center('a')
    const k=await Promise.all(kids.map(async id=>({id,...await center(id)})))
    k.sort((a,b)=>a.x-b.x)
    const right = count===1?k[3].x-10:k[3].x+70
    const top=a.y+35
    const left=k[0].x-70
    const bottom=count===1?k[0].y-16:a.y-30
    console.log({a,k,right,top,left,bottom})
    await p.mouse.move(right,top)
    await p.mouse.down()
    await p.mouse.move(left,bottom,{steps:5})
    await tick()
    assert(await p.locator('.marquee').isVisible())
    await p.mouse.up()
    await check('reverse'+count,count===1?k.slice(0,3).map(x=>x.id):spouses)
    assert.deepEqual(await center('a'),a)
    if(count===1){
     const ctrl = id=>btn(id).click({modifiers:['Control']})
     for(const id of ['a','s',k[1].id])await ctrl(id)
     await check('two',[k[0].id,k[2].id])
     await p.keyboard.press('Escape')
     await check('escape',[])
     await ctrl(k[3].id)
     await check('add',[k[3].id])
     await p.mouse.click(right,top)
     await check('background',[])
    }
   } finally { await context.close() }
  }
 } finally { await browser.close() }
})()
