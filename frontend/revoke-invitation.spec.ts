import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { run } from './browser-site'
import type { components } from './src/record-api'

for (const viewport of [{ width: 360, height: 740 }, { width: 1440, height: 900 }]) {
  test('FT-002-AC-002 · Отзыв своего приглашения (' + viewport.width + ')', async ({ browser }, info) => {
    test.setTimeout(90000)
    const binary = info.outputPath('stage.test')
    const cluster = info.outputPath('cluster.test')
    execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './cmd/rodnik'], { cwd: '..' })
    execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', cluster, './access'], { cwd: '..' })
    const logins = Array.from({ length: 16 }, () => randomUUID())
    const config = { ADMIN_LOGIN: randomUUID(), ADMIN_PASSWORD: randomUUID(), STAGE_LOGINS: logins.join(','), STAGE_PASSWORD: randomUUID() }
    const headers = { 'X-Rodnik': '1' }
    let socket = ''
    await run(cluster, '', async directory => {
      socket = directory
      let treeId = '', cardId = '', own = '', other = ''
      const cardName = 'Дедушка для отзыва'
      let before: components['schemas']['FamilyTree']
      const makeContext = async (origin: string) => {
        const context = await browser.newContext({ viewport, ignoreHTTPSErrors: true })
        await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
        return context
      }
      const signIn = async (page: Page, origin: string, index: number) => {
        await page.goto(origin + '/stage')
        await page.getByLabel('Логин').fill(logins[index])
        await page.getByLabel('Пароль').fill(config.STAGE_PASSWORD)
        await page.getByRole('button', { name: 'Войти', exact: true }).click()
        await expect(page.getByRole('searchbox')).toBeVisible()
      }
      const selectCard = async (page: Page) => {
        await page.getByRole('searchbox').fill(cardName)
        await page.getByRole('search').getByRole('button', { name: cardName }).click()
      }
      const list = async (context: BrowserContext, origin: string) => {
        const result = await context.request.get(origin + '/api/access/invitations?' + new URLSearchParams({ treeId, cardId }))
        expect(result.status()).toBe(200)
        return result.json()
      }
      await run(binary, directory, async origin => {
        const first = await makeContext(origin)
        const second = await makeContext(origin)
        try {
          const page = await first.newPage()
          await signIn(page, origin, 0)
          treeId = ((await (await first.request.get(origin + '/api/tree')).json()).tree).treeId
          const created = await first.request.post(origin + '/api/tree/cards', { headers, data: { treeId, name: cardName } })
          expect(created.status()).toBe(200)
          cardId = (await created.json()).card.id
          await page.reload()
          await selectCard(page)
          const issued = page.waitForResponse(response => response.url().endsWith('/api/tree/invitations') && response.request().method() === 'POST')
          await page.getByRole('button', { name: 'Пригласить', exact: true }).click()
          const response = await issued
          expect(response.status()).toBe(201)
          own = (await response.json()).id
          await expect(page.getByRole('button', { name: 'Отозвать приглашение 1' })).toBeVisible()
          await signIn(await second.newPage(), origin, 1)
          const secondIssued = await second.request.post(origin + '/api/tree/invitations', { headers, data: { treeId, cardId } })
          expect(secondIssued.status()).toBe(201)
          other = (await secondIssued.json()).id
          expect(await list(first, origin)).toEqual([own])
          expect(await list(second, origin)).toEqual([other])
          expect((await second.request.post(origin + '/api/access/invitations/revoke', { headers, data: { id: own } })).status()).toBe(403)
          expect(await list(first, origin)).toEqual([own])
          before = (await (await first.request.get(origin + '/api/tree')).json()).tree
        } finally {
          await first.close()
          await second.close()
        }
      }, config)
      await run(binary, directory, async origin => {
        const first = await makeContext(origin)
        const second = await makeContext(origin)
        try {
          const page = await first.newPage()
          await signIn(page, origin, 0)
          await selectCard(page)
          const revoke = page.getByRole('button', { name: 'Отозвать приглашение 1' })
          await expect(revoke).toBeVisible()
          await expect(page.getByLabel('Одноразовая ссылка')).toHaveCount(0)
          const revoked = page.waitForResponse(response => response.url().endsWith('/api/access/invitations/revoke'))
          await revoke.click()
          expect((await revoked).status()).toBe(204)
          await expect(revoke).toHaveCount(0)
          expect(await list(first, origin)).toEqual([])
          expect((await (await first.request.get(origin + '/api/tree')).json()).tree).toEqual(before)
          await signIn(await second.newPage(), origin, 1)
          expect(await list(second, origin)).toEqual([other])
          expect((await second.request.post(origin + '/api/access/logout', { headers })).status()).toBe(204)
          expect((await second.request.post(origin + '/api/access/invitations/revoke', { headers, data: { id: other } })).status()).toBe(401)
        } finally {
          await first.close()
          await second.close()
        }
      }, config)
      const sql = (query: string) => execFileSync('psql', ['-XAt', '-v', 'ON_ERROR_STOP=1', '-h', directory, '-p', '5432', '-d', 'postgres', '-c', query], { encoding: 'utf8' }).trim()
      expect(sql('SHOW data_directory')).toBe(directory + '/data')
      expect(sql("SELECT state FROM invitations WHERE id='" + own + "'")).toBe('revoked')
      expect(sql("SELECT state FROM invitations WHERE id='" + other + "'")).toBe('active')
      console.log('own invitation revoked, other active, family tree unchanged after Go restart')
    })
    expect(existsSync(socket)).toBe(false)
  })
}
