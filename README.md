# Our Universe — Interactive Romantic Website

Интерактивный 3D-сайт воспоминаний на **React + TypeScript + Three.js (R3F) + GLSL + GSAP**, адаптированный под публикацию на **GitHub Pages**.

## Как добавлять и удалять фотографии

Все фотографии для интерактивных звёзд загружаются **динамически** из согласованной папки:

```text
public/images/memories/
```

- Поддерживаемые форматы: `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`, `.gif`, `.svg`.
- **Если в папке нет изображений**, на ночном небе не будет ни одной интерактивной звезды — останутся только фоновые звёзды и океан.
- Когда вы добавляете новое фото в `public/images/memories/`, сайт автоматически создаёт для него классическую сияющую звезду на небе с уникальной позицией и параллаксом.
- По желанию можно указать точные дату, подпись, заголовок и координаты в файле [`src/data/memories.json`](src/data/memories.json) (ключ `"file"` должен совпадать с именем файла в `public/images/memories/`).

## Локальный запуск

```bash
npm install
npm run dev
```

## Деплой на GitHub Pages

1. Создайте репозиторий на GitHub и загрузите проект в ветку `main`.
2. В настройках репозитория откройте **Settings → Pages → Build and deployment → Source** и выберите **GitHub Actions**.
3. После каждого `git push` (или добавления/удаления фото в `public/images/memories/` прямо через веб-интерфейс GitHub) workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) автоматически соберёт и опубликует сайт.
