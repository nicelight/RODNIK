import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

test('FT-001-AC-013 · Одна карточка после потери ответа и входа на компьютере', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  let saved: components['schemas']['TreeStarted'] | undefined
  let first: components['schemas']['FamilyTree'] = null
  const name = 'Зуҳро'
  await run(binary, '', async directory => {
    socket = directory
    for (const mobile of [true, false]) {
      await run(binary, directory, async address => {
        const viewport = mobile ? { width: 360, height: 740 } : { width: 1440, height: 900 }
        const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true, hasTouch: mobile })
        try {
          await context.route('**/*', route => {
            const url = new URL(route.request().url())
            if (url.origin === address) return route.continue()
            if (url.href !== 'https://oauth.telegram.org/js/telegram-login.js') return route.abort()
            return route.fulfill({ contentType: 'text/javascript', body: `
              window.Telegram = { Login: { auth: async (options, done) => {
                const response = await fetch('/fake-login', { method: 'POST', body: options.nonce })
                done({ id_token: await response.text() })
              } } }
            ` })
          })
          const page = await context.newPage()
          page.setDefaultTimeout(5000)
          page.on('response', r => {
            if (r.url().endsWith('/api/tree')) console.log(r.request().method(), r.status())
          })
          await page.goto(address)
          const button = (name: string) => page.getByRole('button', { name, exact: true })
          await button('Войти через Telegram').click()
          if (mobile) {
            await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
            await button('Создать аккаунт').click()
            const input = page.getByLabel('Как вас зовут?')
            await input.fill(name)
            await page.screenshot({ path: info.outputPath('start.png') })
            await page.route('**/api/tree', async route => {
              expect(route.request().method()).toBe('POST')
              const response = await route.fetch()
              expect(response.status()).toBe(200)
              if (saved) {
                expect(await response.json()).toEqual(saved)
                return route.fulfill({ response })
              }
              saved = await response.json()
              console.log('POST before lost response', saved)
              await route.abort()
            }, { times: 2 })
            await button('Начать дерево').click()
            await expect(page.getByRole('alert')).toBeVisible()
            await expect(input).toHaveValue(name)
            await button('Начать дерево').click()
          }
          const card = page.getByRole('article', { name: 'Ваша карточка' })
          await expect(card.getByRole('heading', { name })).toBeInViewport()
          await page.screenshot({ path: info.outputPath(mobile ? 'phone.png' : 'desktop.png') })
          const response = await context.request.get(address + '/api/tree')
          expect(response.status()).toBe(200)
          const tree: NonNullable<components['schemas']['FamilyTree']> = (await response.json()).tree
          console.log('GET', viewport, tree)
          expect(tree.cards).toHaveLength(1)
          expect(tree.treeId).toBe(saved?.treeId)
          expect(tree.cards[0]).toMatchObject({ id: saved?.cardId, personId: tree.personId, name })
          if (mobile) first = tree
          else expect(tree).toEqual(first)
          return JSON.stringify({ ...saved, personId: tree.personId, name })
        } finally {
          await context.close()
        }
      })
    }
  })
  expect(existsSync(socket)).toBe(false)
})
