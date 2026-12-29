# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tree-layout.spec.ts >> FT-001-AC-008 · поколения и центр дерева
- Location: tree-layout.spec.ts:16:1

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

Expected: ArrayContaining ["Али", "Зуҳро", "Лола", "Вера", "Ҷамшед", "Елена", "Умар", "Саида"]
Received: ["Али", "Елена", "Умар"]
```

```
Error: expect(received).toEqual(expected) // deep equality

Expected: ArrayContaining ["Али", "Зуҳро", "Лола", "Вера", "Ҷамшед", "Елена", "Умар", "Саида"]
Received: ["Али", "Елена", "Умар"]
```

```
Error: expect(received).toEqual(expected) // deep equality

Expected: ArrayContaining ["Али", "Зуҳро", "Лола", "Вера", "Ҷамшед", "Елена", "Умар", "Саида"]
Received: ["Али", "Елена", "Умар"]
```

```
Error: expect(received).toEqual(expected) // deep equality

Expected: ArrayContaining ["Али", "Зуҳро", "Лола", "Вера", "Ҷамшед", "Елена", "Умар", "Саида"]
Received: ["Али", "Елена", "Умар"]
```

```
Error: expect(received).toEqual(expected) // deep equality

Expected: ArrayContaining ["Али", "Зуҳро", "Лола", "Вера", "Ҷамшед", "Елена", "Умар", "Саида"]
Received: ["Али", "Елена", "Умар"]
```

```
Error: expect(received).toEqual(expected) // deep equality

Expected: ArrayContaining ["Али", "Зуҳро", "Лола", "Вера", "Ҷамшед", "Елена", "Умар", "Саида"]
Received: ["Али", "Елена", "Умар"]
```

```
Error: expect(received).toEqual(expected) // deep equality

Expected: ArrayContaining ["Али", "Зуҳро", "Лола", "Вера", "Ҷамшед", "Елена", "Умар", "Саида"]
Received: ["Зуҳро"]
```

# Page snapshot

```yaml
- main [ref=e3]:
  - heading "RODNIK" [level=1] [ref=e4]
  - generic [ref=e5]:
    - region "Семейное дерево" [ref=e6]:
      - article "Ваша карточка" [ref=e7]:
        - generic [ref=e8]: А
        - heading "Али" [level=2] [ref=e9]
        - text: Ваша карточка
      - generic [ref=e12]:
        - article "Родитель" [ref=e13]:
          - generic [ref=e14]: Е
          - heading "Елена" [level=2] [ref=e15]
          - text: Родитель
        - article "Родитель" [ref=e16]:
          - generic [ref=e17]: У
          - heading "Умар" [level=2] [ref=e18]
          - text: Родитель
    - button "Выйти" [ref=e19] [cursor=pointer]
  - generic [ref=e20]: Stage dev
