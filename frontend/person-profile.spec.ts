import { test, expect } from '@playwright/test'
const origin = 'https://profile.test'
const tree = { treeId: 'family', personId: 'a', links: [{parentId:'a',childId:'b',role:'primary',certainty:'confirmed'}], marriages: [], cards: [
  { id: 'ca', personId: 'a', name: 'Али', variants: ['Ali'], revision: 1 },
  { id: 'cb', personId: 'b', name: 'Бахром', variants: [], revision: 1 },
] }
test('FT-005 W1 · прямой адрес, защищённый GET и подтверждённая правка', async ({ page }) => {
  const family = structuredClone(tree)
  await page.addInitScript(()=>{
    const handlers=new Set<()=>void>()
    Object.assign(window,{Telegram:{WebApp:{BackButton:{show(){},hide(){},onClick(f:()=>void){handlers.add(f)},offClick(f:()=>void){handlers.delete(f)}}}},
      pressTelegramBack:()=>{for(const f of [...handlers])f()}})
  })
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) return route.abort()
    if (!url.pathname.startsWith('/api/')) return route.fulfill({ path: 'dist-stage' + (url.pathname === '/' ? '/index.html' : url.pathname) })
    if (url.pathname === '/api/tree') return route.fulfill({ json: { tree: family } })
    if (url.pathname === '/api/tree/cards/ca') {
      if (route.request().method() === 'GET') {
        expect(url.searchParams.get('viewerPersonId')).toBe('a')
        expect(url.searchParams.get('treeId')).toBe('family')
        return route.fulfill({ json: { card: family.cards[0] } })
      }
      expect(route.request().postDataJSON()).toEqual({ revision: 1, treeId: 'family', viewerPersonId: 'a', name: 'Алишер' })
      family.cards[0] = { ...family.cards[0], revision: 2, name: 'Алишер' }
      return route.fulfill({ json: { revision: 2, card: family.cards[0] } })
    }
    if (url.pathname === '/api/tree/cards/absent') return route.fulfill({ status: 404 })
    if (url.pathname === '/api/tree/cards/cb') return route.fulfill({ json: { card: family.cards[1] } })
    if (url.pathname === '/api/tree/invitations/preview') return route.fulfill({status:409,json:{code:'already_member'}})
    if (url.pathname === '/api/tree/cards/ca/private-photos') return route.fulfill({json:{photos:[]}})
    if (url.pathname === '/api/tree/relatives' || url.pathname === '/api/access/invitations') return route.fulfill({ json: [] })
    if (url.pathname === '/api/access/palette') return route.fulfill({ json: { palette: 'honey' } })
    return route.fulfill({ status: 204 })
  })
  await page.goto(origin + '/?treeId=family&cardId=ca')
  const panel = page.getByRole('region', { name: 'Карточка человека' })
  await expect(panel).toContainText('Ali')
  await panel.getByRole('button', { name: 'Уточнить имя' }).click()
  await panel.getByLabel('Имя в карточке').fill('Алишер')
  await panel.getByRole('button', { name: 'Сохранить имя' }).click()
  await expect(panel).toContainText('Алишер')
  await panel.getByRole('button', { name: 'Закрыть' }).click()
  await expect(panel).toHaveCount(0)
  await expect(page).toHaveURL(origin + '/')
  await expect(page.locator('button[data-person=a]')).toHaveAccessibleName('Алишер')
  await page.getByRole('button', { name: 'Карточка', exact: true }).click()
  await expect(panel).toContainText('Алишер')
  await panel.getByRole('button', { name: 'Бахром', exact: true }).click()
  await expect(panel).toContainText('Бахром')
  await expect(page).toHaveURL(/cardId=cb/)
  await page.goBack()
  await expect(panel).toContainText('Алишер')
  await page.getByRole('button', { name: 'Настройки', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(panel).toBeVisible()
  await page.evaluate(()=>{location.hash='fixture'})
  await expect(page.locator('.invitation-preview')).toBeVisible()
  await expect(panel).toHaveCount(0)
  await page.evaluate(()=>(window as unknown as {pressTelegramBack:()=>void}).pressTelegramBack())
  await expect(page.locator('.invitation-preview')).toHaveCount(0)
  await expect(panel).toBeVisible()
  await page.evaluate(()=>(window as unknown as {pressTelegramBack:()=>void}).pressTelegramBack())
  await expect(panel).toHaveCount(0)
  await page.goto(origin + '/?treeId=family&cardId=absent')
  await expect(panel.getByRole('alert')).toBeVisible()
  await expect(panel).not.toContainText('Алишер')
  await panel.getByRole('button', { name: 'Закрыть' }).click()
  await expect(panel).toHaveCount(0)
})

