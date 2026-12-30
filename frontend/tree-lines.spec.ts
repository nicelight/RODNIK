import { devices, expect, test, type BrowserContext } from '@playwright/test'
import { readFileSync } from 'node:fs'

const { line } = JSON.parse(readFileSync('../docs/design/rodnik-preferences.json', 'utf8'))

const names = ['Аня', 'Борис', 'Яна', 'Али']
const tree = {
  treeId: 'family', personId: 'Али', marriages: [],
  cards: names.map(name => ({ name, personId: name, id: 'c' + name, revision: 1, variants: [] })),
  links: names.slice(0, 3).map(childId => ({ childId, parentId: 'Али', certainty: 'confirmed' as const, role: 'primary' as const })),
}

async function openTree(context: BrowserContext, treeData: typeof tree) {
  await context.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== 'https://family.test') return route.abort()
    if (url.pathname === '/api/tree/relatives') return route.fulfill({ json: [] })
    if (url.pathname === '/api/tree') return route.fulfill({ json: { tree: treeData } })
    if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
    return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
  })
  const page = await context.newPage()
  await page.goto('https://family.test')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Али').waitFor()
  await page.evaluate(() => document.fonts.ready)
  return { page, button }
}

for (const mobile of [false, true]) {
  test('FT-001-AC-012 · ' + (mobile ? 'Pixel 5' : 'широкое окно'), async ({ browser }, info) => {
    const context = await browser.newContext(mobile ? devices['Pixel 5'] : { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 })
    try {
      const { page, button } = await openTree(context, tree)
      const curve = page.locator('svg path').first()
      const sample = await page.evaluateHandle(() => () => {
        const path = document.querySelector<SVGPathElement>('svg path')!
        const length = path.getTotalLength()
        // На длинном пролёте в центре сходятся две линии.
        const middle = length * (length > 500 ? .35 : .5)
        const point = (at: number) => {
          const { x, y } = path.getPointAtLength(at).matrixTransform(path.getScreenCTM()!)
          return [x, y]
        }
        const ends = ['Аня', 'Али'].map((id, i) => {
          const r = document.querySelector('button[data-person="' + id + '"]')!.getBoundingClientRect()
          const [x, y] = point(i * length)
          const cx = r.x + r.width / 2, cy = r.y + r.height / 2
          if (Math.hypot(cx - x, cy - y) > .1) throw Error('Связь потеряла ' + id)
          return { id, x, y, cx, cy, diameter: r.width }
        })
        const style = getComputedStyle(path)
        return { ends, d: path.getAttribute('d'), stroke: style.stroke, width: style.strokeWidth,
          scale: path.getScreenCTM()!.a, effect: style.vectorEffect,
          mid: point(middle), tangent: point(middle + 1) }
      })
      async function measure(label: string) {
        const row = await sample.evaluate(read => read())
        const clip = { x: Math.floor(row.mid[0]) - 24, y: Math.floor(row.mid[1]) - 24, width: 48, height: 48 }
        const png = await page.screenshot({ clip, path: info.outputPath(label + '.png') })
        // Суммируем покрытие с учётом сглаживания на соседних срезах
        // и проецируем их на нормаль к линии на участке без соседней связи.
        const widths = await page.evaluate(async ({ png, row, clip }) => {
          const image = new Image()
          image.src = 'data:image/png;base64,' + png
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = 32
          const ctx = canvas.getContext('2d')!
          const dpr = image.width / clip.width
          const [x, y] = row.mid
          ctx.drawImage(image, 16 - Math.round((x - clip.x) * dpr), 16 - Math.round((y - clip.y) * dpr))
          const dx = row.tangent[0] - x, dy = row.tangent[1] - y
          const cosine = Math.max(Math.abs(dx), Math.abs(dy)) / Math.hypot(dx, dy)
          const [red,,, alpha = 1] = row.stroke.match(/[\d.]+/g)!.map(Number)
          const pixels = ctx.getImageData(0, 0, 32, 32).data
          const cuts = []
          for (let i = 13; i < 19; i++) {
            const reds = Array.from({ length: 16 }, (_, j) =>
              pixels[4 * (Math.abs(dx) > Math.abs(dy) ? i + 32 * (8 + j) : 8 + j + 32 * i)])
            const bg = (reds[0] + reds.at(-1)!) / 2
            const sum = reds.reduce((s, r) => s + Math.max(0, r - bg), 0)
            cuts.push(sum * cosine / (dpr * (red - bg) * alpha))
          }
          return cuts
        }, { png: png.toString('base64'), row, clip })
        const mean = widths.reduce((a, b) => a + b) / widths.length
        console.log(JSON.stringify({ label, ...row, widths, mean }))
        expect(row.effect).toBe('non-scaling-stroke')
        expect(row.width).toBe(line / 10 + 'px')
        expect(Math.abs(mean - line / 10)).toBeLessThan(.3)
        return row
      }
      const frame = () => page.evaluate(() => new Promise(requestAnimationFrame))
      const zoom = async (deltaY: number) => {
        await button('Али').evaluate((el, deltaY) => el.dispatchEvent(new WheelEvent('wheel', {
          deltaY, bubbles: true, cancelable: true,
        })), deltaY)
        await frame()
      }
      const initial = await measure('start')
      await zoom(700)
      expect((await measure('far')).scale).toBeCloseTo(.65)
      await zoom(-1500)
      expect((await measure('near')).scale).toBeCloseTo(1.4)
      await zoom(800)
      if (mobile) await button('Выбрать').tap()
      for (const name of names.slice(0, 2)) {
        if (mobile) await button(name).tap()
        else await button(name).click({ modifiers: ['Control'] })
      }
      await zoom(-200)
      const larger = await measure('larger')
      expect(larger.ends[0].diameter).toBeGreaterThan(initial.ends[0].diameter)
      // Сам выбор пути принадлежит FT-004. Здесь проверяем смену цвета одного пути.
      await curve.evaluate(el => { el.style.stroke = 'var(--accent)' })
      const lit = await measure('lit')
      expect(lit.stroke).not.toBe(larger.stroke)
      expect(lit.d).toBe(larger.d)
      const [a, owner] = lit.ends
      await page.mouse.move(owner.x, a.y)
      await page.mouse.down()
      await page.mouse.move(owner.x - a.x - 55, a.y)
      await frame()
      expect((await measure('outside')).ends[0].x).toBeLessThan(-a.diameter / 2)
      await page.mouse.move(owner.x, owner.y)
      await frame()
      const hit = await measure('collision')
      expect(hit.ends[0].y).toBeCloseTo(owner.y, 0)
      await browser.startTracing(page, {
        path: info.outputPath('return.json'), categories: ['devtools.timeline', 'blink.user_timing', 'cc'],
      })
      await page.mouse.up()
      const frames = await sample.evaluate(read => new Promise<ReturnType<typeof read>[]>((resolve, reject) => {
        const start = performance.now()
        const frames: (ReturnType<typeof read> & { ms: number })[] = []
        function tick(ms: number) {
          try {
            frames.push({ ms: ms - start, ...read() })
            if (ms - start >= 2050) resolve(frames)
            else requestAnimationFrame(tick)
          } catch (e) { reject(e) }
        }
        requestAnimationFrame(tick)
      }))
      await browser.stopTracing()
      console.log(JSON.stringify({ frames }))
      expect(frames.some(f => f.ends[0].y < a.y)).toBe(true)
      expect(frames.every(f => f.width === lit.width && f.effect === lit.effect)).toBe(true)
      expect((await measure('returned')).ends).toEqual(lit.ends)
      await expect(page.locator('.in-group')).toHaveCount(2)

      // В отдельном повторе останавливаем возврат между кадрами для точного снимка.
      const time = new Date('2026-01-01T10:00:00Z')
      await page.clock.install({ time })
      await page.clock.pauseAt(new Date(time.getTime() + 5000))
      await page.mouse.move(owner.x, a.y)
      await page.mouse.down()
      await page.mouse.move(owner.x, owner.y)
      await page.mouse.up()
      await page.clock.runFor(96)
      const returning = await measure('returning')
      expect(returning.ends[0].y).toBeGreaterThan(a.y)
      expect(returning.ends[0].y).toBeLessThan(owner.y)
    } finally {
      await context.close()
    }
  })
}

