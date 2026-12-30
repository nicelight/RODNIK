const assert = require('node:assert/strict')
const { execFileSync, spawn } = require('node:child_process')
const { existsSync } = require('node:fs')
const { resolve } = require('node:path')
const { createInterface } = require('node:readline')
const { once } = require('node:events')
const { chromium, expect } = require(resolve('frontend/node_modules/@playwright/test'))

const binary = process.argv[2]
const options = { viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true, serviceWorkers: 'block' }
const result = message => console.log(message)

async function withFixture(mode, socket, use) {
  const test = mode === 'cluster' ? 'TestBrowserCluster' : 'TestBrowserSite'
  const child = spawn(binary, ['-test.run', '^' + test + '$'], {
    cwd: 'backend/access',
    env: { ...process.env, RODNIK_BROWSER_TEST: mode, RODNIK_TEST_SOCKET: socket },
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const exit = once(child, 'close')
  const lines = createInterface({ input: child.stdout })
  try {
    const ready = await Promise.race([
      once(lines, 'line').then(([line]) => line),
      exit.then(([code]) => { throw Error('fixture exited before ready: ' + code) }),
    ])
    if (mode === 'cluster') assert.match(ready, /^\/tmp\/rodnik-[0-9]+$/)
    else assert.match(ready, /^https:\/\/127\.0\.0\.1:[0-9]+$/)
    await use(ready)
    result(mode + ' ready at ' + ready)
  } finally {
    lines.close()
    child.stdin.end()
    const [code] = await exit
    assert.equal(code, 0, 'fixture exit ' + mode)
  }
}

async function openPage(browser, origin, storageState) {
  const context = await browser.newContext({ ...options, storageState })
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort())
  await context.addInitScript(() => {
    window.Telegram = { Login: { async auth({ nonce }, done) {
      const response = await fetch('/fake-login', { method: 'POST', body: nonce })
      done({ id_token: await response.text() })
    } } }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  await page.goto(origin)
  return { context, page }
}

async function request(context, origin, path, { data, status = 200, method = data ? 'POST' : 'GET' } = {}) {
  const response = await context.request.fetch(origin + path, { method, data, headers: { 'X-Rodnik': '1' } })
  assert.equal(response.status(), status, method + ' ' + path.split('?')[0])
  if (status === 403 || status === 401) {
    assert.equal(await response.text(), '', method + ' rejection must have empty body')
    return
  }
  return response.json()
}

const own = 'Проба Лазурь'
const father = 'Проба Янтарь'
const son = 'Проба Кедр'
const mother = 'Проба Ива'
const unknown = 'Проба Лён'
const portrait = (page, name) => page.getByRole('article').getByRole('button', { name, exact: true })
const roles = page => page.getByRole('complementary', { name: 'Родственные связи' })
const label = (page, name) => roles(page).getByRole('button', { name, exact: typeof name === 'string' })
const readTree = async (context, origin) => (await request(context, origin, '/api/tree')).tree

async function main() {
  const browser = await chromium.launch()
  result('Chromium ' + browser.version() + ' viewport 1280x900')
  let socketDir
  try {
    await withFixture('cluster', '', async socket => {
      socketDir = socket
      const psql = query => execFileSync('psql', ['-XAt', '-v', 'ON_ERROR_STOP=1', '-h', socket, '-p', '5432',
        '-d', 'postgres', '-c', query], { encoding: 'utf8' }).trim()
      assert.equal(psql('SHOW data_directory'), socket + '/data')
      let saved, storage, firstOrigin
      await withFixture('site', socket, async origin => {
        firstOrigin = origin
        const { context, page } = await openPage(browser, origin)
        try {
          const button = name => page.getByRole('button', { name, exact: true })
          await button('Войти через Telegram').click()
          await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
          await button('Создать аккаунт').click()
          await page.getByLabel('Как вас зовут?').fill(own)
          await button('Начать дерево').click()
          await expect(portrait(page, own)).toBeVisible()
          const { treeId, personId } = await readTree(context, origin)
          const add = data => request(context, origin, '/api/tree/cards', { data: { treeId, ...data } })
          const f = await add({ name: father, gender: 'male', childId: personId })
          const s = await add({ name: son, gender: 'male', parentId: f.card.personId })
          const m = await add({ name: mother, gender: 'female', childId: personId, certainty: 'unconfirmed' })
          const u = await add({ name: unknown })
          const pair = { treeId, parentId: f.card.personId, childId: u.card.personId }
          const link = (data, status) => request(context, origin, '/api/tree/links', { data, status })
          const pending = await link({ ...pair, certainty: 'unconfirmed' })
          assert.deepEqual(await link(pair), pending)
          assert.deepEqual(await link({ ...pair, certainty: 'unconfirmed', role: 'primary' }), pending)
          assert.deepEqual(await link({ ...pair, certainty: 'confirmed' }, 409), { code: 'link_facts_conflict' })
          assert.equal(f.link.certainty, 'confirmed')
          assert.equal(f.link.role, 'primary')
          assert.equal(s.link.certainty, 'confirmed')
          assert.equal(m.link.certainty, 'unconfirmed')
          assert.equal(pending.certainty, 'unconfirmed')
          saved = await readTree(context, origin)
          assert.equal(saved.links.length, 4)
          assert.equal(saved.cards.length, 5)
          assert.equal(saved.marriages.length, 0)
          assert.deepEqual(saved.links.filter(edge => edge.childId === s.card.personId), [s.link])
          assert.equal(psql('SELECT count(*) FROM parent_links'), '4')
          storage = await context.storageState()
          result('write statuses 200 for creation, linking and both retries; conflict 409 link_facts_conflict; 5 cards, 4 links, 0 marriages; second child has 1 parent')
        } finally {
          await context.close()
        }
      })
      await withFixture('site', socket, async origin => {
        assert.notEqual(origin, firstOrigin)
        const { context, page } = await openPage(browser, origin, storage)
        try {
          assert.deepEqual(await readTree(context, origin), saved)
          await portrait(page, own).click()
          await expect(label(page, father + ' · Отец')).toBeVisible()
          await expect(label(page, son + ' · Брат')).toBeVisible()
          await expect(label(page, /Проба Ива · Мать.*Не подтверждено/)).toBeVisible()
          await expect(label(page, /Проба Лён · Брат или сестра.*Не подтверждено/)).toBeVisible()
          await expect(page.locator('path[data-certainty="unconfirmed"][stroke-dasharray="5 4"]')).toHaveCount(2)
          await label(page, son + ' · Брат').click()
          await expect(label(page, father + ' · Отец')).toBeVisible()
          await expect(label(page, own + ' · Брат или сестра')).toBeVisible()
          await expect(label(page, /Проба Ива/)).toHaveCount(0)
          await label(page, father + ' · Отец').click()
          await expect(label(page, son + ' · Сын')).toBeVisible()
          await expect(label(page, own + ' · Ребёнок')).toBeVisible()
          await expect(label(page, /Проба Лён · Ребёнок.*Не подтверждено/)).toBeVisible()
          result('new Go process and fresh browser context kept exact tree and rendered father, mother, brother, child/son, neutral sibling and isolated uncertainty')
        } finally {
          await context.close()
        }
      })
    })
    assert.equal(existsSync(socketDir), false)
    result('PostgreSQL stopped and its private directory removed')
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
