const {chromium,devices}=require(process.cwd()+'/frontend/node_modules/playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const mobile=devices['Pixel 5']
const names=['Александр Миронов','Александра Миронова','Елизавета Николаева','Виктория Кузнецова','Ҷамшед','Елена','Умар','']
const tree={
  treeId:'family',personId:'p0',
  cards:names.map((name,i)=>({id:'c'+i,personId:'p'+i,name,revision:1,variants:[]})).reverse(),
  links:[[0,4],[1,4],[5,0],[6,0],[7,5]].map(([p,c])=>({parentId:'p'+p,childId:'p'+c})),
  marriages:[1,2,3].map(i=>({id:'m'+i,firstId:'p0',secondId:'p'+i,active:i===1}))
};
(async()=>{
  const browser=await chromium.launch()
  try{
    console.log(browser.version())
    for(const opts of [mobile,{viewport:{width:1440,height:900}}]){
      const context=await browser.newContext(opts)
      try{
        const calls=[], imgs=[]
        await context.route('**/*',route=>{
          const req=route.request(),u=new URL(req.url())
          if(u.origin!=='https://verify.test') return route.abort()
          if(u.pathname==='/api/tree'){
            calls.push(req.method())
            return route.fulfill({json:{tree}})
          }
          if(u.pathname.startsWith('/api/access/')) return route.fulfill({status:204})
          const path='frontend/dist-stage'+(u.pathname==='/'?'/index.html':u.pathname)
          if(req.resourceType()==='image') imgs.push([path,fs.statSync(path).size])
          return route.fulfill({path})
        })
        const page=await context.newPage()
        await page.goto('https://verify.test/')
        await page.getByRole('button',{name:names[1],exact:true}).waitFor()
        await page.evaluate(()=>document.fonts.ready)
        for(const name of names.slice(0,2)){
          const button=page.getByRole('button',{name,exact:true})
          if(opts.hasTouch) await button.tap()
          else await button.click()
          assert.equal(await button.getAttribute('aria-pressed'),'true')
          assert.equal(await page.locator('article button[aria-pressed="true"]').count(),1)
        }
        const rects=await page.locator('article h2').evaluateAll(headers=>headers.map(el=>{
          const r=document.createRange()
          r.selectNodeContents(el)
          return [el.textContent,...Array.from(r.getClientRects(),t=>[t.left,t.top,t.right,t.bottom])]
        }))
        const collisions=[]
        for (const [i,[a,...ar]] of rects.entries())for(const [b,...br] of rects.slice(i+1))
          for(const x of ar)for(const y of br){
            const w=Math.min(x[2],y[2])-Math.max(x[0],y[0]),h=Math.min(x[3],y[3])-Math.max(x[1],y[1])
            if(w>0&&h>0)collisions.push([a,b,w,h])
          }
        console.log(JSON.stringify({viewport:opts.viewport,calls,imgs,rects,collisions},null,1))
        assert.deepEqual(calls,['GET'])
        await page.screenshot({path:__dirname+'/verify-labels-'+opts.viewport.width+'.png',scale:'css'})
      }finally{await context.close()}
    }
  }finally{await browser.close()}
})()
