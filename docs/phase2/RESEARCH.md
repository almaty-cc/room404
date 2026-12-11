# Phase 2 RESEARCH — стек, референсы, лицензии

Дата: 2026-12-10. Автор: phase2-research. Код не менялся. Источники проверены curl/WebFetch в эту дату.

## 1. Референс cc-brand-platform (проверено в исходниках)
Репозиторий: https://github.com/almaty-cc/cc-brand-platform (файлы index.html, css/style.css, js/app.js, js/scene.js, js/data.js). Живой сайт https://almaty-cc.github.io/cc-brand-platform/ совпадает с main.
**Лицензия репозитория не указана (license: null)**, поэтому код и ассеты не копируем, берём только приёмы.

Технологии (факт):
- Статичный сайт без сборки, ванильный JS; ~0,8 МБ со всеми фото (README).
- GSAP 3 + ScrollTrigger и Lenis (smooth scroll) с CDN jsDelivr (index.html:171-173). Lenis синхронизирован с gsap.ticker.
- Фон: свой WebGL1-шейдер без библиотек (scene.js, 120 строк): два прохода (огни в текстуру, затем «рифлёное стекло»), DPR ограничен 1.25 на мобильных, antialias/depth выключены, рендер останавливается, когда сцена закрыта.
- Three.js НЕ используется. SVG displacement-фильтр («преломление на шапке», упомянуто в README) в текущих исходниках НЕ найден.
- Стекло: чистый CSS (style.css:44-52): `backdrop-filter: blur(14px) saturate(150%)`, градиентная заливка, inset-блики сверху/тень снизу, `::before` — радиальный блик, следующий за указателем через CSS-переменные `--gx/--gy`, `::after` — градиентная 1px-обводка через mask-composite.
- Motion: единая кривая `--ease: cubic-bezier(.2,.75,.1,1)`, заставка-счётчик 000→100 с clip-path-раскрытием, строки текста поднимаются из маски, раскрытие сцены из рамки через `clip-path: inset(... round 48px)`, рисование линий через strokeDashoffset со stagger.
- Доступность: переключатель «Отключить анимацию» в localStorage (`cc-motion`), класс `no-motion` ставится до первого рендера; кастомный курсор только при `(pointer:fine)`.

Что перенять по качеству: одна фирменная ease-кривая; стекло = blur+saturate + inset-блики + градиентная обводка + блик от пальца/указателя; маскированные появления текста; clip-path-переходы между экранами; ручной переключатель motion помимо prefers-reduced-motion; жёсткий лимит DPR и пауза рендера, когда 3D не виден. Не брать: тёмно-синюю палитру, логотипы, Montserrat-подачу бренда, scroll-сценарий (у нас экраны, не лендинг).

## 2. Текущий стек ROOM 404
React 19.3 + TS 7 + Vite 8, vite `base: './'` (GH Pages ок), зависимостей рантайма две (react, react-dom). Графика: CSS/SVG (src/ui/art, src/ui/styles.css), стекло уже на backdrop-filter, есть prefers-reduced-motion.

## 3. Рекомендации стека
### 3.1 3D-герои: Three.js напрямую (рекомендуется)
| | three 0.187.0 | @react-three/fiber 9.8.2 |
|---|---|---|
| Лицензия | MIT | MIT |
| gzip (bundlephobia, полный импорт) | ~186 KB | +~58 KB поверх three |
| React 19 | не зависит | peer `react >=19 <19.4` — с нашим 19.3 ок, но жёсткий верхний предел |
Решение: Three.js напрямую, один модуль `src/three/` с императивной сценой, монтируемой в `<canvas>` через ref/useEffect; загружать `import()` отдельным чанком только для меню/экрана героев (игровое поле остаётся SVG, ортографический 90° вид не трогаем). R3F не даёт выигрыша для 4 процедурных моделей, добавляет 58 KB и привязку к минорам React. drei не нужен.
Персонажи: иерархия `Group`-суставов (таз→бедро→голень→стопа, плечо→локоть), примитивы Capsule/Sphere/RoundedBox (RoundedBoxGeometry из three/examples/jsm, MIT), MeshStandard/MeshPhysical с clearcoat/sheen для «clay/toy». Походка процедурная: фаза цикла от пройденной дистанции (не от времени) → нет скольжения стоп; противофаза рук/ног, bob таза ×2 частоты, поворот к направлению через slerp. Сцена: OrthographicCamera или узкая Perspective, HemisphereLight + DirectionalLight с мягкими тенями (PCFSoft, map 1024), RoomEnvironment (jsm, MIT) для отражений без HDR-файлов. Лимит DPR 1.5–2, `renderer.setAnimationLoop(null)` при скрытии/visibilitychange, облегчённый режим: без теней, DPR 1.
Образец походки: https://threejs.org/examples/webgl_animation_walk.html (MIT, ориентир, не копировать модели).