for(const delayed of [false,true]) test('FT-005 W2 · даты, смена роли и поздний ответ = '+delayed, async ({page}) => {
  const a={id:'ca',personId:'a',name:'Али',variants:[],revision:1}
  const b={id:'cb',personId:'b',name:'Бахром',variants:[],revision:1}
  const parent={id:'cp',personId:'p',name:'',variants:[],revision:1}
  const family={treeId:'family',personId:'a',cards:[a,b,parent],links:[
    {parentId:'p',childId:'a',role:'primary',certainty:'confirmed'},
    {parentId:'p',childId:'b',role:'primary',certainty:'confirmed'}
  ],marriages:[]}
  let gender='male'
  let biography:string|undefined='Исходная биография'
  let birthDate:{precision:string,value:string,end?:string}|undefined
  let patchCount=0
  let holdOwner=delayed
  let releaseOld: (()=>void)|undefined
  const pendingOld = new Promise<void>(resolve=>releaseOld=resolve)
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.origin!==origin)return route.abort()
    const path=url.pathname
    if(!path.startsWith('/api/'))return route.fulfill({path:'dist-stage'+(path==='/'?'/index.html':path)})
    if(path==='/api/tree')return route.fulfill({json:{tree:family}})
    if(path==='/api/tree/cards/cp'){
      if(route.request().method()==='PATCH'){
        const patch=route.request().postDataJSON()
        if(patchCount===0)expect(patch).toEqual({revision:1,treeId:'family',viewerPersonId:'a',gender:'female',birthDate:{precision:'approximateYear',value:'1890'},biography:null})
        if(patchCount===1)expect(patch).toEqual({revision:2,treeId:'family',viewerPersonId:'a',birthDate:{precision:'range',value:'1880',end:'1895'}})
        patchCount++
        gender=patch.gender??gender
        if('biography' in patch)biography=patch.biography??undefined
        if('birthDate' in patch)birthDate=patch.birthDate??undefined
        parent.revision++
        const profile={card:parent,gender,biography,birthDate}
        return route.fulfill({json:{revision:parent.revision,card:parent,profile}})
      }
      return route.fulfill({json:{card:parent,gender,biography,birthDate}})
    }
    if(path==='/api/tree/cards/cb')return route.fulfill({json:{card:b}})
    if(path==='/api/tree/relatives'){
      const actor=url.searchParams.get('personId')
      const role=gender==='male'?'father':'mother'
      if(actor==='a'&&holdOwner){holdOwner=false;await pendingOld}
      return route.fulfill({json:[{personId:'p',role,certainty:'confirmed'}]})
    }
    if(path==='/api/tree/kinship')return route.fulfill({json:{kind:'found',nodes:[a,parent,b],roleCode:'brother',steps:[
      {fromId:'a',toId:'p',type:'parent',direction:'parent',role:'primary',certainty:'confirmed',roleCode:gender==='male'?'father':'mother'},
      {fromId:'p',toId:'b',type:'parent',direction:'child',role:'primary',certainty:'confirmed',roleCode:'son'}]}})
    if(path==='/api/access/palette')return route.fulfill({json:{palette:'honey'}})
    if(path==='/api/access/invitations')return route.fulfill({json:[]})
    return route.fulfill({status:204})
  })
  await page.goto(origin)
  const portrait=(id:string)=>page.locator('button[data-person="'+id+'"]')
  if(!delayed) await expect(portrait('p')).toHaveAccessibleName('Отец')
  await portrait('b').click()
  const kinship=page.getByRole('region',{name:'Объяснение родства'})
  await expect(kinship).toContainText('Отец')
  await page.getByRole('button',{name:'Карточка',exact:true}).click()
  const panel=page.getByRole('region',{name:'Карточка человека'})
  await panel.getByRole('button',{name:'Имя неизвестно',exact:true}).click()
  await panel.getByRole('button',{name:'Уточнить имя'}).click()
  await panel.getByRole('combobox',{name:'Пол',exact:true}).selectOption('female')
  await panel.getByLabel('Биография',{exact:true}).fill('')
  await panel.getByRole('combobox',{name:'Дата рождения',exact:true}).selectOption('approximateYear')
  await panel.getByLabel('Дата рождения: значение',{exact:true}).fill('1890')
  if(!delayed) await expect(portrait('p')).toHaveAccessibleName('Отец')
  await panel.getByRole('button',{name:'Сохранить имя'}).click()
  await expect(panel).toContainText('около 1890')
  await expect(portrait('p')).toHaveAccessibleName('Мать')
  await expect(kinship).toContainText('Мать')
  await expect(page.getByRole('complementary',{name:'Родственные связи'})).toContainText('Мать')
  releaseOld?.()
  await expect(portrait('p')).toHaveAccessibleName('Мать')
  await panel.getByRole('button',{name:'Уточнить имя'}).click()
  await expect(panel.getByLabel('Биография',{exact:true})).toHaveValue('')
  await panel.getByRole('combobox',{name:'Дата рождения',exact:true}).selectOption('range')
  await panel.getByLabel('Дата рождения: значение',{exact:true}).fill('1880')
  await panel.getByLabel('Дата рождения: конец',{exact:true}).fill('1895')
  await panel.getByRole('button',{name:'Сохранить имя'}).click()
  await expect(panel).toContainText('1880–1895')
  await expect(portrait('b')).toHaveAttribute('aria-pressed','true')
  expect(patchCount).toBe(2)
})

