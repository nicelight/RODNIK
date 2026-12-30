import { devices, expect, test } from '@playwright/test'

const names = ['Аня', 'Борис', 'Яна', 'Али', 'Лола']
const tree = {
  treeId: 'family', personId: 'Али',
  cards: names.map(name => ({ name, personId: name, id: 'c' + name, revision: 1, variants: [] })),
  marriages: [{ id: 'm', firstId: 'Али', secondId: 'Лола', active: true }],
  links: names.slice(0, 3).map(childId => ({ childId, parentId: 'Али', certainty: 'confirmed' as const, role: 'primary' as const })),
}

for (const mobile of [false, true]) {
  test('FT-001-AC-010 · ' + (mobile ? 'касание' : 'колесо'), async ({ browser }) => {
    const context = await browser.newContext(mobile ? devices['Pixel 5'] : { viewport: { width: 1280, height: 860 } })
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
      await button('Аня').waitFor()
      await page.evaluate(() => document.fonts.ready)
      const measure = () => page.evaluate(async names => {
        await new Promise(requestAnimationFrame)
        const boxes = names.map(name => document.querySelector('button[data-person="' + name + '"]')!.getBoundingClientRect())
        return {
          scale: document.querySelector('.portraits')!.getAttribute('style'),
          centers: boxes.map(b => [b.x + b.width/2, b.y + b.height/2]),
          widths: boxes.map(b => b.width),
        }
      }, names)
      const base = await measure()
      const check = async (first: number, second: number, neighbor = 1) => {
        const actual = await measure()
        console.log(names, actual)
        expect(actual.scale).toBe(base.scale)
        expect(actual.centers).toEqual(base.centers)
        const ratios = [first, second, neighbor, 1, 1]
        actual.widths.forEach((w, i) => expect(w).toBeCloseTo(base.widths[i] * ratios[i], 1))
      }
      const wheel = (name: string, deltaY: number, ctrlKey = false) =>
        button(name).dispatchEvent('wheel', { deltaY, ctrlKey })
      const plus = () => mobile ? button('Приблизить').tap() : wheel('Яна', -200)
      const minus = () => mobile ? button('Отдалить').tap() : wheel('Яна', 200)
      if (mobile) {
        await button('Выбрать').tap()
        await button('Борис').tap()
        for (let i = 0; i < 5; i++) await plus()
        await button('Аня').tap()
      } else {
        await wheel('Борис', -1000, true)
        for (const name of names.slice(0, 2)) await button(name).click({ modifiers: ['Control'] })
      }
      await check(1, 2)
      await plus()
      await check(1.2, 2)
      for (let i = 0; i < 4; i++) await minus()
      await check(.5, 1.2)
      for (let i = 0; i < 4; i++) await minus()
      await check(.5, .5)
      if (mobile) await button('Готово').tap()
      else {
        await wheel('Лола', -200, true)
        await check(.5, .5)
        await wheel('Яна', -200, true)
        await check(.5, .5, 1.2)
        await page.keyboard.press('Escape')
      }
      const before = await measure()
      await plus()
      const after = await measure()
      expect(after.scale).not.toBe(before.scale)
      after.widths.forEach((w, i) => expect(w).toBeCloseTo(before.widths[i] * 1.1, 1))
    } finally {
      await context.close()
    }
  })
}
