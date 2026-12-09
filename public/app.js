// BuzyBee Spell: Vue 3 global build (no compile step). The template is the #app element
// in index.html. This file holds the shared state and mounts the app; features are the
// mixins in js/.

const SAMPLE_VOCABULARY = ["apple", "banana", "cat"];
let toastTimer = null;

// Parsed localStorage value, or null if missing or broken
function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch (e) {
    console.error(`Failed to load ${key} from localStorage`, e);
    return null;
  }
}

const vm = Vue.createApp({
  mixins: [DeckMixin, VoiceMixin, GameMixin, UnmemorizedMixin],

  data() {
    return {
      appVersion: typeof APP_VERSION !== "undefined" ? APP_VERSION : "",
      page: "main", // "main" | "game" | "result" | "unmemorized"
      vocabulary: [],
      currentDeck: null, // last loaded deck name; null = custom / hand-edited list
      settings: { randomize: true, pronounceCount: 2, pronounceInterval: 800 },
      toast: { show: false, message: "", action: null },
    };
  },

  watch: {
    vocabulary: {
      deep: true,
      handler(words) {
        localStorage.setItem("vocabulary", JSON.stringify(words));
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
  },
}).mount("#app");
