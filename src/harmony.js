// harmony.js — Chords, scales, frequency/MIDI utilities, chord-snapping

export function midiToFreq(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

export function freqToMidi(freq) {
  return 69 + 12 * Math.log2(freq / 440);
}

export function snapToChord(freq, chordMidi) {
  const midi = freqToMidi(freq);
  const pitchClasses = [...new Set(chordMidi.map(n => n % 12))];
  let bestDist = Infinity;
  let bestMidi = Math.round(midi);
  for (const pc of pitchClasses) {
    const octave = Math.round((midi - pc) / 12);
    const candidate = pc + octave * 12;
    const dist = Math.abs(candidate - midi);
    if (dist < bestDist) { bestDist = dist; bestMidi = candidate; }
  }
  return midiToFreq(bestMidi);
}

const CHORDS = {
  'Cmaj7': [60, 64, 67, 71],
  'Am7':   [57, 60, 64, 67],
  'Fmaj7': [53, 57, 60, 64],
  'G7':    [55, 59, 62, 65],
  'Dm7':   [50, 53, 57, 60],
  'Em7':   [52, 55, 59, 62],
  'Gmaj7': [55, 59, 62, 66],
};

export function getChordTones(name) {
  return CHORDS[name] ? [...CHORDS[name]] : [...CHORDS['Cmaj7']];
}

const PROGRESSIONS = {
  meadow:  ['Cmaj7', 'Am7', 'Fmaj7', 'G7'],
  water:   ['Dm7', 'G7', 'Cmaj7', 'Am7'],
  mystery: ['Em7', 'Am7', 'Dm7', 'Gmaj7'],
};

export function getProgression(zone) {
  return PROGRESSIONS[zone] || PROGRESSIONS.meadow;
}

export function getZone(trackT) {
  const t = ((trackT % 1) + 1) % 1;
  if (t < 0.35) return 'meadow';
  if (t < 0.65) return 'water';
  return 'mystery';
}

export function getScaleTones(chordName) {
  const tones = getChordTones(chordName);
  const result = [];
  for (const t of tones) { result.push(t); result.push(t + 12); }
  return result.sort((a, b) => a - b);
}

export function pickComplementNote(usedMidi, chordMidi) {
  const usedPCs = new Set(usedMidi.map(n => n % 12));
  const candidates = chordMidi.filter(n => !usedPCs.has(n % 12));
  if (candidates.length === 0) return chordMidi[Math.floor(Math.random() * chordMidi.length)];
  return candidates[Math.floor(Math.random() * candidates.length)];
}

// Shared chord state — updated by music.js, read by train.js for whistle harmonization
let _currentChordTones = [60, 64, 67, 71];

export function setCurrentChord(tones) { _currentChordTones = tones; }
export function getCurrentChordTones() { return [..._currentChordTones]; }
