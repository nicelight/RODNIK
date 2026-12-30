import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { run } from './browser-site'

for (const mobile of [true, false]) test('FT-002-AC-006 · Предпросмотр, отмена и отзыв ' + (mobile ? 'mobile' : 'wide'), async ({ browser }, info) => {
  test.setTimeout(90000)
  const binary = info.outputPath('access.test')
  execFileSync('go',['-C','backend','test','-c','-o',binary,'./access'],{cwd:'..'})
  let socket=''
  await run(binary,'',async directory=>{
    socket=directory
    await run(binary,directory,async address=>{
      const sql=(query:string)=>execFileSync('psql',['-XAt','-v','ON_ERROR_STOP=1','-h',directory,'-p','5432','-d','postgres','-c',query],{encoding:'utf8'}).trim()
      expect(sql('SHOW data_directory')).toBe(directory+'/data')
      sql(`INSERT INTO accounts(id,telegram_id) OVERRIDING SYSTEM VALUE VALUES(999,987654);
       INSERT INTO family_trees VALUES ('family');
       INSERT INTO people VALUES('lola'),('parent'),('grand');
       INSERT INTO cards(id,tree_id,person_id,name,gender,thumbnail_key) VALUES
       ('l','family','lola','Лола','female','preview-fixture-sender'),
       ('p','family','parent','Родитель',NULL,NULL),
       ('g','family','grand','Дедушка','male','private-target');
       INSERT INTO parent_links VALUES('family','grand','parent'),('family','parent','lola');
       INSERT INTO tree_memberships VALUES(999,'family');
       INSERT INTO tree_bindings VALUES(999,'family','lola');
       INSERT INTO invitations(id,purpose,tree_id,card_id,person_id,sender_id,token_hash) VALUES
       ('preview','tree','family','g','grand',999,sha256('fixture-preview'::bytea));`)
      const context=await browser.newContext({viewport:mobile?{width:360,height:740}:{width:1440,height:900},ignoreHTTPSErrors:true,hasTouch:mobile})
      try {
       await context.route('**/*',route=>{
        const u=new URL(route.request().url())
        if(u.origin===address)return route.continue()
        if(u.href==='https://thumbnail.invalid/sender.png')return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZ1sAAAAASUVORK5CYII=','base64')})
        return route.abort()
       })
       await context.addInitScript(()=>{
        Object.assign(window,{Telegram:{Login:{async auth(options:{nonce:string},done:(proof:object)=>void){
         if(window.location.hash)throw new Error('fragment not removed')
         const response=await fetch('/fake-login',{method:'POST',body:options.nonce})
         done({id_token:await response.text()})
        }}}})
       })
       const page=await context.newPage()
       const link=address+'/#fixture-preview'
       expect((await context.request.get(address+'/')).status()).toBe(200)
       expect((await context.request.head(address+'/')).status()).toBe(200)
       await page.goto(link)
       await expect(page.getByText('Войти через Telegram')).toBeVisible()
       expect(await page.evaluate(()=>window.location.hash==='')).toBe(true)
       await page.getByText('Войти через Telegram').click()
       await page.getByRole('button',{name:'Отмена',exact:true}).click()
       expect(sql("SELECT state FROM invitations WHERE id='preview'")).toBe('active')
       await page.getByText('Войти через Telegram').click()
       await page.getByRole('checkbox',{name:'Мне уже есть 14 лет'}).check()
       await page.getByText('Создать аккаунт').click()
       const preview=page.getByRole('article',{name:'Приглашение в дерево'})
       await expect(preview).toContainText('Ваша внучка Лола приглашает вас добавить себя в родословную вашей семьи. Она не ошиблась, вы её дед?')
       const photo=preview.getByRole('img',{name:'Фото пригласившего'})
       await expect(photo).toBeVisible()
       await expect(photo).toHaveAttribute('src','https://thumbnail.invalid/sender.png')
       await expect.poll(()=>photo.evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
       // The invitation preview does not grant membership or access to the tree.
       const family=await context.request.get(address+'/api/tree')
       expect(family.status()).toBe(200)
       expect((await family.json()).tree).toBeNull()
       await expect(page.getByLabel('Как вас зовут?')).toHaveCount(0)
       await preview.getByRole('button',{name:'Закрыть'}).click()
       await expect(preview).toHaveCount(0)
       expect(sql("SELECT state FROM invitations WHERE id='preview'")).toBe('active')
       expect(sql("SELECT count(*) FROM tree_memberships")).toBe('1')
       sql("UPDATE cards SET gender=NULL,thumbnail_key=NULL WHERE id='l'")
       const originalDocument = await page.evaluateHandle(() => document)
       let previewRequests = 0
       page.on('request', request => {
         if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/tree/invitations/preview') previewRequests++
       })
       await page.goto(link)
       await expect(preview).toContainText('Лола приглашает вас добавить себя в родословную вашей семьи. Это приглашение для вас?')
       expect(await originalDocument.evaluate(doc => doc === document && !location.hash)).toBe(true)
       expect(previewRequests).toBe(1)
       await expect(preview.getByRole('img')).toHaveCount(0)
       await page.evaluate(()=>{const channel=new BroadcastChannel('rodnik-logout');channel.postMessage('login');channel.close()})
       await expect(preview).toHaveCount(0)
       sql("UPDATE invitations SET state='revoked' WHERE id='preview'")
       await page.goto(link)
       await expect(preview).toContainText('Приглашение недоступно.')
       await expect(preview.getByRole('img')).toHaveCount(0)
      }finally{await context.close()}
    },undefined,2)
  })
  expect(existsSync(socket)).toBe(false)
})