test('FT-001-AC-012 · вход из-за границы отрисовки при переносе и возврате без прокрутки', async ({ browser }) => {
  const kids = Array.from({ length: 11 }, (_, i) => 'Д' + i)
  const grand = kids.map((_, i) => 'В' + i)
  const family = {
    ...tree,
    cards: ['Али', ...kids, ...grand].map(name => ({ name, personId: name, id: 'c' + name, revision: 1, variants: [] })),
    links: [...kids.map(childId => ({ childId, parentId: 'Али', certainty: 'confirmed' as const, role: 'primary' as const })),
      ...grand.map((childId, i) => ({ childId, parentId: kids[i], certainty: 'confirmed' as const, role: 'primary' as const }))],
  }
  const context = await browser.newContext(devices['Pixel 5'])
  try {
    const { page, button } = await openTree(context, family)
    const viewport = page.locator('.family-tree')
    const center = await viewport.evaluate(el => el.scrollLeft)
    await button('Выбрать').tap()
    await viewport.evaluate(el => el.scrollLeft = 0)
    await button('Д1').tap()
    await viewport.evaluate((el, x) => el.scrollLeft = x, center)
    await button('Д4').tap()
    await expect(button('Д1')).toHaveCount(0)
    const check = async () => {
      const result = await viewport.evaluate(el => {
        const button = el.querySelector('button[data-person="Д1"]')!
        const r = button.getBoundingClientRect()
        const ends = [...el.querySelectorAll<SVGPathElement>('svg path')].flatMap(path =>
          [0, path.getTotalLength()].map(t => path.getPointAtLength(t).matrixTransform(path.getScreenCTM()!)))
        return { scroll: el.scrollLeft, selected: button.classList.contains('in-group'),
          count: ends.filter(p => Math.hypot(p.x - r.x - r.width/2, p.y - r.y - r.height/2) < .1).length }
      })
      expect(result).toEqual({ scroll: center, selected: true, count: 2 })
    }
    const box = (await button('Д4').boundingBox())!
    const x = box.x + box.width / 2, y = box.y + box.height / 2
    const session = await context.newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0, dy = 0) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx, y: y + dy }] })
    await touch('touchStart')
    await touch('touchMove', 264, -61)
    await page.evaluate(() => new Promise(requestAnimationFrame))
    await expect(button('Д1')).toHaveCount(1, { timeout: 500 })
    await check()
    await touch('touchEnd')
    await check()

    // Д4 попадает на В4. За запасом отрисовки оказывается Д1.
    const time = new Date('2026-01-01T10:00:00Z')
    await page.clock.install({ time })
    await page.clock.pauseAt(new Date(time.getTime() + 5000))
    await touch('touchStart', 264, -61)
    await touch('touchMove', 0, -122)
    await page.clock.runFor(32)
    await touch('touchEnd')
    await expect(button('Д1')).toHaveCount(0)
    await page.clock.runFor(160)
    await check()
    await page.clock.runFor(1900)
    await check()
  } finally {
    await context.close()
  }
})

