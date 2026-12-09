// Speech synthesis and the Voice setting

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

let voiceHintTimer = null; // debounce for the Voice menu hints

const VoiceMixin = {
  data() {
    return {
      voiceOptions: [], // labels for availableVoices
      voiceIndex: "",
      voiceMissingText: "",
      suggestEdge: false,
    };
  },

  methods: {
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
  },
};
