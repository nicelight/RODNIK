import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'

test('FT-001-AC-018 · Маячки в двух вкладках', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  await run(binary, '', async directory => {
    socket = directory
    await run(binary, directory, async address => {
      const context = await browser.newContext({ ignoreHTTPSErrors: true })
      try {
        await context.route('**/*', route => new URL(route.request().url()).origin === address
          ? route.continue() : route.abort())
        await context.addInitScript(() => {
          Object.assign(window, { Telegram: { Login: {
            async auth(options: { nonce: string }, done: (proof: object) => void) {
              const response = await fetch('/fake-login', { method: 'POST', body: options.nonce })
              done({ id_token: await response.text() })
            },
          } } })
        })
        const a = await context.newPage()
        const b = await context.newPage()
        context.setDefaultTimeout(5000)
        await a.clock.install({ time: new Date('2027-01-01T00:00:00Z') })
        await a.clock.pauseAt(new Date('2027-01-01T00:01:00Z'))
        const beats: string[] = []
        let seconds = 0
        context.on('response', response => {
          if (!response.url().endsWith('/api/access/heartbeat')) return
          const req = response.request()
          const tab = req.frame().page() === a ? 'a' : 'b'
          beats.push(tab + seconds)
          console.log(tab, seconds, req.method(), response.status())
          expect(req.method()).toBe('POST')
          expect(req.headers()['x-rodnik']).toBe('1')
          expect(req.postData()).toBeNull()
          expect(response.status()).toBe(204)
        })
        await a.goto(address)
        await a.getByText('Войти через Telegram').click()
        await a.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
        await a.getByText('Создать аккаунт').click()
        await expect(a.getByLabel('Как вас зовут?')).toBeVisible()
        await b.goto(address)
        await expect(b.getByLabel('Как вас зовут?')).toBeVisible()
        await expect.poll(() => beats.slice().sort()).toEqual(['a0', 'b0'])
        await a.getByLabel('Как вас зовут?').fill('Зуҳро')
        await a.getByText('Начать дерево').click()
        await expect(a.getByRole('article')).toBeVisible()
        for (const target of [300, 600]) {
          seconds = target - 1
          await a.clock.fastForward(299000)
          expect(beats).toHaveLength(target / 150)
          seconds = target
          await a.clock.fastForward(1000)
          await expect.poll(() => beats.slice(-2).sort()).toEqual(['a' + target, 'b' + target])
        }
        await b.reload()
        await expect.poll(() => beats.length).toBe(7)
        expect(beats[6]).toBe('b600')
        await a.getByRole('button', { name: 'Настройки' }).dispatchEvent('click')
        await a.getByText('Выйти').dispatchEvent('click')
        await expect(a.getByText('Войти через Telegram')).toBeVisible()
        seconds = 900
        await a.clock.fastForward(300000)
        const statuses = await Promise.all([a, b].map(page =>
          page.evaluate(async () => (await fetch('/api/access/session')).status)))
        expect(statuses).toEqual([401, 401])
        console.log('t=900s, signed out', statuses, 'total POSTs', beats.length)
        expect(beats).toHaveLength(7)
      } finally {
        await context.close()
      }
    })
  })
  expect(existsSync(socket)).toBe(false)
})
