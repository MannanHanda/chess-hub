import { useSyncExternalStore } from "react";

// The sounds are worked out here from plain tones and noise. There are no sound files, and none are copied from anywhere.
const STORE = "move-sounds";
let on = false;
try { on = localStorage.getItem(STORE) === "on"; } catch { /* private windows may refuse: sounds stay off */ }
const listeners = new Set<() => void>();
const listen = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useSounds = () => useSyncExternalStore(listen, () => on);

export function setSounds(next: boolean) {
  on = next;
  try { localStorage.setItem(STORE, next ? "on" : "off"); } catch { /* the choice lasts until reload */ }
  for (const listener of listeners) listener();
  if (next) playMove("e4"); // so they hear what they just turned on
}

/** Fades a sound in almost at once and then away, so it never clicks. */
function fade(audio: BaseAudioContext, at: number, loud: number, seconds: number) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(loud, at + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(audio.destination);
  return gain;
}

function tone(audio: BaseAudioContext, at: number, from: number, to: number, loud: number, seconds: number) {
  const wave = audio.createOscillator();
  wave.frequency.setValueAtTime(from, at);
  wave.frequency.exponentialRampToValueAtTime(to, at + seconds);
  wave.connect(fade(audio, at, loud, seconds));
  wave.start(at);
  wave.stop(at + seconds);
}

/** Wood on wood: a low thump, and a very short burst of noise where the piece touches the board. */
function knock(audio: BaseAudioContext, at: number, pitch: number, loud: number) {
  tone(audio, at, pitch * 1.7, pitch, loud, 0.09);
  const length = Math.ceil(audio.sampleRate * 0.025);
  const noise = audio.createBuffer(1, length, audio.sampleRate);
  const samples = noise.getChannelData(0);
  for (let index = 0; index < length; index++) samples[index] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  source.buffer = noise;
  const soften = audio.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 1800;
  source.connect(soften).connect(fade(audio, at, loud * 0.5, 0.025));
  source.start(at);
}

/** Lays out the sound of one written move, such as "Nxf7+". */
export function soundOf(audio: BaseAudioContext, san: string, at: number) {
  const pitch = 165 * (0.96 + Math.random() * 0.08); // no two real knocks are quite the same
  knock(audio, at, pitch, 0.22);
  if (san.includes("x")) knock(audio, at + 0.055, pitch * 0.75, 0.26);
  if (san.startsWith("O-O")) knock(audio, at + 0.1, pitch * 1.15, 0.18);
  if (/[+#]/.test(san)) tone(audio, at + 0.03, 587, 587, 0.05, 0.28);
  if (san.includes("#")) tone(audio, at + 0.16, 392, 392, 0.06, 0.5);
}

export type Ending = "right" | "close" | "wrong";
/** What follows the knock of a puzzle move: two notes up for right, one level note for close, two low ones down for wrong. */
export function soundOfEnding(audio: BaseAudioContext, ending: Ending, at: number) {
  if (ending === "right") { tone(audio, at + 0.09, 523, 523, 0.07, 0.22); tone(audio, at + 0.2, 784, 784, 0.08, 0.5); }
  if (ending === "close") tone(audio, at + 0.09, 440, 440, 0.06, 0.3);
  if (ending === "wrong") { tone(audio, at + 0.09, 208, 196, 0.13, 0.16); tone(audio, at + 0.22, 165, 147, 0.15, 0.3); }
}

let audio: AudioContext | null = null;
let lastAt = -1;
export function playMove(san: string, ending?: Ending) {
  if (!on) return;
  try {
    audio ??= new AudioContext();
    void audio.resume(); // browsers keep sound asleep until the first press
    if (audio.currentTime - lastAt < 0.04 && lastAt >= 0) return; // a held arrow key shouldn't become a drill
    lastAt = audio.currentTime;
    soundOf(audio, san, audio.currentTime + 0.005);
    if (ending) soundOfEnding(audio, ending, audio.currentTime + 0.005);
  } catch { /* no sound on this device: the board works without it */ }
}
