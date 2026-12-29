import { statSync } from 'node:fs'
import { devices, expect, test, type BrowserContext } from '@playwright/test'
import type { components } from './src/record-api'

const names = ['Али', 'Зуҳро', 'Лола', 'Вера', 'Ҷамшед', 'Елена', 'Умар', 'Саида']
function snapshot(active: number, personId = '0'): NonNullable<components['schemas']['FamilyTree']> {
  return {
    treeId: 'tree', personId,
    cards: names.map((name, i) => ({ name, personId: String(i), id: 'c' + i, variants: [], revision: 1 })),
    marriages: ['1', '2', '3'].map((firstId, i) => ({ id: 'm' + i, firstId, secondId: '0', active: i < active })),
    links: [['0', '4'], ['1', '4'], ['5', '0'], ['6', '0'], ['7', '5']]
      .map(([parentId, childId]) => ({ parentId, childId })),
  }
}

test('FT-001-AC-008 · поколения и центр дерева', async ({ browser }, info) => {
  const phone = devices['Pixel 5']
  console.log(browser.version(), phone)
  for (const [index, tree] of [snapshot(0), snapshot(1), snapshot(2), snapshot(2, '1')].entries()) {
    for (const run of index === 1 ? [1, 2, 3, 4] : [1]) {
      const desktop = run === 4
      const context = await browser.newContext(desktop ? { viewport: { width: 1440, height: 900 } } : phone)
      try {
        const bytes = await serveTree(context, tree)
        const page = await context.newPage()
        await page.addInitScript(() => {
          function frame() {
            const headings = document.querySelectorAll('article h2')
            if (!headings.length) return requestAnimationFrame(frame)
            const button = document.querySelector<HTMLButtonElement>('article button')
            const visible = [...headings].filter(h => {
              const r = h.getBoundingClientRect()
              return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
            })
            requestAnimationFrame(() => performance.mark('names', {
              detail: { visible: visible.length, selectable: !!button && !button.disabled },
            }))
          }
          requestAnimationFrame(frame)
        })
        await page.goto('https://family.test')
        await page.waitForFunction(() => performance.getEntriesByName('names').length)
        const timing = await page.evaluate(() => {
          const mark = performance.getEntriesByName('names')[0] as PerformanceMark
          return { ms: mark.startTime, ...mark.detail }
        })
        const coords = await page.locator('article').evaluateAll(list => list.map(el => {
          const r = el.querySelector('button, span')!.getBoundingClientRect()
          return { name: el.querySelector('h2')!.textContent, x: r.x + r.width/2, y: r.y + r.height/2, d: r.width }
        }))
        console.log({ index, run, total: tree.cards.length, ...timing, imageBytes: bytes(), coords })
        if (run === 1 || desktop) await page.screenshot({ path: info.outputPath('family-' + index + '-' + run + '.png') })
        const pos = (i: number) => coords.find(c => c.name === names[i])!
        expect(coords.map(c => c.name)).toEqual(expect.arrayContaining(names))
        expect(timing.visible).toBe(names.length)
        expect(timing.selectable).toBe(true)
        expect(pos(4).y).toBeLessThan(pos(0).y)
        expect(pos(0).y).toBeLessThan(pos(5).y)
        expect(pos(0).y).toBeLessThan(pos(6).y)
        expect(pos(5).y).toBeLessThan(pos(7).y)
        const mid = page.viewportSize()!.width / 2
        if (index === 1 || index === 3) {
          expect(pos(1).d).toEqual(pos(0).d)
          expect(pos(1).y).toEqual(pos(0).y)
          expect((pos(0).x + pos(1).x)/2).toBeCloseTo(mid, 0)
          expect(Math.abs(pos(1).x - pos(0).x)).toBeCloseTo(.62 * pos(0).d, 1)
          if (desktop) expect(pos(0).d).toEqual(100)
          for (const name of names.slice(0, 2)) {
            const button = page.getByRole('button', { name, exact: true })
            if (desktop) await button.press('Enter')
            else {
              // Проверяем в том числе раздел общей области, в 4 px от шва.
              const left = pos(names.indexOf(name)).x < mid
              await page.touchscreen.tap(mid + (left ? -4 : 4), pos(0).y)
            }
            await expect(button).toHaveAttribute('aria-pressed', 'true')
            await expect(page.locator('article button[aria-pressed=true]')).toHaveCount(1)
          }
        } else expect(pos(0).x).toBeCloseTo(mid, 0)
      } finally {
        await context.close()
      }
    }
  }
})

async function serveTree(context: BrowserContext, tree: ReturnType<typeof snapshot>) {
  let imageBytes = 0
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== 'https://family.test') return route.abort()
    if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
    if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
    const path = 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname)
    if (route.request().resourceType() === 'image') imageBytes += statSync(path).size
    return route.fulfill({ path })
  })
  return () => imageBytes
}

for (const device of [devices['Pixel 5'], { viewport: { width: 1440, height: 900 }, hasTouch: false }]) {
  test('FT-001-AC-008 · читаются имена пары и соседей на ' + device.viewport.width, async ({ browser }, info) => {
    const tree = snapshot(1)
    const labels = ['Александр Миронов', 'Александра Миронова', 'Елизавета Николаева',
      'Виктория Кузнецова', 'Ҷамшед', 'Елена', 'Умар', '']
    tree.cards.forEach((card, i) => { card.name = labels[i] })
    tree.cards.reverse()
    const context = await browser.newContext(device)
    try {
      await serveTree(context, tree)
      const page = await context.newPage()
      await page.goto('https://family.test')
      const spouse = page.getByRole('button', { name: labels[1] })
      if (device.hasTouch) await spouse.tap()
      else await spouse.click()
      await expect(spouse).toHaveAttribute('aria-pressed', 'true')
      await page.evaluate(() => document.fonts.ready)
      const collisions = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('article h2, article button')]
        return boxes.flatMap(label => {
          if (!label.matches('h2')) return []
          const range = document.createRange()
          range.selectNodeContents(label)
          return boxes.filter(other => {
            const b = other.getBoundingClientRect()
            return other !== label && [...range.getClientRects()].some(a =>
              a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
          }).map(other => [label.textContent, other.textContent])
        })
      })
      await page.screenshot({ path: info.outputPath('long-names.png'), scale: 'css' })
      expect(collisions).toEqual([])
      for (const name of labels.filter(Boolean)) {
        await expect(page.getByRole('heading', { name, exact: true })).toBeInViewport({ ratio: 1 })
      }
    } finally {
      await context.close()
    }
  })
}
