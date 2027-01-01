import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(resolve('frontend/package.json'))
const { chromium, devices, expect } = require('@playwright/test')
const dist = resolve(process.argv[2] ?? 'frontend/dist-stage')
const captureDir = process.env.FT035_VERIFY_ARTIFACTS ?? dirname(fileURLToPath(import.meta.url))
const origin = 'https://verification.invalid'
const names = ['Али', 'Лола', 'Умар', 'Вера', 'Саида', 'Юсуф', 'Лейла', 'Иван']
const tree = {
  treeId: 'fictitious-family', personId: 'p0',
  cards: names.map((name, index) => ({ name, personId: `p${index}`, id: `c${index}`, revision: 1, variants: [] })),
  links: [[1, 0], [2, 0], [3, 1], [4, 2], [5, 3], [6, 4], [7, 5]].map(([parent, child]) => ({ parentId: `p${parent}`, childId: `p${child}`, certainty: 'confirmed', role: 'primary' })), marriages: [],
}
const browser = await chromium.launch()
const profiles = [
  { name: 'desktop', settings: { viewport: { width: 1366, height: 768 } } },
  { name: 'portrait', settings: { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } } },
  { name: 'landscape', settings: { ...devices['Pixel 5 landscape'], viewport: { width: 640, height: 280 } } },
]
const asset = readdirSync(join(dist, 'assets')).find(name => /^index-.*\.js$/.test(name))
const bundle = readFileSync(join(dist, 'assets', asset), 'utf8')
const layoutFunctions = { familyLayout: undefined, visibleFamily: undefined }
const mapping = process.env.FT035_LAYOUT_NAMES?.split(',') ?? []
if (mapping.length === 2) [layoutFunctions.familyLayout, layoutFunctions.visibleFamily] = mapping
console.log('Chromium', browser.version(), 'bundle', asset, 'fixture', names.length)
let failed = false
try {
  for (const { name, settings } of profiles) {
    const context = await browser.newContext(settings)
    try {
      let loads = 0
      const page = await context.newPage()
      page.setDefaultTimeout(5500)
      const button = label => page.getByRole('button', { name: label, exact: true })
      const press = label => settings.hasTouch ? button(label).tap() : button(label).click()
      const dialog = page.getByRole('dialog', { name: 'Настройки' })
      const close = button('Закрыть')
      const gear = button('Настройки')
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) return route.abort()
        if (url.pathname === '/api/tree') { loads++; return route.fulfill({ json: { tree } }) }
        if (url.pathname === '/api/tree/relatives') return route.fulfill({ json: [] })
        if (url.pathname === '/api/access/palette') return route.fulfill({ json: { palette: 'honey' } })
        if (url.pathname === '/api/access/session' || url.pathname === '/api/access/heartbeat') return route.fulfill({ status: 204 })
        if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404 })
        return route.fulfill({ path: join(dist, url.pathname === '/' ? 'index.html' : url.pathname) })
      })
      await page.addInitScript(() => {
        const state = { shown: false, adds: 0, removals: 0, fire() {} }
        window.ft035Back = state
        window.Telegram = { WebApp: { BackButton: {
          show() { state.shown = true }, hide() { state.shown = false },
          onClick(callback) { state.adds++; state.fire = callback },
          offClick(callback) { if (state.fire === callback) { state.removals++; state.fire = () => {} } },
        } } }
      })
      const session = await context.newCDPSession(page)
      if (mapping.length) {
        assert(mapping.every(fn => bundle.includes(`function ${fn}(`)))
        await session.send('Profiler.enable')
        await session.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false })
      }
      await page.goto(origin)
      await page.evaluate(() => document.fonts.ready)
      await gear.waitFor()
      const root = page.locator('.family-tree')
      await root.waitFor()
      const touched = async (startX, startY, endX, endY) => {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: startX, y: startY }] })
        await page.waitForTimeout(85)
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: endX, y: endY }] })
        await page.waitForTimeout(100)
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      }
      if (name !== 'landscape') {
        await press('Вера')
        await press('Раскрыть ветвь')
        await expect(button('Юсуф')).toBeVisible()
        await press('Приблизить')
        if (settings.hasTouch) await press('Выбрать')
        for (const relative of ['Лола', 'Умар']) {
          if (settings.hasTouch) await press(relative)
          else await button(relative).click({ modifiers: ['Control'] })
        }
        await expect(page.locator('.in-group')).toHaveCount(2)
        const portrait = button('Лола')
        const start = await portrait.boundingBox()
        const centerX = start.x + start.width / 2, centerY = start.y + start.height / 2
        if (settings.hasTouch) await touched(centerX, centerY, centerX + 14, centerY + 8)
        else {
          await page.mouse.move(centerX, centerY)
          await page.mouse.down()
          await page.mouse.move(centerX + 14, centerY + 8, { steps: 3 })
          await page.mouse.up()
        }
        await expect.poll(async () => (await portrait.boundingBox()).x).toBeCloseTo(start.x + 14, 0)
      }
      await gear.scrollIntoViewIfNeeded()
      const state = () => root.evaluate(node => ({ pageY: scrollY, left: node.scrollLeft, top: node.scrollTop, markup: node.innerHTML }))
      const before = await state()
      const observer = await root.evaluateHandle(node => {
        const watch = { count: 0 }
        new MutationObserver(records => watch.count += records.length).observe(node, { subtree: true, attributes: true, childList: true, characterData: true })
        return watch
      })
      const counts = async () => {
        if (!mapping.length) return null
        const { result } = await session.send('Profiler.takePreciseCoverage')
        const entry = result.find(script => script.url.endsWith('/' + asset))
        return Object.fromEntries(Object.entries(layoutFunctions).map(([name, fn]) => [name, entry?.functions.find(item => item.functionName === fn)?.ranges[0].count ?? 0]))
      }
      const initialCounts = await counts()
      await page.screenshot({ path: join(captureDir, `${name}-tree.png`) })
      let metrics
      let gestureScroll
      for (const method of ['visible', 'escape', 'browser-back', 'adapter-back']) {
        await press('Настройки')
        await expect(close).toBeFocused()
        if (method === 'visible') await page.screenshot({ path: join(captureDir, `${name}-account.png`) })
        await page.keyboard.press('Shift+Tab')
        await expect(button('Выйти')).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(close).toBeFocused()
        await press('Интерфейс')
        await expect(button('Мёд')).toHaveAttribute('aria-pressed', 'true')
        if (method === 'visible') await page.screenshot({ path: join(captureDir, `${name}-interface.png`) })
        metrics = await dialog.evaluate(node => {
          const rect = node.getBoundingClientRect(), content = node.querySelector('.content'), gear = document.querySelector('.gear')
          const target = node.querySelector('button')
          const box = element => { const { x, y, width, height } = element.getBoundingClientRect(); return { x, y, width, height } }
          return { rect: box(node), window: { width: innerWidth, height: innerHeight }, backdrop: getComputedStyle(node, '::backdrop').backgroundColor, background: getComputedStyle(node).backgroundColor, headingFont: getComputedStyle(node.querySelector('h2')).fontFamily, bodyFont: getComputedStyle(node).fontFamily, scrollHeight: content.scrollHeight, clientHeight: content.clientHeight, close: box(target), gear: box(gear), search: box(document.querySelector('[type=search]')), marginLeft: rect.left, marginRight: innerWidth - rect.right }
        })
        assert(metrics.gear.width >= 44 && metrics.gear.height >= 44 && metrics.close.width >= 44 && metrics.close.height >= 44)
        assert(Math.abs(metrics.marginLeft - metrics.marginRight) <= 1)
        assert(metrics.marginLeft >= 15)
        assert(metrics.gear.x >= metrics.search.x + metrics.search.width || metrics.gear.y + metrics.gear.height <= metrics.search.y || metrics.search.y + metrics.search.height <= metrics.gear.y)
        const content = dialog.locator('.content')
        if (name === 'landscape' && method === 'visible') {
          await touched(5, 240, 5, 95)
          assert.equal(await content.evaluate(node => node.scrollTop), 0)
          assert.deepEqual(await state(), before)
          await touched(310, 226, 310, 118)
          await expect.poll(() => content.evaluate(node => node.scrollTop)).toBeGreaterThan(0)
          await expect(close).toBeInViewport()
          gestureScroll = await content.evaluate(node => node.scrollTop)
          await page.screenshot({ path: join(captureDir, 'landscape-scrolled.png') })
        }
        if (name === 'desktop' && method === 'visible') {
          await page.mouse.move(5, 400)
          await page.mouse.wheel(0, 300)
          const settle = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
          await settle()
          assert.deepEqual(await state(), before)
        }
        if (method === 'visible') await press('Закрыть')
        if (method === 'escape') await page.keyboard.press('Escape')
        if (method === 'browser-back') await page.goBack()
        if (method === 'adapter-back') {
          assert.equal(await page.evaluate(() => ft035Back.shown), true)
          await page.evaluate(() => ft035Back.fire())
        }
        await expect(dialog).toHaveCount(0)
        await expect(gear).toBeFocused()
        await expect.poll(() => page.evaluate(() => !!history.state?.settings)).toBe(false)
        assert.equal(await page.evaluate(() => ft035Back.shown), false)
        assert.deepEqual(await state(), before)
        assert.equal(loads, 1)
      }
      const afterCounts = await counts()
      if (initialCounts) {
        assert(Object.values(initialCounts).every(count => count > 0))
        assert(Object.values(afterCounts).every(count => count === 0))
      }
      assert.equal(await observer.evaluate(watch => watch.count), 0)
      assert.deepEqual(await page.evaluate(() => [ft035Back.adds, ft035Back.removals]), [4, 4])
      console.log(name, JSON.stringify({ metrics, gestureScroll, treeRequests: loads, domMutations: 0, sectionAndCloseCycles: 4, layoutCallsBefore: initialCounts, layoutCallsAfter: afterCounts, settingsBackCallbacks: '4/4', scrollAtStart: [before.top, before.left, before.pageY] }))
    } catch (error) {
      console.error(name, error.message)
      failed = true
    } finally {
      await context.close()
    }
  }
} finally {
  await browser.close()
}
if (failed) process.exitCode = 1
