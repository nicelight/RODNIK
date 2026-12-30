import { expect, test } from '@playwright/test'

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test('FT-001-AC-007 · ' + reducedMotion, async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion, viewport: { width: 1440, height: 900 } })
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
        if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
        if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
        return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
      })
      const page = await context.newPage()
      await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
      await page.goto('https://family.test')
      await page.waitForSelector('article')
      await page.evaluate(() => document.fonts.ready)
      await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
      const sample = () => page.evaluate(() => {
        const center = (name: string) => {
          const r = document.querySelector('button[data-person="' + name + '"]')!.getBoundingClientRect()
          return { x: r.left + r.width / 2, y: r.top + r.height / 2, diameter: r.width }
        }
        const path = document.querySelector<SVGPathElement>('svg path')!
        const end = path.getPointAtLength(path.getTotalLength()).matrixTransform(path.getScreenCTM()!)
        return { moving: center('Вера'), neighbor: center('Умар'), line: [end.x, end.y] }
      })
      const { moving: a, neighbor } = await sample()
      const b = { ...a, x: neighbor.x + 240 }
      await page.mouse.move(a.x, a.y)
      await page.mouse.down()
      await page.mouse.move(b.x, b.y)
      await page.mouse.up()
      await page.clock.runFor(32)
      expect((await sample()).moving).toEqual(b)
      await page.mouse.down()
      // Без последнего Ctrl + колесо зазор 18 px. После него круги пересекаются.
      await page.locator('button[data-person="Умар"]').dispatchEvent('wheel', { deltaY: -1000, ctrlKey: true })
      await page.mouse.move(neighbor.x + 90, neighbor.y)
      await page.mouse.up()
      const frames = [{ ms: 0, ...await sample() }]
      for (let ms = 16; ms <= 2032; ms += 16) {
        await page.clock.runFor(16)
        frames.push({ ms, ...await sample() })
      }
      console.log(JSON.stringify({ reducedMotion, a, b, frames: frames.map(({ ms, moving, neighbor, line }) =>
        [ms, moving.x, moving.y, neighbor.x, neighbor.y, ...line]) }))
      const reduced = reducedMotion === 'reduce'
      expect(frames[0].moving.x).toBe(reduced ? b.x : neighbor.x + 90)
      for (const { moving, neighbor: other, line, ms } of frames) {
        expect(other).toEqual({ ...neighbor, diameter: neighbor.diameter * 2 })
        expect(line[0]).toBeCloseTo(moving.x, 1)
        expect(line[1]).toBeCloseTo(moving.y, 1)
        if (reduced || ms >= 2000) expect(moving).toEqual(b)
      }
      if (!reduced) {
        const offsets = frames.map(f => f.moving.x - b.x)
        expect(offsets[1984 / 16]).not.toBe(0)
        const first = Math.max(...offsets)
        const second = Math.min(...offsets.slice(offsets.indexOf(first)))
        const third = Math.max(...offsets.slice(offsets.lastIndexOf(second)))
        expect(first).toBeGreaterThan(0)
        expect(first).toBeLessThan(45)
        expect(-second).toBeGreaterThan(0)
        expect(-second).toBeLessThan(first)
        expect(third).toBeGreaterThan(0)
        expect(third).toBeLessThan(-second)
      }
    } finally {
      await context.close()
    }
  })
}
