import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

test('FT-001-AC-014 · Три поколения через безымянную карточку', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  type Family = NonNullable<components['schemas']['FamilyTree']>
  let first: Family | undefined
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
          await page.goto(address)
          const button = (name: string) => page.getByRole('button', { name, exact: true })
          await button('Войти через Telegram').click()
          if (mobile) {
            await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
            await button('Создать аккаунт').click()
            await page.getByLabel('Как вас зовут?').fill(name)
            await button('Начать дерево').click()
            const role = page.getByRole('combobox', { name: 'Кого добавить?' })
            await role.selectOption('separate')
            await expect(button('Добавить человека')).toBeDisabled()
            await page.getByLabel('Имя', { exact: true }).fill('Саид')
            await button('Добавить человека').click()
            await button('Саид').click()
            await button('Добавить родителя').click()
            await button('Имя неизвестно').click()
            await page.getByLabel('Имя мамы или папы').fill('Лола')
            await page.getByText('Варианты имени').click()
            await page.getByLabel('Каждый вариант с новой строки').fill('Лоло\nLola')
            await button('Добавить родителя').click()
          }
          await expect(button('Лола')).toBeVisible()
          const family = page.getByRole('region', { name: 'Семейное дерево' })
          await expect(family.locator('svg path')).toHaveCount(2)
          await expect(button(name)).toBeVisible()
          const ids = ['Саид', 'Имя неизвестно', 'Лола']
          const ys = await Promise.all(ids.map(async n => (await button(n).boundingBox())!.y))
          expect(ys[0]).toBeLessThan(ys[1])
          expect(ys[1]).toBeLessThan(ys[2])
          for (const n of [...ids, 'Имя неизвестно', 'Саид']) {
            await button(n).click()
            await expect(button(n)).toHaveAttribute('aria-pressed', 'true')
          }
          await page.screenshot({ path: info.outputPath(mobile ? 'phone.png' : 'desktop.png'), fullPage: true })
          const response = await context.request.get(address + '/api/tree')
          expect(response.status()).toBe(200)
          const tree: Family = (await response.json()).tree
          expect(tree.cards).toHaveLength(4)
          const child = tree.cards.find(c => c.name === 'Саид')!
          const middle = tree.cards.find(c => !c.name)!
          const grand = tree.cards.find(c => c.name === 'Лола')!
          expect(grand.variants).toEqual(['Лоло','Lola'])
          expect(tree.links).toHaveLength(2)
          expect(tree.links).toContainEqual({ parentId: grand.personId, childId: middle.personId, certainty: 'confirmed' as const, role: 'primary' as const })
          expect(tree.links).toContainEqual({ parentId: middle.personId, childId: child.personId, certainty: 'confirmed' as const, role: 'primary' as const })
          console.log(viewport, JSON.stringify(tree))
          if (mobile) first = tree
          else expect(tree).toEqual(first)
        } finally {
          await context.close()
        }
      })
    }
  })
  expect(existsSync(socket)).toBe(false)
})

