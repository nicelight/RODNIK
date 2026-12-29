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
      const context=await browser.newContext({ignoreHTTPSErrors:true})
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
      console.log('Before logout',await data(first),await data(second))
      const responseLogout=second.waitForResponse(r=>r.url().endsWith('/api/access/logout'))
      await second.getByText('Выйти',{exact:true}).click()
      assert.equal((await responseLogout).status(),204)
      console.log('POST logout 204')
      await second.getByText('Войти',{exact:true}).waitFor()
      await first.bringToFront()
      await first.locator('dd:visible').first().waitFor({state:'hidden', timeout:3000}).catch(e=>{if (e.name!=='TimeoutError') throw e})
      assert.equal(await first.evaluate(()=>document.hasFocus()),true)
      const response=await context.request.get(origin+'/api/access/admin/counts')
      assert.equal(response.status(),401)
      assert.equal(await response.text(),'')
      console.log('After logout, GET counts 401 empty, first tab focused',await data(first),'second tab',await data(second))
      const remaining=await data(first)
      if(remaining.length && process.argv[3]) await first.screenshot({path:process.argv[3]})
      await first.reload()
      await first.getByText('Войти',{exact:true}).waitFor()
      console.log('After reload',await data(first))
      if(remaining.length) {
        console.error('FAIL: summary remains visible after logout in another tab')
        process.exitCode=1
      }
    } finally {await browser.close()}
  },admin)
})
assert.equal(existsSync(socket),false)
console.log('cluster removed')
