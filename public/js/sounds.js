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
