import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { run } from './browser-site'
import { devices, expect, test } from '@playwright/test'

const names = ['Аня', 'Борис', 'Яна', 'Али', 'Лола']
const tree = {
  treeId: 'family', personId: 'Али',
  cards: names.map(name => ({ name, personId: name, id: 'c' + name, revision: 1, variants: [] })),
  marriages: [{ id: 'm', firstId: 'Али', secondId: 'Лола', active: true }],
  links: names.slice(0, 3).map(childId => ({ childId, parentId: 'Али', certainty: 'confirmed' as const, role: 'primary' as const })),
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

test('FT-001-AC-011/016/015 · Группа за краем, поиск и переход от родственника', async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('rodnik.test')
  const cluster = info.outputPath('cluster.test')
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', binary, './cmd/rodnik'], { cwd: '..' })
  execFileSync('go', ['-C', 'backend', 'test', '-c', '-o', cluster, './access'], { cwd: '..' })
  const logins = Array.from({ length: 16 }, () => randomUUID())
  const config = {
    ADMIN_LOGIN: randomUUID(), ADMIN_PASSWORD: randomUUID(),
    STAGE_LOGINS: logins.join(','), STAGE_PASSWORD: randomUUID(),
  }
  let socket = ''
  try {
    await run(cluster, '', async directory => {
      socket = directory
      await run(binary, directory, async origin => {
        for (const mobile of [false, true]) for (const up of [false, true]) await check(origin, mobile, up)
      }, config)
    })
  } finally {
    expect(socket).toBeTruthy()
    expect(existsSync(socket)).toBe(false)
    console.log('Кластер удалён')
  }

  async function check(origin: string, mobile: boolean, up: boolean) {
    const context = await browser.newContext({
      ...(mobile ? devices['Pixel 5'] : { viewport: { width: 1440, height: 900 } }), ignoreHTTPSErrors: true,
    })
    try {
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      const page = await context.newPage()
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      await page.goto(origin + '/stage')
      await page.getByLabel('Логин').fill(logins[4])
      await page.getByLabel('Пароль').fill(config.STAGE_PASSWORD)
      await button('Войти').click()
      await button('Малика').waitFor()
      await page.evaluate(() => document.fonts.ready)
      if (mobile) await button('Выбрать').tap()
      for (const name of ['Рано', 'Малика']) {
        if (mobile) await button(name).tap()
        else await button(name).click({ modifiers: ['Control'] })
      }
      await expect(page.locator('.in-group')).toHaveCount(2)
      const tree = page.locator('.family-tree')
      const measure = () => tree.evaluate(el => {
        const point = (name: string) => {
          const r = el.querySelector('button[aria-label="' + name + '"]')!.getBoundingClientRect()
          return [r.x + r.width / 2, r.y + r.height / 2]
        }
        const center = point('Нигина')
        const group = ['Рано', 'Малика'].map(name => point(name).map((v, i) => v - center[i]))
        return { center, group, height: el.clientHeight, total: el.scrollHeight, scroll: el.scrollTop }
      })
      const before = await measure()
      const held = up ? 'Малика' : 'Рано'
      const target = up ? 'Рано' : 'Малика'
      const box = (await tree.boundingBox())!
      const [x, y] = before.group[up ? 1 : 0].map((v, i) => v + before.center[i])
      const tx = mobile ? 48 : 390, ty = box.y + (up ? 45 : box.height - 45)
      if (mobile) {
        const cdp = await context.newCDPSession(page)
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tx, y: ty }] })
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      } else {
        await page.mouse.move(x, y)
        await page.mouse.down()
        await page.mouse.move(tx, ty, { steps: 6 })
        await page.mouse.up()
      }
      // Дождаться окончания возможного двухсекундного возврата.
      await page.waitForTimeout(2100)
      const moved = await measure()
      console.log(JSON.stringify({ mobile, up, before, moved }))
      expect(moved.total).toBeGreaterThan(moved.height)
      for (const [i, delta] of [tx - x, ty - y].entries()) {
        expect(Math.abs(moved.center[i] - before.center[i])).toBeLessThan(1)
        for (const j of [0, 1]) expect(Math.abs(moved.group[j][i] - before.group[j][i] - delta)).toBeLessThan(1)
      }
      await tree.evaluate((el, up) => el.scrollTo(0, up ? 0 : el.scrollHeight), up)
      await expect(button(held)).toBeInViewport({ ratio: .99 })
      await expect(button(target)).toBeInViewport({ ratio: .99 })
      const distance = await button(target).evaluate(el => {
        const r = el.getBoundingClientRect()
        return Math.min(...[...document.querySelectorAll<SVGPathElement>('.canvas path')].flatMap(path =>
          [0, path.getTotalLength()].map(length => {
            const p = path.getPointAtLength(length).matrixTransform(path.getScreenCTM()!)
            return Math.hypot(p.x - r.x - r.width / 2, p.y - r.y - r.height / 2)
          })))
      })
      console.log(JSON.stringify({ mobile, up, scrolled: await measure(), distance }))
      expect(distance).toBeLessThan(1)
      await tree.evaluate((el, top) => el.scrollTo(0, top), moved.scroll)
      if (mobile) await button('Готово').tap()
      else await page.keyboard.press('Escape')
      await expect(page.locator('.in-group')).toHaveCount(0)
      await page.getByRole('searchbox').fill(target)
      await page.getByRole('search').getByRole('button').click()
      for (const step of ['search', 'navigate']) {
        if (step === 'navigate') {
          await button('Перейти — ' + held).click()
          await expect(page.locator('form strong')).toHaveText(held)
          await button('Перейти — ' + target).click()
        }
        await expect(page.locator('form strong')).toHaveText(target)
        await expect(button(target)).toHaveAttribute('aria-pressed', 'true')
        await expect(button(target)).toBeInViewport({ ratio: .99 })
        const current = await measure()
        expect(current.group).toEqual(moved.group)
        await button(target).click()
        console.log(JSON.stringify({ mobile, up, step, target, current, clicked: true }))
      }
    } finally {
      await context.close()
    }
  }
})