test('FT-001-AC-012 · поворот при удержании группы и во время её возврата', async ({ browser }) => {
  const context = await browser.newContext(devices['Pixel 5'])
  try {
    const { page, button } = await openTree(context, tree)
    const portrait = page.viewportSize()!
    const landscape = { width: portrait.height, height: portrait.width }
    for (const name of ['Выбрать', 'Аня', 'Борис']) await button(name).tap()
    const inspect = async (label: string) => {
      const row = await page.locator('.family-tree').evaluate(el => {
        const people = [...el.querySelectorAll('button[data-person]')].map(b => {
          const box = b.getBoundingClientRect()
          return { id: b.getAttribute('data-person')!, selected: b.classList.contains('in-group'),
            x: box.x + box.width / 2, y: box.y + box.height / 2 }
        })
        const paths = [...el.querySelectorAll<SVGPathElement>('svg path')].map(path =>
          [0, path.getTotalLength()].map(t => {
            const { x, y } = path.getPointAtLength(t).matrixTransform(path.getScreenCTM()!)
            return { x, y }
          }))
        return { width: innerWidth, people, paths }
      })
      console.log(JSON.stringify({ label, ...row }))
      expect(row.people.map(p => p.id).sort()).toEqual([...names].sort())
      expect(row.people.filter(p => p.selected).map(p => p.id).sort()).toEqual(['Аня', 'Борис'])
      expect(row.paths).toHaveLength(tree.links.length)
      const byId = Object.fromEntries(row.people.map(p => [p.id, p]))
      for (const { childId, parentId } of tree.links) {
        const child = byId[childId], parent = byId[parentId]
        expect(row.paths.filter(([a, b]) =>
          Math.hypot(a.x - child.x, a.y - child.y) < .1 && Math.hypot(b.x - parent.x, b.y - parent.y) < .1
        )).toHaveLength(1)
      }
      const { Аня: a, Борис: b, Али: owner, Яна: sibling } = byId
      expect(a.y).toBeCloseTo(b.y, 1)
      expect(b.x).toBeCloseTo(owner.x, 1)
      expect(b.x - a.x).toBeCloseTo(sibling.x - b.x, 1)
      return { width: row.width, x: b.x, y: b.y, distance: owner.y - sibling.y, delta: b.y - sibling.y }
    }
    const start = await inspect('upright')
    const time = new Date('2026-01-01T10:00:00Z')
    await page.clock.install({ time })
    await page.clock.pauseAt(new Date(time.getTime() + 5000))
    const session = await context.newCDPSession(page)
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', dy = 0) => {
      // CDP может вернуть управление до доставки pointermove после смены ориентации.
      const event = { touchStart: 'pointerdown', touchMove: 'pointermove', touchEnd: 'pointerup' }[type]
      const sent = await page.evaluateHandle(name => ({
        done: new Promise<void>(resolve => document.addEventListener(name, () => resolve(), { once: true })),
      }), event)
      await session.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x: start.x, y: start.y + dy }],
      })
      await sent.evaluate(result => result.done)
    }
    const rotate = async (size: typeof portrait) => {
      await page.setViewportSize(size)
      await page.locator('.family-tree').evaluate(el => new Promise<void>(resolve => {
        const observer = new ResizeObserver(() => { observer.disconnect(); resolve() })
        observer.observe(el)
      }))
    }
    await touch('touchStart')
    await touch('touchMove', 40)
    await page.clock.runFor(32)
    expect((await inspect('held')).delta).toBeCloseTo(40, 1)
    await rotate(landscape)
    const turned = await inspect('landscape')
    expect(turned.width).toBe(landscape.width)
    expect(turned.distance).toBeGreaterThan(start.distance)
    expect(turned.delta).toBeCloseTo(40, 1)
    await touch('touchMove', turned.distance)
    await page.clock.runFor(32)
    expect((await inspect('collision')).delta).toBeCloseTo(turned.distance, 1)
    await touch('touchEnd')
    await page.clock.runFor(128)
    const returning = await inspect('return')
    expect(returning.delta).toBeGreaterThan(0)
    expect(returning.delta).toBeLessThan(turned.distance)
    await rotate(portrait)
    await page.clock.runFor(32)
    const back = await inspect('portrait')
    expect(back.width).toBe(start.width)
    expect(back.delta).toBeGreaterThan(0)
    expect(back.delta).toBeLessThan(returning.delta)
    await page.clock.runFor(1900)
    expect(await inspect('settled')).toEqual(start)
  } finally {
    await context.close()
  }
})