test('FT-005 W3 · запись предприятия без лет, повторное открытие и исправление записи по ID', async({page})=>{
 const person={id:'ca',personId:'a',name:'Али',revision:1,variants:[]}
 const family={treeId:'family',personId:'a',cards:[person],links:[],marriages:[]}
 const records:{id:string,organization:string,position?:string}[]=[]
 let count=0
 await page.route('**/*',route=>{
  const u=new URL(route.request().url())
  if(u.origin!==origin)return route.abort()
  const path=u.pathname
  if(!path.startsWith('/api/'))return route.fulfill({path:'dist-stage'+(path==='/'?'/index.html':path)})
  if(path==='/api/tree')return route.fulfill({json:{tree:family}})
  if(path==='/api/tree/cards/ca'){
   if(route.request().method()==='PATCH'){
    const p=route.request().postDataJSON()
    expect(p.revision).toBe(person.revision)
    if(count===0){expect(p.work).toEqual({add:[{organization:'Мастерская'}]});records.push({id:'work-1',organization:'Мастерская'})}
    else {expect(p.work).toEqual({update:[{id:'work-1',position:'Инженер'}]});records[0].position='Инженер'}
    count++;person.revision++
    return route.fulfill({json:{card:person,revision:person.revision,profile:{card:person,work:records}}})
   }
   return route.fulfill({json:{card:person,...(records.length?{work:records}:{})}})
  }
  if(path==='/api/tree/cards/ca/private-photos')return route.fulfill({json:{photos:[]}})
  if(path==='/api/tree/relatives'||path==='/api/access/invitations')return route.fulfill({json:[]})
  if(path==='/api/access/palette')return route.fulfill({json:{palette:'honey'}})
  return route.fulfill({status:204})
 })
 await page.goto(origin+'/?treeId=family&cardId=ca')
 const panel=page.getByRole('region',{name:'Карточка человека'})
 await expect(panel.getByRole('heading',{name:'Образование',exact:true})).toHaveCount(0)
 await panel.getByRole('button',{name:'Уточнить имя'}).click()
 await panel.getByRole('button',{name:'Добавить запись · Работа',exact:true}).click()
 await panel.getByRole('textbox',{name:'Организация',exact:true}).fill('Мастерская')
 await panel.getByRole('button',{name:'Сохранить имя'}).click()
 await expect(panel).toContainText('Мастерская')
 await panel.getByRole('button',{name:'Закрыть',exact:true}).click()
 await page.getByRole('button',{name:'Карточка',exact:true}).click()
 await expect(panel).toContainText('Мастерская')
 await panel.getByRole('button',{name:'Уточнить имя'}).click()
 await panel.getByRole('textbox',{name:'Должность',exact:true}).fill('Инженер')
 await panel.getByRole('button',{name:'Сохранить имя'}).click()
 await expect(panel).toContainText('Инженер')
 expect(count).toBe(2)
})

test('FT-005 W1 · мобильный лист явно раскрывается и сворачивается без потери карточки',async({page})=>{
 await page.setViewportSize({width:390,height:844})
 const a={id:'ca',personId:'a',name:'Али',variants:[],revision:1}
 const family={treeId:'family',personId:'a',cards:[a],links:[],marriages:[]}
 await page.route('**/*',route=>{
  const u=new URL(route.request().url()),p=u.pathname
  if(u.origin!==origin)return route.abort()
  if(!p.startsWith('/api/'))return route.fulfill({path:'dist-stage'+(p==='/'?'/index.html':p)})
  if(p==='/api/tree')return route.fulfill({json:{tree:family}})
  if(p==='/api/tree/cards/ca')return route.fulfill({json:{card:a,biography:'Текст'}})
  if(p.endsWith('/private-photos'))return route.fulfill({json:{photos:[]}})
  if(p==='/api/tree/relatives'||p==='/api/access/invitations')return route.fulfill({json:[]})
  if(p==='/api/access/palette')return route.fulfill({json:{palette:'honey'}})
  return route.fulfill({status:204})
 })
 await page.goto(origin+'/?treeId=family&cardId=ca')
 const panel=page.getByRole('region',{name:'Карточка человека'})
 await expect(panel).toContainText('Али')
 expect(Math.round((await panel.boundingBox())!.height)).toBe(Math.round(844*.62))
 const expand=panel.getByRole('button',{name:'Раскрыть',exact:true})
 await expect(expand).toHaveAttribute('aria-expanded','false')
 await expand.click()
 const collapse=panel.getByRole('button',{name:'Свернуть',exact:true})
 await expect(collapse).toHaveAttribute('aria-expanded','true')
 expect(Math.round((await panel.boundingBox())!.height)).toBe(844)
 await expect(panel.getByRole('button',{name:'Закрыть',exact:true})).toBeVisible()
 await collapse.click()
 expect(Math.round((await panel.boundingBox())!.height)).toBe(Math.round(844*.62))
 await expect(panel).toContainText('Али')
 await panel.getByRole('button',{name:'Закрыть',exact:true}).click()
 await expect(panel).toHaveCount(0)
})
