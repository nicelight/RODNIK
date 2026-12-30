import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { run } from './browser-site'

for (const viewport of [{ width: 360, height: 740 }, { width: 1440, height: 900 }]) {
  test('FT-002-AC-012 · Журнал приглашений (' + viewport.width + ')', async ({ browser }, info) => {
    test.setTimeout(90000)
    const binary=info.outputPath('stage.test'), cluster=info.outputPath('cluster.test')
    execFileSync('go',['-C','backend','test','-c','-o',binary,'./cmd/rodnik'],{cwd:'..'})
    execFileSync('go',['-C','backend','test','-c','-o',cluster,'./access'],{cwd:'..'})
    const config={ADMIN_LOGIN:randomUUID(),ADMIN_PASSWORD:randomUUID()}
    let socket=''
    await run(cluster,'',async directory=>{
      socket=directory
      await run(binary,directory,async origin=>{
        const sql=(query:string)=>execFileSync('psql',['-XAt','-v','ON_ERROR_STOP=1','-h',directory,'-p','5432','-d','postgres','-c',query],{encoding:'utf8'}).trim()
        expect(sql('SHOW data_directory')).toBe(directory+'/data')
        sql(`INSERT INTO accounts(telegram_id,telegram_username) VALUES(987654,'fixture_contact');
          INSERT INTO invitation_issues(occurred_at,step,reason,source,account_id)
          SELECT '2027-11-30T12:00:00Z'::timestamptz + ((i/2)||' seconds')::interval,
          'preview',CASE WHEN i=52 THEN 'already_member' WHEN i%2=0 THEN 'occupied' ELSE 'used' END,
          'server',CASE WHEN i%2=0 THEN 1 ELSE NULL END FROM generate_series(1,52) i;`)
        const context=await browser.newContext({viewport,ignoreHTTPSErrors:true,timezoneId:'UTC'})
        try{
          await context.route(url=>url.origin!==origin,route=>route.abort())
          const page=await context.newPage()
          await page.goto(origin+'/admin')
          await page.getByLabel('Логин').fill(config.ADMIN_LOGIN)
          await page.getByLabel('Пароль').fill(config.ADMIN_PASSWORD)
          await page.getByRole('button',{name:'Войти',exact:true}).click()
          await page.getByRole('button',{name:'Журнал приглашений',exact:true}).click()
          const list=page.getByRole('list',{name:'Журнал приглашений'})
          const rows=list.getByRole('listitem')
          await expect(rows).toHaveCount(50)
          await expect(rows.first()).toContainText('У получателя уже есть дерево')
          await expect(rows.first().getByRole('link',{name:'Написать в Telegram'})).toHaveAttribute('href','https://t.me/fixture_contact')
          await expect(rows.nth(1)).toContainText('Участник не установлен')
          await expect(rows.nth(1).getByRole('link')).toHaveCount(0)
          await page.getByRole('button',{name:'Далее',exact:true}).click()
          await expect(rows).toHaveCount(2)
          await page.getByLabel('ID RODNIK',{exact:true}).fill('1')
          await page.getByRole('combobox',{name:'Причина',exact:true}).selectOption('already_member')
          await page.getByLabel('От (включительно)',{exact:true}).fill('2027-11-30T12:00')
          await page.getByLabel('До (не включительно)',{exact:true}).fill('2027-11-30T12:01')
          await page.getByRole('button',{name:'Найти',exact:true}).click()
          await expect(rows).toHaveCount(1)
          await expect(rows.first()).toContainText('У получателя уже есть дерево')
          await expect(rows.first().getByRole('link',{name:'Написать в Telegram'})).toHaveAttribute('href','https://t.me/fixture_contact')
          expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
          const tab=await context.newPage()
          await tab.goto(origin+'/admin')
          await tab.getByRole('button',{name:'Выйти',exact:true}).click()
          await expect(list).toHaveCount(0)
          await expect(page.getByLabel('Логин')).toBeVisible()
          const denied=await context.request.get(origin+'/api/access/admin/invitation-issues?page=2')
          expect(denied.status()).toBe(401)
          expect(await denied.text()).toBe('')
          console.log('page 1/2, filters, correct contact URL (not opened), unknown contact and shared logout')
        }finally{await context.close()}
      },config)
    })
    expect(existsSync(socket)).toBe(false)
  })
}