```

# Test source

```ts
  1  | import { statSync } from 'node:fs'
  2  | import { devices, expect, test } from '@playwright/test'
  3  | import type { components } from './src/record-api'
  4  | 
  5  | const names = ['Али', 'Зуҳро', 'Лола', 'Вера', 'Ҷамшед', 'Елена', 'Умар', 'Саида']
  6  | function snapshot(active: number, personId = '0'): NonNullable<components['schemas']['FamilyTree']> {
  7  |   return {
  8  |     treeId: 'tree', personId,
  9  |     cards: names.map((name, i) => ({ name, personId: String(i), id: 'c' + i, variants: [], revision: 1 })),
  10 |     marriages: ['1', '2', '3'].map((firstId, i) => ({ id: 'm' + i, firstId, secondId: '0', active: i < active })),
  11 |     links: [['0', '4'], ['1', '4'], ['5', '0'], ['6', '0'], ['7', '5']]
  12 |       .map(([parentId, childId]) => ({ parentId, childId })),
  13 |   }
  14 | }
  15 | 
  16 | test('FT-001-AC-008 · поколения и центр дерева', async ({ browser }, info) => {
  17 |   const phone = devices['Pixel 5']
  18 |   console.log(browser.version(), phone)
  19 |   for (const [index, tree] of [snapshot(0), snapshot(1), snapshot(2), snapshot(2, '1')].entries()) {
  20 |     for (const run of index === 1 ? [1, 2, 3, 4] : [1]) {
  21 |       const desktop = run === 4
  22 |       const context = await browser.newContext(desktop ? { viewport: { width: 1440, height: 900 } } : phone)
  23 |       try {
  24 |         let imageBytes = 0
  25 |         await context.route('**/*', route => {
  26 |           const url = new URL(route.request().url())
  27 |           if (url.origin !== 'https://family.test') return route.abort()
  28 |           if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
  29 |           if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
  30 |           const path = 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname)
  31 |           if (route.request().resourceType() === 'image') imageBytes += statSync(path).size
  32 |           return route.fulfill({ path })
  33 |         })
  34 |         const page = await context.newPage()
  35 |         await page.addInitScript(() => {
  36 |           function frame() {
  37 |             const headings = document.querySelectorAll('article h2')
  38 |             if (!headings.length) return requestAnimationFrame(frame)
  39 |             const button = document.querySelector<HTMLButtonElement>('article button')
  40 |             const visible = [...headings].filter(h => {
  41 |               const r = h.getBoundingClientRect()
  42 |               return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
  43 |             })
  44 |             requestAnimationFrame(() => performance.mark('names', {
  45 |               detail: { visible: visible.length, selectable: !!button && !button.disabled },
  46 |             }))
  47 |           }
  48 |           requestAnimationFrame(frame)
  49 |         })
  50 |         await page.goto('https://family.test')
  51 |         await page.waitForFunction(() => performance.getEntriesByName('names').length)
  52 |         const timing = await page.evaluate(() => {
  53 |           const mark = performance.getEntriesByName('names')[0] as PerformanceMark
  54 |           return { ms: mark.startTime, ...mark.detail }
  55 |         })
  56 |         const coords = await page.locator('article').evaluateAll(list => list.map(el => {
  57 |           const r = el.querySelector('button, span')!.getBoundingClientRect()
  58 |           return { name: el.querySelector('h2')!.textContent, x: r.x + r.width/2, y: r.y + r.height/2, d: r.width }
  59 |         }))
  60 |         console.log({ index, run, total: tree.cards.length, ...timing, imageBytes, coords })
  61 |         if (run === 1 || desktop) await page.screenshot({ path: info.outputPath('family-' + index + '-' + run + '.png') })
  62 |         const pos = (i: number) => coords.find(c => c.name === names[i])!
> 63 |         expect.soft(coords.map(c => c.name)).toEqual(expect.arrayContaining(names))
     |                                              ^ Error: expect(received).toEqual(expected) // deep equality
  64 |         if (coords.length < names.length) continue
  65 |         expect(pos(4).y).toBeLessThan(pos(0).y)
  66 |         expect(pos(0).y).toBeLessThan(pos(5).y)
  67 |         expect(pos(0).y).toBeLessThan(pos(6).y)
  68 |         expect(pos(5).y).toBeLessThan(pos(7).y)
  69 |         const mid = page.viewportSize()!.width / 2
  70 |         if (index === 1 || index === 3) {
  71 |           expect(pos(1).d).toEqual(pos(0).d)
  72 |           expect(pos(1).y).toEqual(pos(0).y)
  73 |           expect((pos(0).x + pos(1).x)/2).toBeCloseTo(mid, 0)
  74 |           expect(Math.abs(pos(1).x - pos(0).x)).toBeCloseTo(.62 * pos(0).d, 1)
  75 |           if (desktop) expect(pos(0).d).toEqual(100)
  76 |           for (const name of names.slice(0, 2)) {
  77 |             const button = page.getByRole('button', { name, exact: true })
  78 |             if (desktop) await button.press('Enter')
  79 |             else await button.tap()
  80 |             await expect(button).toHaveAttribute('aria-pressed', 'true')
  81 |             await expect(page.locator('article button[aria-pressed=true]')).toHaveCount(1)
  82 |           }
  83 |         } else expect(pos(0).x).toBeCloseTo(mid, 0)
  84 |       } finally {
  85 |         await context.close()
  86 |       }
  87 |     }
  88 |   }
  89 | })
  90 | 
```