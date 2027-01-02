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
      .map(([parentId, childId]) => ({ parentId, childId, certainty: 'confirmed' as const, role: 'primary' as const })),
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
    if (url.pathname === '/api/tree/relatives') return route.fulfill({ json: [] })
    if (url.pathname === '/api/tree/kinship') {
      expect(url.searchParams.get('treeId')).toBe(tree.treeId)
      expect(url.searchParams.get('firstId')).toBe(tree.personId)
      expect(tree.cards.some(card => card.personId === url.searchParams.get('secondId'))).toBe(true)
      return route.fulfill({ json: { kind: 'unknown', nodes: [], steps: [] } })
    }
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

for (const device of [devices['Pixel 5'], { viewport: { width: 1440, height: 900 }, hasTouch: false }]) {
  test('FT-003-AC-002 · свернуть ветвь, развод и новый союз · ' + device.viewport.width, async ({ browser }) => {
    const tree = snapshot(0)
    const cards = [['a', 'Али'], ['b', 'Лола'], ['c', 'Зухро'], ['d', 'Саид'], ['e', 'Надира'],
      ['f', 'Умар'], ['g', 'Вера']]
    tree.personId = 'a'
    tree.cards = cards.map(([personId, name]) => ({ id: 'c-' + personId, personId, name, revision: 1, variants: [] }))
    tree.links = ['da', 'db', 'ea', 'ec', 'af', 'cg'].map(([childId, parentId]) =>
      ({ childId, parentId, role: 'primary', certainty: 'confirmed' }))
    tree.marriages = [
      { id: 'first', firstId: 'a', secondId: 'b', active: true },
      { id: 'second', firstId: 'a', secondId: 'c', active: true },
    ]
    const context = await browser.newContext(device)
    try {
      await serveTree(context, tree)
      await context.route(/\/api\/tree\/marriages(?:\/[^?]+)?$/, async route => {
        const request = route.request()
        if (request.method() === 'PATCH') {
          const marriage = tree.marriages.find(m => request.url().endsWith('/' + m.id))!
          expect(request.postDataJSON()).toEqual({ treeId: tree.treeId, active: false })
          marriage.active = false
          return route.fulfill({ json: marriage })
        }
        const input = request.postDataJSON()
        expect(input).toEqual({ treeId: tree.treeId, firstId: 'a', secondId: 'b' })
        const marriage = { id: 'repeat', firstId: 'a', secondId: 'b', active: true }
        tree.marriages.push(marriage)
        return route.fulfill({ json: marriage })
      })
      const page = await context.newPage()
      await page.goto('https://family.test')
      const portrait = (id: string) => page.locator('article button[data-person="' + id + '"]')
      const nav = page.getByRole('navigation', { name: 'Ближайшие родные' })
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      const center = () => page.locator('article.central button').evaluateAll(nodes => nodes.map(el => (el as HTMLElement).dataset.person))
      const edge = page.locator('path[data-parent="f"][data-child="a"]')
      const manualEnd = async () => (await edge.getAttribute('d'))!.split(' ').slice(-2).map(Number)
      // Все координаты сравниваем в системе дерева (конец линии), независимо от скролла и zoom.
      await expect.poll(center).toEqual(['a'])
      await portrait('a').click()
      await nav.getByRole('button', { name: 'Перейти — Умар', exact: true }).click()
      await expect(portrait('f')).toBeInViewport()
      const before = await manualEnd()
      const box = (await portrait('f').boundingBox())!
      const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      const viewport = page.viewportSize()!
      const dy = device.hasTouch ? 62 : 100
      const end = { x: start.x, y: start.y + (start.y + dy < viewport.height - 10 ? dy : -dy) }
      if (device.hasTouch) {
        const session = await context.newCDPSession(page)
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
        await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] })
        await page.evaluate(() => new Promise(requestAnimationFrame))
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else {
        await page.mouse.move(start.x, start.y)
        await page.mouse.down()
        await page.mouse.move(end.x, end.y)
        await page.evaluate(() => new Promise(requestAnimationFrame))
        await page.mouse.up()
      }
      // Проверяем именно сохранённое смещение, а не кадр анимации возврата при наложении.
      const expected = [before[0], before[1] + end.y - start.y]
      await expect.poll(async () => {
        const point = await manualEnd()
        return Math.max(Math.abs(point[0] - expected[0]), Math.abs(point[1] - expected[1]))
      }).toBeLessThan(1)
      const saved = await manualEnd()

      async function hideSecond() {
        await nav.getByRole('button', { name: 'К центру', exact: true }).click()
        await nav.getByRole('button', { name: 'Перейти — Зухро', exact: true }).click()
        await nav.getByRole('button', { name: 'Свернуть ветвь', exact: true }).click()
        await expect(portrait('c')).toHaveCount(0)
        await expect(portrait('g')).toHaveCount(0)
        await expect(nav.getByRole('button', { name: 'Перейти — Надира', exact: true })).toBeVisible()
        await expect.poll(center).toEqual(['a'])
        await expect.poll(manualEnd).toEqual(saved)
      }
      await hideSecond()
      await nav.getByRole('button', { name: 'Показать ветвь — Зухро', exact: true }).click()
      await expect(portrait('c')).toBeVisible()
      await expect(portrait('c')).toHaveAttribute('aria-pressed', 'true')
      await expect(nav.getByRole('button', { name: 'Перейти — Вера', exact: true })).toBeVisible()
      await hideSecond()

      const history = page.getByRole('complementary', { name: 'История браков' })
      const row = (id: string) => history.locator('li[data-marriage-id="' + id + '"]')
      await history.locator('summary').click()
      await row('first').getByRole('button', { name: 'Расторгнуть этот брак', exact: true }).click()
      await row('first').getByRole('button', { name: 'Подтвердить развод', exact: true }).click()
      await expect.poll(center).toEqual(['a', 'c'])
      await expect(nav.getByRole('button', { name: 'Показать ветвь — Зухро', exact: true })).toHaveCount(0)
      await expect.poll(manualEnd).toEqual(saved)
      await expect(row('first')).toContainText('Расторгнутый брак')
      // Явный выбор записи показывает маркер на её портрете, но не на текущей паре.
      const marker = page.locator('article [data-divorce-marriage-id="first"]')
      await expect(page.locator('article.central [data-divorce-marriage-id]')).toHaveCount(0)
      await nav.getByRole('button', { name: 'Перейти — Лола', exact: true }).click()
      await expect(marker).toContainText('в разводе')
      await expect(portrait('b').locator('..').locator('[data-divorce-marriage-id="first"]')).toBeVisible()

      await nav.getByRole('button', { name: 'К центру', exact: true }).click()
      await page.getByRole('combobox', { name: 'Кого добавить?' }).selectOption('spouse')
      await button('Выбрать из дерева').click()
      await nav.getByRole('button', { name: 'Перейти — Лола', exact: true }).click()
      await button('Сохранить брак').click()
      await expect.poll(center).toEqual(['a'])
      await expect(marker).toHaveCount(0)
      await expect.poll(manualEnd).toEqual(saved)
      await history.locator('summary').click()
      await row('first').getByRole('button', { name: 'Показать этот союз', exact: true }).click()
      await expect(row('first').locator('.historical-avatar [data-divorce-marriage-id="first"]')).toContainText('в разводе')
      await expect(row('repeat')).toContainText('Действующий брак')
      await expect(page.locator('article [data-divorce-marriage-id]')).toHaveCount(0)
      await nav.getByRole('button', { name: 'Приблизить', exact: true }).click()
      await expect(page.locator('.portraits')).not.toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 0)')
      await expect.poll(manualEnd).toEqual(saved)
    } finally {
      await context.close()
    }
  })
}
