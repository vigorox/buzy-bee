// BuzyBee Spell: Vue 3 global build (no compile step). The template is the #app element
// in index.html; plain helpers come first, the Vue app is at the bottom.

const SAMPLE_VOCABULARY = ["apple", "banana", "cat"];

// Game header bee
const BEE_IMAGES = {
  normal: "assets/icon/buzy-bee.svg",
  happy: "assets/icon/buzy-bee-happy.svg",
  sad: "assets/icon/buzy-bee-sad.svg",
};
// Preload so the swap is instant
Object.values(BEE_IMAGES).forEach((src) => (new Image().src = src));

// ===== Speech =====
const synth = window.speechSynthesis;
// Voice objects stay outside Vue's data: utterance.voice rejects a reactive proxy
let availableVoices = [];
let selectedVoice = null;

// Speak a word with the selected voice (cancels any ongoing speech).
//
// Note: on Windows the first moment of a word can be cut off when the audio output was just
// silent. That happened with a USB headset (the device powers down on silence) and not with
// the built-in speakers. In tests it was fixed by playing a 20 kHz tone (gain 0.1) under the
// speech so the output never goes silent; spoken fillers ("uh, "), a silent warm-up
// utterance, punctuation and cancel() timing did not help. None of that is in the app:
// add the tone back if it comes up again. Pre-recorded audio (tools/gen-audio.py) is the
// other full fix.
function speakWord(word, onend) {
  synth.cancel();

  const speech = new SpeechSynthesisUtterance(word);
  speech.lang = "en-US";
  speech.rate = 0.7;
  if (selectedVoice) speech.voice = selectedVoice;
  if (onend) speech.onend = onend;
  synth.speak(speech);
  return speech;
}

// ===== Answer sounds =====
// Synthesized with Web Audio (no audio files). Times are in seconds;
// "to" slides the pitch, "vibrato" is its speed in Hz.
const SOUNDS = {
  // Coin
  correct: {
    type: "square",
    volume: 0.15,
    attack: 0.01,
    notes: [
      { freq: 988, at: 0, dur: 0.08 },
      { freq: 1319, at: 0.08, dur: 0.4 },
    ],
  },
  // Short sad trombone
  wrong: {
    type: "sawtooth",
    volume: 0.33,
    attack: 0.04,
    hold: 0.7, // fraction of the note at full volume
    wah: true,
    notes: [
      { freq: 294, at: 0, dur: 0.22 },
      { freq: 247, at: 0.26, dur: 0.55, to: 196, vibrato: 7 },
    ],
  },
};
let audioCtx = null;
let soundTimer = null; // set while an answer sound plays; answer buttons ignore clicks then

function scheduleNote(sound, note, start) {
  const end = start + note.dur;
  const osc = audioCtx.createOscillator();
  osc.type = sound.type;
  osc.frequency.setValueAtTime(note.freq, start);
  if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to, end);

  if (note.vibrato) {
    const lfo = audioCtx.createOscillator();
    const depth = audioCtx.createGain();
    lfo.frequency.value = note.vibrato;
    depth.gain.value = note.freq * 0.035;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(start);
    lfo.stop(end);
  }

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(sound.volume, start + sound.attack);
  if (sound.hold) {
    gain.gain.setValueAtTime(sound.volume, start + note.dur * sound.hold);
  }
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  let source = osc;
  if (sound.wah) {
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 6;
    filter.frequency.setValueAtTime(350, start);
    filter.frequency.exponentialRampToValueAtTime(
      1260,
      start + Math.min(0.12, note.dur / 2),
    );
    filter.frequency.exponentialRampToValueAtTime(400, end);
    source = source.connect(filter);
  }

  source.connect(gain).connect(audioCtx.destination);
  osc.start(start);
  osc.stop(end + 0.02);
}

// Play "correct" or "wrong", then call onDone. Must be started from a click/key press.
function playSound(name, onDone) {
  synth.cancel();

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    if (onDone) onDone();
    return;
  }
  audioCtx = audioCtx || new AudioCtx();
  audioCtx.resume();

  const sound = SOUNDS[name];
  const start = audioCtx.currentTime + 0.03;
  sound.notes.forEach((note) => scheduleNote(sound, note, start + note.at));

  // A timer rather than onended, so the game still moves on if audio is blocked
  const length = Math.max(...sound.notes.map((note) => note.at + note.dur));
  soundTimer = setTimeout(
    () => {
      soundTimer = null;
      if (onDone) onDone();
    },
    (length + 0.1) * 1000,
  );
}

