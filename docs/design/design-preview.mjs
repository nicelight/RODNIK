// Запуск из корня проекта: node docs/design/design-preview.mjs
import { createServer } from 'node:http'
import { lstatSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { cardDefaults, rules } from './design-options.js'

const port = Number(process.env.PORT ?? 18476)
const preferences = new URL('rodnik-preferences.json', import.meta.url)
const types = new Map(Object.entries({
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  webp: 'image/webp',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  txt: 'text/plain; charset=utf-8',
}))

function valid(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return false
  if (Object.keys(settings).some(key => !Object.hasOwn(rules, key))) return false
  return Object.entries(rules).every(([key, rule]) => {
    if (!Object.hasOwn(settings, key)) return Object.hasOwn(cardDefaults, key)
    const value = settings[key]
    if (Array.isArray(rule)) return rule.includes(value)
    return Number.isInteger(value) && value >= rule.min && value <= rule.max &&
      (value - rule.min) % rule.step === 0
  })
}

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const json = (status, value) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(value))
  }
  const path = req.url.split('?')[0]
  const read = req.method === 'GET' || req.method === 'HEAD'
  try {
    if (path === '/settings') {
      if (read) {
        const file = lstatSync(preferences, { throwIfNoEntry: false })
        if (!file) return json(200, null)
        if (!file.isFile()) return json(500, { error: 'Неверный файл настроек' })
        const saved = JSON.parse(readFileSync(preferences, 'utf8'))
        if (!valid(saved)) return json(500, { error: 'Проверьте сохранённые параметры' })
        return json(200, saved)
      }
      if (req.method !== 'POST') return json(405, { error: 'Метод недоступен' })
      if (req.headers['x-rodnik-design'] !== 'save') return json(403, { error: 'Запись запрещена' })
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return json(415, { error: 'Ожидается application/json' })
      }
      let body = ''
      for await (const chunk of req.setEncoding('utf8')) {
        body += chunk
        if (body.length > 16384) return json(413, { error: 'Слишком большой запрос' })
      }
      let settings
      try {
        settings = JSON.parse(body)
      } catch {
        return json(400, { error: 'Ошибка формата JSON' })
      }
      if (!valid(settings) || Object.keys(settings).length !== Object.keys(rules).length) {
        return json(400, { error: 'Обновите страницу и проверьте параметры оформления' })
      }
      const temp = new URL(`rodnik-preferences.${crypto.randomUUID()}.tmp`, import.meta.url)
      writeFileSync(temp, JSON.stringify(settings, null, 2) + '\n', { flag: 'wx' })
      renameSync(temp, preferences)
      return json(200, settings)
    }

    if (!read) return json(405, { error: 'Метод недоступен' })
    const name = path === '/' ? 'tree-study.html' : path.slice(1)
    const type = types.get(/^[\w.-]+\.([a-z0-9]+)$/.exec(name)?.[1])
    if (!type) return json(404, null)
    const file = new URL(name, import.meta.url)
    if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return json(404, null)
    const bytes = readFileSync(file)
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': bytes.length })
    res.end(bytes)
  } catch (error) {
    console.error(error.message)
    json(500, { error: 'Не удалось прочитать или записать файл' })
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`RODNIK · http://127.0.0.1:${port}/`)
})
