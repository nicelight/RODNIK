import { devices, expect, test } from '@playwright/test'

const names = ['Али', 'Лола', 'Умар', 'Вера']
const tree = {
  treeId: 'family', personId: 'Али',
  cards: names.map((name, i) => ({ name, personId: name, id: 'c' + i, revision: 1, variants: [] })),
  marriages: [{ id: 'm', firstId: 'Али', secondId: 'Лола', active: true }],
  links: ['Умар', 'Вера'].map(parentId => ({ parentId, childId: 'Али', certainty: 'confirmed' as const, role: 'primary' as const })),
}

for (const mobile of [false, true]) {
  test('FT-001-AC-005 · ' + (mobile ? 'кнопки' : 'колесо и Ctrl'), async ({ browser }, info) => {
    const context = await browser.newContext(mobile ? devices['Pixel 5'] : { viewport: { width: 1440, height: 900 } })
    try {
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://family.test') return route.abort()
        if (url.pathname === '/api/tree/relatives') return route.fulfill({ json: [] })
        if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
        if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
        return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
      })
      const page = await context.newPage()
      await page.goto('https://family.test')
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      await expect(button('Вера')).toBeInViewport()
      const widths = async () => Promise.all(names.map(async name => (await button(name).boundingBox())!.width))
      const measure = async (label: string) => {
        const row = await widths()
        console.log(label, names, row)
        return row
      }
      const checkLinks = async () => {
        const errors = await page.locator('svg path').evaluateAll(paths => paths.map((node, i) => {
          const path = node as SVGPathElement
          const matrix = path.getScreenCTM()!
          const distance = (name: string, length: number) => {
            const { x, y } = path.getPointAtLength(length).matrixTransform(matrix)
            const r = document.querySelector('article button[aria-label="' + name + '"]')!.getBoundingClientRect()
            return Math.hypot(x - r.x - r.width/2, y - r.y - r.height/2)
          }
          return Math.max(distance('Али', 0), distance(['Умар', 'Вера'][i], path.getTotalLength()))
        }))
        expect(errors).toHaveLength(2)
        expect(Math.max(...errors)).toBeLessThan(.1)
      }
      const original = await measure('initial')
      if (!mobile) {
        const wheel = async (name: string, deltaY: number, ctrlKey = true) => {
          await button(name).evaluate(async (el, args) => {
            el.dispatchEvent(new WheelEvent('wheel', { ...args, bubbles: true, cancelable: true }))
            await new Promise(requestAnimationFrame)
          }, { deltaY, ctrlKey })
        }
        await wheel('Умар', 1500)
        expect((await measure('half'))[2]).toBeCloseTo(original[2]/2, 1)
        await wheel('Умар', -500)
        await page.locator('.family-tree').evaluate(el => {
          const portraits = el.querySelector<HTMLElement>('.portraits')!
          const reads: string[] = []
          for (const key of ['clientWidth', 'clientHeight', 'scrollWidth']) {
            const getter = Object.getOwnPropertyDescriptor(Element.prototype, key)!.get!
            Object.defineProperty(el, key, { configurable: true, get() {
              reads.push(portraits.style.transform)
              return getter.call(this)
            } })
          }
          Object.assign(el, { reads })
        })
        await wheel('Вера', -2000 * (80/original[3] - 1), false)
        const reads = await page.locator('.family-tree').evaluate(el => {
          for (const key of ['clientWidth', 'clientHeight', 'scrollWidth']) Reflect.deleteProperty(el, key)
          return Reflect.get(el, 'reads') as string[]
        })
        console.log('scale at geometry reads', reads)
        expect(reads.every(s => s === 'scale(1)')).toBe(true)
        expect((await measure('base')).slice(2).map(Math.round)).toEqual([80, 80])
        await wheel('Умар', 1500)
        const small = await measure('min')
        expect(small.slice(2).map(Math.round)).toEqual([40, 80])
        await wheel('Умар', -2500)
        const big = await measure('max')
        expect(big.slice(2).map(Math.round)).toEqual([160, 80])
        for (const name of names.slice(0, 2)) await wheel(name, -500)
        expect(await measure('fixed')).toEqual(big)
        await wheel('Вера', 400, false)
        const after = await measure('far')
        expect(after[2]).toBeCloseTo(2 * after[3], 1)
        expect(after[3]).toBeLessThan(big[3])
        expect(after[0]).toBeLessThan(big[0])
        expect(after[0]).toEqual(after[1])
        await checkLinks()
        await button('Вера').hover()
        await page.mouse.wheel(0, -100)
        await expect.poll(async () => (await widths())[3]).toBeGreaterThan(after[3])
      } else {
        const plus = button('Приблизить'), minus = button('Отдалить')
        for (const control of [plus, minus]) {
          await expect(control).toBeInViewport({ ratio: 1, timeout: 1500 })
          const box = (await control.boundingBox())!
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
        }
        console.log(browser.version(), 'Pixel 5', tree.cards.length, await page.locator('article').count())
        await browser.startTracing(page, { path: info.outputPath('zoom.json'), categories: ['devtools.timeline', 'blink.user_timing', 'cc'] })
        for (let run = 1; run <= 3; run++) {
          await plus.tap()
          await page.evaluate(() => new Promise(requestAnimationFrame))
          const near = await measure('near ' + run)
          expect(near.every((d,i) => d > original[i])).toBe(true)
          await checkLinks()
          await minus.tap()
          await page.evaluate(() => new Promise(requestAnimationFrame))
          expect(await measure('back ' + run)).toEqual(original)
        }
        await browser.stopTracing()
      }
    } finally {
      await context.close()
    }
  })
}
