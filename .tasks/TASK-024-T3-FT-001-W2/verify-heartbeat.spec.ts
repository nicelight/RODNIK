import { expect, test } from '@playwright/test'

test('FT-001-AC-018 • границы таймера и отсутствие отправок из админки', async ({page,browser}) => {
  const origin = 'https://127.0.0.1:42424'
  await page.setViewportSize({width:360,height:740})
  await page.clock.install({ time:new Date('2027-02-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2027-02-01T00:01:00Z'))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin!==origin) return route.abort()
    const p=url.pathname
    if (/^\/assets\/[\w.-]+$/.test(p)) return route.fulfill({path:'dist-stage'+p})
    return route.fulfill({path:'dist-stage/index.html'})
  })
  await page.addInitScript(() => {
    const calls:any[]=[]
    Object.assign(window, { calls })
    let start = 0
    window.fetch = async (input,init) => {
      const path = String(input)
      if (path==="/api/access/session") start = Date.now()
      if (path==='/api/tree') return Response.json({tree:null})
      if (path==='/api/access/heartbeat') {
        calls.push([Date.now()-start,init?.method,new Headers(init?.headers).get('X-Rodnik'),init?.body===undefined])
        if (calls.length===2) throw new Error('synthetic offline')
        if (calls.length===3) return new Response(null,{status:401})
      }
      return new Response(null,{status:204})
    }
  })
  const calls=()=>page.evaluate(()=>(window as any).calls)
  await page.goto(origin+'/admin')
  await expect(page.getByText('Статистика')).toBeVisible()
  await page.clock.runFor(600001)
  expect(await calls()).toEqual([])
  console.log(browser.version(),page.viewportSize(),origin,'mock admin after 600001 ms',await calls())
  await page.goto(origin)
  await expect(page.getByLabel('Как вас зовут?')).toBeVisible()
  const beat=(ms:number)=>[ms,'POST','1',true]
  expect(await calls()).toEqual([beat(0)])
  for(const tick of [1,2]){
    await page.clock.runFor(299999)
    expect(await calls()).toHaveLength(tick)
    await page.clock.runFor(1)
    expect((await calls())[tick]).toEqual(beat(tick*300000))
  }
  await page.clock.runFor(600001)
  expect(await calls()).toHaveLength(3)
  console.log('user after 1200001ms: 204, offline, 401 then no further POST',await calls())
})