function stopSoundTimer() {
  clearTimeout(soundTimer);
  soundTimer = null;
}

// ===== Decks =====

// Parse a deck's words (string "a, b" / newline-separated, or array)
function parseDeckWords(words) {
  const list = Array.isArray(words)
    ? words
    : String(words || "").split(/[\n,]+/);
  return list.map((w) => String(w).trim()).filter((w) => w.length > 0);
}

// Returns an error message if a deck object is invalid, else null.
// A valid deck has a non-empty "title" string and a non-empty "words" (string or array).
function validateDeck(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return "not an object";
  if (typeof d.title !== "string" || !d.title.trim()) return 'missing "title"';
  if (typeof d.words !== "string" && !Array.isArray(d.words))
    return 'missing "words"';
  if (parseDeckWords(d.words).length === 0) return '"words" is empty';
  return null;
}

// Custom (imported) decks stored in localStorage
function getCustomDecks() {
  try {
    return JSON.parse(localStorage.getItem("customDecks")) || [];
  } catch (e) {
    return [];
  }
}

function saveCustomDecks(decks) {
  localStorage.setItem("customDecks", JSON.stringify(decks));
}

// ===== Spelling check =====

// Spelling check using LanguageTool API
async function checkSpelling(words) {
  const suspicious = [];

  try {
    // Check words in batches to respect rate limits
    const batchSize = 10;
    for (let i = 0; i < words.length; i += batchSize) {
      const batch = words.slice(i, i + batchSize);
      const text = batch.join(" ");

      // Call LanguageTool API
      const params = new URLSearchParams({
        text: text,
        language: "en-US",
        enabledOnly: "false",
      });

      const response = await fetch("https://api.languagetool.org/v2/check", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params,
      });

      if (!response.ok) {
        // Check if it's a rate limit error
        if (response.status === 429) {
          console.warn(
            "LanguageTool rate limit reached, using fallback spell check",
          );
          return fallbackSpellCheck(words);
        }
        throw new Error(`API request failed with status ${response.status}`);
      }

      const data = await response.json();

      // Process matches for spelling errors
      if (data.matches && data.matches.length > 0) {
        for (const match of data.matches) {
          // Focus on spelling errors (TYPOS category)
          if (
            match.rule.issueType === "misspelling" ||
            match.rule.category.id === "TYPOS" ||
            match.message.toLowerCase().includes("spelling")
          ) {
            const errorText = text.substring(
              match.offset,
              match.offset + match.length,
            );
            const word = batch.find(
              (w) => w.toLowerCase() === errorText.toLowerCase(),
            );

            if (word && !suspicious.find((s) => s.word === word)) {
              suspicious.push({
                word: word,
                issues: [match.message],
                suggestions: match.replacements.slice(0, 3).map((r) => r.value),
              });
            }
          }
        }
      }

      // Add small delay between batches to respect rate limits
      if (i + batchSize < words.length) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  } catch (error) {
    console.error("LanguageTool API error:", error);
    // Fall back to pattern-based check if API fails
    return fallbackSpellCheck(words);
  }

  return suspicious;
}

// Fallback pattern-based spell check (in case API fails)
function fallbackSpellCheck(words) {
  const suspicious = [];

  for (const word of words) {
    const lower = word.toLowerCase();
    const issues = [];

    // Multiple consecutive same letters (more than 2)
    if (/(.)\1{2,}/.test(lower)) {
      issues.push("repeated letters");
    }

    // Uncommon letter combinations
    if (/[qx][^uiaeo]|[aeiouy]{5,}|[bcdfghjklmnpqrstvwxyz]{6,}/i.test(lower)) {
      issues.push("unusual pattern");
    }

    // Too short or too long
    if (lower.length === 1 || lower.length > 25) {
      issues.push("unusual length");
    }

    // Contains numbers
    if (/[0-9]/.test(word)) {
      issues.push("contains numbers");
    }

    // Suspicious consonant clusters at the start
    if (/^[bcdfghjklmnpqrstvwxyz]{4,}/i.test(lower)) {
      issues.push("unusual consonant start");
    }

    if (issues.length > 0) {
      suspicious.push({ word, issues, suggestions: [] });
    }
  }

  return suspicious;
}