test('FT-003-AC-001 · общие родители и достоверность отдельной связи', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  type Family = NonNullable<components['schemas']['FamilyTree']>
  await run(binary, '', async directory => {
    socket = directory
    await run(binary, directory, async address => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true })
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
        const page = await context.newPage()
        page.setDefaultTimeout(5000)
        await page.goto(address)
        const button = (name: string) => page.getByRole('button', { name, exact: true })
        const portrait = (name: string) => page.locator('article').getByRole('button', { name, exact: true })
        const form = page.locator('form').filter({ has: page.getByRole('combobox', { name: 'Кого добавить?' }) })
        const add = async (role: 'parent' | 'child' | 'separate', name: string, gender: 'male' | 'female', unconfirmed = false) => {
          await form.getByRole('combobox', { name: 'Кого добавить?' }).selectOption(role)
          await form.getByLabel(role === 'parent' ? 'Имя мамы или папы' : 'Имя', { exact: true }).fill(name)
          await form.getByLabel('Пол', { exact: true }).selectOption(gender)
          if (unconfirmed) await form.getByRole('checkbox', { name: 'Не подтверждено' }).check()
          await form.getByRole('button', { name: role === 'parent' ? 'Добавить родителя' : role === 'child' ? 'Добавить ребёнка' : 'Добавить человека', exact: true }).click()
          await expect(portrait(name)).toBeVisible()
        }
        await button('Войти через Telegram').click()
        await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
        await button('Создать аккаунт').click()
        await page.getByLabel('Как вас зовут?').fill('Надира')
        await button('Начать дерево').click()
        await add('parent', 'Али', 'male')
        await portrait('Али').click()
        await add('child', 'Саид', 'male')
        await portrait('Надира').click()
        await add('parent', 'Лола', 'female', true)
        await portrait('Надира').click()
        await add('separate', 'Зарина', 'female')
        await portrait('Али').click()
        await form.getByRole('combobox', { name: 'Кого добавить?' }).selectOption('child')
        await form.getByRole('button', { name: 'Выбрать из дерева' }).click()
        await portrait('Зарина').click()
        await page.getByRole('checkbox', { name: 'Не подтверждено' }).check()
        await button('Сохранить связь').click()

        const read = async (): Promise<Family> => (await (await context.request.get(address + '/api/tree')).json()).tree
        await expect.poll(async () => (await read()).links.length).toBe(4)
        const tree = await read()
        const id = (name: string) => tree.cards.find(c => c.name === name)!.personId
        const ali = id('Али'), owner = id('Надира'), said = id('Саид'), lola = id('Лола'), zarina = id('Зарина')
        expect(tree.marriages).toEqual([])
        expect(tree.links).toEqual(expect.arrayContaining([
          { parentId: ali, childId: owner, role: 'primary', certainty: 'confirmed' },
          { parentId: ali, childId: said, role: 'primary', certainty: 'confirmed' },
          { parentId: lola, childId: owner, role: 'primary', certainty: 'unconfirmed' },
          { parentId: ali, childId: zarina, role: 'primary', certainty: 'unconfirmed' },
        ]))
        expect(tree.links.filter(l => l.childId === said)).toHaveLength(1)
        await page.reload()
        await portrait('Надира').click()
        const roles = page.getByRole('complementary', { name: 'Родственные связи' })
        await expect(roles.getByRole('button', { name: 'Али · Отец', exact: true })).toBeVisible()
        await expect(roles.getByRole('button', { name: /Лола · Мать.*Не подтверждено/ })).toBeVisible()
        await expect(roles.getByRole('button', { name: 'Саид · Брат', exact: true })).toBeVisible()
        await expect(roles.getByRole('button', { name: /Зарина · Сестра.*Не подтверждено/ })).toBeVisible()
        await expect(page.locator('path[data-certainty="unconfirmed"]')).toHaveCount(2)
        for (const [parent, child] of [[lola, owner], [ali, zarina]]) {
          const edge = page.locator(`path[data-parent="${parent}"][data-child="${child}"]`)
          await expect(edge).toHaveAttribute('stroke-dasharray', '5 4')
        }
        await expect(page.locator(`path[data-parent="${ali}"][data-child="${owner}"]`)).not.toHaveAttribute('stroke-dasharray', '5 4')
        await roles.getByRole('button', { name: 'Саид · Брат', exact: true }).click()
        await expect(roles.getByRole('button', { name: 'Али · Отец', exact: true })).toBeVisible()
        await expect(roles.getByRole('button', { name: /Лола/ })).toHaveCount(0)
        await expect(roles.getByRole('button', { name: /Надира · Брат или сестра/ })).toBeVisible()
      } finally {
        await context.close()
      }
    })
  })
  expect(existsSync(socket)).toBe(false)
})

