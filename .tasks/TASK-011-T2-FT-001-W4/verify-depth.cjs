const { chromium, devices, expect } = require(process.cwd() + '/frontend/node_modules/@playwright/test')
const fs = require('node:fs')
const names = ['Али','Лола','Вера','Евгения Миронова','Анна','Дарья','Елена','Дина','Ольга','Умар','Саида','Исмаил']
const tree = {
  treeId: 'f', personId:'p0', marriages: [],
  cards: names.map((name, i) => ({name,id:'c'+i,personId:'p'+i,variants:[],revision:1})),
  links: [0,1,2,3,4,5,6,7,0,9,10].map((p, i) => ({childId:'p'+p,parentId:'p'+(i+1)}))
}
async function run(browser, profile, seed) {
  const ctx = await browser.newContext(profile)
  const requests = [], errors = []
  try {
    await ctx.route('**/*', route => {
      const req = route.request()
      const url = new URL(req.url())
      if(url.origin !== 'https://verify.test') return route.abort()
      if(url.pathname.startsWith('/api/tree')) {
        requests.push(req.method()+' '+url.pathname)
        return route.fulfill({json:{tree}})
      }
      if(url.pathname.startsWith('/api/access/')) return route.fulfill({status:204})
      const path = 'frontend/dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname)
      if(seed && /index-.*\.js$/.test(path)) {
        // Only seed the otherwise empty view map in the in-memory test response.
        const js = fs.readFileSync(path,'utf8')
        const init = /new Map(?=\),\w+=\w+\(\(\)=>\{if\(.{0,240}labelHeights:\w+\.value,positions:\w+\.value,width:)/g
        if(js.match(init)?.length !== 1) throw Error('fixture cannot locate view positions')
        return route.fulfill({contentType:'text/javascript',body:js.replace(init,'new Map([["p10",{x:145,y:336}]])')})
      }
      return route.fulfill({path})
    })
    const page = await ctx.newPage()
    page.on('pageerror',error => errors.push(error.message))
    await page.goto('https://verify.test')
    const button = name => page.getByRole('button',{name,exact:true})
    const person = i => page.locator('article').filter({has:page.locator('h2[data-person=p'+i+']')})
    const touch = profile.hasTouch
    const mode = profile.viewport.width + '-' + (seed ? 'manual' : 'regular')
    const press = async name => {
      const b = button(name)
      await b.waitFor({timeout:2000})
      const box = await b.boundingBox()
      expect(Math.min(box.width,box.height)).toBeGreaterThanOrEqual(44)
      if(touch) await b.tap()
      else await b.press('Enter')
    }
    await person(10).waitFor()
    await page.evaluate(() => document.fonts.ready)
    const coords = () => person(10).evaluate(el=>[el.style.left,el.style.top])
    const before = await coords()
    if(seed) expect(before).toEqual(['calc(50% + 145px)','336px'])
    const step = async (action, i) => {
      await press(action)
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      const b = person(i).locator('button')
      const h = person(i).locator('h2')
      await expect(b).toBeFocused()
      await expect(b).toHaveAttribute('aria-pressed','true')
      await expect(h).toHaveText(names[i])
      console.log(mode, action, names[i], await h.boundingBox())
      await expect(h).toBeInViewport({ratio:1,timeout:1200})
      await expect(b).toBeInViewport({ratio:1,timeout:1200})
      if(!touch) expect(await b.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('solid')
    }
    await step('Лола',1)
    await step('Перейти — Али',0)
    await step('Перейти — Лола',1)
    await step('Перейти — Вера',2)
    for(let i=2;i<8;i++){
      await expect(person(i+1)).toHaveCount(0)
      await step('Раскрыть ветвь',i)
      await step('Перейти — '+names[i+1],i+1)
    }
    await expect(person(10)).toHaveCount(0)
    await page.screenshot({path:__dirname+'/'+mode+'-deep.png',scale:'css'})
    await step('К центру',0)
    const after = await coords()
    console.log({mode,before,after,requests,errors})
    expect(after).toEqual(before)
    await expect(person(11)).toHaveCount(0)
    expect(requests).toEqual(['GET /api/tree'])
    expect(errors).toEqual([])
  } finally {await ctx.close()}
}
;(async()=>{
 const browser=await chromium.launch()
 console.log(browser.version())
 try {
   for(const profile of [devices['Pixel 5'],{viewport:{width:1440,height:900},hasTouch:false}]){
     for(const seed of [false,true]) await run(browser,profile,seed).catch(e=>{console.error(e);process.exitCode=1})
   }
 } finally {await browser.close()}
})()
