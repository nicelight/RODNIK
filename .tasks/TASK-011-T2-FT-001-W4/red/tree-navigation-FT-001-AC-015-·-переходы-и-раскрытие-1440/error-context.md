# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tree-navigation.spec.ts >> FT-001-AC-015 · переходы и раскрытие 1440
- Location: tree-navigation.spec.ts:13:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: 'Перейти — Али', exact: true })
Expected: visible
Timeout: 1500ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 1500ms
  - waiting for getByRole('button', { name: 'Перейти — Али', exact: true })

```

```yaml
- main:
  - heading "RODNIK" [level=1]
  - region "Семейное дерево":
    - article "Ваша карточка":
      - button "Али"
      - heading "Али" [level=2]
    - article "Родитель":
      - button "Лола" [pressed]
      - heading "Лола" [level=2]
    - article "Родитель":
      - button "Умар"
      - heading "Умар" [level=2]
    - article "Родитель":
      - button "Вера"
      - heading "Вера" [level=2]
    - article "Родитель":
      - button "Саида"
      - heading "Саида" [level=2]
    - article "Родитель":
      - button "Юсуф"
      - heading "Юсуф" [level=2]
    - article "Родитель":
      - button "Лейла"
      - heading "Лейла" [level=2]
    - article "Родитель":
      - button "Иван"
      - heading "Иван" [level=2]
  - strong: Лола
  - combobox "Кого добавить?":
    - option "Родитель" [selected]
    - option "Ребёнок"
    - option "Без связи"
  - text: Имя мамы или папы
  - textbox "Имя мамы или папы":
    - /placeholder: Можно оставить пустым
  - group: Варианты имени
  - button "Добавить родителя"
  - button "Выйти"
  - text: Stage dev
```

# Test source

```ts
  1  | import { devices, expect, test } from '@playwright/test'
  2  | 
  3  | const names = ['Али', 'Лола', 'Умар', 'Вера', 'Саида', 'Юсуф', 'Лейла', 'Иван']
  4  | const tree = {
  5  |   treeId: 'family', personId: 'Али',
  6  |   cards: names.map((name, i) => ({ name, personId: name, id: 'c' + i, revision: 1, variants: [] })),
  7  |   marriages: [],
  8  |   links: [[1,0],[2,0],[3,1],[4,2],[5,3],[6,4],[7,5]]
  9  |     .map(([p,c]) => ({ parentId: names[p], childId: names[c] })),
  10 | }
  11 | 
  12 | for (const device of [devices['Pixel 5'], { viewport: { width: 1440, height: 900 }, hasTouch: false }]) {
  13 |   test('FT-001-AC-015 · переходы и раскрытие ' + device.viewport.width, async ({ browser }, info) => {
  14 |     const context = await browser.newContext(device)
  15 |     try {
  16 |       await context.route('**/*', route => {
  17 |         const url = new URL(route.request().url())
  18 |         if (url.origin !== 'https://family.test') return route.abort()
  19 |         if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
  20 |         if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
  21 |         return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
  22 |       })
  23 |       const page = await context.newPage()
  24 |       await page.goto('https://family.test')
  25 |       const button = (name: string) => page.getByRole('button', { name, exact: true })
  26 |       const press = async (name: string) => {
  27 |         const control = button(name)
> 28 |         await expect(control).toBeVisible({ timeout: 1500 })
     |                               ^ Error: expect(locator).toBeVisible() failed
  29 |         const box = await control.boundingBox()
  30 |         expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44)
  31 |         if (device.hasTouch) await control.tap()
  32 |         else await control.press('Enter')
  33 |       }
  34 |       const check = async (name: string) => {
  35 |         await expect(button(name)).toHaveAttribute('aria-pressed', 'true')
  36 |         await expect(button(name)).toBeFocused()
  37 |         await expect(page.getByRole('heading', { name, exact: true })).toBeInViewport({ ratio: 1 })
  38 |         await expect(button(name)).toBeInViewport({ ratio: 1 })
  39 |         console.log(name, await button(name).boundingBox())
  40 |       }
  41 |       await expect(button('Лола')).toBeVisible()
  42 |       await page.evaluate(() => document.fonts.ready)
  43 |       const neighbor = () => button('Саида').evaluate(el => (el.closest('article') as HTMLElement).style.cssText)
  44 |       const before = await neighbor()
  45 |       await press('Лола')
  46 |       await check('Лола')
  47 |       await press('Перейти — Али')
  48 |       await check('Али')
  49 |       await press('Перейти — Лола')
  50 |       await check('Лола')
  51 |       await press('Перейти — Вера')
  52 |       await check('Вера')
  53 |       await expect(button('Юсуф')).toHaveCount(0)
  54 |       await press('Раскрыть ветвь')
  55 |       await check('Вера')
  56 |       await expect(button('Юсуф')).toBeVisible()
  57 |       await expect(button('Иван')).toHaveCount(0)
  58 |       await expect(button('Лейла')).toHaveCount(0)
  59 |       await page.screenshot({ path: info.outputPath('opened.png'), scale: 'css' })
  60 |       await press('Перейти — Юсуф')
  61 |       await check('Юсуф')
  62 |       await press('К центру')
  63 |       await check('Али')
  64 |       console.log('Саида', before, await neighbor())
  65 |       expect(await neighbor()).toBe(before)
  66 |     } finally {
  67 |       await context.close()
  68 |     }
  69 |   })
  70 | }
  71 | 
```