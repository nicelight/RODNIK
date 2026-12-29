// Вымышленная семья для эскиза чтения. Показываем только известные сведения.
const profiles = {
  0: { born:'1988 · Душанбе', bio:'Елена научилась проявлять плёнку у папы. Теперь они вместе разбирают его коробки с негативами.' },
  1: { born:'1986 · Душанбе', bio:'Каждое лето Фарид берёт детей в горы. Миша отвечает за карту, Лиза собирает для бабушки цветы.' },
  2: { born:'2016 · Душанбе', bio:'Миша знает все тропы от дома до речки. Одну из них он нарисовал дедушке на обороте школьной тетради.' },
  3: { born:'2020 · Душанбе', bio:'Лиза любит рассматривать старые фотографии. Первой на них она всегда узнаёт бабушку Веру.' },
  4: {
    born:'1950 · Душанбе', role:'Ваша мама',
    bio:'Вера учила детей играть на пианино. Дома по воскресеньям они с дочкой играли в четыре руки.',
    memory:'Мама всегда отдавала мне первый абрикос. Я думала, что она их не любит. А однажды застала её на кухне. Ест второй над раковиной, и сок по локтям бежит.',
    author:0, kin:'дочь',
    source:'Год и место рождения записала Елена со слов мамы. Снимок у окна подписал Лев на обороте.',
    years:[
      ['1950','Родилась в Душанбе','star'],
      ['1971','Начала преподавать музыку','music',true],
      ['1988','Родилась Елена',0,true],
      ['2016','Родился внук Миша',2],
      ['2020','Родилась внучка Лиза',3],
      ['Дата неизвестна','Первый семейный концерт','music'],
    ],
  },
  5: {
    born:'1948 · Худжанд', role:'Ваш папа', bio:'Лев работал инженером. С первой получки купил фотоаппарат и с тех пор сам печатал снимки на кухне.',
    memory:'Папа подпирал дверь табуреткой, чтобы никто случайно не зашёл и не включил свет. А мне разрешал сидеть рядом и смотреть, как в ванночке появляются лица.',
    author:0, kin:'дочь',
  },
  6: { born:'1949 · Хорог', bio:'Саид знал, где на реке лучше всего клюёт форель. Сына брал с собой ещё до рассвета.' },
  7: { born:'1952 · Душанбе', bio:'Зуҳро вышивает сюзане. Фариду она подарила своё первое панно с гранатовыми деревьями.' },
  8: { born:'Около 1925 года', bio:'Зоя научила Веру подбирать мелодии на слух. Нотной тетради дома тогда не было.' },
  9: { born:'1921–1998' },
  12: { born:'Около 1920 года' },
}

const symbols = {
  expand:'M4 10V4h6M4 4l6 6m4 4 6 6m0-6v6h-6',
  music:'M9 17V6l11-2v11M9 9l11-2M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0m11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  star:'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2Z',
  years:'M2 12h5m10 0h5M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 10v2l1.5 1',
  book:'M12 6C9 4 6 4 2 5v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1v14',
  down:'m6 9 6 6 6-6',
  right:'m9 6 6 6-6 6',
  sources:'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h5',
}
function icon(key) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${symbols[key]}"/></svg>`
}

function timeline(years, face) {
  return `<details class="years">
    <summary>${icon('years')}Жизнь по годам${icon('down')}</summary>
    <label class="all-years"><input type="checkbox">Все события</label>
    <ol>${years.map(([date, title, image, key]) => `
      <li class="${key ? 'important' : ''}">
        <span class="marker">${typeof image === 'number' ? face(image) : icon(image)}</span>
        <div>${key ? '<span class="sr-only">Ключевое событие. </span>' : ''}<span class="year">${date}</span>${title}</div>
      </li>`).join('')}
    </ol>
  </details>`
}

export function personCard(id, {names, roles, photo, initials, family, marriages}) {
  const info = profiles[id] ?? {}
  const face = i => initials || i === 16 ? `<span class="letter" aria-hidden="true">${names[i][0]}</span>` : photo(i)
  const role = info.role ?? roles[id][0].toUpperCase() + roles[id].slice(1)
  const relatives = family.map(i => `<button data-relative="${i}">${face(i)}${names[i]}</button>`)
  const own = id === 0 || (id === 1 && marriages === '1')
  const params = new URLSearchParams({person:id, marriages, initials:Number(initials)})
  return `
    <div class="identity">
      ${face(id)}
      <div>
        <h2 id="person-name" tabindex="-1">${names[id]}</h2>
        <span class="kin">${role}</span>
        ${info.born ? `<p class="born">${info.born}</p>` : ''}
      </div>
    </div>
    <div id="card-scroll">
    ${info.bio ? `<p class="biography">${info.bio}</p>` : ''}
    ${own ? `<a class="story" href="timeline-study.html?${params}">
      ${icon('years')}<span>Жизнь по годам<small>${marriages === '1' ? 'Елена и Фарид' : names[id]}</small></span>${icon('right')}
    </a>` : ''}
    ${info.years ? timeline(info.years, face) : ''}
    ${id === 4 && !initials ? `<figure>
      <button id="enlarge" aria-label="Развернуть снимок Веры у окна" aria-haspopup="dialog">
        <img src="vera-apricot.webp" srcset="vera-apricot-preview.webp 744w, vera-apricot.webp 1536w"
          sizes="(max-width: 899px) 90vw, min(35vw, 638px)" width="1536" height="1024"
          alt="Молодая Вера протягивает абрикос из окна кухни">
        ${icon('expand')}
      </button>
      <figcaption>Душанбе, июнь 1976 <span>Снял Лев</span></figcaption>
    </figure>` : ''}
    ${info.memory ? `<blockquote>«${info.memory}»</blockquote>
      <button class="author" data-relative="${info.author}">
        ${face(info.author)}${names[info.author]}, ${info.kin} ${icon('right')}
      </button>` : ''}
    ${id === 4 ? `<a class="story" href="type-study.html">
      ${icon('book')}<span>Первый дом<small>Вера рассказывает о новоселье</small></span>${icon('right')}
    </a>` : ''}
    ${info.source ? `<details class="sources"><summary>${icon('sources')}Источники${icon('down')}</summary><p>${info.source}</p></details>` : ''}
    ${relatives.length ? `<section class="family"><h3>Родные</h3><div>${relatives.join('')}</div></section>` : ''}
    </div>`
}
