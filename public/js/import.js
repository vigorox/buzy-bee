// Loading and importing decks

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

const DeckMixin = {
  data() {
    return {
      availableDecks: [],
      selectedDeck: "", // index into availableDecks, as a string

      // Import and spelling dialogs
      importOpen: false,
      manualTitle: "",
      manualInput: "",
      importUrl: "",
      importing: false,
      spellingOpen: false,
      suspicious: [],
      pending: null, // { title, words } waiting for spelling confirmation
    };
  },

  methods: {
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
  },
};
