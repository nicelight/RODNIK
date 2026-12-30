import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { run } from './browser-site'

for (const mobile of [true, false]) test('FT-002-AC-001 / AC-010 · Принятие приглашения ' + (mobile ? 'mobile/lost response' : 'wide/existing account'), async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  await run(binary, '', async directory => {
    socket = directory
    const sql = (query: string) => execFileSync('psql', ['-XAt','-v','ON_ERROR_STOP=1','-h',directory,'-p','5432','-d','postgres','-c',query], { encoding:'utf8' }).trim()
    expect(sql('SHOW data_directory')).toBe(directory + '/data')
    const context = await browser.newContext({ viewport: mobile ? { width: 360, height: 740 } : { width: 1440, height: 900 }, ignoreHTTPSErrors: true, hasTouch: mobile })
    const allowed = new Set<string>()
    await context.route('**/*', route => allowed.has(new URL(route.request().url()).origin) ? route.continue() : route.abort())
    await context.addInitScript(() => {
      Object.assign(window, { Telegram: { Login: { async auth(options: { nonce: string }, done: (proof: object) => void) {
        const response = await fetch('/fake-login', { method: 'POST', body: options.nonce })
        done({ id_token: await response.text() })
      } } } })
    })
    const page = await context.newPage()
    let before = ''
    try {
      await run(binary, directory, async address => {
        allowed.add(address)
        sql(`INSERT INTO accounts(id,telegram_id) OVERRIDING SYSTEM VALUE VALUES(999,987654);
          INSERT INTO family_trees VALUES ('family');
          INSERT INTO people VALUES('lola'),('grand');
          INSERT INTO cards(id,tree_id,person_id,name,variants,gender,thumbnail_key) VALUES
            ('l','family','lola','Лола','{}','female',NULL),
            ('g','family','grand',${mobile ? "'Дедушка'" : "''"},${mobile ? "ARRAY['Семейная история']" : "'{}'"},NULL,${mobile ? "'fixture-photo'" : "NULL"});
          INSERT INTO parent_links VALUES('family','grand','lola');
          INSERT INTO tree_memberships VALUES(999,'family');
          INSERT INTO tree_bindings VALUES(999,'family','lola');
          INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash)
            VALUES ('accept','tree','family','g','grand',999,sha256('fixture-accept'::bytea));`)
        if (!mobile) sql('INSERT INTO accounts(id,telegram_id) OVERRIDING SYSTEM VALUE VALUES(1,12345678901)')
        before = sql("SELECT to_jsonb(cards)::text FROM cards WHERE id='g'")
        await page.goto(address + '/#fixture-accept')
        await page.getByText('Войти через Telegram').click()
        if (mobile) {
          await page.getByRole('checkbox', { name:'Мне уже есть 14 лет' }).check()
          await page.getByText('Создать аккаунт').click()
        }
        const preview = page.getByRole('article', { name:'Приглашение в дерево' })
        await expect(preview).toBeVisible()
        const accept = preview.getByRole('button', { name:'Это я', exact:true })
        await expect(accept).toBeVisible()
        expect((await (await context.request.get(address + '/api/tree')).json()).tree).toBeNull()
        expect(sql("SELECT state FROM invitations WHERE id='accept'")).toBe('active')
        let calls = 0
        await page.route('**/api/tree/invitations/accept', async route => {
          calls++
          const response = await route.fetch()
          expect(response.status()).toBe(200)
          if (mobile) await route.abort('failed')
          else await route.fulfill({ response })
        })
        await accept.click()
        await expect(preview).toHaveCount(0)
        await expect(page.getByRole('searchbox')).toBeVisible()
        expect(calls).toBe(1)
        const family = (await (await context.request.get(address + '/api/tree')).json()).tree
        expect(family.treeId).toBe('family')
        expect(family.personId).toBe('grand')
        expect(family.cards.find((c: { id: string }) => c.id === 'g')).toBeTruthy()
        expect(sql("SELECT to_jsonb(cards)::text FROM cards WHERE id='g'")).toBe(before)
        expect(sql("SELECT state FROM invitations WHERE id='accept'")).toBe('used')
        expect(sql("SELECT count(*) FROM tree_bindings WHERE account_id=1 AND person_id='grand'")).toBe('1')
      }, undefined, 2)
      await run(binary, directory, async address => {
        allowed.add(address)
        await page.goto(address)
        await expect(page.getByRole('searchbox')).toBeVisible()
        const family = (await (await context.request.get(address + '/api/tree')).json()).tree
        expect(family.treeId).toBe('family')
        expect(family.personId).toBe('grand')
        expect(sql("SELECT to_jsonb(cards)::text FROM cards WHERE id='g'")).toBe(before)
        const repeat = await context.request.post(address + '/api/tree/invitations/accept', { headers: { 'X-Rodnik':'1' }, data: { token:'fixture-accept' } })
        expect(repeat.status()).toBe(409)
        const problem = await repeat.json()
        expect(problem.code).toBe('already_member')
        expect(Object.keys(problem).sort()).toEqual(['code','feedbackKey'])
        expect(typeof problem.feedbackKey === 'string' && problem.feedbackKey.length === 43).toBe(true)
        console.log('existing card and membership persisted after restart; repeat did not consume again')
      }, undefined, 2)
    } finally { await context.close() }
  })
  expect(existsSync(socket)).toBe(false)
})
