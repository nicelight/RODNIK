import { devices, expect, test } from '@playwright/test'

type Point = { x: number, y: number }
for (const touch of [false, true]) {
  test('FT-001-AC-006 · ' + (touch ? 'касание' : 'мышь'), async ({ browser }) => {
    const context = await browser.newContext(touch ? devices['Pixel 5'] : { viewport: { width: 1440, height: 900 } })
    try {
      const tree = {
        treeId: 'family', personId: 'Али',
        cards: ['Али', 'Лола', 'Вера', 'Умар'].map(name => ({ name, personId: name, id: 'c' + name, revision: 1, variants: [] })),
        marriages: [{ id: 'm', firstId: 'Али', secondId: 'Лола', active: true }],
        links: ['Вера', 'Умар'].map(parentId => ({ parentId, childId: 'Али', certainty: 'confirmed' as const, role: 'primary' as const })),
      }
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
        return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
      })
      const page = await context.newPage()
      const session = await context.newCDPSession(page)
      const point = async (id: string) => page.locator('button[data-person="' + id + '"]').evaluate(el => {
        const rect = el.getBoundingClientRect()
        return { x: rect.x + rect.width/2, y: rect.y + rect.height/2 }
      })
      const frame = () => page.evaluate(() => new Promise(requestAnimationFrame))
      const close = (actual: Point, expected: Point) => {
        expect(Math.abs(actual.x - expected.x)).toBeLessThan(1)
        expect(Math.abs(actual.y - expected.y)).toBeLessThan(1)
      }
      const lines = async () => {
        const ends = await page.locator('svg path').evaluateAll(paths => paths.map(node => {
          const path = node as SVGPathElement
          return [0, path.getTotalLength()].map(length => {
            const { x, y } = path.getPointAtLength(length).matrixTransform(path.getScreenCTM()!)
            return { x, y }
          })
        }))
        expect(ends).toHaveLength(tree.links.length)
        for (const [i, { parentId, childId }] of tree.links.entries()) {
          close(ends[i][0], await point(childId))
          close(ends[i][1], await point(parentId))
        }
      }
      const drag = async (id: string, end: Point, fixed = false, via?: Point) => {
        const start = await point(id)
        if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
        else {
          await page.mouse.move(start.x, start.y)
          await page.mouse.down()
        }
        for (const pos of via ? [via, end] : [end]) {
          if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pos] })
          else await page.mouse.move(pos.x, pos.y)
          await frame()
          console.log(id, 'move', pos, await point(id))
          close(await point(id), fixed ? start : pos)
          await lines()
        }
        if (touch) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        else await page.mouse.up()
        await frame()
        console.log(id, 'up', start, end, await point(id), tree.links)
        close(await point(id), fixed ? start : end)
        await lines()
        await expect(page.locator('article [aria-pressed=true]')).toHaveCount(0)
      }
      await page.goto('https://family.test')
      await page.waitForSelector('article')
      await page.evaluate(() => document.fonts.ready)
      const neighbor = await point('Умар')
      await drag('Вера', { x: neighbor.x + (touch ? 80 : 130), y: neighbor.y - 10 }, false, neighbor)
      for (const name of ['Али', 'Лола']) await drag(name, neighbor, true)

      if (!touch) {
        // Несколько событий за один кадр, pointerup отличается от последнего pointermove.
        const start = await point('Вера')
        await page.mouse.move(start.x, start.y)
        await page.mouse.down()
        const changed = await page.locator('button[data-person="Вера"]').evaluate(async (button, start) => {
          const roots = [...document.querySelectorAll('article, svg path')]
          const touched = new Set<number>()
          const observer = new MutationObserver(records => {
            for (const { target } of records) touched.add(roots.indexOf(target as Element))
          })
          roots.forEach(el => observer.observe(el, { attributes: true, attributeFilter: ['d', 'style'] }))
          for (const dx of [10, 25, 50]) {
            button.dispatchEvent(new PointerEvent(dx === 50 ? 'pointerup' : 'pointermove', {
              pointerId: 1, bubbles: true, clientX: start.x + dx, clientY: start.y,
            }))
          }
          await new Promise(requestAnimationFrame)
          observer.disconnect()
          return [...touched].map(i => roots[i].querySelector('button')?.dataset.person ?? 'path ' + i).sort()
        }, start)
        await page.mouse.up()
        await frame()
        console.log('burst', changed, await point('Вера'))
        expect(changed).toEqual(['path 0', 'Вера'])
        close(await point('Вера'), { x: start.x + 50, y: start.y })
        await lines()

        await drag('Вера', { x: 1290, y: start.y })
        await page.locator('button[data-person="Али"]').hover()
        await page.mouse.wheel(0, -1200)
        await expect(page.locator('.portraits')).toHaveCSS('transform', 'matrix(1.6, 0, 0, 1.6, 0, 0)')
        await page.locator('button[data-person="Али"]').click()
        await page.getByRole('button', { name: 'Перейти — Вера' }).click()
        await expect(page.locator('button[data-person="Вера"]')).toBeInViewport({ ratio: .99 })
        await lines()
      }

      tree.cards.push({ ...tree.cards[0], name: 'Зоя', personId: 'Зоя', id: 'cЗоя' })
      tree.marriages.push({ id: 'm2', firstId: 'Али', secondId: 'Зоя', active: true })
      await page.reload()
      await point('Зоя')
      await drag('Али', await point('Умар'), true)
      for (const name of ['Лола', 'Зоя']) {
        const { x, y } = await point(name)
        await drag(name, { x, y: y + (touch ? 54 : 75) })
      }
    } finally {
      await context.close()
    }
  })
}
