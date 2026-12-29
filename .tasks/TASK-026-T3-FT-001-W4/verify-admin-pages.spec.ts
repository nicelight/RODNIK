import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'

test('AC-020 online boundaries, repeat and denial', async ({browser}, info) => {
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], {cwd: '..'})
  for (const size of [0, 100, 101]) {
    const login = randomUUID(), password = randomUUID()
    let socket = ''
    await run(binary, '', async dir => {
      socket = dir
      await run(binary, dir, async origin => {
        const c = await browser.newContext({ignoreHTTPSErrors: true, viewport: {width:1280,height:800}})
        try {
          await c.route(url => url.origin !== origin, route => route.abort())
          const page = await c.newPage()
          const signed = await c.request.post(origin + '/api/access/admin', {headers: {'X-Rodnik':'1'}, data:{login,password}})
          expect(signed.status()).toBe(204)
          await page.goto(origin + '/admin')
          const online = page.getByRole('button', {name:/^Онлайн/})
          const registered = page.getByRole('button', {name:/^Зарегистрировано/})
          const next = page.getByRole('button', {name:'Далее'})
          await online.click()
          const rows = page.locator('tbody tr')
          if (!size) await expect(page.getByText('Пользователей нет')).toBeVisible()
          else await expect(rows.locator('td:first-child')).toHaveText(Array.from({length:50},(_,i)=>String(2*i+1)))
          if (size < 101) await expect(next).toHaveCount(0)
          console.log('online', size, 'registered, rows', await rows.count())
          if (!size) return
          if (size === 101) {
            await next.click()
            await expect(rows.locator('td:first-child')).toHaveText(['101'])
            await online.press('Space')
            await expect(rows).toHaveCount(50)
            await expect(rows.first().locator('td:first-child')).toHaveText('1')
            console.log('reselect online via keyboard returned to page 1')
          }
          await registered.click()
          await expect(rows.nth(1).locator('td:first-child')).toHaveText('2')
          if (size === 100) {
            const logout = await c.request.post(origin + '/api/access/logout', {headers:{'X-Rodnik':'1'}})
            expect(logout.status()).toBe(204)
          } else {
            await c.addCookies([{ name:'__Host-rodnik-session', value:'phone', url:origin+'/', secure:true, httpOnly:true }])
          }
          const url = origin + '/api/access/admin/accounts?group=registered&page=2'
          let length = -1
          await page.route(url, async route => {
            const actual = await route.fetch()
            length = (await actual.body()).length
            await route.fulfill({response:actual})
          })
          const denied = page.waitForResponse(url)
          await next.click()
          const response = await denied
          expect(response.status()).toBe(size===100 ? 401 : 403)
          expect(length).toBe(0)
          await expect(page.getByLabel('Логин')).toBeVisible()
          await expect(page.locator('dd,table,nav')).toHaveCount(0)
          console.log('page 2',response.status(),'body empty, list, counters and navigation cleared')
        } finally {await c.close()}
      }, {ADMIN_LOGIN:login, ADMIN_PASSWORD:password, COUNTS_TIME:'0', LIST_SIZE:String(size)})
    })
    expect(existsSync(socket)).toBe(false)
  }
})
