# GD Forge

Мобильный редактор и генератор уровней в стиле Geometry Dash. Проект работает без backend: JSON хранится в `localStorage`, а playtest запускается в браузере. Для визуального auto-preview используется локальный Three.js; для готового файла есть нативный контейнер **`.gdlvl` (цель — GD 2.209+)**, а также community `.gmd` и объектный SPWN-сценарий. **Реальный импорт в Geometry Dash на Android и playtest в самой игре ещё не проверены.**

## Запуск

```bash
npm install
npm run dev
```

Сервер слушает `0.0.0.0:3000`. Открой preview в Arena или перейди по адресу `http://localhost:3000` на компьютере. Для проверки на Android открой публичную ссылку preview на телефоне: интерфейс адаптирован под сенсорный экран, прыжок — касание, клик или `Space`.

## Что умеет проект

- визуальная постановка блоков, шипов, пил, падов, орбов, порталов и монет;
- перетаскивание объектов, сетка, зум, отмена/повтор, дублирование и удаление;
- генератор процедурных уровней по `seed`, длине и плотности;
- **Night Drive AUTO**: полный CC0-трек **Night Driving — HoliznaCC0**, 95 BPM grid, неоновый 3D-город, portal-specific player shapes, automatic camera cuts, play/pause/seek/restart, volume и загрузка своей музыки для browser preview;
- редактирование JSON, тем и цветов;
- браузерный playtest с касанием, попытками, монетами и финишем;
- экспорт `.json`, raw level string `.txt`, нативный `.gdlvl`, community `.gmd` и SPWN `.spwn`;
- ссылка на уровень для открытия того же preview на другом устройстве.

**Важно:** браузерный playtest — это упрощённый preview, а не официальный Geometry Dash client. Он не гарантирует совпадение физики, триггеров, hitboxes и визуального результата с игрой. Advanced portal physics не эмулируется.

## Night Drive AUTO / music-synchronized 3D

1. Нажми **Auto 3D** в шапке. Открывается **Night Drive // AUTO** с треком **Night Driving — HoliznaCC0** (CC0).
2. Выбери `seed` и `length` (12000–20000 units; по умолчанию 18000).
3. **Generate & use** создаёт deterministic level и явно переносит его в редактор. Само открытие modal не перезаписывает текущий уровень.
4. **Play cinematic** запускает MP3 и AUTO одновременно. Timeline позволяет перемотать трек; restart, mute и volume работают отдельно.
5. Кнопка camera переключает `Cinematic` / `Follow` / `Overview`. В cinematic-режиме камера автоматически меняет chase, side, low, orbit, dolly и overhead shots на музыкальных секциях. Перетаскивание и wheel дают pan/zoom.
6. **Use my music** загружает локальный audio-файл только для этого browser preview. Он не сохраняется в уровне и не отправляется на сервер.
7. **Hitboxes (approx)** показывает приблизительные boxes для design review — это не official GD collision data.
8. **Download .gdlvl** экспортирует текущий auto-уровень из modal. MP3 не встраивается в файл.

Если WebGL unavailable, появляется fallback; музыка, transport controls и экспорт JSON/GDLVL остаются доступными. Three.js и postprocessing загружаются локально из `node_modules`, без CDN. Сервер поддерживает byte ranges для seeking в MP3.

