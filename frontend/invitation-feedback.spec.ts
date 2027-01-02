import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { run } from './browser-site'

for (const mobile of [true,false]) test('FT-002-AC-013 · добровольное обращение '+(mobile?'mobile':'wide'), async({browser},info)=>{
 test.setTimeout(120000)
 const access=info.outputPath('access.test'), admin=info.outputPath('admin.test')
 execFileSync('go',['-C','backend','test','-c','-o',access,'./access'],{cwd:'..'})
 execFileSync('go',['-C','backend','test','-c','-o',admin,'./cmd/rodnik'],{cwd:'..'})
 const viewport=mobile?{width:360,height:740}:{width:1440,height:900}
 let socket=''
 await run(access,'',async directory=>{
  socket=directory
  const sql=(query:string)=>execFileSync('psql',['-XAt','-v','ON_ERROR_STOP=1','-h',directory,'-p','5432','-d','postgres','-c',query],{encoding:'utf8'}).trim()
  await run(access,directory,async address=>{
   expect(sql('SHOW data_directory')).toBe(directory+'/data')
   const context=await browser.newContext({viewport,ignoreHTTPSErrors:true,hasTouch:mobile})
   let loseResponse=true, expirePreview=false, holdFirstReport=true
   let reportStarted!:()=>void, releaseReport!:()=>void
   const firstReport=new Promise<void>(resolve=>{reportStarted=resolve})
   const reportGate=new Promise<void>(resolve=>{releaseReport=resolve})
   try{
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url())
      if(u.origin!==address)return route.abort()
      if(u.pathname==='/api/access/invitation-issues'&&holdFirstReport){
        holdFirstReport=false
        reportStarted()
        await reportGate
        return route.continue()
      }
      if(u.pathname==='/api/access/invitation-feedback'&&loseResponse){
        loseResponse=false
        const response=await route.fetch()
        expect(response.status()).toBe(204)
        return route.abort('failed')
      }
      if(u.pathname==='/api/tree/invitations/preview'&&expirePreview){
        expirePreview=false
        sql("UPDATE account_sessions SET revoked_at=now() WHERE account_id=1")
      }
      return route.continue()
    })
    await context.addInitScript(()=>{
      let popupFailure=true, invalid=true
      Object.assign(window,{Telegram:{Login:{auth(options:{nonce:string},done:(proof:object)=>void){
       if(popupFailure){popupFailure=false;throw new Error('fixture popup failure')}
       if(invalid){invalid=false;done({id_token:'invalid-fixture-proof'});return}
       void fetch('/fake-login',{method:'POST',body:options.nonce}).then(async response=>done({id_token:await response.text()}))
      }}}})
    })
    const page=await context.newPage()
    const link=address+'/#fixture-missing'
    const feedback=page.getByRole('region',{name:'Написать разработчикам'})
    const openFeedback=async(phone:string,message:string)=>{
      await page.getByRole('button',{name:'Написать разработчикам',exact:true}).click()
      await page.getByLabel('Телефон для ответа').fill(phone)
      await page.getByLabel('Сообщение разработчикам').fill(message)
      await page.getByRole('button',{name:'Отправить обращение'}).click()
    }
    await page.goto(link)
    await page.getByText('Войти через Telegram').click()
    // An old, delayed client-error key must not be able to arrive after a
    // new attempt starts. Retry stays unavailable until that report resolves.
    await firstReport
    const retry=page.getByRole('button',{name:'Попробовать ещё раз',exact:true})
    await expect(retry).toHaveCount(0)
    await expect(feedback).toHaveCount(0)
    releaseReport()
    await expect(retry).toBeVisible()
    await expect(feedback).toBeVisible()
    await retry.click()
    await expect(page.getByText('Войти через Telegram')).toBeVisible()
    await expect(feedback).toHaveCount(0)
    await page.getByText('Войти через Telegram').click()
    await openFeedback('+000 101','<b>До входа</b>')
    await expect(feedback.getByRole('alert')).toContainText('Повторите отправку с этими же данными.')
    await expect(page.getByLabel('Телефон для ответа')).toBeDisabled()
    await feedback.getByRole('button',{name:'Попробовать ещё раз',exact:true}).click()
    await expect(feedback.getByRole('status')).toHaveText('Обращение отправлено.')
    expect(sql("SELECT count(*) FROM invitation_issues WHERE feedback_phone='+000 101' AND account_id IS NULL")).toBe('1')
    await page.getByRole('button',{name:'Попробовать ещё раз',exact:true}).click()
    await page.getByText('Войти через Telegram').click()
    await page.getByRole('checkbox',{name:'Мне уже есть 14 лет'}).check()
    await page.getByText('Создать аккаунт').click()
    const preview=page.getByRole('article',{name:'Приглашение в дерево'})
    await expect(preview).toContainText('Приглашение недоступно.')
    await openFeedback('+000 202','После входа')
    await expect(feedback.getByRole('status')).toHaveText('Обращение отправлено.')
    await preview.getByRole('button',{name:'Закрыть'}).click()
    await page.goto(link)
    await expect(preview).toContainText('Приглашение недоступно.')
    await preview.getByRole('button',{name:'Закрыть'}).click()
    expect(sql("SELECT count(*) FROM invitation_issues WHERE reason='unknown_token' AND feedback_phone IS NULL")).toBe('1')
    // The session expires between session bootstrap and invitation preview.
    expirePreview=true
    await page.goto(link)
    await expect(page.getByText('Войти через Telegram')).toBeVisible()
    await expect(preview).toHaveCount(0)
    expect(await page.evaluate(()=>location.hash==='')).toBe(true)
    await openFeedback('+000 303','Сеанс завершён')
    await expect(feedback.getByRole('status')).toHaveText('Обращение отправлено.')
    expect(sql("SELECT count(*) FROM invitation_issues WHERE reason='no_session' AND step='preview' AND feedback_phone='+000 303' AND account_id IS NULL")).toBe('1')
    expect(sql("SELECT count(*) FROM invitation_issues WHERE feedback_phone IS NOT NULL")).toBe('3')
   }finally{releaseReport();await context.close()}
  })
  const config={ADMIN_LOGIN:randomUUID(),ADMIN_PASSWORD:randomUUID()}
  await run(admin,directory,async origin=>{
    const context=await browser.newContext({viewport,ignoreHTTPSErrors:true})
    try{
      await context.route(url=>url.origin!==origin,route=>route.abort())
      const page=await context.newPage()
      await page.goto(origin+'/admin')
      await page.getByLabel('Логин').fill(config.ADMIN_LOGIN)
      await page.getByLabel('Пароль').fill(config.ADMIN_PASSWORD)
      await page.getByRole('button',{name:'Войти',exact:true}).click()
      await page.getByRole('button',{name:'Журнал приглашений',exact:true}).click()
      const rows=page.getByRole('list',{name:'Журнал приглашений'}).getByRole('listitem')
      const first=rows.filter({hasText:'+000 101'})
      await expect(first).toContainText('<b>До входа</b>')
      await expect(first.locator('b')).toHaveCount(0)
      await expect(rows.filter({hasText:'+000 202'})).toContainText('После входа')
      await expect(rows.filter({hasText:'+000 303'})).toContainText('Сеанс завершён')
      await context.grantPermissions(['clipboard-read','clipboard-write'],{origin})
      await first.getByRole('button',{name:'Скопировать телефон'}).click()
      await expect(first.getByRole('status')).toContainText('Телефон скопирован')
      expect(await page.evaluate(async()=>await navigator.clipboard.readText()==='+000 101')).toBe(true)
      const logout=page.waitForResponse(origin+'/api/access/logout')
      await page.getByRole('button',{name:'Выйти',exact:true}).click()
      await expect(rows).toHaveCount(0)
      expect((await logout).status()).toBe(204)
      const denied=await context.request.get(origin+'/api/access/admin/invitation-issues')
      expect(denied.status()).toBe(401)
      expect(await denied.text()).toBe('')
    }finally{await context.close()}
  },config)
 })
 expect(existsSync(socket)).toBe(false)
})
