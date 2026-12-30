import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { run } from './browser-site'

for (const mobile of [true,false]) test('FT-002-AC-011 · журнал клиентских и серверных ошибок '+(mobile?'mobile':'wide'),async ({browser},info)=>{
 test.setTimeout(90000)
 const binary=info.outputPath('access.test')
 execFileSync('go',['-C','backend','test','-c','-o',binary,'./access'],{cwd:'..'})
 let socket=''
 await run(binary,'',async directory=>{
  socket=directory
  await run(binary,directory,async address=>{
   const sql=(query:string)=>execFileSync('psql',['-XAt','-v','ON_ERROR_STOP=1','-h',directory,'-p','5432','-d','postgres','-c',query],{encoding:'utf8'}).trim()
   expect(sql('SHOW data_directory')).toBe(directory+'/data')
   const context=await browser.newContext({viewport:mobile?{width:360,height:740}:{width:1440,height:900},ignoreHTTPSErrors:true,hasTouch:mobile})
   try {
    let failPreview=false
    await context.route('**/*',route=>{
     const url=new URL(route.request().url())
     if(url.origin!==address)return route.abort()
     if(failPreview&&url.pathname==='/api/tree/invitations/preview'){failPreview=false;return route.abort()}
     return route.continue()
    })
    await context.addInitScript(()=>{
     Object.assign(window,{Telegram:{Login:{async auth(options:{nonce:string},done:(proof:object)=>void){
      const response=await fetch('/fake-login',{method:'POST',body:options.nonce})
      done({id_token:await response.text()})
     }}}})
    })
    const page=await context.newPage()
    const link=address+'/#fixture-missing'
    await page.goto(link)
    await page.getByText('Войти через Telegram').click()
    await page.getByRole('button',{name:'Отмена',exact:true}).click()
    await expect.poll(()=>sql("SELECT count(*) FROM invitation_issues WHERE source='client' AND step='login' AND reason='cancelled' AND account_id IS NULL")).toBe('1')
    await page.getByText('Войти через Telegram').click()
    await page.getByRole('checkbox',{name:'Мне уже есть 14 лет'}).check()
    await page.getByText('Создать аккаунт').click()
    const preview=page.getByRole('article',{name:'Приглашение в дерево'})
    await expect(preview).toContainText('Приглашение недоступно.')
    await expect.poll(()=>sql("SELECT count(*) FROM invitation_issues WHERE source='server' AND step='preview' AND reason='unknown_token' AND account_id=1 AND feedback_key_hash IS NOT NULL")).toBe('1')
    await preview.getByRole('button',{name:'Закрыть'}).click()
    await expect.poll(()=>sql("SELECT count(*) FROM invitation_issues WHERE source='client' AND step='close' AND reason='closed' AND account_id=1 AND feedback_key_hash IS NULL")).toBe('1')
    failPreview=true
    await page.goto(link)
    await expect(preview).toContainText('Не удалось открыть приглашение.')
    await expect.poll(()=>sql("SELECT count(*) FROM invitation_issues WHERE source='client' AND step='preview' AND reason='client_network' AND account_id=1")).toBe('1')
    await preview.getByRole('button',{name:'Закрыть'}).click()
    await page.getByLabel('Как вас зовут?').fill('Лола')
    await page.getByText('Начать дерево').click()
    await expect(page.getByRole('searchbox')).toBeVisible()
    await page.goto(link)
    await expect(preview).toContainText('У вас уже есть семейное дерево.')
    await expect.poll(()=>sql("SELECT count(*) FROM invitation_issues WHERE source='server' AND reason='already_member' AND step='preview' AND account_id=1")).toBe('1')
    await expect(preview.getByRole('button',{name:'Это я'})).toHaveCount(0)
   }finally{await context.close()}
  })
 })
 expect(existsSync(socket)).toBe(false)
})
