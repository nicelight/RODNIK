import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

test('Stage · Смена семьи, поиск, карточка и статистика', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('stage.test')
  const cluster = info.outputPath('cluster.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './cmd/rodnik'], { cwd: '..' })
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', cluster, './access'], { cwd: '..' })
  const logins = Array.from({ length: 16 }, () => randomUUID())
  const config = {
    ADMIN_LOGIN: randomUUID(), ADMIN_PASSWORD: randomUUID(),
    STAGE_LOGINS: logins.join(','), STAGE_PASSWORD: randomUUID(),
  }
  let socket = ''
  await run(cluster, '', async directory => {
    socket = directory
    await run(binary, directory, async origin => {
      const context = await browser.newContext({ viewport: { width: 360, height: 740 }, ignoreHTTPSErrors: true })
      try {
        await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
        const page = await context.newPage()
        await page.goto(origin + '/stage')
        const enter = async (index: number, password = config.STAGE_PASSWORD) => {
          await page.getByLabel('Логин').fill(logins[index])
          await page.getByLabel('Пароль').fill(password)
          await page.getByRole('button', { name: 'Войти', exact: true }).click()
        }
        const api = context.request
        const headers = { 'X-Rodnik': '1' }
        const admin = origin + '/api/access/admin'
        const tree = origin + '/api/tree'
        const read = async (): Promise<NonNullable<components['schemas']['FamilyTree']>> => {
          await expect(page.getByRole('searchbox')).toBeVisible()
          expect((await api.get(admin + '/counts')).status()).toBe(403)
          return (await (await api.get(tree)).json()).tree
        }
        await enter(0, randomUUID())
        await expect(page.getByRole('alert')).toContainText('Проверьте')
        expect((await api.get(tree)).status()).toBe(401)
        await enter(0)
        const a = await read()
        expect(a.cards).toHaveLength(8)
        const card = a.cards.find(c => c.personId === a.personId)!
        expect(card.name).toBe('Малика')
        await page.getByRole('button', { name: 'Настройки' }).click()
        await page.getByRole('button', { name: 'Выйти' }).click()
        await enter(8)
        const b = await read()
        expect(b.treeId).not.toBe(a.treeId)
        expect(b.cards.find(c => c.personId === b.personId)?.name).toBe('Вера')
        const search = page.getByRole('searchbox')
        await search.fill(card.name)
        await expect(page.getByText('Совпадений нет.')).toBeVisible()
        await search.fill('Вера')
        await expect(page.getByRole('search').getByRole('button')).toContainText('Вера')
        expect((await api.get(tree + '?treeId=' + a.treeId)).status()).toBe(403)
        const denied = await api.patch(tree + '/cards/' + card.id, { headers, data: { revision: card.revision, name: 'Чужое' } })
        expect(denied.status()).toBe(403)
        expect(await denied.text()).toBe('')
        await page.getByRole('button', { name: 'Настройки' }).click()
        await page.getByRole('button', { name: 'Выйти' }).click()
        await expect(page.getByLabel('Логин')).toBeVisible()
        const data = { login: config.ADMIN_LOGIN, password: config.ADMIN_PASSWORD }
        expect((await api.post(admin, { headers, data })).status()).toBe(204)
        expect(await (await api.get(admin + '/counts')).json()).toEqual({ registered: 16, online: 2 })
      } finally {
        await context.close()
      }
    }, config)
  })
  expect(existsSync(socket)).toBe(false)
  // A separate unconfigured server must neither accept the stage pair nor count the fixtures.
  const ordinary = { ADMIN_LOGIN: config.ADMIN_LOGIN, ADMIN_PASSWORD: randomUUID() }
  await run(cluster, '', async directory => {
    socket = directory
    await run(binary, directory, async origin => {
      const context = await browser.newContext({ ignoreHTTPSErrors: true })
      try {
        const api = context.request
        const headers = { 'X-Rodnik': '1' }
        const data = { login: logins[0], password: config.STAGE_PASSWORD }
        expect((await api.post(origin + '/api/access/stage', { headers, data })).status()).toBe(404)
        expect((await api.get(origin + '/api/tree')).status()).toBe(401)
        const admin = origin + '/api/access/admin'
        const credentials = { login: ordinary.ADMIN_LOGIN, password: ordinary.ADMIN_PASSWORD }
        expect((await api.post(admin, { headers, data: credentials })).status()).toBe(204)
        expect(await (await api.get(admin + '/counts')).json()).toEqual({ registered: 0, online: 0 })
      } finally {
        await context.close()
      }
    }, ordinary)
  })
  expect(existsSync(socket)).toBe(false)
})
