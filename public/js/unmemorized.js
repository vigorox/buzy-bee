// Unmemorized words: the list, the "View All" page and CSV export

const UnmemorizedMixin = {
  data() {
    return {
      unmemorizedWords: [],
    };
  },

  watch: {
    unmemorizedWords: {
      deep: true,
      handler(words) {
        localStorage.setItem("unmemorizedWords", JSON.stringify(words));
      },
    },
  },

  methods: {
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
};
