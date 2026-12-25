// Tuner panel (from Chordaloopa): readings go to the 3D dial and to the panel text.
import { openMic } from "../audio/mic.js";
import { detectPitch, nextInstrument, noteName, readPitch, TUNER_INSTRUMENTS, tunerWindowSize, tuneZone } from "../theory/pitch.js";
import { A4_RANGE } from "../engine/settings.js";
import { setKeepAwake } from "./pwa.js";
import { toast } from "./toast.js";

const FRAME_MS = 45;
const HOLD_MS = 1200;

export function initTuner({ settings, save, dial }) {
  const el = (id) => document.getElementById(id);
  const select = el("tunerInstrument");
  const note = el("tunerNote");
  const detail = el("tunerDetail");
  const strings = el("tunerStrings");
  const hint = el("tunerHint");
  const a4Value = el("a4Value");

  let mic = null;
  let session = 0; // changes on every open/close: drops permissions that arrive late
  let timer = null;
  let locked = null;
  let history = [];
  let lastHeard = 0;

  Object.entries(TUNER_INSTRUMENTS).forEach(([id, { label }]) => select.append(new Option(label, id)));
  if (!TUNER_INSTRUMENTS[settings.instrument]) settings.instrument = "chromatic";
  select.value = settings.instrument;
  dial.setInstrument(settings.instrument);

  function idle() {
    note.textContent = "–";
    delete note.dataset.zone;
    detail.textContent = "\u00a0";
    dial.show(null);
    strings.querySelectorAll("button").forEach((button) => button.classList.remove("nearest", "in-tune"));
  }

  function renderStrings() {
    const list = TUNER_INSTRUMENTS[settings.instrument].strings ?? [];
    strings.replaceChildren(...list.map((midi, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = noteName(midi);
      button.setAttribute("aria-pressed", String(locked === i));
      button.addEventListener("click", () => {
        locked = locked === i ? null : i;
        renderStrings();
      });
      return button;
    }));
  }

  function show(frequency) {
    const reading = readPitch(frequency, settings.instrument, { a4: settings.a4, string: locked });
    const cents = Math.round(reading.cents);
    const zone = tuneZone(reading.cents);
    const good = zone === "green";
    const written = noteName(reading.midi);
    const advice = good ? "intonato ✓"
      : zone === "yellow" ? `quasi: ${cents < 0 ? "alza" : "abbassa"}`
        : cents < 0 ? "calante: alza" : "crescente: abbassa";
    note.textContent = written;
    note.dataset.zone = zone;
    detail.textContent = `${frequency.toFixed(1)} Hz · ${cents > 0 ? "+" : ""}${cents} cent · ${advice}`;
    dial.show({ note: written, cents: reading.cents });
    [...strings.children].forEach((button, i) => {
      button.classList.toggle("nearest", i === reading.string);
      button.classList.toggle("in-tune", i === reading.string && good);
    });
  }

  function listen() {
    if (!mic) return;
    const instrument = TUNER_INSTRUMENTS[settings.instrument];
    const buffer = new Float32Array(tunerWindowSize(instrument, mic.sampleRate));
    mic.read(buffer);
    const found = detectPitch(buffer, mic.sampleRate, instrument);
    const now = performance.now();
    if (found) {
      const midi = 69 + 12 * Math.log2(found.frequency / 440);
      // new note: start again, so the needle does not sweep through in-between values
      if (history.length && Math.abs(midi - history.at(-1)) > 0.6) history = [];
      history.push(midi);
      if (history.length > 5) history.shift();
      lastHeard = now;
      if (history.length > 1) {
        const median = [...history].sort((a, b) => a - b)[Math.floor(history.length / 2)];
        show(440 * 2 ** ((median - 69) / 12));
      }
    } else if (now - lastHeard > HOLD_MS) {
      history = [];
      idle();
    }
    timer = setTimeout(listen, FRAME_MS);
  }

  async function open() {
    const current = ++session;
    idle();
    hint.textContent = "Consenti l'uso del microfono per accordare…";
    hint.classList.remove("error");
    try {
      const opened = await openMic();
      if (current !== session) return opened.close();
      mic = opened;
      setKeepAwake("tuner", true);
      hint.textContent = "Suona una nota.";
      listen();
    } catch (error) {
      if (current !== session) return;
      hint.textContent = error.message;
      hint.classList.add("error");
    }
  }

  function close() {
    session += 1;
    clearTimeout(timer);
    mic?.close();
    mic = null;
    history = [];
    setKeepAwake("tuner", false);
    idle();
  }

  function changed() {
    history = [];
    a4Value.textContent = `${settings.a4} Hz`;
    idle();
    save();
  }

  function setInstrument(id) {
    settings.instrument = select.value = id;
    dial.setInstrument(id);
    locked = null;
    renderStrings();
    changed();
    toast(`Strumento: ${TUNER_INSTRUMENTS[id].label}.`, { key: "instrument" });
  }
  select.addEventListener("change", () => setInstrument(select.value));
  [["a4Down", -1], ["a4Up", 1]].forEach(([id, step]) => el(id).addEventListener("click", () => {
    settings.a4 = Math.max(A4_RANGE[0], Math.min(A4_RANGE[1], settings.a4 + step));
    changed();
    toast(`A di riferimento: ${settings.a4} Hz.`, { key: "a4" });
  }));
  document.addEventListener("visibilitychange", () => {
    if (mic && !document.hidden) void mic.resume();
  });

  a4Value.textContent = `${settings.a4} Hz`;
  renderStrings();

  return { open, close, next: () => setInstrument(nextInstrument(settings.instrument)) };
}
