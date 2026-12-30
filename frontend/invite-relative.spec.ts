import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { run } from './browser-site'

test('FT-002-AC-005 · Приглашение из существующей и новой карточки', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C','backend','test','-c','-o',binary,'./access'], {cwd:'..'})
  let socket = ''
  await run(binary,'', async directory => {
    socket = directory
    const sql = (query: string) => execFileSync('psql',['-XAt','-v','ON_ERROR_STOP=1','-h',directory,'-p','5432','-d','postgres','-c',query], {encoding:'utf8'}).trim()
    expect(sql('SHOW data_directory')).toBe(directory+'/data')
    for (const mobile of [true,false]) {
      await run(binary,directory,async address => {
        const context = await browser.newContext({ viewport: mobile ? {width:360,height:740}:{width:1440,height:900}, ignoreHTTPSErrors:true, hasTouch:mobile })
        try {
          await context.route('**/*', route => new URL(route.request().url()).origin===address ? route.continue() : route.abort())
          await context.addInitScript(() => {
            Object.assign(window,{Telegram:{Login:{async auth(options: {nonce:string},done:(proof:object)=>void) {
              const response=await fetch('/fake-login',{method:'POST',body:options.nonce})
              done({id_token:await response.text()})
            }}}})
          })
          const page=await context.newPage()
          await page.goto(address)
          await page.getByText('Войти через Telegram').click()
          if (mobile) {
            await page.getByRole('checkbox',{name:'Мне уже есть 14 лет'}).check()
            await page.getByText('Создать аккаунт').click()
            await page.getByLabel('Как вас зовут?').fill('Лола')
            await page.getByText('Начать дерево').click()
            await expect(page.getByRole('searchbox')).toBeVisible()
            // Use an existing person as founder and the current account as member.
            sql(`INSERT INTO accounts(telegram_id) VALUES(987654);
              INSERT INTO people VALUES ('grand'),('founder');
              INSERT INTO cards(id,tree_id,person_id,name) SELECT 'grand-card',tree_id,'grand','Дедушка' FROM tree_memberships;
              INSERT INTO cards(id,tree_id,person_id,name) SELECT 'founder-card',tree_id,'founder','Основатель' FROM tree_memberships;
              INSERT INTO tree_memberships SELECT (SELECT id FROM accounts WHERE telegram_id=987654),tree_id FROM tree_memberships;
              INSERT INTO tree_bindings SELECT (SELECT id FROM accounts WHERE telegram_id=987654),tree_id,'founder' FROM tree_memberships LIMIT 1;`)
            await page.reload()
          }
          const search=page.getByRole('searchbox')
          await search.fill('Дедушка')
          await page.getByRole('search').getByRole('button',{name:'Дедушка'}).click()
          const invite=async () => {
            const responsePromise=page.waitForResponse(r=>r.url().endsWith('/api/tree/invitations') && r.request().method()==='POST')
            await page.getByRole('button',{name:'Пригласить',exact:true}).click()
            const response=await responsePromise
            expect(response.status()).toBe(201)
            const body=response.request().postDataJSON()
            expect(Object.keys(body).sort()).toEqual(['cardId','treeId'])
            const link=await page.getByLabel('Одноразовая ссылка').inputValue()
            const text=await page.getByLabel('Текст приглашения').inputValue()
            const url=new URL(link)
            expect(url.origin===address && url.search==='' && url.hash.length===44).toBe(true)
            expect(text.includes('семейному дереву') && text.includes(link)).toBe(true)
            await context.grantPermissions(['clipboard-read','clipboard-write'], {origin:address})
            await page.getByRole('button',{name:'Скопировать приглашение'}).click()
            await expect(page.getByRole('status')).toContainText('Приглашение скопировано')
            expect(await page.evaluate(async expected => (await navigator.clipboard.readText()) === expected, text)).toBe(true)
            const hash=createHash('sha256').update(url.hash.slice(1)).digest('hex')
            expect(sql(`SELECT count(*) FROM invitations WHERE encode(token_hash,'hex')='${hash}' AND card_id='${body.cardId}' AND tree_id='${body.treeId}'`)).toBe('1')
          }
          await invite()
          await page.getByLabel('Кого добавить?').selectOption('separate')
          await page.getByLabel('Имя',{exact:true}).fill(mobile?'Бабушка':'Тётя')
          await page.getByRole('button',{name:'Добавить человека',exact:true}).click()
          await invite()
        } finally { await context.close() }
      }, undefined, 2)
    }
    expect(sql('SELECT count(*) FROM invitations')).toBe('4')
  })
  expect(existsSync(socket)).toBe(false)
})
