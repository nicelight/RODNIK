import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'

test('FT-001-AC-017 · Прямая ссылка, отказ, перезапуск Go и выход', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('admin.test')
  const cluster = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './cmd/rodnik'], { cwd: '..' })
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', cluster, './access'], { cwd: '..' })
  const admin = { ADMIN_LOGIN: randomUUID(), ADMIN_PASSWORD: randomUUID() }
  let socket = ''
  await run(cluster, '', async directory => {
    socket = directory
    const context = await browser.newContext({ viewport: { width: 360, height: 740 }, ignoreHTTPSErrors: true })
    try {
      let origin = ''
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      const page = await context.newPage()
      const enter = page.getByRole('button', { name: 'Войти' })
      const screen = page.getByRole('heading', { name: 'Статистика' })
      await run(binary, directory, async address => {
        origin = address
        await page.goto(address + '/admin')
        await expect(enter).toBeEnabled()
        await expect(screen).toHaveCount(0)
        await page.getByLabel('Логин').fill(admin.ADMIN_LOGIN)
        const password = page.getByLabel('Пароль')
        await password.fill(randomUUID())
        await enter.click()
        await expect(page.getByRole('alert')).toHaveText('Проверьте логин и пароль.')
        await password.fill(admin.ADMIN_PASSWORD)
        await password.press('Enter')
        await expect(screen).toBeVisible()
        await page.reload()
        await expect(screen).toBeVisible()
      }, admin)
      await run(binary, directory, async address => {
        origin = address
        await page.setViewportSize({ width: 1440, height: 900 })
        await page.goto(address + '/admin')
        await expect(screen).toBeVisible()
        await page.getByRole('button', { name: 'Выйти' }).click()
        await expect(enter).toBeEnabled()
        await page.reload()
        await expect(enter).toBeEnabled()
        await expect(screen).toHaveCount(0)
      }, admin)
    } finally {
      await context.close()
    }
  })
  expect(existsSync(socket)).toBe(false)
})
