// From frontend, node ../.tasks/FT-001/edge-zoom.cjs <temporary binary directory>
const ts=require(process.cwd()+"/node_modules/typescript")
const {run}=new Function("require","exports",ts.transpile(require("node:fs").readFileSync("browser-site.ts","utf8"),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS})+";return exports")(require("node:module").createRequire(process.cwd()+"/browser-site.ts"),{})
const {chromium,devices,expect}=require(process.cwd()+'/node_modules/@playwright/test')
const {randomUUID}=require('node:crypto')
const {existsSync}=require('node:fs')
const dir=process.argv[2]
const logins=Array.from({length:16},()=>randomUUID())
const cfg={STAGE_LOGINS:logins.join(','),STAGE_PASSWORD:randomUUID(),ADMIN_LOGIN:randomUUID(),ADMIN_PASSWORD:randomUUID()}
async function probe(browser,origin,mobile,up) {
 const context=await browser.newContext({...(mobile?devices['Pixel 5']:{viewport:{width:1440,height:900}}),ignoreHTTPSErrors:true})
 try {
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const page=await context.newPage()
  page.setDefaultTimeout(5000)
  const button=name=>page.getByRole('button',{name,exact:true})
  const act=locator=>mobile?locator.tap():locator.click()
  const [held,chosen]=up?['Малика','Рано']:['Рано','Малика']
  const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  await page.goto(origin+'/stage')
  await page.getByLabel('Логин').fill(logins[4])
  await page.getByLabel('Пароль').fill(cfg.STAGE_PASSWORD)
  await act(button('Войти'))
  await button(held).waitFor()
  await page.evaluate(()=>document.fonts.ready)
  if(mobile) await act(button('Выбрать'))
  for(const name of [held,chosen]) mobile?await button(name).tap():await button(name).click({modifiers:['Control']})
  await expect(page.locator('.in-group')).toHaveCount(2)
  const tree=page.locator('.family-tree')
  const read=()=>tree.evaluate((tree,[held,chosen])=>{
    const box=tree.getBoundingClientRect()
    const rect=name=>tree.querySelector('button[aria-label="'+name+'"]')?.getBoundingClientRect()
    const center=r=>r?[r.x+r.width/2,r.y+r.height/2]:null
    const [a,b]=[held,chosen].map(x=>center(rect(x)))
    const target=rect(chosen)
    const hit=b&&document.elementFromPoint(...b)?.closest('button')?.ariaLabel
    const margin=b&&Math.min(target.left-Math.max(0,box.left),target.top-Math.max(0,box.top),Math.min(innerWidth,box.right)-target.right,Math.min(innerHeight,box.bottom)-target.bottom)
    const err=a&&b&&Math.min(...[...tree.querySelectorAll('path')].map(path=>{
      const get=l=>path.getPointAtLength(l).matrixTransform(path.getScreenCTM())
      const s=get(0),t=get(path.getTotalLength())
      const dist=(p,q)=>Math.hypot(p[0]-q.x,p[1]-q.y)
      return Math.min(Math.max(dist(a,s),dist(b,t)),Math.max(dist(a,t),dist(b,s)))
    }))
    return {a,b,width:target?.width,margin,hit,err,offset:[tree.scrollLeft,tree.scrollTop]}
  },[held,chosen])
  const start=await read()
  const box=await tree.boundingBox()
  const [x,y]=start.a
  const tx=box.width-(mobile?48:390),ty=box.y+(up?45:box.height-45)
  if (mobile) {
   const cdp=await context.newCDPSession(page)
   for(let i=0;i<=20;i++) await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x:x+(tx-x)*i/20,y:y+(ty-y)*i/20}]})
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  } else {
   await page.mouse.move(x,y)
   await page.mouse.down()
   await page.mouse.move(tx,ty,{steps:20})
   await page.mouse.up()
  }
  await page.waitForTimeout(2100)
  const dropped=await read()
  console.log(JSON.stringify({mobile,up,chosen,start,dropped,tx,ty}))
  expect(Math.hypot(tx-dropped.a[0],ty-dropped.a[1])).toBeLessThan(1)
  expect(dropped.margin===null||dropped.margin<0).toBeTruthy()
  if(mobile) await act(button('Готово'))
  else await page.keyboard.press('Escape')
  await expect(page.locator('.in-group')).toHaveCount(0)
  for (const [zoom,n,scale] of [['Приблизить',6,1.6],['Отдалить',10,.65]]) {
   for(let i=0;i<n;i++) {await act(button(zoom));await wait()}
   await act(button('К центру'))
   await page.getByRole('searchbox').fill(chosen)
   await act(page.getByRole('search').getByRole('button'))
   for(const via of ['search','relative']) {
    if(via==='relative'){
     await act(button('Перейти — '+held))
     await expect(page.locator('form strong')).toHaveText(held)
     await act(button('Перейти — '+chosen))
    }
    await expect(page.locator('form strong')).toHaveText(chosen)
    await wait()
    const current=await read()
    console.log(JSON.stringify({mobile,up,chosen,scale,via,current}))
    expect(current.hit).toBe(chosen)
    expect(current.margin).toBeGreaterThanOrEqual(0)
    expect(current.err).toBeLessThan(1)
    expect(Math.abs(current.width/start.width-scale)).toBeLessThan(.01)
    for(const i of [0,1])expect(Math.abs(current.b[i]-current.a[i]-scale*(start.b[i]-start.a[i]))).toBeLessThan(1)
    await page.evaluate(()=>document.addEventListener('click',e=>window.hit=e.isTrusted&&e.target.closest('button')?.ariaLabel,{once:true,capture:true}))
    if(mobile) await page.touchscreen.tap(...current.b)
    else await page.mouse.click(...current.b)
    await expect.poll(()=>page.evaluate(()=>{const hit=window.hit;delete window.hit;return hit})).toBe(chosen)
   }
  }
 }finally{await context.close()}
}
;(async()=>{
 const browser=await chromium.launch()
 let socket=''
 try{
  await run(dir+'/cluster.test','',async tmp=>{socket=tmp;await run(dir+'/rodnik.test',tmp,async origin=>{
   for(const mobile of [false,true]) for(const up of [false,true]) await probe(browser,origin,mobile,up)
  },cfg)})
 }finally{
  await browser.close()
  expect(socket).toBeTruthy()
  expect(existsSync(socket)).toBe(false)
  console.log('Temporary cluster removed')
 }
})()
