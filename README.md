# BuzyBee Spell

<p align="center"><img src="public/assets/icon/buzy-bee-icon-256.png" width="120" alt="BuzyBee Spell"></p>

A simple vocabulary practice web application that can run directly from your file system - no server needed!

## Features

- Interactive interface
- Web-based vocabulary practice
- Speech synthesis for pronunciation
- Sound effects for correct and wrong answers
- Tracks the words you haven't memorized so you can practice, view, delete or export them (CSV)
- Pick a built-in deck, type your own words, or import a JSON file or URL
- Spelling check for your own words (online, via LanguageTool)
- Works offline as a PWA (Progressive Web App) when served over HTTP(S)

## Quick Start (No Server Required)

Simply open `public/index.html` in your web browser:

1. Navigate to the `public` folder
2. Double-click `index.html` to open it in your browser
3. Start practicing vocabulary!

## Adding Built-in Decks

To add a deck that ships with the app:

1. Open `public/decks.js`
2. Add a new deck to the `AVAILABLE_DECKS` array:
```javascript
{
  "title": "My Custom Deck",
  "words": "word1, word2, word3, word4"
}
```

Example:
```javascript
const AVAILABLE_DECKS = [
  {
    "title": "Sample Animals",
    "words": "cat, dog, elephant, giraffe, lion"
  },
  {
    "title": "My Custom Deck",
    "words": "apple, orange, banana, grape"
  }
];
```

## Using with a Server (Optional)

If you prefer to run it with a local server:

### Prerequisites
- Node.js (v12 or higher)
- npm

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd buzy-bee
```

2. Install dependencies:
```bash
npm install
```

### Usage

Start the server:
```bash
npm start
```

The application will be available at `http://localhost:3000`

## Releasing a New Version

Change `APP_VERSION` in `public/version.js`. The cache-busting URLs, the service worker cache name and the version shown in the app all follow it.

## Project Structure

```
buzy-bee/
├── public/                    # All app files (can run standalone)
│   ├── index.html            # Main HTML file
│   ├── app.js                # Shared state; mounts the Vue app
│   ├── js/                   # Features: voice, sounds, spelling, import, game, unmemorized
│   ├── vue.global.prod.js    # Vue 3.5.47, loaded as is (no build step)
│   ├── decks.js              # Built-in decks
│   ├── dialog.js             # Alert and confirm dialogs
│   ├── style.css             # Styles
│   ├── version.js            # App version number
│   ├── sw.js                 # Service worker for PWA
│   ├── manifest.json         # PWA manifest
│   └── assets/               # Icons and images
├── decks/                    # Original deck files (optional)
├── tools/gen-audio.py        # Word audio generator (output not used by the app yet)
├── server.js                 # Express server (optional)
├── package.json              # Project dependencies
└── README.md                 # Project documentation
```

## Available Decks

Sample animals and Spelling Bee lists by grade. See `public/decks.js` for the current set.

## Technologies

- Vue 3 (global build, no compile step; the template is in `public/index.html`)
- Web Speech API for pronunciation
- Web Audio API for sound effects
- LocalStorage for data persistence
- Service Worker for offline support
- Optional: Node.js + Express.js 5.2.1

## License

ISC
