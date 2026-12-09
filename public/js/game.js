// Game, feedback and results

// Game header bee
const BEE_IMAGES = {
  normal: "assets/icon/buzy-bee.svg",
  happy: "assets/icon/buzy-bee-happy.svg",
  sad: "assets/icon/buzy-bee-sad.svg",
};
// Preload so the swap is instant
Object.values(BEE_IMAGES).forEach((src) => (new Image().src = src));

// Timers and handles the template never shows
let pronounceTimer = null;
let currentSpeech = null;
let gameActive = false; // false once the game is exited/finished, so late timers/speech callbacks do nothing
let shouldSkip = false;

function shuffle(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

const GameMixin = {
  data() {
    return {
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

  methods: {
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
  },
};
