import { devices, expect, test } from '@playwright/test'

for (const variant of ['рамка', 'два брака', 'касание']) {
  test('FT-001-AC-009 · ' + variant, async ({ browser }, info) => {
    const mobile = variant === 'касание'
    const context = await browser.newContext(mobile ? devices['Pixel 5'] : { viewport: { width: 1280, height: 860 } })
    try {
      const spouses = variant === 'два брака' ? ['Лола', 'Вера'] : ['Лола']
      const children = mobile ? Array.from({ length: 24 }, (_, i) => 'И' + i) : ['Аня', 'Борис', 'Яна', 'Олег']
      const tree = {
        treeId: 'family', personId: 'Али',
        cards: ['Али', ...spouses, ...children].map(name => ({ name, personId: name, id: 'c' + name, revision: 1, variants: [] })),
        marriages: spouses.map(secondId => ({ id: 'm' + secondId, firstId: 'Али', secondId, active: true })),
        links: children.map(childId => ({ childId, parentId: 'Али' })),
      }
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://family.test') return route.abort()
        if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
        if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
        return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
      })
      const page = await context.newPage()
      await page.goto('https://family.test')
      const portrait = (id: string) => page.locator('button[data-person="' + id + '"]')
      await portrait('Али').waitFor()
      await page.evaluate(() => document.fonts.ready)
      const check = async (name: string, expected: string[]) => {
        const ids = await page.locator('button.in-group').evaluateAll(nodes => nodes.map(el => {
          const style = getComputedStyle(el)
          return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 ? el.getAttribute('data-person') : null
        }).sort())
        console.log(name, ids)
        await page.screenshot({ path: info.outputPath(name + '.png') })
        expect(ids).toEqual(expected.sort())
        await expect(page.locator('article [aria-pressed=true], form strong, dialog[open]')).toHaveCount(0)
      }
      if (mobile) {
        const select = page.getByRole('button', { name: 'Выбрать', exact: true })
        await expect(select).toBeVisible()
        await select.tap()
        for (const id of ['И11', 'И12', 'Лола', 'Али']) await portrait(id).tap()
        await check('touch', ['И11', 'И12'])
        const viewport = page.locator('.family-tree')
        const left = await viewport.evaluate(el => el.scrollLeft)
        await viewport.evaluate(el => el.scrollLeft = 0)
        await expect(portrait('И11')).toHaveCount(0)
        await viewport.evaluate((el, x) => el.scrollLeft = x, left)
        await portrait('И11').waitFor()
        await check('back', ['И11', 'И12'])
        await portrait('И11').tap()
        await check('toggle', ['И12'])
        await page.getByRole('button', { name: 'Готово' }).tap()
        await check('done', [])
        return
      }
      const center = (id: string) => portrait(id).evaluate(el => {
        const r = el.getBoundingClientRect()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
      })
      const owner = await center('Али')
      const first = await center('Аня')
      const last = await center('Олег')
      const startY = spouses.length === 2 ? owner.y - 55 : first.y - 50
      await page.mouse.move(first.x - 55, startY)
      await page.mouse.down()
      await page.mouse.move(last.x - 15, owner.y + 35, { steps: 4 })
      await page.mouse.up()
      if (spouses.length === 2) return await check('spouses', spouses)
      await check('three', children.slice(0, 3))
      const ctrl = (id: string) => portrait(id).click({ modifiers: ['Control'] })
      for (const id of ['Али', 'Лола', 'Борис']) await ctrl(id)
      await check('two', ['Аня', 'Яна'])
      await page.mouse.click(first.x - 55, startY)
      await check('clear', [])
      await ctrl('Борис')
      await check('one', ['Борис'])
      await page.keyboard.press('Escape')
      await check('escape', [])
    } finally {
      await context.close()
    }
  })
}
