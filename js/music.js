/* 旋律与音阶：音名 / MIDI / 频率的纯函数（可在 Node 里测） */

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const SEMITONE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/* 接受 C4 / F#3 / Bb5 / 60（MIDI）；越界或无法识别返回 null */
export function midiFromPitch(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const midi = Math.round(value);
    return midi >= 21 && midi <= 108 ? midi : null;
  }
  const text = String(value == null ? "" : value).trim();
  if (/^\d+$/.test(text)) {
    const midi = Number(text);
    return midi >= 21 && midi <= 108 ? midi : null;
  }
  const m = /^([A-Ga-g])([#b]?)(-?\d)$/.exec(text);
  if (!m) return null;
  const base = SEMITONE[m[1].toUpperCase()];
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  const midi = (Number(m[3]) + 1) * 12 + base + acc;
  return midi >= 21 && midi <= 108 ? midi : null;
}

export function midiToName(midi) {
  const n = Math.round(Number(midi));
  if (!Number.isFinite(n)) return "";
  const name = NOTE_NAMES[((n % 12) + 12) % 12];
  const octave = Math.floor(n / 12) - 1;
  return name + octave;
}

export function freqOfMidi(midi) {
  return 440 * Math.pow(2, (Number(midi) - 69) / 12);
}

export function patternBeats(notes) {
  return (notes || []).reduce((sum, n) => sum + (Number(n.beats) || 0), 0);
}
