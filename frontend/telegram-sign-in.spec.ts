import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { run } from './browser-site'
import { expect, test } from '@playwright/test'

for (const viewport of [{ width: 320, height: 640 }, { width: 1440, height: 900 }]) {
test(`FT-001-AC-004 / FT-002-AC-003 · Вход и возраст (${viewport.width}x${viewport.height})`, async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  await run(binary, '', async directory => {
    socket = directory
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport })
    const origins = new Set<string>()
    const unexpected: string[] = []
    await context.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (origins.has(url.origin)) return route.continue()
      if (url.href === 'https://oauth.telegram.org/js/telegram-login.js') {
        return route.fulfill({ contentType: 'text/javascript', body: `
          window.Telegram = { Login: { auth: async (options, done) => {
            if (options.client_id !== 101001 || options.scope.join() !== 'profile') throw Error()
            if (!sessionStorage.tried) { sessionStorage.tried = 'yes'; return done({ error: 'cancel' }) }
            const response = await fetch('/fake-login', { method: 'POST', body: options.nonce })
            done({ id_token: await response.text() })
          } } }
        ` })
      }
      unexpected.push(url.origin)
      return route.abort()
    })
    const page = await context.newPage()
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const login = button('Войти через Telegram')
    const warning = page.getByText(/сменить привязанный аккаунт Telegram будет нельзя/)
    const logout = button('Выйти')
    const age = page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' })
    const counts = async () => (await (await page.request.get(new URL('/fake-registration-counts', page.url()).href)).json())

    const cancelPopup = async () => {
      await login.click()
      await expect(page.getByText('Вход отменён.')).toBeVisible()
    }
    const fits = async () => {
      await expect(page.locator('body')).not.toContainText(/телефон|SMS|контакт|номер/i)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    try {
      await run(binary, directory, async address => {
        origins.add(address)
        await page.goto(address)
        await expect(login).toBeVisible()
        const nextAttempt = page.waitForResponse(response => new URL(response.url()).pathname === '/api/access/telegram' && response.status() === 200)
        await cancelPopup()
        const { nonce } = await (await nextAttempt).json()
        expect(nonce).toBeTruthy()
        await login.click()
        await expect(warning).toBeVisible()
        await fits()
        await expect(age).toBeVisible()
        await expect(age).not.toBeChecked()
        await expect(button('Создать аккаунт')).toBeDisabled()
        const before = await counts()
        expect(before).toEqual({ accounts: 0, bindings: 0, sessions: 0 })
        for (const data of [{ nonce }, { nonce, ageConfirmed: false }]) {
          const result = await page.request.post(new URL('/api/access/telegram/register', address).href, { data, headers: { 'X-Rodnik': '1' } })
          expect(result.status()).toBe(400)
          expect(await counts()).toEqual(before)
          console.log('age rejection HTTP 400; accounts=0 bindings=0 sessions=0')
        }
        await expect(button('Отмена')).toBeInViewport({ ratio: 1 })
        await expect(button('Создать аккаунт')).toBeInViewport({ ratio: 1 })
        await button('Отмена').click()
        await expect(login).toBeVisible()
        expect((await context.cookies()).some(c => c.name.endsWith('-session'))).toBe(false)
        await login.click()
        await expect(warning).toBeVisible()
        await expect(age).not.toBeChecked()
        await age.check()
        await button('Создать аккаунт').click()
        await button('Настройки').click()
        await expect(logout).toBeVisible()
        expect(await counts()).toEqual({ accounts: 1, bindings: 1, sessions: 1 })
        console.log('confirmed age: accounts=1 bindings=1 sessions=1')
      })
      await run(binary, directory, async address => {
        origins.add(address)
        await page.goto(address)
        await button('Настройки').click()
        await expect(logout).toBeVisible()
        await logout.click()
        await expect(login).toBeVisible()
        const after = (await context.cookies()).map(c => c.name)
        expect(after).toContain('__Host-rodnik-device')
        expect(after).not.toContain('__Host-rodnik-session')
        // A fresh server uses a different port and has its own sessionStorage.
        await page.evaluate(() => sessionStorage.setItem('tried', 'yes'))
        await login.click()
        await button('Настройки').click()
        await expect(logout).toBeVisible()
        await expect(warning).toHaveCount(0)
        await expect(age).toHaveCount(0)
        expect(await counts()).toEqual({ accounts: 1, bindings: 1, sessions: 2 })
        console.log('repeat login after restart: accounts=1 bindings=1 sessions=2')
        await fits()
      })
    } finally {
      await context.close()
    }
    expect(unexpected).toEqual([])
  })
  expect(existsSync(socket)).toBe(false)
})
}
