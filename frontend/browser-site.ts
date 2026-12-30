import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { expect } from '@playwright/test'

export async function run(binary: string, socket: string, check: (address: string) => Promise<void | string>, admin?: { ADMIN_LOGIN: string, ADMIN_PASSWORD: string, COUNTS_TIME?: string, LIST_SIZE?: string, STAGE_LOGINS?: string, STAGE_PASSWORD?: string }, expectedAccounts = 1) {
  const counts = admin?.COUNTS_TIME !== undefined
  const child = spawn(binary, ['-test.run', counts ? '^TestCountsBrowser$' : admin ? '^TestAdminBrowser$' : socket ? '^TestBrowserSite$' : '^TestBrowserCluster$'], {
    cwd: '../backend/access',
    env: { ...process.env, STAGE_LOGINS: '', STAGE_PASSWORD: '', TELEGRAM_CLIENT_ID: '', ...admin, RODNIK_BROWSER_TEST: counts ? 'counts' : admin ? 'admin' : socket ? 'site' : 'cluster', RODNIK_TEST_SOCKET: socket, RODNIK_TEST_EXPECT_ACCOUNTS: String(expectedAccounts) },
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const closed = new Promise(resolve => child.once('close', resolve))
  let expected: string | void = undefined
  try {
    const ready = new Promise<string>((resolve, reject) => {
      child.on('error', reject)
      createInterface({ input: child.stdout }).once('line', resolve)
      closed.then(() => reject(new Error('Test process stopped before ready')))
    })
    expected = await check(await ready)
  } finally {
    child.stdin.end(expected ?? '')
    expect(await closed).toBe(0)
  }
}

