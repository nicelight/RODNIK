const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { execFileSync, spawn } = require('node:child_process')
const { once } = require('node:events')
const { existsSync } = require('node:fs')
const { resolve } = require('node:path')
const { createInterface } = require('node:readline')
const { chromium, expect } = require(resolve('frontend/node_modules/@playwright/test'))

async function fixture(mode, socket, use) {
  const name = mode === 'cluster' ? 'TestBrowserCluster' : 'TestBrowserSite'
  const processRef = spawn(process.argv[2], ['-test.run', '^' + name + '$'], {
    cwd: 'backend/access',
    env: { ...process.env, RODNIK_BROWSER_TEST: mode, RODNIK_TEST_SOCKET: socket, RODNIK_TEST_EXPECT_ACCOUNTS: '2' },
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const closed = once(processRef, 'close')
  const lines = createInterface({ input: processRef.stdout })
  try {
    const address = await Promise.race([
      once(lines, 'line').then(([line]) => line),
      closed.then(([code]) => { throw Error(name + ' exited before ready: ' + code) }),
    ])
    assert.match(address, mode === 'cluster' ? /^\/tmp\/rodnik-[0-9]+$/ : /^https:\/\/127\.0\.0\.1:[0-9]+$/)
    return await use(address, processRef.pid)
  } finally {
    lines.close()
    processRef.stdin.end()
    const [code] = await closed
    assert.equal(code, 0, name + ' exit')
  }
}

async function api(context, origin, path, method = 'GET', data) {
  const response = await context.request.fetch(origin + path, { method, data, headers: { 'X-Rodnik': '1' } })
  assert.equal(response.status(), 200, method + ' ' + path)
  return response.json()
}

function canonicalFamily(tree) {
  return { treeId: tree.treeId, cards: tree.cards, links: tree.links, marriages: tree.marriages }
}

async function main() {
  const browser = await chromium.launch()
  const options = { viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true, serviceWorkers: 'block' }
  const key = randomUUID()
  let clusterDir
  const formerContext = async () => {
    const context = await browser.newContext(options)
    await context.addCookies([{ name: '__Host-rodnik-session', value: key, domain: '127.0.0.1', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }])
    return context
  }
  console.log('Chromium ' + browser.version() + ' viewport 1280x900')
  try {
    await fixture('cluster', '', async socket => {
      clusterDir = socket
      const sql = input => execFileSync('psql', ['-XqAt', '-v', 'ON_ERROR_STOP=1', '-h', socket, '-p', '5432', '-d', 'postgres'], { input, encoding: 'utf8' }).trim()
      assert.equal(sql('SHOW data_directory;'), socket + '/data')
      assert.equal(sql('SHOW listen_addresses;'), '')
      const snapshot = () => JSON.parse(sql(`SELECT json_build_object(
        'memberships', (SELECT json_agg(m ORDER BY account_id,tree_id) FROM tree_memberships m),
        'bindings', (SELECT json_agg(b ORDER BY account_id,tree_id) FROM tree_bindings b),
        'links', (SELECT json_agg(l ORDER BY tree_id,parent_id,child_id) FROM parent_links l),
        'marriages', (SELECT json_agg(m ORDER BY id) FROM marriages m));`))
      let persisted, saved, login, firstServer
      await fixture('site', socket, async (origin, pid) => {
        firstServer = { origin, pid }
        const owner = await browser.newContext(options)
        const former = await formerContext()
        try {
          await owner.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
          await owner.addInitScript(() => {
            window.Telegram = { Login: { async auth({ nonce }, done) {
              const response = await fetch('/fake-login', { method: 'POST', body: nonce })
              done({ id_token: await response.text() })
            } } }
          })
          const page = await owner.newPage()
          await page.goto(origin)
          await page.getByRole('button', { name: 'Войти через Telegram', exact: true }).click()
          await page.getByRole('checkbox', { name: 'Мне уже есть 14 лет' }).check()
          await page.getByRole('button', { name: 'Создать аккаунт', exact: true }).click()
          await page.getByLabel('Как вас зовут?').fill('Проба Север')
          await page.getByRole('button', { name: 'Начать дерево', exact: true }).click()
          await expect(page.getByRole('article', { name: 'Ваша карточка' })).toBeVisible()
          const { treeId, personId } = (await api(owner, origin, '/api/tree')).tree
          assert.match(treeId, /^[0-9a-f-]{36}$/)
          assert.match(personId, /^[0-9a-f-]{36}$/)
          sql(`BEGIN;
            INSERT INTO people(id) VALUES ('former'),('second'),('child-a'),('child-b');
            INSERT INTO cards(id,tree_id,person_id,name)
              SELECT 'card-'||x.id,'${treeId}',x.id,x.name FROM (VALUES
                ('former','Проба Запад'),('second','Проба Восток'),('child-a','Проба Кедр'),('child-b','Проба Лён')
              ) x(id,name);
            INSERT INTO parent_links(tree_id,parent_id,child_id) VALUES
              ('${treeId}','${personId}','child-a'),('${treeId}','former','child-a'),
              ('${treeId}','${personId}','child-b'),('${treeId}','second','child-b');
            INSERT INTO accounts(telegram_id) VALUES (8333);
            INSERT INTO account_devices SELECT id,'site',sha256(id::text::bytea),TIMESTAMPTZ '2027-11-30 12:00+00'
              FROM accounts WHERE telegram_id=8333;
            INSERT INTO account_sessions SELECT sha256('${key}'::bytea),d.account_id,d.channel,d.device_hash,
              TIMESTAMPTZ '2027-11-30 12:00+00',TIMESTAMPTZ '2027-12-01 12:00+00',NULL
              FROM account_devices d JOIN accounts a ON a.id=d.account_id WHERE a.telegram_id=8333;
            INSERT INTO tree_memberships SELECT id,'${treeId}' FROM accounts WHERE telegram_id=8333;
            INSERT INTO tree_bindings SELECT id,'${treeId}','former' FROM accounts WHERE telegram_id=8333;
            COMMIT;`)
          const before = snapshot()
          assert.equal(before.memberships.length, 2)
          assert.equal(before.bindings.length, 2)
          assert.equal(before.links.length, 4)
          const create = other => api(owner, origin, '/api/tree/marriages', 'POST', { treeId, firstId: personId, secondId: other })
          const divorce = id => api(owner, origin, '/api/tree/marriages/' + id, 'PATCH', { treeId, active: false })
          const first = await create('former')
          const second = await create('second')
          assert.equal(first.active, true)
          assert.equal(second.active, true)
          assert.notEqual(first.id, second.id)
          assert.deepEqual(await divorce(first.id), { ...first, active: false })
          const renewed = await create('former')
          assert.equal(renewed.active, true)
          assert.notEqual(renewed.id, first.id)
          assert.deepEqual(await divorce(renewed.id), { ...renewed, active: false })
          const beforeBranch = snapshot()
          for (const field of ['memberships', 'bindings', 'links']) assert.deepEqual(beforeBranch[field], before[field])
          const newBranch = await api(former, origin, '/api/tree/cards', 'POST', { treeId, childId: 'former', name: 'Проба Ива' })
          const ownerTree = (await api(owner, origin, '/api/tree')).tree
          const formerTree = (await api(former, origin, '/api/tree')).tree
          assert.equal(ownerTree.personId, personId)
          assert.equal(formerTree.personId, 'former')
          assert.deepEqual(canonicalFamily(ownerTree), canonicalFamily(formerTree))
          assert(ownerTree.cards.some(card => card.id === newBranch.card.id))
          assert.equal(ownerTree.links.length, 5)
          assert.deepEqual(ownerTree.marriages.toSorted((a, b) => a.id.localeCompare(b.id)),
            [{ ...first, active: false }, second, { ...renewed, active: false }].toSorted((a, b) => a.id.localeCompare(b.id)))
          persisted = snapshot()
          assert.deepEqual(persisted.memberships, before.memberships)
          assert.deepEqual(persisted.bindings, before.bindings)
          assert.equal(persisted.links.length, 5)
          assert.equal(persisted.marriages.length, 3)
          saved = [ownerTree, formerTree]
          login = await owner.storageState()
          console.log('Before restart: HTTP 200, both members read 3 marriage IDs/states, 6 cards and 5 links. Divorce and remarriage preserved 4 original links, 2 memberships and 2 bindings.')
          console.log('Go before restart pid=' + pid + ' address=' + origin)
        } finally {
          await former.close()
          await owner.close()
        }
      })
      await fixture('site', socket, async (origin, pid) => {
        assert.notEqual(pid, firstServer.pid)
        assert.notEqual(origin, firstServer.origin)
        const owner = await browser.newContext({ ...options, storageState: login })
        const former = await formerContext()
        try {
          assert.deepEqual((await api(owner, origin, '/api/tree')).tree, saved[0])
          assert.deepEqual((await api(former, origin, '/api/tree')).tree, saved[1])
          assert.deepEqual(snapshot(), persisted)
          console.log('Go after restart pid=' + pid + ' address=' + origin)
          console.log('After restart: both fresh contexts read HTTP 200 with identical tree, both person bindings, 3 marriage IDs/statuses, 6 cards and 5 links. Identical SQL rows: 3 marriages, 5 links, 2 memberships, 2 bindings.')
        } finally {
          await former.close()
          await owner.close()
        }
      })
    })
    assert.equal(existsSync(clusterDir), false)
    console.log('Disposable PostgreSQL stopped and removed')
  } finally {
    await browser.close()
  }
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
