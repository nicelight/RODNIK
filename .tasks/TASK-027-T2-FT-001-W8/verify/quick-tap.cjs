// From frontend, node ../.tasks/FT-001/group-search.cjs <temporary binary directory>
const ts=require(process.cwd()+"/node_modules/typescript")
const {run}=new Function("require","exports",ts.transpile(require("node:fs").readFileSync("browser-site.ts","utf8"),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS})+";return exports")(require("node:module").createRequire(process.cwd()+"/browser-site.ts"),{})
const {chromium,devices,expect}=require(process.cwd()+'/node_modules/@playwright/test')
const {randomUUID}=require('node:crypto')
const {existsSync}=require('node:fs')
const dir=process.argv[2]
const logins=Array.from({length:16},()=>randomUUID())
const cfg={STAGE_LOGINS:logins.join(','),STAGE_PASSWORD:randomUUID(),ADMIN_LOGIN:randomUUID(),ADMIN_PASSWORD:randomUUID()}
async function probe(browser,origin,mobile) {
 const context=await browser.newContext({...(mobile?devices['Pixel 5']:{viewport:{width:1440,height:900}}),ignoreHTTPSErrors:true})
 try {
  await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const p=await context.newPage()
  p.setDefaultTimeout(4000)
  await p.goto(origin+'/stage')
  await p.getByLabel('Логин').fill(logins[4])
  await p.getByLabel('Пароль').fill(cfg.STAGE_PASSWORD)
  const button=name=>p.getByRole('button',{name,exact:true})
  await button('Войти').click()
  await button('Малика').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  const snapshot=async step=>{
    const data=await p.evaluate(()=> {
      const box=document.querySelector('.family-tree'), canvas=document.querySelector('.canvas').getBoundingClientRect()
      const points={}
      for(const el of document.querySelectorAll('button[data-person]')){
        const r=el.getBoundingClientRect()
        points[el.ariaLabel]=[r.x+r.width/2,r.y+r.height/2,r.bottom-canvas.bottom,r.top-canvas.bottom,el.ariaPressed]
      }
      return {height:box.clientHeight,scrollHeight:box.scrollHeight,scrollTop:box.scrollTop,canvasBottom:canvas.bottom,points}
    })
    console.log(JSON.stringify({mobile,step,...data}))
    return data
  }
  if(mobile) await button('Выбрать').tap()
  for(const name of ['Рано','Малика']) mobile?await button(name).tap():await button(name).click({modifiers:['Control']})
  await expect(p.locator('.in-group')).toHaveCount(2)
  const before=await snapshot('selected')
  const [x,y]=before.points['Рано'], toX=mobile?48:390, toY=before.canvasBottom-45
  if(mobile) {
    const cdp=await context.newCDPSession(p)
    for(const [type,xx,yy] of [['touchStart',x,y],['touchMove',toX,toY],['touchEnd',0,0]]) {
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:xx,y:yy}]})
      await p.evaluate(()=>new Promise(requestAnimationFrame))
    }
  } else {
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(toX,toY,{steps:6});await p.mouse.up()
  }
  await p.waitForTimeout(200)
  const moved=await snapshot('dropped')
  if(mobile) { await button("Готово").tap(); await expect(p.locator(".in-group")).toHaveCount(0); console.log({cleared:true}); return }
  await expect(p.locator(".in-group")).toHaveCount(2)
  if(mobile) await button('Готово').tap()
  else await p.keyboard.press('Escape')

  await expect(p.locator('.in-group')).toHaveCount(0)
  const tree=p.locator('.family-tree')
  async function inspect(step) {
    const observation=await p.evaluate(()=>{
      const rect=name=>document.querySelector('button[aria-label="'+name+'"]').getBoundingClientRect()
      const center=name=>{const r=rect(name);return [r.x+r.width/2,r.y+r.height/2]}
      const a=center('Рано'),b=center('Малика'),c=center('Нигина')
      const frame=document.querySelector('.family-tree').getBoundingClientRect()
      const r=rect('Малика')
      const pathError=Math.min(...Array.from(document.querySelectorAll('.canvas path'),path=>{
        const point=l=>path.getPointAtLength(l).matrixTransform(path.getScreenCTM())
        const start=point(0),end=point(path.getTotalLength())
        const dist=(p,q)=>Math.hypot(p.x-q[0],p.y-q[1])
        return Math.min(Math.max(dist(start,a),dist(end,b)),Math.max(dist(start,b),dist(end,a)))
      }))
      return {a,b,c,pathError,margin:Math.min(r.left-Math.max(0,frame.left),Math.min(innerWidth,frame.right)-r.right,r.top-Math.max(0,frame.top),Math.min(innerHeight,frame.bottom)-r.bottom),hit:document.elementFromPoint(...b)?.closest('button')?.ariaLabel}
    })
    console.log(JSON.stringify({mobile,step,observation}))
    expect(observation.pathError).toBeLessThan(1)
    expect(observation.margin).toBeGreaterThanOrEqual(0)
    expect(observation.hit).toBe('Малика')
    for(const i of [0,1]) {
      expect(Math.abs(moved.points['Нигина'][i]-before.points['Нигина'][i])).toBeLessThan(1)
      for(const [k,name] of [['a','Рано'],['b','Малика']]){
        expect(Math.abs((moved.points[name][i]-before.points[name][i]) - [toX-x,toY-y][i])).toBeLessThan(1)
        expect(Math.abs(observation[k][i]-observation.c[i]-moved.points[name][i]+moved.points['Нигина'][i])).toBeLessThan(1)
      }
    }
    if(step==='scrolled') return
    await expect(p.locator('form strong')).toHaveText('Малика')
    await expect(button('Малика')).toHaveAttribute('aria-pressed','true')
    await p.evaluate(()=>document.addEventListener('click',e=>window.actual=e.isTrusted&&e.target.closest('button')?.ariaLabel,{once:true,capture:true}))
    if(mobile) await p.touchscreen.tap(...observation.b)
    else await p.mouse.click(...observation.b)
    await expect.poll(()=>p.evaluate(()=>window.actual)).toBe('Малика')
    console.log(JSON.stringify({mobile,step,clicked:true}))
  }
  await tree.evaluate(el=>el.scrollTo(0,el.scrollHeight))
  await p.waitForTimeout(150)
  await inspect('scrolled')
  await p.screenshot({path:__dirname+'/scrolled-'+(mobile?'pixel':'wide')+'.png',scale:'css'})
  await tree.evaluate(el=>el.scrollTo(el.scrollWidth/2-el.clientWidth/2,0))
  await p.waitForTimeout(150)
  await p.getByRole('searchbox').fill('Малика')
  await p.getByRole('search').getByRole('button').click()
  await expect(button('Малика')).toHaveAttribute('aria-pressed','true')
  await p.waitForTimeout(200)

  await inspect('search')
  await button("Перейти — Рано").click()
  await expect(p.locator('form strong')).toHaveText('Рано')
  await button("Перейти — Малика").click()
  await p.waitForTimeout(200)
  await inspect('navigate')
 } finally {await context.close()}
}
;(async()=>{
 const browser=await chromium.launch()
 let socket=''
 try{
 await run(dir+'/cluster.test','',async tmp=>{socket=tmp;await run(dir+'/rodnik.test',tmp,async origin=>{
  for(const mobile of [true]) await probe(browser,origin,mobile)
 },cfg)})
 } finally {await browser.close();console.log({cleaned:!existsSync(socket)})}
})()
