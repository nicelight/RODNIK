import { devices, expect, test } from '@playwright/test'

const names = ['Аня', 'Борис', 'Яна', 'Али', 'Лола']
const tree = {
  treeId: 'family', personId: 'Али',
  cards: names.map(name => ({ name, personId: name, id: 'c' + name, revision: 1, variants: [] })),
  marriages: [{ id: 'm', firstId: 'Али', secondId: 'Лола', active: true }],
  links: names.slice(0, 3).map(childId => ({ childId, parentId: 'Али' })),
}

for (const mobile of [false, true]) for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test('FT-001-AC-011 · ' + (mobile ? 'касание ' : 'мышь ') + reducedMotion, async ({ browser }, info) => {
    const context = await browser.newContext({
      ...(mobile ? devices['Pixel 5'] : { viewport: { width: 1280, height: 860 } }), reducedMotion,
    })
    try {
      await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://family.test') return route.abort()
        if (url.pathname === '/api/tree') return route.fulfill({ json: { tree } })
        if (url.pathname.startsWith('/api/access/')) return route.fulfill({ status: 204 })
        return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
      })
      const page = await context.newPage()
      await page.goto('https://family.test')
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      await button('Аня').waitFor()
      await page.evaluate(() => document.fonts.ready)
      if (mobile) await button('Выбрать').tap()
      for (const name of names.slice(0, 3)) {
        if (mobile) await button(name).tap()
        else await button(name).click({ modifiers: ['Control'] })
      }
      const session = await context.newCDPSession(page)
      async function input(type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) {
        if (mobile) await session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
        else if (type === 'touchEnd') await page.mouse.up()
        else {
          await page.mouse.move(x, y)
          if (type === 'touchStart') await page.mouse.down()
        }
        await page.evaluate(() => new Promise(requestAnimationFrame))
      }
      const sample = () => page.evaluate(names => names.map(name => {
        const r = document.querySelector('button[data-person="' + name + '"]')!.getBoundingClientRect()
        return [r.x + r.width / 2, r.y + r.height / 2]
      }), names)
      const initial = await sample()
      function check(points: number[][], dx: number, dy: number) {
        expect(points.slice(3)).toEqual(initial.slice(3))
        for (const [i, [x, y]] of points.slice(0, 3).entries()) {
          expect(Math.abs(x - initial[i][0] - dx)).toBeLessThan(1)
          expect(Math.abs(y - initial[i][1] - dy)).toBeLessThan(1)
        }
      }
      const [x, y] = initial[0]
      await input('touchStart', x, y)
      await input('touchMove', page.viewportSize()!.width + 10, y)
      const outside = await sample()
      console.log({ initial, outside })
      check(outside, page.viewportSize()!.width + 10 - x, 0)
      await input('touchMove', x + 15, y + 8)
      await input('touchEnd')
      const saved = await sample()
      check(saved, 15, 8)
      await expect(page.locator('.in-group')).toHaveCount(3)

      // Тянем за средний, на левую половину пары попадает только правый крайний.
      async function collide() {
        await input('touchStart', saved[1][0], saved[1][1])
        await input('touchMove', saved[1][0] + saved[3][0] - saved[2][0], saved[3][1])
      }
      await collide()
      const released = await sample()
      check(released, saved[3][0] - initial[2][0], saved[3][1] - initial[2][1])
      // Подтверждаем установку обработчика в браузере до отправки pointerup.
      const profile = await page.evaluateHandle(names => ({ frames: new Promise<number[][]>((resolve, reject) => {
        document.addEventListener('pointerup', () => {
          const start = performance.now()
          const frames: number[][] = []
          const buttons = names.map(name => document.querySelector('button[data-person="' + name + '"]')!)
          const paths = [...document.querySelectorAll<SVGPathElement>('svg path')]
          function tick() {
            const ms = performance.now() - start
            const centers = buttons.flatMap(b => {
              const r = b.getBoundingClientRect()
              return [r.x + r.width / 2, r.y + r.height / 2]
            })
            for (const [i, path] of paths.entries()) {
              const point = path.getPointAtLength(0).matrixTransform(path.getScreenCTM()!)
              if (Math.hypot(point.x - centers[2 * i], point.y - centers[2 * i + 1]) > 1) {
                return reject(new Error('Линия отстала от портрета ' + names[i]))
              }
            }
            frames.push([Math.round(ms * 10) / 10, ...centers, ...paths.map(p => parseFloat(getComputedStyle(p).strokeWidth))])
            if (ms < 2050) requestAnimationFrame(tick)
            else resolve(frames)
          }
          queueMicrotask(tick)
        }, { once: true })
      }) }), names)
      await input('touchEnd')
      const frames = await profile.evaluate(result => result.frames)
      console.log(JSON.stringify({ mobile, reducedMotion, saved, released, frames }))
      for (const [ms, x, y, bx, by, cx, cy, ax, ay, lx, ly, ...widths] of frames) {
        const points = [[x, y], [bx, by], [cx, cy], [ax, ay], [lx, ly]]
        check(points, x - initial[0][0], y - initial[0][1])
        expect(widths).toEqual([1.8, 1.8, 1.8])
        if (reducedMotion === 'reduce' || ms >= 2000) expect(points).toEqual(saved)
      }
      if (reducedMotion === 'no-preference') {
        const offsets = frames.map(f => f[1] - saved[0][0])
        const first = Math.max(...offsets)
        const second = Math.min(...offsets.slice(offsets.indexOf(first)))
        const third = Math.max(...offsets.slice(offsets.lastIndexOf(second)))
        expect(first).toBeGreaterThan(-second)
        expect(-second).toBeGreaterThan(third)
        expect(third).toBeGreaterThan(0)
      }
      await expect(page.locator('.in-group')).toHaveCount(3)
      if (mobile && reducedMotion === 'no-preference') {
        // Записываем отдельный возврат без покадрового чтения DOM.
        await browser.startTracing(page, {
          path: info.outputPath('group-return.json'), categories: ['devtools.timeline', 'blink.user_timing', 'cc'],
        })
        await collide()
        await input('touchEnd')
        await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 2050)))
        await browser.stopTracing()
        expect(await sample()).toEqual(saved)
      }
    } finally {
      await context.close()
    }
  })
}
