import { chromium, expect } from '@playwright/test'
const ids = ['a','b','c','d','e']
const tree = {
  treeId:'family', personId:'d',
  cards: ids.map((personId,i) => ({ personId, name:['Аня','Борис','Яна','Али','Лола'][i], id:'card-'+personId, revision:1, variants:[] })),
  marriages:[{ id:'m', firstId:'d', secondId:'e', active:true }],
  links:ids.slice(0,3).map(childId=>({childId,parentId:'d'}))
}
const browser=await chromium.launch()
const ctx=await browser.newContext({viewport:{width:1220,height:830},serviceWorkers:'block'})
try {
  const calls=[]
  await ctx.route('**/*', r=>{
    const u=new URL(r.request().url())
    if(u.origin!=='https://family.test')return r.abort()
    if(u.pathname.startsWith('/api/'))calls.push([r.request().method(),u.pathname])
    if(u.pathname==='/api/tree')return r.fulfill({json:{tree}})
    if(u.pathname.startsWith('/api/access/'))return r.fulfill({status:204})
    return r.fulfill({path:'dist-stage'+(u.pathname==='/'?'/index.html':u.pathname)})
  })
  const p=await ctx.newPage()
  await p.goto('https://family.test')
  const button=id=>p.locator('button[data-person="'+id+'"]')
  const toggle=id=>button(id).click({modifiers:['Control']})
  await button('a').waitFor()
  await p.evaluate(()=>document.fonts.ready)
  const wheel=async(id,dy,ctrl=false)=>{
    await button(id).hover()
    if(ctrl)await p.keyboard.down('Control')
    await p.mouse.wheel(0,dy)
    if(ctrl)await p.keyboard.up('Control')
    await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(r)))))
  }
  const read=async()=>p.evaluate(ids=>({
    scale:document.querySelector('.portraits').style.transform,
    boxes:ids.map(id=>{
      const b=document.querySelector('button[data-person="'+id+'"]').getBoundingClientRect()
      return [b.x+b.width/2,b.y+b.height/2,b.width]
    })
  }),ids)
  await wheel('a',-200)
  const base=await read()
  console.log('base',base)
  expect(base.scale).toBe('scale(1.1)')
  async function check(...ratios) {
    const now=await read()
    console.log(now)
    expect(now.scale).toBe(base.scale)
    now.boxes.forEach(([x,y,w],i)=>{
      expect(x).toBeCloseTo(base.boxes[i][0],1)
      expect(y).toBeCloseTo(base.boxes[i][1],1)
      expect(w).toBeCloseTo(base.boxes[i][2]*(ratios[i]??1),1)
    })
  }
  await wheel('b',-1200,true)
  await toggle('a')
  await toggle('b')
  await wheel('d',-200)
  await check(1.2,2)
  await wheel('c',800)
  await check(.5,1.2)
  await wheel('b',900)
  await check(.5,.5)
  await wheel('a',-300,true)
  await check(.8,.5)
  await wheel('e',-200,true)
  await check(.8,.5)
  await toggle('b')
  await toggle('c')
  await wheel('b',-200)
  await check(1,.5,1.2)
  await p.keyboard.press('Escape')
  await wheel('a',-200)
  const after=await read()
  console.log('after',after,'calls',calls)
  expect(after.scale).toBe('scale(1.2)')
  after.boxes.forEach((b,i)=>expect(b[2]).toBeCloseTo(base.boxes[i][2]*[1,.5,1.2,1,1][i]*1.2/1.1,1))
  expect(calls.filter(([,path])=>!path.startsWith('/api/access/'))).toEqual([['GET','/api/tree']])
} finally {
  await ctx.close()
  await browser.close()
}
