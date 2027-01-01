import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const require = createRequire(resolve('frontend/package.json'))
const { chromium, devices, expect } = require('@playwright/test')
const directory = process.env.FT035_VERIFY_ARTIFACTS ?? dirname(fileURLToPath(import.meta.url))
const logins = Array.from({ length: 16 }, randomUUID)
const password = randomUUID()
const adminLogin = randomUUID()
const adminPassword = randomUUID()
const sessionCookieName = '__Host-rodnik-session'
const api = '/api/access/palette'
const browser = await chromium.launch()

async function run(binary, testName, mode, environment, check) {
  const child = spawn(join(directory, binary), [`-test.run=^${testName}$`, '-test.count=1'], {
    cwd: 'backend/access',
    env: { ...process.env, RODNIK_BROWSER_TEST: mode, ...environment },
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const closed = new Promise(resolveClose => child.once('close', resolveClose))
  const lines = createInterface({ input: child.stdout })
  const ready = new Promise((resolveReady, reject) => {
    lines.once('line', resolveReady)
    child.once('error', reject)
    closed.then(() => reject(new Error(`${testName} stopped before ready`)))
  })
  try {
    await check(await ready)
  } finally {
    child.stdin.end()
    assert.equal(await closed, 0, `${testName} exit status`)
    lines.close()
  }
}

const button = (page, name) => page.getByRole('button', { name, exact: true })
const activeAccent = (page, name) => expect(page.locator('html')).toHaveAttribute('data-palette', name)
const current = async (page, label, name) => {
  await expect(button(page, label)).toHaveAttribute('aria-pressed', 'true')
  await expect(button(page, label)).toHaveAttribute('aria-disabled', 'false')
  await expect(button(page, label).locator('svg')).toBeVisible()
  await activeAccent(page, name)
}
const openSettings = page => button(page, 'Настройки').click()
const interfaceTab = page => button(page, 'Интерфейс').click()
async function login(page, account) {
  await page.getByLabel('Логин').fill(logins[account])
  await page.getByLabel('Пароль').fill(password)
  await button(page, 'Войти').click()
  await expect(page.getByRole('searchbox')).toBeVisible()
}

let socketDirectory
const contexts = []
const redactions = [password, adminLogin, adminPassword, ...logins]
try {
  await run('cluster.test', 'TestBrowserCluster', 'cluster', {}, async socket => {
    socketDirectory = socket
    assert.match(socket, /^\/tmp\/rodnik-[^/]+$/)
    const env = {
      RODNIK_TEST_SOCKET: socket, TELEGRAM_CLIENT_ID: '',
      STAGE_LOGINS: logins.join(','), STAGE_PASSWORD: password,
      ADMIN_LOGIN: adminLogin, ADMIN_PASSWORD: adminPassword,
    }
    await run('site.test', 'TestAdminBrowser', 'admin', env, async origin => {
      assert.match(origin, /^https:\/\/127\.0\.0\.1:\d+$/)
      const pgLog = readFileSync(join(socket, 'postgres.log'), 'utf8')
      assert(pgLog.includes(`listening on Unix socket "${socket}/.s.PGSQL.5432"`))
      assert(!pgLog.includes('listening on IPv'))
      assert.equal(statSync(socket).mode & 0o777, 0o700)
      console.log('Браузер:', browser.version(), 'локальный тестовый HTTPS:', origin, 'PostgreSQL: Unix socket и режим каталога 0700')
      const desktop = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1300, height: 760 } })
      const mobile = await browser.newContext({ ...devices['Pixel 5'], ignoreHTTPSErrors: true })
      const admin = await browser.newContext({ ignoreHTTPSErrors: true })
      contexts.push(desktop, mobile, admin)
      const endpoint = origin + api
      const generatedHex = ['rgb(245, 212, 156)', 'rgb(140, 232, 219)', 'rgb(193, 230, 170)']
      const palette = async context => {
        const response = await context.request.get(endpoint)
        assert.equal(response.status(), 200)
        return (await response.json()).palette
      }
      for (const context of contexts) {
        context.setDefaultTimeout(6500)
        await context.route('**/*', item => new URL(item.request().url()).origin === origin ? item.continue() : item.abort())
      }
      const a = await desktop.newPage()
      const b = await mobile.newPage()
      await a.goto(origin + '/stage')
      await b.goto(origin + '/stage')
      await expect(a.getByLabel('Логин')).toBeVisible()
      await expect(button(a, 'Настройки')).toHaveCount(0)
      assert.equal((await desktop.request.get(endpoint)).status(), 401)
      await login(a, 0)
      await openSettings(a)
      const modal = a.getByRole('dialog')
      assert.deepEqual(await modal.getByRole('button').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label') || node.innerText.trim())), ['Закрыть', 'Аккаунт', 'Интерфейс', 'Выйти'])
      await expect(modal.getByText('На других устройствах вы останетесь в аккаунте.')).toBeVisible()
      await interfaceTab(a)
      await current(a, 'Мёд', 'honey')
      assert.equal(await palette(desktop), 'honey')
      const exitCookie = (await desktop.cookies(origin)).find(cookie => cookie.name === sessionCookieName)
      assert(exitCookie)
      redactions.push(exitCookie.value)
      const device = (await desktop.cookies(origin)).find(cookie => cookie.name === '__Host-rodnik-device')
      assert(device)
      redactions.push(device.value)

      let finishDenial
      const responseDenied = new Promise(resolveFailure => { finishDenial = resolveFailure })
      await a.route(endpoint, async item => { await responseDenied; await item.fulfill({ status: 403 }) }, { times: 1 })
      await button(a, 'Вода').click()
      await expect(a.locator('.central span').first()).toHaveCSS('color', generatedHex[1])
      await expect(a.locator('footer span')).toHaveCSS('color', generatedHex[1])
      assert.equal(await palette(desktop), 'honey')
      finishDenial()
      await expect(modal.getByRole('alert')).toContainText('Не удалось сохранить оттенок')
      await current(a, 'Мёд', 'honey')
      await expect(a.locator('.central span').first()).toHaveCSS('color', generatedHex[0])
      await button(a, 'Попробовать ещё раз').click()
      await current(a, 'Вода', 'spring')
      assert.equal(await palette(desktop), 'spring')
      await login(b, 0)
      await openSettings(b)
      await interfaceTab(b)
      await current(b, 'Вода', 'spring')
      await expect(b.locator('.central span').first()).toHaveCSS('color', generatedHex[1])
      const firstTree = (await (await mobile.request.get(origin + '/api/tree')).json()).tree
      assert(firstTree.treeId)

      await button(a, 'Аккаунт').click()
      await button(a, 'Выйти').click()
      await expect(a.getByLabel('Логин')).toBeVisible()
      await expect(modal).toHaveCount(0)
      await expect(a.locator('html')).not.toHaveAttribute('data-palette')
      assert.equal((await desktop.request.get(origin + '/api/tree')).status(), 401)
      const oldCredential = `${exitCookie.name}=${exitCookie.value}`
      assert.equal((await admin.request.get(endpoint, { headers: { Cookie: oldCredential } })).status(), 401)
      const remaining = await desktop.cookies(origin)
      assert(!remaining.some(cookie => cookie.name === sessionCookieName))
      assert(remaining.some(cookie => cookie.name === device.name && cookie.value === device.value))
      assert.equal(await palette(mobile), 'spring')
      await current(b, 'Вода', 'spring')
      console.log('AC-002: прежний ключ → 401, метка осталась, второй сеанс того же аккаунта сохранил доступ и оттенок')

      await login(a, 1)
      const relativeTree = (await (await desktop.request.get(origin + '/api/tree')).json()).tree
      assert.equal(relativeTree.treeId, firstTree.treeId)
      assert.notEqual(relativeTree.personId, firstTree.personId)
      await openSettings(a)
      await interfaceTab(a)
      await current(a, 'Мёд', 'honey')
      const recoveryRead = a.waitForResponse(response => response.url() === endpoint && response.request().method() === 'GET')
      let lostStatus
      await a.route(endpoint, async item => {
        const response = await item.fetch()
        lostStatus = response.status()
        await item.abort()
      }, { times: 1 })
      await button(a, 'Листва').click()
      assert.equal((await recoveryRead).status(), 200)
      assert.equal(lostStatus, 200)
      await current(a, 'Листва', 'leaf')
      await expect(a.locator('.central span').first()).toHaveCSS('color', generatedHex[2])
      await expect(modal.getByRole('alert')).toHaveCount(0)
      assert.equal(await palette(desktop), 'leaf')
      assert.equal(await palette(mobile), 'spring')

      let deliverLate
      const held = new Promise(resolveLate => { deliverLate = resolveLate })
      const lateArrived = a.waitForResponse(response => response.url() === endpoint && response.request().method() === 'PATCH')
      await a.route(endpoint, async item => {
        const response = await item.fetch()
        await held
        await item.fulfill({ response })
      }, { times: 1 })
      await button(a, 'Мёд').click()
      await expect.poll(() => palette(desktop)).toBe('honey')
      const otherTab = await desktop.newPage()
      await otherTab.goto(origin + '/stage')
      await openSettings(otherTab)
      await button(otherTab, 'Выйти').click()
      await expect(a.getByText('Сеанс изменился или завершён.')).toBeVisible()
      await expect(modal).toHaveCount(0)
      await expect(a.locator('html')).not.toHaveAttribute('data-palette')
      await button(a, 'Попробовать ещё раз').click()
      await login(a, 0)
      await openSettings(a)
      await interfaceTab(a)
      await current(a, 'Вода', 'spring')
      deliverLate()
      assert.equal((await lateArrived).status(), 200)
      await a.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
      await current(a, 'Вода', 'spring')
      assert.equal(await palette(desktop), 'spring')
      await button(a, 'Мёд').click()
      await current(a, 'Мёд', 'honey')
      assert.equal(await palette(desktop), 'honey')
      await b.reload()
      await activeAccent(b, 'honey')
      console.log('AC-002/003: два родственника в одном дереве; 403 и повтор, GET после потери подтверждения, смена аккаунта при открытом окне и игнорирование старого PATCH, возврат к Мёду и чтение из другого профиля')

      const p = await admin.newPage()
      await p.goto(origin + '/admin')
      await expect(p.getByLabel('Логин')).toBeVisible()
      await expect(button(p, 'Настройки')).toHaveCount(0)
      await p.getByLabel('Логин').fill(adminLogin)
      await p.getByLabel('Пароль').fill(adminPassword)
      await button(p, 'Войти').click()
      await expect(p.getByText('Зарегистрировано', { exact: true })).toBeVisible()
      await expect(button(p, 'Настройки')).toHaveCount(0)
      assert.equal((await admin.request.get(endpoint)).status(), 401)
      const visitor = await browser.newContext({ ignoreHTTPSErrors: true })
      contexts.push(visitor)
      await visitor.route('**/*', item => new URL(item.request().url()).origin === origin ? item.continue() : item.abort())
      const preview = await visitor.newPage()
      await preview.goto(origin + '/stage#interview-example')
      await expect(preview.getByLabel('Логин')).toBeVisible()
      await expect(button(preview, 'Настройки')).toHaveCount(0)
      assert.equal((await visitor.request.get(endpoint)).status(), 401)
      console.log('AC-002: настройки недоступны без входа, с одним служебным сеансом и с имитированным фрагментом интервью')
    })
  })
  assert.equal(existsSync(socketDirectory), false)
  console.log('PostgreSQL: проверка data_directory на штатном пути теста и удаление временного каталога подтверждены')
} catch (error) {
  let message = error.message
  for (const credential of redactions) message = message.replaceAll(credential, '[redacted]')
  console.error(message)
  process.exitCode = 1
} finally {
  for (const context of contexts) await context.close()
  await browser.close()
}
