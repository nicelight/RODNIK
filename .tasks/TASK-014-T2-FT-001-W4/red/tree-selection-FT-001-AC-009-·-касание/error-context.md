# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tree-selection.spec.ts >> FT-001-AC-009 · касание
- Location: tree-selection.spec.ts:4:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: 'Выбрать' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByRole('button', { name: 'Выбрать' })

```

```yaml
- main:
  - heading "RODNIK" [level=1]
  - region "Семейное дерево":
    - article "Ваша карточка":
      - button "Али"
      - heading "Али" [level=2]
    - article "Супруг или супруга":
      - button "Лола"
      - heading "Лола" [level=2]
    - article "Ребёнок":
      - button "И8"
      - heading "И8" [level=2]
    - article "Ребёнок":
      - button "И9"
      - heading "И9" [level=2]
    - article "Ребёнок":
      - button "И10"
      - heading "И10" [level=2]
    - article "Ребёнок":
      - button "И11"
      - heading "И11" [level=2]
    - article "Ребёнок":
      - button "И12"
      - heading "И12" [level=2]
    - article "Ребёнок":
      - button "И13"
      - heading "И13" [level=2]
    - article "Ребёнок":
      - button "И14"
      - heading "И14" [level=2]
    - article "Ребёнок":
      - button "И15"
      - heading "И15" [level=2]
  - navigation "Ближайшие родные":
    - button "Отдалить": −
    - button "Приблизить": +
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
  3  | for (const variant of ['рамка', 'два брака', 'касание']) {
  4  |   test('FT-001-AC-009 · ' + variant, async ({ browser }, info) => {
  5  |     const mobile = variant === 'касание'
  6  |     const context = await browser.newContext(mobile ? devices['Pixel 5'] : { viewport: { width: 1280, height: 860 } })
  7  |     try {
  8  |       const spouses = variant === 'два брака' ? ['Лола', 'Вера'] : ['Лола']
  9  |       const children = mobile ? Array.from({ length: 24 }, (_, i) => 'И' + i) : ['Аня', 'Борис', 'Яна', 'Олег']
  10 |       const tree = {
  11 |         treeId: 'family', personId: 'Али',
  12 |         cards: ['Али', ...spouses, ...children].map(name => ({ name, personId: name, id: 'c' + name, revision: 1, variants: [] })),
  13 |         marriages: spouses.map(secondId => ({ id: 'm' + secondId, firstId: 'Али', secondId, active: true })),
  14 |         links: children.map(childId => ({ childId, parentId: 'Али' })),
  15 |       }
  16 |       await context.route('**/*', route => {
  17 |         const url = new URL(route.request().url())
  18 |         if (url.origin !== 'https://family.test') return route.abort()
  19 |         if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
  20 |         if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
  21 |         return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
  22 |       })
  23 |       const page = await context.newPage()
  24 |       await page.goto('https://family.test')
  25 |       const portrait = (id: string) => page.locator('button[data-person="' + id + '"]')
  26 |       await portrait('Али').waitFor()
  27 |       await page.evaluate(() => document.fonts.ready)
  28 |       const check = async (name: string, expected: string[]) => {
  29 |         const ids = await page.locator('button.in-group').evaluateAll(nodes => nodes.map(el => {
  30 |           const style = getComputedStyle(el)
  31 |           return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0 ? el.getAttribute('data-person') : null
  32 |         }).sort())
  33 |         console.log(name, ids)
  34 |         await page.screenshot({ path: info.outputPath(name + '.png') })
  35 |         expect(ids).toEqual(expected.sort())
  36 |         await expect(page.locator('article [aria-pressed=true], form strong, dialog[open]')).toHaveCount(0)
  37 |       }
  38 |       if (mobile) {
  39 |         const select = page.getByRole('button', { name: 'Выбрать' })
> 40 |         await expect(select).toBeVisible()
     |                              ^ Error: expect(locator).toBeVisible() failed
  41 |         await select.tap()
  42 |         for (const id of ['И11', 'И12', 'Лола', 'Али']) await portrait(id).tap()
  43 |         await check('touch', ['И11', 'И12'])
  44 |         const viewport = page.locator('.family-tree')
  45 |         const left = await viewport.evaluate(el => el.scrollLeft)
  46 |         await viewport.evaluate(el => el.scrollLeft = 0)
  47 |         await expect(portrait('И11')).toHaveCount(0)
  48 |         await viewport.evaluate((el, x) => el.scrollLeft = x, left)
  49 |         await portrait('И11').waitFor()
  50 |         await check('back', ['И11', 'И12'])
  51 |         await portrait('И11').tap()
  52 |         await check('toggle', ['И12'])
  53 |         await page.getByRole('button', { name: 'Готово' }).tap()
  54 |         await check('done', [])
  55 |         return
  56 |       }
  57 |       const center = (id: string) => portrait(id).evaluate(el => {
  58 |         const r = el.getBoundingClientRect()
  59 |         return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  60 |       })
  61 |       const owner = await center('Али')
  62 |       const first = await center('Аня')
  63 |       const last = await center('Олег')
  64 |       const startY = spouses.length === 2 ? owner.y - 55 : first.y - 50
  65 |       await page.mouse.move(first.x - 55, startY)
  66 |       await page.mouse.down()
  67 |       await page.mouse.move(last.x - 15, owner.y + 35, { steps: 4 })
  68 |       await page.mouse.up()
  69 |       if (spouses.length === 2) return await check('spouses', spouses)
  70 |       await check('three', children.slice(0, 3))
  71 |       const ctrl = (id: string) => portrait(id).click({ modifiers: ['Control'] })
  72 |       for (const id of ['Али', 'Лола', 'Борис']) await ctrl(id)
  73 |       await check('two', ['Аня', 'Яна'])
  74 |       await page.mouse.click(first.x - 55, startY)
  75 |       await check('clear', [])
  76 |       await ctrl('Борис')
  77 |       await check('one', ['Борис'])
  78 |       await page.keyboard.press('Escape')
  79 |       await check('escape', [])
  80 |     } finally {
  81 |       await context.close()
  82 |     }
  83 |   })
  84 | }
  85 | 
```