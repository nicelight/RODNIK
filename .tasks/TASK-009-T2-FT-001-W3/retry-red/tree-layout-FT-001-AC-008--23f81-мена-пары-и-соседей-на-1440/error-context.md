# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tree-layout.spec.ts >> FT-001-AC-008 · читаются имена пары и соседей на 1440
- Location: tree-layout.spec.ts:102:3

# Error details

```
Error: expect(received).toEqual(expected) // deep equality

- Expected  -  1
+ Received  + 26

- Array []
+ Array [
+   Array [
+     "Александр Миронов",
+     "У",
+   ],
+   Array [
+     "Александр Миронов",
+     "Елизавета Николаева",
+   ],
+   Array [
+     "Александра Миронова",
+     "Е",
+   ],
+   Array [
+     "Александра Миронова",
+     "Виктория Кузнецова",
+   ],
+   Array [
+     "Виктория Кузнецова",
+     "Александра Миронова",
+   ],
+   Array [
+     "Елизавета Николаева",
+     "Александр Миронов",
+   ],
+ ]
```

# Test source

```ts
  32  |               const r = h.getBoundingClientRect()
  33  |               return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
  34  |             })
  35  |             requestAnimationFrame(() => performance.mark('names', {
  36  |               detail: { visible: visible.length, selectable: !!button && !button.disabled },
  37  |             }))
  38  |           }
  39  |           requestAnimationFrame(frame)
  40  |         })
  41  |         await page.goto('https://family.test')
  42  |         await page.waitForFunction(() => performance.getEntriesByName('names').length)
  43  |         const timing = await page.evaluate(() => {
  44  |           const mark = performance.getEntriesByName('names')[0] as PerformanceMark
  45  |           return { ms: mark.startTime, ...mark.detail }
  46  |         })
  47  |         const coords = await page.locator('article').evaluateAll(list => list.map(el => {
  48  |           const r = el.querySelector('button, span')!.getBoundingClientRect()
  49  |           return { name: el.querySelector('h2')!.textContent, x: r.x + r.width/2, y: r.y + r.height/2, d: r.width }
  50  |         }))
  51  |         console.log({ index, run, total: tree.cards.length, ...timing, imageBytes: bytes(), coords })
  52  |         if (run === 1 || desktop) await page.screenshot({ path: info.outputPath('family-' + index + '-' + run + '.png') })
  53  |         const pos = (i: number) => coords.find(c => c.name === names[i])!
  54  |         expect(coords.map(c => c.name)).toEqual(expect.arrayContaining(names))
  55  |         expect(timing.visible).toBe(names.length)
  56  |         expect(timing.selectable).toBe(true)
  57  |         expect(pos(4).y).toBeLessThan(pos(0).y)
  58  |         expect(pos(0).y).toBeLessThan(pos(5).y)
  59  |         expect(pos(0).y).toBeLessThan(pos(6).y)
  60  |         expect(pos(5).y).toBeLessThan(pos(7).y)
  61  |         const mid = page.viewportSize()!.width / 2
  62  |         if (index === 1 || index === 3) {
  63  |           expect(pos(1).d).toEqual(pos(0).d)
  64  |           expect(pos(1).y).toEqual(pos(0).y)
  65  |           expect((pos(0).x + pos(1).x)/2).toBeCloseTo(mid, 0)
  66  |           expect(Math.abs(pos(1).x - pos(0).x)).toBeCloseTo(.62 * pos(0).d, 1)
  67  |           if (desktop) expect(pos(0).d).toEqual(100)
  68  |           for (const name of names.slice(0, 2)) {
  69  |             const button = page.getByRole('button', { name, exact: true })
  70  |             if (desktop) await button.press('Enter')
  71  |             else {
  72  |               // Проверяем в том числе раздел общей области, в 4 px от шва.
  73  |               const left = pos(names.indexOf(name)).x < mid
  74  |               await page.touchscreen.tap(mid + (left ? -4 : 4), pos(0).y)
  75  |             }
  76  |             await expect(button).toHaveAttribute('aria-pressed', 'true')
  77  |             await expect(page.locator('article button[aria-pressed=true]')).toHaveCount(1)
  78  |           }
  79  |         } else expect(pos(0).x).toBeCloseTo(mid, 0)
  80  |       } finally {
  81  |         await context.close()
  82  |       }
  83  |     }
  84  |   }
  85  | })
  86  | 
  87  | async function serveTree(context: BrowserContext, tree: ReturnType<typeof snapshot>) {
  88  |   let imageBytes = 0
  89  |   await context.route('**/*', route => {
  90  |     const url = new URL(route.request().url())
  91  |     if (url.origin !== 'https://family.test') return route.abort()
  92  |     if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
  93  |     if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
  94  |     const path = 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname)
  95  |     if (route.request().resourceType() === 'image') imageBytes += statSync(path).size
  96  |     return route.fulfill({ path })
  97  |   })
  98  |   return () => imageBytes
  99  | }
  100 | 
  101 | for (const device of [devices['Pixel 5'], { viewport: { width: 1440, height: 900 }, hasTouch: false }]) {
  102 |   test('FT-001-AC-008 · читаются имена пары и соседей на ' + device.viewport.width, async ({ browser }, info) => {
  103 |     const tree = snapshot(1)
  104 |     const labels = ['Александр Миронов', 'Александра Миронова', 'Елизавета Николаева',
  105 |       'Виктория Кузнецова', 'Ҷамшед', 'Елена', 'Умар', '']
  106 |     tree.cards.forEach((card, i) => { card.name = labels[i] })
  107 |     tree.cards.reverse()
  108 |     const context = await browser.newContext(device)
  109 |     try {
  110 |       await serveTree(context, tree)
  111 |       const page = await context.newPage()
  112 |       await page.goto('https://family.test')
  113 |       const spouse = page.getByRole('button', { name: labels[1] })
  114 |       if (device.hasTouch) await spouse.tap()
  115 |       else await spouse.click()
  116 |       await expect(spouse).toHaveAttribute('aria-pressed', 'true')
  117 |       await page.evaluate(() => document.fonts.ready)
  118 |       const collisions = await page.evaluate(() => {
  119 |         const boxes = [...document.querySelectorAll('article h2, article button')]
  120 |         return boxes.flatMap(label => {
  121 |           if (!label.matches('h2')) return []
  122 |           const range = document.createRange()
  123 |           range.selectNodeContents(label)
  124 |           return boxes.filter(other => {
  125 |             const b = other.getBoundingClientRect()
  126 |             return other !== label && [...range.getClientRects()].some(a =>
  127 |               a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
  128 |           }).map(other => [label.textContent, other.textContent])
  129 |         })
  130 |       })
  131 |       await page.screenshot({ path: info.outputPath('long-names.png'), scale: 'css' })
> 132 |       expect(collisions).toEqual([])
      |                          ^ Error: expect(received).toEqual(expected) // deep equality
  133 |       for (const name of labels.filter(Boolean)) {
  134 |         await expect(page.getByRole('heading', { name, exact: true })).toBeInViewport({ ratio: 1 })
  135 |       }
  136 |     } finally {
  137 |       await context.close()
  138 |     }
  139 |   })
  140 | }
  141 | 
```