// ===== Utilities =====

function shuffle(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

// Parsed localStorage value, or null if missing or broken
function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (e) {
    console.error(`Failed to load ${key} from localStorage`, e);
    return null;
  }
}

// ===== Vue app =====

// Timers and handles the template never shows
let pronounceTimer = null;
let currentSpeech = null;
let toastTimer = null;
let voiceHintTimer = null;
let gameActive = false; // false once the game is exited/finished, so late timers/speech callbacks do nothing
let shouldSkip = false;

const vm = Vue.createApp({
  data() {
    return {
      appVersion: typeof APP_VERSION !== "undefined" ? APP_VERSION : "",
      page: "main", // "main" | "game" | "result" | "unmemorized"

      // Decks and vocabulary
      vocabulary: [],
      currentDeck: null, // last loaded deck name; null = custom / hand-edited list
      availableDecks: [],
      selectedDeck: "", // index into availableDecks, as a string
      unmemorizedWords: [],

      // Settings
      settings: { randomize: true, pronounceCount: 2, pronounceInterval: 800 },
      voiceOptions: [], // labels for availableVoices
      voiceIndex: "",
      voiceMissingText: "",
      suggestEdge: false,

      // Import and spelling dialogs
      importOpen: false,
      manualTitle: "",
      manualInput: "",
      importUrl: "",
      importing: false,
      spellingOpen: false,
      suspicious: [],
      pending: null, // { title, words } waiting for spelling confirmation

      // Game
      gameWords: [], // words of the running game, in play order
      currentIndex: 0,
      practicingUnmemorized: false, // that practice never removes words from the list
      phase: "listen", // "listen" | "answer"
      repeatNumber: 1,
      answer: "",
      results: [],
      feedback: { open: false, message: "", correct: true, withWrong: false },
      beeMood: "normal", // "normal" | "happy" | "sad"
      beeKey: 0, // bumped to restart the bee animation

      toast: { show: false, message: "", action: null },
    };
  },

  computed: {
    currentWord() {
      return this.gameWords[this.currentIndex];
    },
    beeImage() {
      return BEE_IMAGES[this.beeMood];
    },
    correctCount() {
      return this.results.filter((r) => r.correct).length;
    },
    wrongResults() {
      return this.results.filter((r) => !r.correct);
    },
    resultMessage() {
      const percentage = (this.correctCount / this.results.length) * 100;
      if (percentage === 100) return "🎉 Perfect! You know all the words!";
      if (percentage >= 80) return "👏 Great job! Keep it up!";
      if (percentage >= 60) return "👍 Good effort! Practice makes perfect!";
      return "💪 Keep practicing! You can do it!";
    },
  },

  watch: {
    vocabulary: {
      deep: true,
      handler(words) {
        localStorage.setItem("vocabulary", JSON.stringify(words));
      },
    },
    unmemorizedWords: {
      deep: true,
      handler(words) {
        localStorage.setItem("unmemorizedWords", JSON.stringify(words));
      },
    },
    currentDeck(title) {
      if (title) localStorage.setItem("currentDeck", title);
      else localStorage.removeItem("currentDeck");
    },
  },

  created() {
    this.loadFromLocalStorage();
    this.loadAvailableDecks();
    this.loadVoices();
    // Voices might load asynchronously on some browsers
    if (synth.onvoiceschanged !== undefined) {
      synth.onvoiceschanged = () => this.loadVoices();
    }
  },

  methods: {
    // ----- Storage -----
    loadFromLocalStorage() {
      this.currentDeck = localStorage.getItem("currentDeck");

      const vocabulary = readStored("vocabulary");
      if (Array.isArray(vocabulary)) {
        this.vocabulary = vocabulary;
      } else {
        // Nothing usable stored: load sample data
        this.vocabulary = [...SAMPLE_VOCABULARY];
        this.currentDeck = null;
      }

      const unmemorized = readStored("unmemorizedWords");
      if (Array.isArray(unmemorized)) this.unmemorizedWords = unmemorized;

      const settings = readStored("gameSettings");
      if (settings) {
        this.settings.randomize = settings.randomize || false;
        this.settings.pronounceCount = settings.pronounceCount || 2;
        this.settings.pronounceInterval = settings.pronounceInterval || 800;
      }
    },

    // ----- Decks -----
    // Built-in decks (decks.js) plus imported ones
    loadAvailableDecks() {
      this.availableDecks = [...(AVAILABLE_DECKS || []), ...getCustomDecks()];
      this.selectedDeck = "";
      this.selectCurrentDeck();
    },

    // Point the deck menu at the loaded deck, if it is in the list
    selectCurrentDeck() {
      const index = this.availableDecks.findIndex(
        (d) => d.title === this.currentDeck,
      );
      if (this.currentDeck && index !== -1) this.selectedDeck = String(index);
    },

    deckLabel(deck) {
      if (!deck.url) return deck.title;
      if (deck.url.startsWith("file:")) return `📄 ${deck.title}`;
      if (deck.url.startsWith("manual:")) return `✏️ ${deck.title}`;
      return `🌐 ${deck.title}`;
    },

    // Make these words the current vocabulary
    useDeck(title, words) {
      this.vocabulary = words;
      this.currentDeck = title;
      this.selectCurrentDeck();
    },

    async loadSelectedDeck() {
      if (!this.selectedDeck) {
        await Dialog.alert("Please select a deck!");
        return;
      }

      const deck = this.availableDecks[this.selectedDeck];
      if (!deck) {
        await Dialog.alert("Invalid deck selected!");
        return;
      }

      if (
        !(await Dialog.confirm(
          `Load "${deck.title}"?\n\nThis will replace your current vocabulary list.`,
        ))
      ) {
        return;
      }

      const words = parseDeckWords(deck.words);
      if (words.length === 0) {
        await Dialog.alert("No words found in the deck!");
        return;
      }

      this.useDeck(deck.title, words);
      await Dialog.alert(
        `Successfully loaded "${deck.title}" with ${words.length} word(s)!`,
      );
    },

    // ----- Import -----
    closeImportModal() {
      this.importOpen = false;
      this.manualTitle = "";
      this.manualInput = "";
      this.importUrl = "";
      this.$refs.fileInput.value = "";
    },

    handleFileUpload(e) {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        this.importJsonContent(event.target.result, file.name);
        this.$refs.fileInput.value = ""; // allow re-selecting the same file
      };
      reader.readAsText(file);
    },

    // JSON file: a deck {title, words} or an array of such decks. Both fields are required.
    async importJsonContent(content, fileName) {
      let data;
      try {
        data = JSON.parse(content);
      } catch (e) {
        await Dialog.alert(`Invalid JSON file.\n\n${e.message}`);
        return;
      }

      const formatHint =
        'Expected:\n{ "title": "...", "words": "word1, word2, ..." }\nor an array of them.';

      if (Array.isArray(data)) {
        const errors = data
          .map((d, i) => [i + 1, validateDeck(d)])
          .filter(([, err]) => err)
          .map(([n, err]) => `• Item ${n}: ${err}`);
        if (data.length === 0 || errors.length > 0) {
          await Dialog.alert(
            `Invalid deck format.\n\n${data.length === 0 ? "The array is empty." : errors.slice(0, 5).join("\n")}\n\n${formatHint}`,
          );
          return;
        }
        await this.importDeckList(data, `file:${fileName}`, fileName);
        return;
      }

      const error = validateDeck(data);
      if (error) {
        await Dialog.alert(`Invalid deck format: ${error}.\n\n${formatHint}`);
        return;
      }

      const words = parseDeckWords(data.words);
      const title = data.title.trim();
      this.useDeck(title, words);
      this.closeImportModal();
      await Dialog.alert(`Loaded "${title}" with ${words.length} word(s)!`);
    },

    // Import an array of {title, words} decks into the deck list.
    // `source` is the URL (or "file:name"); importing the same source again replaces its decks.
    async importDeckList(data, source, fallbackTitle) {
      const imported = data
        .map((d, i) => ({
          title:
            (d && d.title && String(d.title).trim()) ||
            `${fallbackTitle} #${i + 1}`,
          words: parseDeckWords(d && d.words),
        }))
        .filter((d) => d.words.length > 0);

      if (imported.length === 0) {
        await Dialog.alert(
          'No valid decks found. Each item must contain a "words" field.',
        );
        return;
      }

      if (
        !(await Dialog.confirm(
          `Import ${imported.length} deck(s)?\n\n` +
            imported
              .map((d) => `• ${d.title} (${d.words.length} words)`)
              .join("\n") +
            `\n\nThey will be added to the deck list.`,
        ))
      ) {
        return;
      }

      const decks = getCustomDecks().filter((d) => d.url !== source);
      imported.forEach((d) =>
        decks.push({ title: d.title, words: d.words.join(", "), url: source }),
      );
      saveCustomDecks(decks);
      this.loadAvailableDecks();
      this.selectedDeck = String(
        this.availableDecks.findIndex((d) => d.url === source),
      );
      this.closeImportModal();
      await Dialog.alert(
        `Imported ${imported.length} deck(s)!\n\nPick one in the deck list and click "Load".`,
      );
    },

    // Import a deck JSON from URL, save to localStorage and load it
    async importFromUrl() {
      if (this.importing) return;
      const url = this.importUrl.trim();
      if (!/^https?:\/\//i.test(url)) {
        await Dialog.alert("Please enter a valid URL (http:// or https://)");
        return;
      }

      this.importing = true;
      let data;
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        data = JSON.parse(await res.text());
      } catch (e) {
        console.error("Import from URL failed", e);
        await Dialog.alert(
          `Failed to import from URL.\n\n${e.message}\n\n(The server must allow CORS and return valid JSON.)`,
        );
        return;
      } finally {
        this.importing = false;
      }

      const fallbackTitle = url.split("/").pop();

      // Array format: import multiple decks into the deck list
      if (Array.isArray(data)) {
        await this.importDeckList(data, url, fallbackTitle);
        return;
      }

      const words = parseDeckWords(data && data.words);
      if (words.length === 0) {
        await Dialog.alert('No words found. JSON must contain a "words" field.');
        return;
      }
      const title = (data.title && String(data.title).trim()) || fallbackTitle;

      if (
        !(await Dialog.confirm(
          `Import "${title}" (${words.length} words)?\n\nThis will replace your current vocabulary list.`,
        ))
      ) {
        return;
      }

      // Save deck (same URL overwrites the previous import)
      const decks = getCustomDecks().filter((d) => d.url !== url);
      decks.push({ title, words: words.join(", "), url });
      saveCustomDecks(decks);
      this.loadAvailableDecks();

      this.useDeck(title, words);
      this.closeImportModal();
      await Dialog.alert(
        `Successfully imported "${title}" with ${words.length} word(s)!`,
      );
    },

    // Add a deck from manually entered words (title required)
    async addManualWords() {
      const title = this.manualTitle.trim();
      const input = this.manualInput.trim();

      if (!title) {
        await Dialog.alert("Please enter a title for this word list!");
        this.$refs.manualTitle.focus();
        return;
      }

      if (!input) {
        await Dialog.alert("Please enter some words!");
        return;
      }

      const newWords = input
        .split(",")
        .map((word) => word.trim())
        .filter((word) => word.length > 0);

      if (newWords.length === 0) {
        await Dialog.alert("No valid words found!");
        return;
      }

      // Validate words (only letters, spaces, hyphens, apostrophes)
      const invalidWords = newWords.filter(
        (word) => !/^[a-zA-Z\s'-]+$/.test(word),
      );

      if (invalidWords.length > 0) {
        await Dialog.alert(
          `Invalid words detected: ${invalidWords.join(
            ", ",
          )}\n\nWords should only contain letters, spaces, hyphens, or apostrophes.`,
        );
        return;
      }

      // Drop duplicates within the entered list
      const seen = new Set();
      const words = newWords.filter((word) => {
        const key = word.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      // Check spelling before saving
      const suspicious = await checkSpelling(words);
      if (suspicious.length > 0) {
        this.pending = { title, words };
        this.suspicious = suspicious;
        this.spellingOpen = true;
      } else {
        await this.saveManualDeck(title, words);
      }
    },

    async proceedWithSpelling() {
      this.spellingOpen = false;
      const pending = this.pending;
      this.pending = null;
      // toRaw: store a plain array, not the reactive wrapper
      if (pending) {
        await this.saveManualDeck(pending.title, [...Vue.toRaw(pending.words)]);
      }
    },

    // Save manually entered words as a deck (same title replaces the previous one) and load it
    async saveManualDeck(title, words) {
      const source = `manual:${title}`;
      const decks = getCustomDecks().filter((d) => d.url !== source);
      decks.push({ title, words: words.join(", "), url: source });
      saveCustomDecks(decks);
      this.loadAvailableDecks();

      this.useDeck(title, words);
      this.closeImportModal();
      await Dialog.alert(`Saved "${title}" with ${words.length} word(s)!`);
    },

    // ----- Voices -----
    loadVoices() {
      // Keep US and UK English voices only (en-US / en-GB). If the device has neither
      // (e.g. only en-AU or en-IN), fall back to every English voice rather than none.
      const normLang = (voice) => voice.lang.replace("_", "-");
      const english = synth
        .getVoices()
        .filter((voice) => /^en-/i.test(normLang(voice)));
      const usUk = english.filter((voice) =>
        /^en-(US|GB)$/i.test(normLang(voice)),
      );
      availableVoices = usUk.length > 0 ? usUk : english;

      this.voiceOptions = availableVoices.map(
        (voice) =>
          `${voice.name} (${normLang(voice)}) · ${voice.localService ? "Local" : "Online"}`,
      );
      this.voiceIndex = "";

      // Saved preference is stored by voice name, so changes to the list don't shift it
      // ("" = user explicitly chose the default voice, null = never chose)
      const savedName = localStorage.getItem("selectedVoiceName");
      const savedIndex = savedName
        ? availableVoices.findIndex((v) => v.name === savedName)
        : -1;
      if (savedIndex !== -1) {
        this.voiceIndex = String(savedIndex);
        selectedVoice = availableVoices[savedIndex];
      } else if (savedName === null) {
        // No choice made yet: prefer a Natural en-US voice, then any Natural English voice
        const natural = availableVoices.filter((v) => /natural/i.test(v.name));
        const best =
          natural.find((v) => normLang(v) === "en-US") || natural[0];
        if (best) {
          selectedVoice = best;
          this.voiceIndex = String(availableVoices.indexOf(best));
        }
      }

      this.scheduleVoiceHints();
    },

    // Voice hints under the Voice menu:
    // - no English voice at all: explain how to install one (Android-specific steps on Android)
    // - Windows without any Natural voice: suggest Edge (small note under the menu)
    // Voices arrive asynchronously, so wait until the list has settled before checking.
    scheduleVoiceHints() {
      clearTimeout(voiceHintTimer);
      voiceHintTimer = setTimeout(() => {
        const ua = navigator.userAgent;
        const noVoices = availableVoices.length === 0;
        const hasNatural = availableVoices.some((v) => /natural/i.test(v.name));

        if (!noVoices) this.voiceMissingText = "";
        else if (/Android/i.test(ua))
          this.voiceMissingText =
            "⚠️ 這台裝置沒有英文語音。請到 設定 › 文字轉語音輸出，安裝「Google 語音服務」並下載英文語音資料，然後重新整理本頁。";
        else
          this.voiceMissingText =
            "⚠️ 這台裝置沒有英文語音。請在系統的語音設定中安裝英文語音，然後重新整理本頁。";

        this.suggestEdge =
          !noVoices &&
          /Windows/i.test(ua) &&
          !/\bEdg\//.test(ua) &&
          !hasNatural;
      }, 2000);
    },

    handleVoiceChange(index) {
      if (index === "") {
        selectedVoice = null;
        localStorage.setItem("selectedVoiceName", ""); // explicit "default voice" choice
      } else {
        selectedVoice = availableVoices[index];
        localStorage.setItem("selectedVoiceName", selectedVoice.name);
      }
      localStorage.removeItem("selectedVoiceIndex"); // legacy key (index into an older list)
    },

    // Speak a random word from the list with the selected voice, then show which word it was
    testVoice() {
      if (this.vocabulary.length === 0) return;
      const word =
        this.vocabulary[Math.floor(Math.random() * this.vocabulary.length)];
      let shown = false;
      const reveal = () => {
        if (shown) return;
        shown = true;
        this.showToast(`🔊 ${word}`);
      };
      const speech = speakWord(word, reveal);
      speech.onerror = reveal;
    },

    pronounce(word) {
      speakWord(word);
    },

    // ----- Toast -----
    // action = { label, onClick } adds one button
    showToast(message, duration = 2200, action = null) {
      this.toast = { show: true, message, action };
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => this.hideToast(), duration);
    },

    hideToast() {
      clearTimeout(toastTimer);
      this.toast.show = false;
    },

    runToastAction() {
      const action = this.toast.action;
      this.hideToast();
      action.onClick();
    },

    // ----- Pages -----
    showPage(page) {
      this.page = page;
      if (page === "unmemorized") window.scrollTo(0, 0);
    },

    backToMain() {
      synth.cancel();
      this.showPage("main");
    },

    // ----- Game -----
    async startGame() {
      if (this.vocabulary.length === 0) {
        await Dialog.alert("Please upload vocabulary first!");
        return;
      }
      this.practicingUnmemorized = false;
      this.beginGame(this.vocabulary);
    },

    async practiceUnmemorized() {
      if (this.unmemorizedWords.length === 0) {
        await Dialog.alert("No unmemorized words to practice!");
        return;
      }
      this.practicingUnmemorized = true;
      this.beginGame(this.unmemorizedWords);
    },

    beginGame(words) {
      localStorage.setItem("gameSettings", JSON.stringify(this.settings));

      this.gameWords = this.settings.randomize ? shuffle(words) : [...words];
      this.currentIndex = 0;
      this.results = [];
      gameActive = true;

      this.showPage("game");
      this.playCurrentWord();
    },

    playCurrentWord() {
      this.phase = "listen";
      this.answer = "";
      this.repeatNumber = 0;
      shouldSkip = false;
      this.pronounceRepeatedly(this.currentWord);
    },

    pronounceRepeatedly(word) {
      if (!gameActive) return;
      if (shouldSkip || this.repeatNumber >= this.settings.pronounceCount) {
        this.phase = "answer";
        return;
      }

      this.repeatNumber++;
      currentSpeech = speakWord(word, () => {
        // Wait a bit before next pronunciation
        pronounceTimer = setTimeout(() => {
          this.pronounceRepeatedly(word);
        }, this.settings.pronounceInterval);
      });
    },

    skipPronunciation() {
      shouldSkip = true;
      synth.cancel();
      this.phase = "answer";
    },

    // True while a new answer must be ignored (e.g. Enter pressed twice)
    isAnswerLocked() {
      return soundTimer !== null || this.feedback.open;
    },

    recordResult(correct, answer = "", known = false) {
      this.results.push({ word: this.currentWord, answer, correct, known });
    },

    submitAnswer() {
      if (this.isAnswerLocked()) return;
      const word = this.currentWord;
      const answer = this.answer.trim().toLowerCase();
      const isCorrect = answer === word.toLowerCase();

      this.recordResult(isCorrect, answer);
      if (isCorrect) this.markMemorized(word);
      else this.addToUnmemorized(word);

      this.showFeedback(
        isCorrect ? "Correct!" : `${word}\n\nYou entered: ${answer}`,
        isCorrect,
      );
    },

    markAsKnown() {
      if (this.isAnswerLocked()) return;
      const word = this.currentWord;

      this.recordResult(true, "", true);
      // Re-added if the user then clicks "I Got It Wrong"
      this.markMemorized(word);

      // Show the correct answer, pronounce, and show "I Got It Wrong" button
      this.showFeedback(word, true, { pronounce: true, withWrong: true });
    },

    markAsDontKnow() {
      if (this.isAnswerLocked()) return;
      const word = this.currentWord;

      this.recordResult(false);
      this.addToUnmemorized(word);

      // Show the correct answer in red and pronounce
      this.showFeedback(word, false, { pronounce: true });
    },

    setBeeMood(mood) {
      this.beeMood = mood;
      this.beeKey++;
    },

    showFeedback(message, correct, { pronounce = false, withWrong = false } = {}) {
      this.setBeeMood(correct ? "happy" : "sad");
      this.feedback = { open: true, message, correct, withWrong };

      const word = this.currentWord;
      const speak = () => {
        if (pronounce) speakWord(word);
      };

      // After "I Know It" the result isn't final yet, so the sound waits for the button press.
      // Otherwise play it now, then pronounce.
      if (withWrong) speak();
      else playSound(correct ? "correct" : "wrong", speak);
    },

    // Close feedback and move to next word
    closeFeedback() {
      if (soundTimer) return;
      this.feedback.open = false;
      synth.cancel();
      this.nextWord();
    },

    // "OK" after "I Know It": confirms the word was right
    confirmKnown() {
      if (soundTimer) return;
      playSound("correct", () => this.closeFeedback());
    },

    // "I Got It Wrong" after "I Know It"
    markFeedbackAsWrong() {
      if (soundTimer) return;
      const word = this.currentWord;

      const lastResult = this.results[this.results.length - 1];
      if (lastResult && lastResult.word === word) lastResult.correct = false;

      this.addToUnmemorized(word);

      // Cry while the sound plays, then close feedback and move to next word
      this.setBeeMood("sad");
      playSound("wrong", () => this.closeFeedback());
    },

    nextWord() {
      if (!gameActive) return;
      this.setBeeMood("normal");

      if (this.currentIndex + 1 >= this.gameWords.length) {
        this.showResults();
      } else {
        this.currentIndex++;
        this.playCurrentWord();
      }
    },

    showResults() {
      gameActive = false;
      this.showPage("result");
    },

    async exitGame() {
      if (
        await Dialog.confirm(
          "Exit game? You will see the results of the words answered so far.",
        )
      ) {
        // Stop everything still running (speech callbacks, repeat timer, open feedback)
        gameActive = false;
        clearTimeout(pronounceTimer);
        stopSoundTimer();
        if (currentSpeech) currentSpeech.onend = null;
        synth.cancel();
        this.feedback.open = false;
        this.setBeeMood("normal");
        // Show the results of the words answered so far (nothing answered → back to main)
        if (this.results.length > 0) this.showResults();
        else this.showPage("main");
      }
    },

    // ----- Unmemorized words -----
    findUnmemorized(word) {
      const lower = word.toLowerCase();
      return this.unmemorizedWords.findIndex((w) => w.toLowerCase() === lower);
    },

    addToUnmemorized(word) {
      if (this.findUnmemorized(word) === -1) this.unmemorizedWords.push(word);
    },

    removeFromUnmemorized(word) {
      const index = this.findUnmemorized(word);
      if (index !== -1) this.unmemorizedWords.splice(index, 1);
    },

    // A word answered correctly in a normal game leaves the list
    markMemorized(word) {
      if (!this.practicingUnmemorized) this.removeFromUnmemorized(word);
    },

    // Delete at once (no confirm); the toast offers to put the word back where it was
    deleteWithUndo(word) {
      const index = this.unmemorizedWords.indexOf(word);
      this.removeFromUnmemorized(word);
      this.showToast(`Deleted "${word}"`, 2000, {
        label: "Undo",
        onClick: () => this.unmemorizedWords.splice(index, 0, word),
      });
    },

    async deleteAllUnmemorized() {
      if (this.unmemorizedWords.length === 0) {
        await Dialog.alert("No unmemorized words to delete!");
        return;
      }

      if (
        await Dialog.confirm(
          `Delete all ${this.unmemorizedWords.length} unmemorized words?`,
        )
      ) {
        this.hideToast(); // a pending "Undo" no longer applies
        this.unmemorizedWords = [];
        await Dialog.alert("Unmemorized words deleted!");
      }
    },

    // Download the unmemorized words as a one-column CSV file
    async exportUnmemorizedCsv() {
      if (this.unmemorizedWords.length === 0) {
        await Dialog.alert("No unmemorized words to export!");
        return;
      }

      const cell = (text) => {
        // A leading = + - @ would be run as a formula by spreadsheet apps
        const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      // The BOM makes Excel read the file as UTF-8
      const BOM = String.fromCharCode(0xfeff);
      const csv =
        BOM + ["word", ...this.unmemorizedWords].map(cell).join("\r\n");

      const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      const today = new Date().toLocaleDateString("sv"); // YYYY-MM-DD, local time
      const link = document.createElement("a");
      link.href = url;
      link.download = `unmemorized-words-${today}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Revoking right away can cancel the download in some browsers
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  },
}).mount("#app");