Music credit and license: [`assets/music/CREDITS.md`](assets/music/CREDITS.md). Original track: [Free Music Archive](https://freemusicarchive.org/music/holiznacc0/only-in-the-milky-way-part-3/night-driving).

## Готовые файлы для Geometry Dash

- **`exports/night-drive-auto.gdlvl`** / `.gmd` / `.json` — experimental Night Drive candidate: seed `42`, length `18000`, 349 editable objects + start/end = **351 raw records**, exactly 3 user coins. JSON содержит music metadata и cinematic route; MP3 отдельно в `assets/music/` и не встраивается в уровень.
- **`exports/neon-circuit-3d.gdlvl`** — основной large auto candidate для **Geometry Dash 2.209+**: seed `42`, length `6000`, 160 editable objects, одна Start Position (`ID 31`) и один End Trigger (`ID 3600`), всего **162 raw records**, ровно 3 user coins.
- **`exports/neon-circuit-3d.gmd`** — тот же уровень в community GMD wrapper для экспериментального Geode/GDShare import; это не гарантия работы на конкретной версии GD.
- **`exports/neon-circuit-3d.json`** — редактируемый исходник auto-уровня.
- **`exports/neon-rush.gdlvl`**, `.gmd`, `.json` — starter candidate: 14 objects + start + end = **16 records**.

В GD 2.209+ открой **My Levels → Import** и выбери `.gdlvl`. На Android сначала сохрани файл в **Files/Downloads**, затем выбери его в файловом picker игры. Мы проверили gzip/XML/level-string decoding, independent artifact validation и разбор обоих formats `gmdkit`, но **не открывали файлы в самом Geometry Dash**. Structural validation не доказывает acceptance RobTop importer или beatability; перед экспериментами сделай резервную копию локального save.

Пересобрать и проверить примеры:

```bash
npm run build:example
npm run validate:example
```

### Object catalog used by the generator

| Object | Community GD ID |
| --- | ---: |
| Standard block / regular spike | 1 / 8 |
| Large black saw / Saw Blade variants | 88 / 1705 / 1706 / 1707 |
| Yellow jump pad / orb | 35 / 36 |
| Blue gravity / yellow gravity | 10 / 11 |
| Cube / ship / ball / wave portals | 12 / 13 / 47 / 660 |
| UFO / robot / spider / swing portals | 111 / 745 / 1331 / 1933 |
| Mini / big size portals | 101 / 99 |
| User coin | 1329 |
| Start Position / End Trigger | 31 / 3600 |

These are community-maintained catalog references, not an official RobTop specification. Ground pads use the game-exported `y=2, 32, 62, …` rows; the end trigger includes the `460/461/487` flags seen in 2.2 samples. Object variants and compatibility still depend on the target GD version; verify them in that editor before publishing.

## Вариант A: быстро проверить на Android

1. Открой публичную ссылку этого preview на телефоне.
2. Нажми **Тест**.
3. Для прыжка касайся игрового поля; `R` — restart, пауза доступна в шапке.
4. Если нужно сохранить проект, скачай **JSON** через **Экспорт**.

Ссылка с `#level=...` содержит данные уровня и открывает его без серверной базы данных. Не публикуй ссылку с личной информацией.

## Вариант B: SPWN — объектный сценарий

[SPWN](https://github.com/Spu7Nix/SPWN-language) компилирует скрипт `.spwn` в объекты Geometry Dash. Это дополнительный путь для проверки результата в самой игре; браузерный playtest только показывает упрощённую физику.

GD Forge скачивает текущий уровень через **Экспорт → SPWN script**. Готовый пример лежит в `examples/neon_rush.spwn`. Это **object snippet**: заранее создай в GD тестовый уровень с start position, floor blocks и end trigger; скрипт добавляет объекты, а не заменяет базовый уровень. Сначала проверь компиляцию без записи в сохранение:

```bash
spwn build examples/neon_rush.spwn --no-level
# Или вывести собранный level string в консоль вместо записи в save:
spwn build examples/neon_rush.spwn --console-output
```

Для записи в конкретный уровень:

1. Создай тестовый уровень в GD с start position, floor blocks и end trigger; поставь объект с **Group ID 1**, если планируешь двигать группы.
2. Сделай резервную копию `CCLocalLevels.dat` (и `CCGameManager.dat`, если меняешь весь save).
3. Полностью закрой Geometry Dash, чтобы файл сохранений не был заблокирован.
4. Сохрани скрипт как `test.spwn` рядом с папкой `libraries` SPWN.
5. Выполни `spwn build test.spwn --level-name "Neon Rush"`. Без `--level-name` SPWN может выбрать уровень наверху списка.
6. Снова открой GD и проверь уровень. Не запускай эксперимент на основном сохранении.

Пример движения существующей группы (нужен объект с Group ID `1`):

```spwn
extract obj_props
1g.move(10, 0, 1)
```

**Android:** официальный README SPWN описывает установку через Termux/Rust и **rooted device**. Рабочий non-root phone-only установочный путь в этом проекте не проверен. Не нужно rootить телефон ради браузерного preview; для реального уровня проще скомпилировать `.spwn` на поддерживаемом компьютере, затем перенести файл, либо отдельно проверить конкретную Android-установку SPWN.

## Дополнительный, неподтверждённый путь: community `.gmd`

Для экспериментального импорта community-файла нужны полная версия Geometry Dash, **Geode** и **GDShare**; GD Lite не поддерживает Geode. Этот путь и совместимость конкретного `.gmd` с твоей версией игры не проверены на Android. Сначала сделай резервную копию и пробуй импорт только в копии уровня. Это не замена SPWN и не официальная функция RobTop.

## Тесты и исследования

```bash
npm test
npm run validate:example
```

Тесты проверяют deterministic generators, normalization, raw level strings, share payloads, GMD/native wrappers, object IDs, Start Position emission, compatibility header defaults, camera framing math, complete auto scene graph, bundled MP3 metadata, music/JSON round-trips и cinematic route/camera director. Artifact validation independently decodes the actual `.gdlvl` and `.gmd` files and compares their raw payload with the source generator. A second rebuild with unchanged inputs must produce identical hashes. These checks do **not** replace a real WebGL browser test, `spwn build`, import into GD, or an Android playtest.

Research references used for format/catalog work:

- [GD Docs — Client Level Resource](https://boomlings.dev/resources/client/level)
- [GD Docs — Inner Level String](https://github.com/gd-programming/gd.docs/blob/main/docs/resources/client/level-components/inner-level-string.md)
- [GD Docs — Level Object](https://github.com/gd-programming/gd.docs/blob/main/docs/resources/client/level-components/level-object.md)
- [GD Info Explorer object catalog](https://github.com/flowvix/gd-info-explorer)
- [gdlvl.js format notes and samples](https://github.com/MegaCode111REAL/gdlvl.js)
- [gmdkit](https://github.com/UHDanke/gmdkit) and [GDShare](https://github.com/HJfod/GDShare) — community tooling, not proof of vanilla-GD import.

## Структура

```text
index.html          интерфейс редактора, Auto 3D и modal windows
styles.css          адаптивная мобильная тема
js/levels.js        модель уровня, object catalog и GD serialization
js/auto.js          original deterministic section-based auto generator
js/night-drive.js   full-track Night Driving AUTO generator and route
js/music.js         shared music metadata, beat grid and time formatting
js/scene3d.js       local Three.js cinematic 3D scene and camera director
js/game.js          simplified 2D browser playtest
js/app.js           editor, Auto 3D and export interactions
server.js           static dev server with MP3 byte-range support
assets/music/       bundled CC0 Night Driving MP3 and license credits
scripts/            reproducible example build and artifact validation
exports/            candidate .gdlvl/.gmd and JSON examples
tests/              Node test suite
```
