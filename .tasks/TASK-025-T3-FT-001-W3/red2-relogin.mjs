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
      const profile=async()=>{
        const ctx=await browser.newContext({ignoreHTTPSErrors:true})
        await ctx.route(u=>u.origin!==origin,r=>r.abort())
        ctx.setDefaultTimeout(5000)
        return ctx
      }
      const stats=origin+'/api/access/admin/counts'
      const open=async ctx=>{
        const p=await ctx.newPage()
        await p.goto(origin+'/admin')
        return p
      }
      const login=async p=>{
        await p.getByLabel('Логин').fill(admin.ADMIN_LOGIN)
        await p.getByLabel('Пароль').fill(admin.ADMIN_PASSWORD)
        await p.getByText('Войти',{exact:true}).click()
        await p.locator('dd').first().waitFor()
      }
      const expectCounts=async(p,want)=>assert.deepEqual(await p.locator('dd').allTextContents(),want)
      const shared=await profile(), separate=await profile(), user=await profile()
      const first=await open(shared), other=await open(separate)
      await login(first)
      await login(other)
      const second=await open(shared)
      await second.locator('dd').first().waitFor()
      for(const p of [first,second,other]) await expectCounts(p,['0','3'])
      console.log('0 / 3 in two tabs and an independent profile')
      const held=Promise.withResolvers(),release=Promise.withResolvers()
      await first.route(stats,async route=>{
        const res=await route.fetch()
        held.resolve(res)
        await release.promise
        await route.fulfill({response:res})
      },{times:1})
      await first.evaluate(()=>window.dispatchEvent(new Event('focus')))
      const old=await Promise.race([held.promise,new Promise((_,reject)=>setTimeout(()=>reject(Error('timeout')),5000).unref())])
      assert.equal(old.status(),200)
      assert.deepEqual(await old.json(),{online:0,registered:3})
      const logout=second.waitForResponse(origin+'/api/access/logout')
      await second.getByText('Выйти',{exact:true}).click()
      assert.equal((await logout).status(),204)
      for(const p of [first,second]) {
        await p.getByLabel('Логин').waitFor()
        await expectCounts(p,[])
      }
      const denial=await shared.request.get(stats)
      assert.equal(denial.status(),401)
      assert.equal(await denial.text(),'')
      await expectCounts(other,['0','3'])
      assert.deepEqual(await (await separate.request.get(stats)).json(),{online:0,registered:3})
      console.log('Shared profile after logout: empty forms, GET 401 empty. Separate profile: 0 / 3')
      await user.addCookies([{name:'__Host-rodnik-session',value:'phone',url:origin+'/',secure:true,httpOnly:true}])
      assert.equal((await user.request.post(origin+'/api/access/heartbeat',{headers:{'X-Rodnik':'1'}})).status(),204)
      await login(first)
      await expectCounts(first,['1','3'])
      const late=first.waitForResponse(stats)
      release.resolve()
      assert.deepEqual(await (await late).json(),{online:0,registered:3})
      await first.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
      await expectCounts(first,['1','3'])
      await expectCounts(second,[])
      assert.deepEqual(await (await separate.request.get(stats)).json(),{online:1,registered:3})
      console.log('After heartbeat and login: 1 / 3. Delivered old 0 / 3. First still 1 / 3, second empty, independent GET 1 / 3')
    } finally {await browser.close()}
  },admin)
})
assert.equal(existsSync(socket),false)
console.log('cluster removed')
