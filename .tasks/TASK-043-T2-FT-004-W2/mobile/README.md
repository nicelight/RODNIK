# FT-004 W2 · Профиль на телефоне

На коде `5396314` проведён один сценарий в палитре `honey`. Физический TECNO LI6, Android 15, Chrome 159.0.8154.112, 393 × 801 CSS px, DPR 2,75. Восемь вымышленных людей, при старте видны A, B, C, D, E, M. Сборка сайта `npm --prefix frontend run build:stage`. Изолированная вкладка Chrome с подключением Playwright через USB. Тестовые ответы из [kinship-path.spec.ts](../../../frontend/kinship-path.spec.ts) с `open(page, true)`. Команда из frontend — `bash "$Q/run-mobile.sh"`, где Q — временный каталог прогона. Вкладка и временные соединения закрыты.

## Измерения FT-004-AC-001

| Действие | До изменения DOM, мс | До второго requestAnimationFrame, мс |
|---|---:|---:|
| A → C | 54,5 | 76,8 |
| E → C | 49,5 | 76,1 |
| A → C | 48,2 | 74,3 |
| E → C | 53,3 | 65,0 |

Интервалы отсчитывались в браузере от программного нажатия на портрет. Включают ожидание ответа тестовой фикстуры через USB. Время до второго кадра даёт ориентир. Фактическое появление пикселя на дисплее и сетевую задержку настоящего API здесь не измеряли. Максимальный интервал между соседними вызовами requestAnimationFrame составил 16,6 мс. Эти данные описывают одну конфигурацию устройства и дерева.

- Все четыре исходные SVG-кривые сохранились. Ноль записей в `d`, `stroke-width`, `vector-effect`. Толщина 1,8, эффект `non-scaling-stroke`. Общий C:B остался акцентным в обоих результатах. На A → C акцентный B:A, на E → C акцентный B:E. M:A сохраняет базовый цвет. Цвета — `rgb(245, 212, 156)` и `rgba(226, 230, 223, 0.7)`.
- После сворачивания C остались A, B, D, E, M. При выборе F через поиск и показе пути A → F видны A, B, C, D, E, F, M. G не открывался. «Вернуть ветви» скрывает C, оставляя выбранный конец F. «Завершить сравнение» вернуло ровно A, B, D, E, M.

## Как повторить

На подключённом телефоне открыть отдельную тестовую вкладку, назначить ей фикстуру `open(page, true)` и дождаться `document.fonts.ready`. Использовать из исходного сценария шаги «общий сегмент» и «свёрнутая ветвь» в одной вкладке. Для первой пары выбрать A, затем C. Три раза менять первый конец через кнопку «Первый человек». Для второго сценария сначала закончить сравнение. Сравнить атрибуты и цвета через `lines(page)` и наборы `button[data-person]`. Ниже воспроизводимый фрагмент измерения внутри вкладки для каждого переключения. Наблюдение геометрии вести только до сворачивания ветви.

```js
const svg = document.querySelector('.family-tree svg')
const original = [...svg.querySelectorAll('path[data-parent]')]
const writes = []
const observer = new MutationObserver(ms => ms.forEach(m => writes.push(m.attributeName)))
observer.observe(svg, { subtree: true, attributes: true, attributeFilter: ['d', 'stroke-width', 'vector-effect'] })

async function selectEndpoint(id) {
  const child = id === 'E' ? 'E' : 'A'
  const path = svg.querySelector('path[data-parent=B][data-child=' + child + ']')
  const button = document.querySelector('button[data-person=' + id + ']')
  const start = performance.now()
  const changed = new Promise(resolve => {
    const colors = new MutationObserver(() => {
      if (path.dataset.kinshipPath !== 'true') return
      colors.disconnect()
      resolve(performance.now())
    })
    colors.observe(svg, { subtree: true, attributes: true, attributeFilter: ['data-kinship-path'] })
  })
  button.click()
  const dom = await changed
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  return { domMs: dom - start, twoRafMs: performance.now() - start }
}
// Вызвать selectEndpoint для C, E, A, E по шагам выше.
// В конце проверить writes.length === 0 и original.every(e => e.isConnected), затем observer.disconnect().
```
