import {createRequire} from 'node:module'
import {existsSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const {chromium}=createRequire(process.cwd()+'/package.json')('@playwright/test')
const require=createRequire(process.cwd()+'/package.json')
const ts=require('typescript')
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(require('node:fs').readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file)
const {run}=require('./browser-site.ts')
const binary=process.argv[2]
const admin={ADMIN_LOGIN:randomUUID(),ADMIN_PASSWORD:randomUUID(),COUNTS_TIME:'0'}
let socket
await run(binary,'',async dir=>{
  socket=dir
  await run(binary,dir,async origin=>{
    const browser=await chromium.launch()
    try {
      const context=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1280,height:800}})
      await context.route(url=>url.origin!==origin,route=>route.abort())
      const first=await context.newPage()
      await first.goto(origin+'/admin')
      await first.getByLabel('Логин').fill(admin.ADMIN_LOGIN)
      await first.getByLabel('Пароль').fill(admin.ADMIN_PASSWORD)
      await first.getByText('Войти',{exact:true}).click()
      await first.getByText('Выйти',{exact:true}).waitFor()
      const second=await context.newPage()
      await second.goto(origin+'/admin')
      await second.getByText('Выйти',{exact:true}).waitFor()
      const data=page=>page.locator('dd:visible').allTextContents()
      for (const p of [first,second]) assert.deepEqual(await data(p),['0','3'])
      const path='/api/access/admin/counts'
      const pending=Promise.withResolvers()
      const release=Promise.withResolvers()
      await first.route(origin+path, async route=>{
        const response=await route.fetch()
        pending.resolve(response)
        await release.promise
        await route.fulfill({response})
      },{times:1})
      await first.evaluate(()=>window.dispatchEvent(new Event('focus')))
      const held=await Promise.race([pending.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),5000).unref())])
      assert.equal(held.status(),200)
      assert.deepEqual(await held.json(),{online:0,registered:3})
      console.log('Both tabs 0/3. Holding a real server response 200 for the first tab.')
      const logout=second.waitForResponse(origin+'/api/access/logout')
      await second.getByText('Выйти',{exact:true}).click()
      assert.equal((await logout).status(),204)
      for(const p of [first,second]){
        await p.getByLabel('Логин').waitFor({timeout:3000})
        assert.deepEqual(await data(p),[])
      }
      const denied=await context.request.get(origin+path)
      assert.equal(denied.status(),401)
      assert.equal(await denied.text(),'')
      console.log('Logout 204. Login forms in both tabs. GET 401 empty.')
      const delivered=first.waitForResponse(origin+path)
      release.resolve()
      const late=await delivered
      assert.equal(late.status(),200)
      assert.deepEqual(await late.json(),{online:0,registered:3})
      await first.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      for (const p of [first,second]){
        assert.equal(await p.getByLabel('Логин').isVisible(),true)
        assert.deepEqual(await data(p),[])
      }
      console.log('Late 200 with 0/3 delivered. No counters in either tab.')
    } finally {await browser.close()}
  },admin)
})
assert.equal(existsSync(socket),false)
console.log('cluster removed')
