import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'

test('FT-001-AC-020 · страницы аккаунтов и отзыв доступа', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  const login = randomUUID(), password = randomUUID()
  for (const size of [0, 1, 50, 101]) {
    let socket = ''
    await run(binary, '', async dir => {
      socket = dir
      await run(binary, dir, async origin => {
        const viewport = { width: 360, height: 740 }
        const context = await browser.newContext({
          ignoreHTTPSErrors: true, viewport, hasTouch: true, timezoneId: 'UTC',
          recordVideo: size === 101 ? { dir: info.outputPath('video'), size: viewport } : undefined,
        })
        try {
          await context.route(url => url.origin !== origin, route => route.abort())
          const signed = await context.request.post(origin + '/api/access/admin', {
            headers: { 'X-Rodnik': '1' }, data: { login, password },
          })
          expect(signed.status()).toBe(204)
          const page = await context.newPage()
          await page.goto(origin + '/admin')
          const online = page.getByRole('button', { name: /^Онлайн/ })
          const registered = page.getByRole('button', { name: /^Зарегистрировано/ })
          const next = page.getByRole('button', { name: 'Далее' })
          const previous = page.getByRole('button', { name: 'Назад' })
          const rows = page.locator('tbody tr')
          const list = origin + '/api/access/admin/accounts'
          const check = async (group: string, index: number, action: () => Promise<void>) => {
            const response = page.waitForResponse(list + '?group=' + group + '&page=' + index, { timeout: 5000 })
            await action()
            const data = await (await response).json()
            const ids = Array.from({ length: size }, (_, i) => i + 1).filter(id => group === 'registered' || id % 2)
            const accounts = ids.slice(50 * (index - 1), 50 * index).map(id => ({
              id: String(id), lastHeartbeatAt: id % 2 ? '2027-11-30T12:24:01Z' : id === 2 ? '2027-11-30T12:24:00Z' : null,
            }))
            expect(data).toEqual({ page: index, total: ids.length, accounts })
            console.log(group, index, data.total, accounts.length, accounts.map(a => a.id).join(','))
            await expect(rows).toHaveCount(accounts.length)
            if (accounts.length) {
              await expect(rows.locator('td:first-child')).toHaveText(accounts.map(a => a.id))
              await expect(rows.locator('td:last-child')).toHaveText(accounts.map(a => a.lastHeartbeatAt ? '30.11.2027, ' + a.lastHeartbeatAt.slice(11, 19) : '—'))
            } else await expect(page.getByText('Пользователей нет')).toBeVisible()
            if (ids.length <= 50) await expect(next).toHaveCount(0)
            else if (index * 50 >= ids.length) await expect(next).toBeDisabled()
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width)
            if (size === 101) await page.screenshot({ path: info.outputPath(group + index + '.png') })
          }
          await check('registered', 1, () => registered.tap())
          if (size !== 101) return
          await check('registered', 2, () => next.click())
          await check('registered', 3, () => next.click())
          await check('registered', 2, () => previous.click())
          await check('online', 1, () => online.press('Enter'))
          await check('online', 2, () => next.click())
          await check('registered', 1, () => registered.click())

          const tab = await context.newPage()
          await tab.goto(origin + '/admin')
          await tab.getByRole('button', { name: /^Онлайн/ }).click()
          await expect(tab.locator('tbody tr')).toHaveCount(50)
          // Hold a successful page response until the administrator leaves in the other tab.
          const delayed = list + '?group=registered&page=2'
          let resolveRoute!: (route: import('@playwright/test').Route) => void
          const intercepted = new Promise<import('@playwright/test').Route>(resolve => { resolveRoute = resolve })
          await page.route(delayed, resolveRoute)
          await next.click()
          const route = await intercepted
          const response = await route.fetch()
          expect(response.status()).toBe(200)
          await tab.getByText('Выйти', { exact: true }).click()
          await expect(page.locator('dd')).toHaveCount(0)
          await expect(tab.locator('table')).toHaveCount(0)
          await route.fulfill({ response })
          const denied = await context.request.get(delayed)
          expect(denied.status()).toBe(401)
          expect(await denied.text()).toBe('')
          await page.bringToFront()
          await expect(page.getByLabel('Логин')).toBeVisible()
          await expect(page.locator('table,dd')).toHaveCount(0)
          console.log('shared logout, delayed 200 discarded, direct page 2 denied with empty 401')
        } finally {
          await context.close()
        }
      }, { ADMIN_LOGIN: login, ADMIN_PASSWORD: password, COUNTS_TIME: '0', LIST_SIZE: String(size) })
    })
    expect(existsSync(socket)).toBe(false)
  }
})
