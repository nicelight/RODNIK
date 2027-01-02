import { devices, expect, test } from '@playwright/test'

const names = ['Али', 'Лола', 'Умар', 'Вера', 'Саида', 'Юсуф', 'Лейла', 'Иван']
const tree = {
  treeId: 'family', personId: 'Али',
  cards: names.map((name, i) => ({ name, personId: name, id: 'c' + i, revision: 1, variants: [] })),
  marriages: [],
  links: [[1,0],[2,0],[3,1],[4,2],[5,3],[6,4],[7,5]]
    .map(([p,c]) => ({ parentId: names[p], childId: names[c], certainty: 'confirmed' as const, role: 'primary' as const })),
}

for (const device of [devices['Pixel 5'], { viewport: { width: 1440, height: 900 }, hasTouch: false }]) {
  test('FT-001-AC-015 · переходы и раскрытие ' + device.viewport.width, async ({ browser }, info) => {
    const context = await browser.newContext(device)
    try {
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
      await page.goto('https://family.test')
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      const press = async (name: string) => {
        const control = button(name)
        await expect(control).toBeVisible({ timeout: 1500 })
        const box = await control.boundingBox()
        expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
        if (device.hasTouch) await control.tap()
        else await control.press('Enter')
      }
      const check = async (name: string) => {
        await expect(button(name)).toHaveAttribute('aria-pressed', 'true')
        await expect(button(name)).toBeFocused()
        await expect(page.getByRole('heading', { name, exact: true })).toBeInViewport({ ratio: 1 })
        await expect(button(name)).toBeInViewport({ ratio: 1 })
        console.log(name, await button(name).boundingBox())
      }
      await expect(button('Лола')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      const neighbor = () => button('Саида').evaluate(el => (el.closest('article') as HTMLElement).style.cssText)
      const before = await neighbor()
      await press('Лола')
      await check('Лола')
      await press('Перейти — Али')
      await check('Али')
      await press('Перейти — Лола')
      await check('Лола')
      await press('Перейти — Вера')
      await check('Вера')
      await expect(button('Юсуф')).toHaveCount(0)
      await press('Раскрыть ветвь')
      await check('Вера')
      await expect(button('Юсуф')).toBeVisible()
      await expect(button('Иван')).toHaveCount(0)
      await expect(button('Лейла')).toHaveCount(0)
      await page.screenshot({ path: info.outputPath('opened.png'), scale: 'css' })
      await press('Перейти — Юсуф')
      await check('Юсуф')
      await press('К центру')
      await check('Али')
      console.log('Саида', before, await neighbor())
      expect(await neighbor()).toBe(before)
    } finally {
      await context.close()
    }
  })
}
