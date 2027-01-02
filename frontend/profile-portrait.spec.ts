import { test, expect, type Route } from '@playwright/test'
const origin='https://portrait-profile.test',storage='https://portrait-storage.test'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMQAAAABJRU5ErkJggg==','base64')
type Portrait={state:'manual'|'cleared',materialId?:string,thumbnailUrl?:string}
type Card={id:string,personId:string,name:string,variants:string[],revision:number,portrait?:Portrait}
const photo=(id:string):Portrait=>({state:'manual',materialId:id,thumbnailUrl:storage+'/'+id+'-thumb'})
const root='/api/tree/cards/ca/portrait'

test('FT-005 W5 · upload, lost replacement response, A→B→A, original by request, clear and current invitation preview',async({page})=>{
  const a:Card={id:'ca',personId:'a',name:'Али',variants:[],revision:1}
  const b:Card={id:'cb',personId:'b',name:'Бахром',variants:[],revision:1,portrait:photo('other')}
  const family={treeId:'family',personId:'a',cards:[a,b],links:[{parentId:'a',childId:'b',role:'primary',certainty:'confirmed'}],marriages:[]}
  let reservationCount=0,putCount=0,originalCount=0,inviteCount=0
  const receipts=new Map<string,{materialId:string,appliedRevision:number}>()
  let holdFirstThumb:Route|undefined
  let holdReplacement:Route|undefined
  let replacementReceipt=''
  let firstThumbHeld=false
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname
    if(url.origin===storage){
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,PUT,OPTIONS','Access-Control-Allow-Headers':'content-type,if-none-match,x-amz-checksum-sha256'}})
      if(req.method()==='PUT'){putCount++;expect(req.headers()['cookie']).toBeUndefined();expect(req.postDataBuffer()).toEqual(png);return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':origin}})}
      if(p==='/first-thumb'&&!firstThumbHeld){firstThumbHeld=true;holdFirstThumb=route;return}
      return route.fulfill({body:png,contentType:'image/png',headers:{'Access-Control-Allow-Origin':origin}})
    }
    if(url.origin!==origin)return route.abort()
    if(!p.startsWith('/api/'))return route.fulfill({path:'dist-stage'+(p==='/'?'/index.html':p)})
    if(p==='/api/tree')return route.fulfill({json:{tree:family}})
    if(p==='/api/tree/cards/ca'||p==='/api/tree/cards/cb')return route.fulfill({json:{card:p.endsWith('/ca')?a:b}})
    if(p===root+'/uploads'){
      reservationCount++;const body=req.postDataJSON();expect(body).toMatchObject({treeId:'family',viewerPersonId:'a',revision:a.revision,size:png.length,contentType:'image/png'})
      if(reservationCount===2)replacementReceipt=body.uploadId
      return route.fulfill({json:{uploadId:body.uploadId,uploadUrl:storage+'/put',headers:{'If-None-Match':'*'}}})
    }
    if(p.startsWith(root+'/uploads/')&&p.endsWith('/confirm')){
      const id=p.split('/').at(-2)!
      if(receipts.has(id))return route.fulfill({json:{...receipts.get(id),card:a}})
      const materialId=reservationCount===1?'first':'second';a.revision++;a.portrait=photo(materialId)
      receipts.set(id,{materialId,appliedRevision:a.revision})
      if(materialId==='second'){expect(id).toBe(replacementReceipt);holdReplacement=route;return}
      return route.fulfill({json:{...receipts.get(id),card:a}})
    }
    if(p===root+'/original'){originalCount++;return route.fulfill({json:{url:storage+'/current-original'}})}
    if(p===root+'/clear'){expect(req.postDataJSON()).toEqual({treeId:'family',viewerPersonId:'a',revision:a.revision});a.revision++;a.portrait={state:'cleared'};return route.fulfill({json:{card:a}})}
    if(p===root)return route.fulfill({json:{revision:a.revision,portrait:a.portrait}})
    if(p==='/api/tree/invitations/preview'){inviteCount++;return route.fulfill({json:{inviterName:a.name,...(a.portrait?.state==='manual'?{thumbnailUrl:a.portrait.thumbnailUrl}:{})}})}
    if(p.endsWith('/private-photos'))return route.fulfill({json:{photos:[]}})
    if(p==='/api/tree/kinship')return route.fulfill({json:{kind:'unknown',nodes:[],steps:[]}})
    if(p==='/api/tree/relatives'||p==='/api/access/invitations')return route.fulfill({json:[]})
    if(p==='/api/access/palette')return route.fulfill({json:{palette:'honey'}})
    return route.fulfill({status:204})
  })
  await page.goto(origin+'/?treeId=family&cardId=ca')
  const panel=page.getByRole('region',{name:'Карточка человека'})
  const section=page.getByRole('region',{name:'Портрет человека'})
  const image=section.locator('.portrait-frame img')
  const header=panel.locator('header')
  await expect(section).toBeVisible();await expect(image).toHaveCount(0)
  const before=await header.boundingBox();expect(before).not.toBeNull()
  await section.getByLabel('Загрузить портрет').setInputFiles({name:'first.png',mimeType:'image/png',buffer:png})
  await expect.poll(()=>!!holdFirstThumb).toBe(true)
  await expect(header).toContainText('Али')
  expect((await header.boundingBox())?.y).toBe(before?.y)
  await holdFirstThumb!.fulfill({body:png,contentType:'image/png',headers:{'Access-Control-Allow-Origin':origin}})
  await expect(image).toBeVisible();expect(originalCount).toBe(0)
  await section.getByRole('button',{name:'Открыть оригинал портрета'}).click();await expect(section.getByRole('img',{name:'Оригинал портрета человека'})).toBeVisible();expect(originalCount).toBe(1)
  await section.getByRole('button',{name:'Закрыть оригинал'}).click()
  await section.getByLabel('Заменить портрет').setInputFiles({name:'second.png',mimeType:'image/png',buffer:png})
  await expect.poll(()=>!!holdReplacement).toBe(true)
  await expect(image).toBeVisible() // previous confirmed image remains during write
  await panel.getByRole('button',{name:'Бахром',exact:true}).click();await expect(header).toContainText('Бахром');await expect(image).toBeVisible()
  await holdReplacement!.abort('failed') // server commit already recorded; client loses response
  await page.goBack();await expect(header).toContainText('Али')
  await expect(section.getByRole('button',{name:'Проверить сохранение портрета'})).toBeVisible()
  await section.getByRole('button',{name:'Проверить сохранение портрета'}).click()
  await expect(section.getByText('Текущее состояние портрета подтверждено.')).toBeVisible()
  expect([reservationCount,putCount]).toEqual([2,2])
  const treeImage=page.locator('button[data-person=a] img')
  await expect(treeImage).toBeVisible()
  // Invitation must render only the current server-selected thumbnail, not the prior receipt or private photo.
  await page.evaluate(()=>{location.hash='portrait-preview'})
  const preview=page.getByRole('article',{name:'Приглашение в дерево'})
  await expect(preview.getByRole('img',{name:'Фото пригласившего'})).toHaveAttribute('src',storage+'/second-thumb')
  await preview.getByRole('button',{name:'Закрыть'}).click()
  await expect(panel).toBeVisible()
  await section.getByRole('button',{name:'Снять портрет'}).click()
  await expect(image).toHaveCount(0);await expect(treeImage).toHaveCount(0)
  await page.evaluate(()=>{location.hash='portrait-preview-again'})
  await expect(preview).toContainText('Али');await expect(preview.getByRole('img')).toHaveCount(0);expect(inviteCount).toBe(2)
})

