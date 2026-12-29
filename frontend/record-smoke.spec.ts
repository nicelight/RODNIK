import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { test, expect, type Browser, type Page } from '@playwright/test'

// Both commands print one line when ready. Observe exit even on startup failure.
function start(command: string, ...args: string[]) {
  const child = spawn(command, args, { cwd: '..', stdio: ['pipe', 'pipe', 'inherit'] })
  const closed = new Promise(resolve => child.once('close', (code, signal) => resolve(signal ?? code)))
  const ready = new Promise<string>((resolve, reject) => {
    child.on('error', reject)
    createInterface({ input: child.stdout }).once('line', resolve)
    closed.then(result => reject(new Error(`${command} exited before ready: ${result}`)))
  })
  return { child, ready, closed }
}

async function withServer(browser: Browser, directory: string, check: (page: Page) => Promise<void>) {
  const server = start('./backend/rodnik', '-local-test', directory)
  try {
    const address = await server.ready
    console.log('Go', server.child.pid, address, directory)
    const context = await browser.newContext({ baseURL: address, viewport: { width: 360, height: 740 } })
    try {
      const page = await context.newPage()
      page.setDefaultTimeout(5000)
      await page.goto('/')
      await check(page)
    } finally {
      await context.close()
    }
  } finally {
    server.child.kill('SIGTERM')
    const result = await server.closed
    console.log('Go', server.child.pid, result)
    expect(result).toBe('SIGTERM')
  }
}

async function displayedRecord(page: Page) {
  const [id, value] = [page.locator('dd').first(), page.locator('dd').nth(1)]
  await expect(id).toBeVisible()
  await expect(value).toBeVisible()
  return { id: await id.innerText(), value: await value.innerText() }
}

test('REQ-000 · Чтение на экране после перезапуска Go', async ({ browser }) => {
  const postgres = start('go', '-C', 'backend', 'run', './cmd/testpostgres')
  let directory: string | undefined
  try {
    directory = await postgres.ready
    const value = `Проверка ${randomUUID()}`
    let id = ''
    await withServer(browser, directory, async page => {
      const input = page.getByLabel('Тестовое значение')
      await expect(input).toBeVisible()
      await input.fill(value)
      const [response] = await Promise.all([
        page.waitForResponse('/_test/records'),
        page.getByRole('button', { name: 'Сохранить' }).click(),
      ])
      expect(response.request().method()).toBe('POST')
      expect(response.status()).toBe(201)
      const saved = await displayedRecord(page)
      console.log('POST 201', saved)
      expect(saved).toEqual(await response.json())
      expect(saved.value).toBe(value)
      expect(saved.id).not.toBe('')
      id = saved.id
    })

    await withServer(browser, directory, async page => {
      await page.getByLabel('ID записи').fill(id)
      const [response] = await Promise.all([
        page.waitForResponse('/_test/records/' + encodeURIComponent(id)),
        page.getByRole('button', { name: 'Открыть' }).click(),
      ])
      expect(response.request().method()).toBe('GET')
      expect(response.status()).toBe(200)
      const loaded = await displayedRecord(page)
      console.log('GET 200', loaded)
      expect(loaded).toEqual(await response.json())
      expect(loaded).toEqual({ id, value })

      await page.getByLabel('ID записи').fill('missing')
      await page.getByRole('button', { name: 'Открыть' }).click()
      await expect(page.getByRole('alert')).toContainText('Запись не найдена')
      await expect(page.locator('dd')).toHaveCount(0)
    })
  } finally {
    postgres.child.stdin.end()
    const code = await postgres.closed
    expect(code).toBe(0)
    if (directory) expect(existsSync(directory)).toBe(false)
    console.log('testpostgres exit', code, 'cleaned', directory)
  }
})