### 3.2 Motion UI: CSS + WAAPI (рекомендуется), GSAP опционально
- GSAP 3.15.1: бесплатен, включая бывшие Club-плагины, но лицензия **не OSI**: «Standard no-charge license» https://gsap.com/standard-license (после покупки Webflow; запрещено использование в продуктах-конкурентах Webflow — для личной игры не мешает). gzip ~27 KB.
- Наши задачи (пружинящие кнопки, переходы экранов, stagger, частицы) решаются CSS transitions/`@keyframes` + `element.animate()` (WAAPI, 0 KB, Safari 13.1+). Пружины — `linear()` easing (Safari 17.2+, Chrome 113+) с фолбэком cubic-bezier. Вывод: без GSAP; добавлять только если понадобится сложный таймлайн. Lenis не нужен (нет длинного скролла).

### 3.3 Liquid Glass
- `backdrop-filter: blur() saturate()` — iOS Safari 9+ (с `-webkit-`, без префикса с 18), Android Chrome 76+. Это базовый слой везде.
- SVG `feDisplacementMap` через `backdrop-filter: url(#f)` (настоящее преломление) работает **только в Chromium**; в Safari/Firefox фильтр молча отбрасывается (WebKit bug 245510, открыт; Mozilla 1808785). Значит на iPhone не будет — только прогрессивное улучшение через `@supports`/UA-проверку, с фолбэком blur.
- Надёжный «объём» стекла на всех платформах: многослойные inset-тени, specular-градиент, обводка через mask-composite, блик от касания (`--gx/--gy` из pointer events) — как в референсе.
- backdrop-filter дорог: ≤3–4 стеклянных слоя на экране, не анимировать blur-радиус, в лёгком режиме заменять на полупрозрачную заливку.
Источники: https://bugs.webkit.org/show_bug.cgi?id=245510 , https://bugzilla.mozilla.org/show_bug.cgi?id=1808785 , https://medium.com/ekino-france/liquid-glass-in-css-and-svg-839985fcb88d

## 4. Визуальные референсы (ориентиры, не копировать)
1. Monument Valley — пастельная игрушечная архитектура, мягкий свет: https://www.monumentvalleygame.com/
2. Townscaper — процедурные домики, тёплый toy-вид: https://www.townscapergame.com/
3. Unpacking — уютная квартира, тёплые интерьеры сверху: https://www.unpacking.com/
4. Bruno Simon — игрушечный 3D на Three.js в браузере, мягкие тени: https://bruno-simon.com/
5. Messenger (abeto) — стилизованные 3D-персонажи с походкой в вебе: https://messenger.abeto.co/
6. Brawl Stars — премиальные мобильные меню, пружинящие кнопки, крупная типографика: https://supercell.com/en/games/brawlstars/
7. Apple HIG Materials / Liquid Glass — принципы стекла, глубины, читаемости: https://developer.apple.com/design/human-interface-guidelines/materials
8. three.js walk example — техника суставной анимации: https://threejs.org/examples/webgl_animation_walk.html
Палитра (своя): крем #F6EBDD / #EAD7C0, шоколад #6B4A3A / #3E2A22 (шахматный пол), акценты розовый #FF8FB1, жёлтый #FFD36E, голубой #8FD3FF.

## 5. Звук и музыка
1. **ZzFX** (MIT, ~1 KB) — процедурные SFX через WebAudio, без файлов: https://github.com/KilledByAPixel/ZzFX . Рекомендуется для кликов, шагов, стены, победы.
2. **Kenney Interface Sounds / Music Jingles** — лицензия CC0 1.0 (проверено на странице): https://kenney.nl/assets/interface-sounds , https://kenney.nl/assets/music-jingles . OGG, малый объём; файлы в public/ с копией лицензии.
3. **OpenGameArt, фильтр CC0** для фоновой петли: https://opengameart.org/art-search-advanced?field_art_licenses_tid%5B%5D=4 — проверять лицензию каждого трека отдельно; альтернатива — генеративная ambient-петля на WebAudio (осцилляторы + lowpass, 0 KB ассетов).
AudioContext создавать/resume только после первого жеста; при ошибке — тихий фолбэк. Вибрация: `navigator.vibrate` (нет в iOS Safari) — опционально.

## 6. Риски
- Бандл: three ~150–186 KB gzip; обязателен lazy-чанк и замер `vite build` (цель: стартовый чанк без three).
- Мобильный GPU: тени и DPR — главный расход; нужен облегчённый режим и пауза рендера.
- Liquid Glass с преломлением не работает на iOS — дизайн должен выглядеть хорошо на blur-фолбэке.
- R3F peer `<19.4` (если всё же выберут R3F) — риск при обновлении React.
- GSAP не OSI-лицензия — если добавят, зафиксировать ссылку на лицензию.
- Референс без лицензии — только приёмы, ни строки кода/ассетов.
