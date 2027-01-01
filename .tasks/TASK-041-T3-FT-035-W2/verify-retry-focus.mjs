import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const require = createRequire(resolve('frontend/package.json'))
const { chromium, expect } = require('@playwright/test')
const palettePath = '/api/access/palette'
const origin = 'https://retry-verification.invalid'
const names = ['Али', 'Лола', 'Умар', 'Вера', 'Саида', 'Юсуф', 'Лейла', 'Иван']
const tree = {
  treeId: 'retry-test-family', personId: 'p0', marriages: [],
  cards: names.map((name, index) => ({ name, personId: `p${index}`, id: `c${index}`, revision: 1, variants: [] })),
  links: [[1, 0], [2, 0], [3, 1], [4, 2], [5, 3], [6, 4], [7, 5]].map(([parent, child]) => ({ parentId: `p${parent}`, childId: `p${child}`, certainty: 'confirmed', role: 'primary' })),
}
const verifiedBuild = resolve(process.argv[2] ?? 'frontend/dist-stage')
const previousBuild = process.argv[3] && resolve(process.argv[3])
const browser = await chromium.launch()

async function probe(dist) {
  const bundled = readdirSync(join(dist, 'assets')).find(name => /^index-.*\.js$/.test(name))
  const sha256 = createHash('sha256').update(readFileSync(join(dist, 'assets', bundled))).digest('hex')
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  page.setDefaultTimeout(5500)
  const dialog = page.getByRole('dialog', { name: 'Настройки' })
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const gear = button('Настройки')
  const retry = button('Попробовать ещё раз', dialog)
  const group = page.locator('.in-group')
  const state = () => page.locator('.family-tree').evaluate(node => [scrollY, node.scrollTop, node.scrollLeft, node.innerHTML])
  const writes = []
  let treeReads = 0
  let release
  const waitForRelease = new Promise(resolveRelease => { release = resolveRelease })
  try {
    await page.addInitScript(() => {
      window.ft035Esc = 0
      window.addEventListener('keydown', event => { if (event.key === 'Escape') window.ft035Esc++ })
    })
    await page.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      if (url.pathname === '/api/tree') { treeReads++; return route.fulfill({ json: { tree } }) }
      if (url.pathname === '/api/tree/relatives') return route.fulfill({ json: [] })
      if (url.pathname === palettePath) {
        if (request.method() === 'GET') return route.fulfill({ json: { palette: 'honey' } })
        writes.push({ method: request.method(), body: request.postDataJSON() })
        if (writes.length === 1) return route.fulfill({ status: 403 })
        await waitForRelease
        return route.fulfill({ json: { palette: 'spring' } })
      }
      if (url.pathname === '/api/access/session' || url.pathname === '/api/access/heartbeat') return route.fulfill({ status: 204 })
      if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404 })
      return route.fulfill({ path: join(dist, url.pathname === '/' ? 'index.html' : url.pathname) })
    })
    await page.goto(origin)
    await button('Вера').click()
    await button('Раскрыть ветвь').click()
    await expect(button('Юсуф')).toBeVisible()
    await button('Приблизить').click()
    for (const name of ['Лола', 'Умар']) await button(name).click({ modifiers: ['Control'] })
    await expect(group).toHaveCount(2)
    await gear.scrollIntoViewIfNeeded()
    const before = await state()
    // Open and traverse the pane using native keyboard events.
    await gear.focus()
    await page.keyboard.press('Enter')
    await expect(button('Закрыть', dialog)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(button('Аккаунт', dialog)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(button('Интерфейс', dialog)).toBeFocused()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Tab')
    await expect(button('Мёд', dialog)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(button('Вода', dialog)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog.getByRole('alert')).toContainText('Не удалось сохранить оттенок')
    await expect(button('Мёд', dialog)).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Tab')
    await expect(button('Листва', dialog)).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(retry).toBeFocused()
    await page.keyboard.press('Enter')
    await expect.poll(() => writes.length).toBe(2)
    await expect(retry).toHaveCount(0)
    await expect(dialog).toBeVisible()
    await expect(group).toHaveCount(2)
    const focusDuringWrite = await page.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.tagName)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(gear).toBeFocused()
    const selectionAfterEscape = await group.count()
    const sameTreeAfterEscape = JSON.stringify(await state()) === JSON.stringify(before)
    const windowEscapeEvents = await page.evaluate(() => window.ft035Esc)
    assert.equal(treeReads, 1)
    assert.deepEqual(writes, [
      { method: 'PATCH', body: { palette: 'spring' } },
      { method: 'PATCH', body: { palette: 'spring' } },
    ])
    const response = page.waitForResponse(item => item.url() === origin + palettePath && item.request().method() === 'PATCH')
    release()
    assert.equal((await response).status(), 200)
    await expect(page.locator('html')).toHaveAttribute('data-palette', 'spring')
    await expect(gear).toBeFocused()
    assert.equal(await group.count(), selectionAfterEscape)
    return { bundled, sha256, focusDuringWrite, selectionAfterEscape, sameTreeAfterEscape, windowEscapeEvents, treeReads, patchStatuses: [403, 200] }
  } finally {
    release()
    await page.context().close()
  }
}

try {
  console.log('Chromium', browser.version(), '1366×768, /, 8 вымышленных карточек, внешние сети заблокированы')
  if (previousBuild) {
    const before = await probe(previousBuild)
    console.log('До исправления', JSON.stringify(before))
    assert.equal(before.focusDuringWrite, 'BODY')
    assert.equal(before.selectionAfterEscape, 0)
    assert.equal(before.sameTreeAfterEscape, false)
    assert.equal(before.windowEscapeEvents, 1)
  }
  const after = await probe(verifiedBuild)
  console.log('После исправления', JSON.stringify(after))
  assert.equal(after.focusDuringWrite, 'Закрыть')
  assert.equal(after.selectionAfterEscape, 2)
  assert.equal(after.sameTreeAfterEscape, true)
  assert.equal(after.windowEscapeEvents, 0)
} finally {
  await browser.close()
}
