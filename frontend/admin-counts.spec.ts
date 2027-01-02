import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'

test('FT-001-AC-019 · Онлайн и зарегистрированные', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  const admin = { ADMIN_LOGIN: randomUUID(), ADMIN_PASSWORD: randomUUID() }
  let socket = ''
  await run(binary, '', async dir => {
    socket = dir
    let origin = ''
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 360, height: 740 } })
    const local = (url: URL) => url.origin !== origin
    await context.route(local, route => route.abort())
    const page = await context.newPage()
    const beat = async (device: string) => {
      const user = await browser.newContext({ ignoreHTTPSErrors: true })
      try {
        await user.route(local, route => route.abort())
        await user.addCookies([{ name: '__Host-rodnik-session', value: device, url: origin + '/', secure: true, httpOnly: true }])
        const tab = await user.newPage()
        const sent = tab.waitForResponse('**/api/access/heartbeat', { timeout: 5000 })
        await tab.goto(origin)
        expect((await sent).status()).toBe(204)
        const denial = await user.request.get(origin + '/api/access/admin/counts')
        expect(denial.status()).toBe(403)
        expect(await denial.text()).toBe('')
      } finally {
        await user.close()
      }
    }
    try {
      for (const seconds of [-1, 0, 300, 359, 360]) {
        await run(binary, dir, async address => {
          origin = address
          const summary = async (online: number, registered: number, label: string) => {
            const response = page.waitForResponse(r => r.url().endsWith('/api/access/admin/counts') && r.status() === 200, { timeout: 5000 })
            await page.goto(address + '/admin')
            if (seconds === -1) {
              await page.getByLabel('Логин').fill(admin.ADMIN_LOGIN)
              await page.getByLabel('Пароль').fill(admin.ADMIN_PASSWORD)
              await page.getByText('Войти', { exact: true }).click()
            }
            const result = await (await response).json()
            console.log(label, result)
            expect(result).toEqual({ online, registered })
            await expect(page.locator('dt')).toHaveText(['Онлайн', 'Зарегистрировано'])
            await expect(page.locator('dd')).toHaveText([String(online), String(registered)])
            await page.screenshot({ path: info.outputPath(label + '.png') })
          }
          if (seconds === -1) await summary(0, 0, 'empty')
          if (seconds === 0) {
            await Promise.all(['phone', 'desktop', 'tablet'].map(beat))
            await summary(2, 3, 'two-devices')
          }
          if (seconds === 300) await beat('phone')
          if (seconds === 359) await summary(2, 3, 'before')
          if (seconds === 360) {
            await summary(1, 3, 'boundary')
            await beat('tablet')
            await summary(2, 3, 'resumed')
            const second = await context.newPage()
            await second.goto(address + '/admin')
            await expect(second.locator('dd')).toHaveText(['2', '3'])
            const logout = second.waitForResponse(address + '/api/access/logout')
            await second.getByText('Выйти', { exact: true }).click()
            await expect(second.locator('dd')).toHaveCount(0)
            expect((await logout).status()).toBe(204)
            const denied = await context.request.get(address + '/api/access/admin/counts')
            expect(denied.status()).toBe(401)
            expect(await denied.text()).toBe('')
            await expect(page.locator('dd')).toHaveCount(0)
            await page.bringToFront()
            await expect(page.getByLabel('Логин')).toBeVisible()
            await page.screenshot({ path: info.outputPath('after-logout.png') })
            console.log('shared logout: empty 401, both tabs cleared')

            await page.getByLabel('Логин').fill(admin.ADMIN_LOGIN)
            await page.getByLabel('Пароль').fill(admin.ADMIN_PASSWORD)
            await page.getByText('Войти', { exact: true }).click()
            await expect(page.locator('dd')).toHaveText(['2', '3'])
            await context.addCookies([{ name: '__Host-rodnik-session', value: 'phone', url: origin + '/', secure: true, httpOnly: true }])
            const refused = page.waitForResponse('**/api/access/admin/counts', { timeout: 5000 })
            await page.evaluate(() => window.dispatchEvent(new Event('focus')))
            expect((await refused).status()).toBe(403)
            await expect(page.locator('dd')).toHaveCount(0)
            console.log('ordinary cookie: 403 on focus, summary cleared')
          }
        }, { ...admin, COUNTS_TIME: String(seconds) })
      }
    } finally {
      await context.close()
    }
  })
  expect(existsSync(socket)).toBe(false)
})