test('FT-005 W5 · истёкший URL обновляется scoped GET той же ревизии, запоздалый снимок не откатывает',async({page})=>{
 const old=storage+'/thumb?X-Amz-Date=20270102T120000Z&X-Amz-Expires=300'
 const fresh=storage+'/thumb?X-Amz-Date=20270102T120600Z&X-Amz-Expires=300'
 const newest=storage+'/thumb?X-Amz-Date=20270102T121200Z&X-Amz-Expires=300'
 const first:Card={id:'ca',personId:'a',name:'Али',variants:[],revision:3,portrait:{state:'manual',materialId:'m',thumbnailUrl:old}}
 const family={treeId:'family',personId:'a',cards:[first],links:[],marriages:[]}
 let scoped=0,latest=fresh,treeURL=old
 const imageRequests:string[]=[]
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url()),p=u.pathname
  if(u.origin===storage){
   imageRequests.push(u.href)
   if(u.href===old)return route.fulfill({status:403,headers:{'Access-Control-Allow-Origin':origin}})
   return route.fulfill({body:png,contentType:'image/png',headers:{'Access-Control-Allow-Origin':origin}})
  }
  if(u.origin!==origin)return route.abort()
  if(!p.startsWith('/api/'))return route.fulfill({path:'dist-stage'+(p==='/'?'/index.html':p)})
  if(p==='/api/tree')return route.fulfill({json:{tree:{...family,cards:[{...first,portrait:{...first.portrait,thumbnailUrl:treeURL}}]}}})
  if(p==='/api/tree/cards/ca'){
   expect(u.searchParams.get('treeId')).toBe('family')
   expect(u.searchParams.get('viewerPersonId')).toBe('a')
   scoped++
   return route.fulfill({json:{card:{...first,portrait:{...first.portrait,thumbnailUrl:latest}}}})
  }
  if(p==='/api/tree/invitations/preview')return route.fulfill({status:409,json:{code:'already_member'}})
  if(p==='/api/tree/relatives'||p==='/api/access/invitations')return route.fulfill({json:[]})
  if(p==='/api/access/palette')return route.fulfill({json:{palette:'honey'}})
  return route.fulfill({status:204})
 })
 await page.goto(origin)
 const treeImage=page.locator('button[data-person=a] img')
 await expect(treeImage).toBeVisible()
 expect(scoped).toBe(1)
 expect(imageRequests).toEqual([old,fresh])
 // Returning from invitation obtains a newer descriptor at the same revision.
 treeURL=newest
 await page.evaluate(()=>{location.hash='fixture'})
 await expect(page.locator('.invitation-preview')).toBeVisible()
 await page.getByRole('button',{name:'Закрыть',exact:true}).click()
 await expect(treeImage).toBeVisible()
 expect(imageRequests.at(-1)).toBe(newest)
 // An older tree snapshot is delivered after the refreshed descriptor.
 treeURL=old
 await page.evaluate(()=>{location.hash='fixture'})
 await expect(page.locator('.invitation-preview')).toBeVisible()
 await page.getByRole('button',{name:'Закрыть',exact:true}).click()
 await expect(treeImage).toBeVisible()
 expect(imageRequests.at(-1)).toBe(newest)
 expect(imageRequests.filter(u=>u===old)).toHaveLength(1)
})
