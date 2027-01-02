import { test, expect } from '@playwright/test'

const origin='https://profile-private.test'
const storage='https://storage-private.test'
const family={treeId:'family',personId:'a',links:[],marriages:[],cards:[
  {id:'ca',personId:'a',name:'Али',variants:[],revision:1},
  {id:'cb',personId:'b',name:'Бахром',variants:[],revision:1},
]}
const photosPath='/api/tree/cards/ca/private-photos'
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMQAAAABJRU5ErkJggg==','base64')

test('FT-005 W4 · own site photos, lost response verifies same upload, another card has no private section', async ({page})=>{
  let originals=0, confirms=0, reservations=0, puts=0
  let uploadId=''
  let saved=false
  let otherPrivateRequests=0
  await page.route('**/*', async route=>{
    const request=route.request()
    const url=new URL(request.url())
    if(url.origin===storage){
      if(request.method()==='OPTIONS') return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,PUT,OPTIONS','Access-Control-Allow-Headers':'content-type,if-none-match,x-amz-checksum-sha256'}})
      if(request.method()==='PUT'){
        puts++
        expect(request.headers()['cookie']).toBeUndefined()
        expect(request.headers()['if-none-match']).toBe('*')
        expect(request.postDataBuffer()).toEqual(png)
        return route.abort('failed')
      }
      return route.fulfill({body:png,contentType:'image/png',headers:{'Access-Control-Allow-Origin':origin}})
    }
    if(url.origin!==origin) return route.abort()
    if(!url.pathname.startsWith('/api/')) return route.fulfill({path:'dist-stage'+(url.pathname==='/'?'/index.html':url.pathname)})
    if(url.pathname==='/api/tree') return route.fulfill({json:{tree:family}})
    if(url.pathname==='/api/tree/cards/ca') return route.fulfill({json:{card:family.cards[0]}})
    if(url.pathname==='/api/tree/cards/cb') return route.fulfill({json:{card:family.cards[1]}})
    if(url.pathname.startsWith('/api/tree/cards/cb/private-photos')) {otherPrivateRequests++;return route.fulfill({status:403})}
    if(url.pathname===photosPath){
      expect(url.searchParams.get('treeId')).toBe('family')
      expect(url.searchParams.get('viewerPersonId')).toBe('a')
      return route.fulfill({json:{photos:[{id:'old',thumbnailUrl:storage+'/old-thumb'},...(saved?[{id:'new',thumbnailUrl:storage+'/new-thumb'}]:[])]}})
    }
    if(url.pathname===photosPath+'/old') {
      originals++
      return route.fulfill({json:{url:storage+'/old-original'}})
    }
    if(url.pathname===photosPath+'/uploads') {
      reservations++
      const body=request.postDataJSON()
      uploadId=body.uploadId
      expect(body).toMatchObject({treeId:'family',viewerPersonId:'a',size:png.length,contentType:'image/png'})
      return route.fulfill({json:{uploadId,uploadUrl:storage+'/put',headers:{'If-None-Match':'*','x-amz-checksum-sha256':'checksum'}}})
    }
    if(url.pathname===photosPath+'/uploads/'+uploadId+'/confirm'){
      confirms++
      if(confirms===1) return route.fulfill({status:409})
      saved=true
      return route.fulfill({json:{materialId:'new'}})
    }
    if(url.pathname==='/api/tree/relatives' || url.pathname==='/api/access/invitations') return route.fulfill({json:[]})
    if(url.pathname==='/api/access/palette') return route.fulfill({json:{palette:'honey'}})
    return route.fulfill({status:204})
  })
  await page.goto(origin+'/?treeId=family&cardId=ca')
  const section=page.getByRole('region',{name:'Скрытые личные фотографии'})
  await expect(section).toBeVisible()
  await expect(section.getByRole('button',{name:'Открыть фото 1'})).toBeVisible()
  expect(originals).toBe(0)
  await section.getByRole('button',{name:'Открыть фото 1'}).click()
  await expect(section.getByRole('img',{name:'Оригинал скрытого фото'})).toBeVisible()
  expect(originals).toBe(1)
  await section.getByRole('button',{name:'Закрыть фото'}).click()
  await section.getByLabel('Добавить скрытое фото').setInputFiles({name:'p.png',mimeType:'image/png',buffer:png})
  await expect(section.getByRole('button',{name:'Проверить отправку'})).toBeVisible()
  await expect(section.getByLabel('Добавить скрытое фото')).toBeDisabled()
  await section.getByRole('button',{name:'Проверить отправку'}).click()
  await expect(section.getByRole('button',{name:'Открыть фото 2'})).toBeVisible()
  expect([reservations,puts,confirms]).toEqual([1,1,2])
  await page.goto(origin+'/?treeId=family&cardId=cb')
  await expect(page.getByRole('region',{name:'Карточка человека'})).toContainText('Бахром')
  await expect(section).toHaveCount(0)
  expect(otherPrivateRequests).toBe(0)
})