test('FT-003-AC-003 · дополнительная биологическая связь не продолжает основную родословную', async ({ browser }, info) => {
  test.setTimeout(120000)
  const binary = info.outputPath('access.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './access'], { cwd: '..' })
  let socket = ''
  type Family = NonNullable<components['schemas']['FamilyTree']>
  await run(binary, '', async directory => {
    socket = directory
    await run(binary, directory, async address => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true })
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
        const page = await context.newPage()
        page.setDefaultTimeout(5000)
        await page.goto(address)
        const button = (name: string) => page.getByRole('button', { name, exact: true })
        const portrait = (name: string) => page.locator('article').getByRole('button', { name, exact: true })
        const form = page.locator('form').filter({ has: page.getByRole('combobox', { name: 'Кого добавить?' }) })
        const read = async (): Promise<Family> => (await (await context.request.get(address + '/api/tree')).json()).tree
        const find = async (name: string) => {
          await page.getByRole('searchbox').fill(name)
          await page.getByRole('search').getByRole('button', { name, exact: true }).click()
        }
        const add = async (direction: 'parent' | 'child' | 'separate', name: string, gender: '' | 'female' | 'male',
                           relation: 'primary' | 'additionalBiological' = 'primary', unconfirmed = false, status = 200) => {
          await form.getByRole('combobox', { name: 'Кого добавить?' }).selectOption(direction)
          if (direction !== 'separate') {
            await form.getByLabel('Вид родительской связи').selectOption(relation)
            if (unconfirmed) await form.getByRole('checkbox', { name: 'Не подтверждено' }).check()
          }
          await form.getByLabel(direction === 'parent' ? 'Имя мамы или папы' : 'Имя', { exact: true }).fill(name)
          await form.getByLabel('Пол', { exact: true }).selectOption(gender)
          const sent = page.waitForResponse(r => r.url().endsWith('/api/tree/cards') && r.request().method() === 'POST')
          await form.getByRole('button', { name: direction === 'parent' ? 'Добавить родителя' : direction === 'child' ? 'Добавить ребёнка' : 'Добавить человека', exact: true }).click()
          const response = await sent
          expect(response.status()).toBe(status)
          if (status === 200) {
            await expect.poll(async () => (await read()).cards.some(c => c.name === name)).toBe(true)
            await expect(page.getByRole('searchbox')).toBeEnabled()
          } else {
            expect(await response.json()).toEqual({ code: 'additional_parent_limit' })
            await expect(page.getByRole('alert')).toContainText('У ребёнка уже два дополнительных биологических родителя')
          }
        }
        const link = async (name: string, expectedStatus = 200) => {
          await find('Надира')
          await form.getByRole('combobox', { name: 'Кого добавить?' }).selectOption('parent')
          await form.getByRole('button', { name: 'Выбрать из дерева', exact: true }).click()
          await find(name)
          await page.getByLabel('Вид родительской связи').selectOption('additionalBiological')
          const sent = page.waitForResponse(r => r.url().endsWith('/api/tree/links'))
          await button('Сохранить связь').click()
          const response = await sent
          expect(response.status()).toBe(expectedStatus)
          if (expectedStatus === 409) {
            expect(await response.json()).toEqual({ code: 'additional_parent_limit' })
            await expect(page.getByRole('alert')).toContainText('У ребёнка уже два дополнительных биологических родителя')
          } else {
            expect(await response.json()).toMatchObject({ role: 'additionalBiological', certainty: 'confirmed' })
            await expect(button('Сохранить связь')).toHaveCount(0)
          }
        }
        await button('Войти через Telegram').click()
        await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
        await button('Создать аккаунт').click()
        await page.getByLabel('Как вас зовут?').fill('Надира')
        await button('Начать дерево').click()
        await add('parent', 'Амина', 'female')
        await find('Амина')
        await add('parent', 'Лола', 'female')
        await find('Амина')
        await add('parent', 'Рустам', '') // пол нельзя определить из имени
        await find('Надира')
        await add('parent', 'Зухро', 'female', 'additionalBiological', true)
        // Отдельно ищем карточку Зухро, чтобы добавить её собственного ребёнка.
        await find('Зухро')
        await add('child', 'Саид', 'male')
        await find('Надира')
        await add('separate', 'Марьям', 'female')
        await link('Марьям') // две дополнительные связи одного пола допустимы
        const two = await read()
        await find('Надира')
        await add('parent', 'Не сохранена', 'female', 'additionalBiological', false, 409)
        expect(await read()).toEqual(two) // ни карточки, ни связи при превышении лимита
        await find('Надира')
        await add('separate', 'Кандидат', '')
        const existing = await read()
        await link('Кандидат', 409)
        expect(await read()).toEqual(existing) // готовая карточка сохранена, третьей связи нет

        const id = (name: string) => existing.cards.find(c => c.name === name)!.personId
        const nadira = id('Надира'), zuhra = id('Зухро'), mariam = id('Марьям')
        expect(existing.links).toEqual(expect.arrayContaining([
          { parentId: zuhra, childId: nadira, role: 'additionalBiological', certainty: 'unconfirmed' },
          { parentId: mariam, childId: nadira, role: 'additionalBiological', certainty: 'confirmed' },
          { parentId: zuhra, childId: id('Саид'), role: 'primary', certainty: 'confirmed' },
        ]))
        await page.reload()
        await portrait('Надира').click()
        const roles = page.getByRole('complementary', { name: 'Родственные связи' })
        const nav = page.getByRole('navigation', { name: 'Ближайшие родные' })
        await expect(roles.getByRole('button', { name: 'Амина · Мать', exact: true })).toBeVisible()
        await expect(roles.getByRole('button', { name: 'Лола · Бабушка', exact: true })).toBeVisible()
        await expect(roles.getByRole('button', { name: 'Рустам · Бабушка или дедушка', exact: true })).toBeVisible()
        await expect(roles.getByRole('button', { name: /Зухро · Дополнительная биологическая мать.*Не подтверждено/ })).toBeVisible()
        await expect(roles.getByRole('button', { name: 'Марьям · Дополнительная биологическая мать', exact: true })).toBeVisible()
        await expect(roles.getByText(/Саид/)).toHaveCount(0)
        await expect(portrait('Саид')).toHaveCount(0)
        const edge = page.locator(`path[data-parent="${zuhra}"][data-child="${nadira}"]`)
        await expect(edge).toHaveAttribute('data-role', 'additionalBiological')
        await expect(edge).toHaveAttribute('data-certainty', 'unconfirmed')
        await expect(edge).toHaveAttribute('stroke-dasharray', '5 4')

        // Простой переход по прямому биологическому краю не открывает вторую линию.
        await roles.getByRole('button', { name: /Зухро · Дополнительная биологическая мать/ }).click()
        await expect(page.getByText(/Через дополнительную биологическую связь родословная не продолжается/)).toBeVisible()
        await expect(nav.getByRole('button', { name: 'Раскрыть ветвь', exact: true })).toHaveCount(0)
        await expect(nav.getByRole('button', { name: 'Перейти — Саид', exact: true })).toHaveCount(0)
        await expect(roles.getByText('Саид · Сын', { exact: true })).toBeVisible() // собственный факт Зухро
        await expect(roles.getByRole('button', { name: 'Саид · Сын', exact: true })).toHaveCount(0)
        await expect(roles.getByText('Надира · Биологический ребёнок (дополнительная связь)', { exact: false })).toBeVisible()
        await expect(portrait('Саид')).toHaveCount(0)

        // Явный поиск создаёт самостоятельный контекст, а не косвенное родство с Надирой.
        await find('Зухро')
        await expect(page.getByText('Карточка открыта отдельно от основной родословной.', { exact: true })).toBeVisible()
        await nav.getByRole('button', { name: 'Раскрыть ветвь', exact: true }).click()
        await expect(nav.getByRole('button', { name: 'Перейти — Саид', exact: true })).toBeVisible()
        await nav.getByRole('button', { name: 'К центру', exact: true }).click()
        await expect(roles.getByText(/Саид/)).toHaveCount(0)
        expect(await read()).toEqual(existing)
      } finally {
        await context.close()
      }
    })
  })
  expect(existsSync(socket)).toBe(false)
})
