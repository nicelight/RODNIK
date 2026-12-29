// From frontend, node ../.tasks/FT-001/group-search.cjs <temporary binary directory>
const ts=require(process.cwd()+"/node_modules/typescript")
const {run}=new Function("require","exports",ts.transpile(require("node:fs").readFileSync("browser-site.ts","utf8"),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS})+";return exports")(require("node:module").createRequire(process.cwd()+"/browser-site.ts"),{})
const {chromium,devices,expect}=require(process.cwd()+'/node_modules/@playwright/test')
const {randomUUID}=require('node:crypto')
const {existsSync}=require('node:fs')
const dir=process.argv[2]
const logins=Array.from({length:16},()=>randomUUID())
const cfg={STAGE_LOGINS:logins.join(','),STAGE_PASSWORD:randomUUID(),ADMIN_LOGIN:randomUUID(),ADMIN_PASSWORD:randomUUID()}
async function probe(browser,origin,mobile,steps,outside) {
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
  const [x,y]=before.points['Рано'], toX=mobile?48:390, toY=before.canvasBottom-(outside?45:190)
  if(mobile) {
    const cdp=await context.newCDPSession(p)
    for(const [type,xx,yy] of [['touchStart',x,y],...Array.from({length:steps},(_,i)=>['touchMove',x+(toX-x)*(i+1)/steps,y+(toY-y)*(i+1)/steps]),['touchEnd',0,0]]) {
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:xx,y:yy}]})
      await p.evaluate(()=>new Promise(requestAnimationFrame))
    }
  } else {
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(toX,toY,{steps:6});await p.mouse.up()
  }
  await p.waitForTimeout(200)
  const moved=await snapshot('dropped')

  await p.evaluate(()=>{
    window.ev=[]
    for(const type of ['touchstart','touchend','pointerdown','pointerup','pointercancel','click']) document.addEventListener(type,e=>window.ev.push([type,e.target.closest('button')?.textContent,e.clientX,e.clientY]),true)
  })
  const box=await button('Готово').boundingBox()
  await p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
  await p.waitForTimeout(350)
  console.log(JSON.stringify({steps,outside,box,events:await p.evaluate(()=>window.ev),group:await p.locator('.in-group').count()}))
 } finally {await context.close()}
}
;(async()=>{
 const browser=await chromium.launch()
 let socket=''
 try{
 await run(dir+'/cluster.test','',async tmp=>{socket=tmp;await run(dir+'/rodnik.test',tmp,async origin=>{
  for(const steps of [1,20]) for(const outside of [true,false]) await probe(browser,origin,true,steps,outside)
 },cfg)})
 } finally {await browser.close();console.log({cleaned:!existsSync(socket)})}
})()
