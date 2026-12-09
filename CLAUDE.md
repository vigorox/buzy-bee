# BuzyBee Spell

PWA in `public/`. Vue 3 global build: no compile step, no ES modules, no Node on PATH.

## Files (`public/`)
- `index.html`: Vue template, script loader
- `app.js`: shared state, storage, toast, pages, mount
- `js/`: `voice.js`, `sounds.js`, `spelling.js`, `import.js`, `game.js`, `unmemorized.js`
- `decks.js`: built-in decks; `dialog.js`: alert/confirm

## Rules
- Release: bump `APP_VERSION` in `version.js` only.
- New script: add to the loader in `index.html` and `urlsToCache` in `sw.js`.
- Template: no self-closing non-void tags.
- Keep voice objects out of Vue data.
- Answer input: `:value` + `@input`, not `v-model` (Android IME).

## Preview
`python -m http.server 3917 --directory public`
