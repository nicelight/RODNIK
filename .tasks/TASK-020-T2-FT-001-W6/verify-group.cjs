const {chromium} = require('../../frontend/node_modules/playwright')
const assert = require('node:assert/strict')
const names = ['Аня','Борис','Вера','Галя','Иван','Люба']
const tree = {
  treeId:'sample', personId:'Иван',
  cards: names.map(name=>({name,id:'c'+name,personId:name,revision:1,variants:[]})),
  marriages:[{id:'m',firstId:'Иван',secondId:'Люба',active:true}],
  links:names.slice(0,4).map(childId=>({parentId:'Иван',childId})),
}
async function check(browser,reducedMotion) {
  const ctx=await browser.newContext({viewport:{width:1440,height:900},reducedMotion})
  try {
    const requests=[]
    await ctx.route('**/*',route=>{
      const u=new URL(route.request().url())
      if(u.origin!=='https://family.test') return route.abort()
      if(u.pathname.startsWith('/api/access/')) return route.fulfill({status:204})
      if(u.pathname.startsWith('/api/')) requests.push(route.request().method()+' '+u.pathname)
      if(u.pathname==='/api/tree') return route.fulfill({json:{tree}})
      return route.fulfill({path:'frontend/dist-stage'+(u.pathname==='/'?'/index.html':u.pathname)})
    })
    const p=await ctx.newPage()
    await p.clock.install({ time:new Date('2026-01-01T00:00:00Z') })
    await p.goto('https://family.test')
    const button=i=>p.locator('button[data-person="'+names[i]+'"]')
    await button(0).waitFor()
    await p.evaluate(()=>document.fonts.ready)
    for(const i of [1,0,2]) await button(i).click({modifiers:['Control']})
    await p.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
    const sample=()=>p.evaluate(names=>names.map(name=>{
      const b=document.querySelector('button[data-person="'+name+'"]')
      const r=b.getBoundingClientRect()
      return [r.x+r.width/2,r.y+r.height/2,r.width,b.classList.contains('in-group')]
    }),names)
    const initial=await sample()
    assert.deepEqual(initial.map(a=>a[3]),[true,true,true,false,false,false])
    const hold=async ([x,y])=>{await p.mouse.move(x,y);await p.mouse.down()}
    await hold(initial[2])
    await p.mouse.move(initial[2][0]-18,initial[2][1]+10)
    await p.mouse.up()
    await p.clock.runFor(32)
    const saved=await sample()
    assert.deepEqual(saved,initial.map(([x,y,d,g])=>[x-(g?18:0),y+(g?10:0),d,g]))
    await hold(saved[0])
    await p.mouse.move(saved[0][0]-120,saved[0][1])
    await button(3).dispatchEvent('wheel',{deltaY:-1000,ctrlKey:true})
    const dx=saved[3][0]-saved[2][0]-90
    await p.mouse.move(saved[0][0]+dx,saved[0][1]-10)
    await p.mouse.up()
    const expected=saved.map((a,i)=>i===3?[a[0],a[1],a[2]*2,a[3]]:a)
    const frames=[]
    for(let ms=0;ms<=2016;ms+=16){
      if(ms) await p.clock.runFor(16)
      const frame=await sample()
      frames.push([ms,frame])
      if(ms>=2000||reducedMotion==='reduce') assert.deepEqual(frame,expected)
      assert.deepEqual(frame.slice(3),expected.slice(3))
      const tx=frame[0][0]-saved[0][0],ty=frame[0][1]-saved[0][1]
      if(ms===0&&reducedMotion==='no-preference') assert.deepEqual([tx,ty],[dx,-10])
      for(let i=0;i<3;i++) assert.deepEqual(frame[i],[saved[i][0]+tx,saved[i][1]+ty,72,true])
    }
    if(reducedMotion==='no-preference'){
      const [a,b,c]=[27,59,90].map(i=>frames[i][1][0][0]-saved[0][0])
      assert(-a>b&&b>-c&&-c>0)
    }
    assert.deepEqual(requests,['GET /api/tree'])
    console.log(JSON.stringify({chromium:browser.version(),reducedMotion,initial,saved,requests,frames}))
  }finally{await ctx.close()}
}
;(async()=>{const browser=await chromium.launch();try{for(const mode of ['no-preference','reduce']) await check(browser,mode)}finally{await browser.close()}})()
