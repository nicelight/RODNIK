import { execFileSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { expect, test } from '@playwright/test'

async function run(binary: string, socket: string, check: (address: string) => Promise<void>) {
  const child = spawn(binary, ['-test.run', socket ? '^TestBrowserSite$' : '^TestBrowserCluster$'], {
    cwd: '../backend/access',
    env: { ...process.env, RODNIK_BROWSER_TEST: socket ? 'site' : 'cluster', RODNIK_TEST_SOCKET: socket },
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const closed = new Promise(resolve => child.once('close', resolve))
  try {
    const ready = new Promise<string>((resolve, reject) => {
      child.on('error', reject)
      createInterface({ input: child.stdout }).once('line', resolve)
      closed.then(() => reject(new Error('Test process stopped before ready')))
    })
    await check(await ready)
  } finally {
    child.stdin.end()
    expect(await closed).toBe(0)
  }
}

test('FT-001-AC-004 · Вход через Telegram на телефоне и компьютере', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  await run(binary, '', async directory => {
    socket = directory
    const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 320, height: 640 } })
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
        await cancelPopup()
        await login.click()
        await expect(warning).toBeVisible()
        await fits()
        await expect(button('Отмена')).toBeInViewport({ ratio: 1 })
        await expect(button('Создать аккаунт')).toBeInViewport({ ratio: 1 })
        await page.screenshot({ path: info.outputPath('warning.png'), fullPage: true })
        await button('Отмена').click()
        await expect(login).toBeVisible()
        expect((await context.cookies()).some(c => c.name.endsWith('-session'))).toBe(false)
        await login.click()
        await expect(warning).toBeVisible()
        await button('Создать аккаунт').click()
        await expect(logout).toBeVisible()
      })
      await run(binary, directory, async address => {
        origins.add(address)
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(address)
        await expect(logout).toBeVisible()
        await logout.click()
        await expect(login).toBeVisible()
        const after = (await context.cookies()).map(c => c.name)
        expect(after).toContain('__Host-rodnik-device')
        expect(after).not.toContain('__Host-rodnik-session')
        // A fresh server uses a different port and has its own sessionStorage.
        await page.screenshot({ path: info.outputPath('sign-in.png'), fullPage: true })
        await page.evaluate(() => sessionStorage.setItem('tried', 'yes'))
        await login.click()
        await expect(logout).toBeVisible()
        await expect(warning).toHaveCount(0)
        await fits()
      })
    } finally {
      await context.close()
    }
    expect(unexpected).toEqual([])
  })
  expect(existsSync(socket)).toBe(false)
})
