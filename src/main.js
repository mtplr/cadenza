// Wires settings, audio, 3D scene and controls.
import { createPlayer } from "./audio/player.js";
import { BPM_MAX, BPM_MIN, clampBpm, createTap, TEMPI, tempoName } from "./engine/tempo.js";
import { createSpring } from "./engine/spring.js";
import { createSession, sessionDigits } from "./engine/session.js";
import { formatTime } from "./engine/timer.js";
import { normalizeExercise } from "./engine/practice.js";
import { ACCENTS, FINISHES, normalizeSettings } from "./engine/settings.js";
import { createStage } from "./scene/stage.js";
import { toast } from "./ui/toast.js";
import { initPwa, setKeepAwake } from "./ui/pwa.js";
import { initTuner } from "./ui/tuner.js";
import { createProgress } from "./ui/loading.js";
import { resetEverything } from "./ui/reset.js";

const STORE = "cadenza.settings";
const SESSION_STORE = "cadenza.session"; // milliseconds studied
const RESET_DONE = "cadenza.reset"; // sessionStorage: what to confirm after the reload
const SWATCHES = { nero: "#101012", mogano: "#6d2312", noce: "#5a3b22", avorio: "#e8dfc4" };
const $ = (id) => document.getElementById(id);

function load() {
  try {
    return normalizeSettings(JSON.parse(localStorage.getItem(STORE)));
  } catch {
    return normalizeSettings(null);
  }
}

const settings = load();
const spring = createSpring(settings.spring);

let saveTimer = null;
let wiping = false; // after "reset everything" nothing may be written back
function writeSettings() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (wiping) return;
  settings.spring = spring.energy;
  try {
    localStorage.setItem(STORE, JSON.stringify(settings));
  } catch {
    toast("Impossibile salvare: spazio non disponibile nel browser.", { error: true });
  }
}
const save = () => { saveTimer ??= setTimeout(writeSettings, 250); };
window.addEventListener("pagehide", writeSettings);

// ---- study session, shown by the flip clock ----
const session = createSession(Number(localStorage.getItem(SESSION_STORE)));
const elapsed = () => session.elapsed(Date.now());
function saveSession() {
  if (wiping) return;
  try {
    localStorage.setItem(SESSION_STORE, String(Math.round(elapsed())));
  } catch {
    toast("Impossibile salvare: spazio non disponibile nel browser.", { error: true, key: "store" });
  }
}
window.addEventListener("pagehide", saveSession);

let exercise = null; // the running one

const player = createPlayer({
  settings,
  spring,
  on: {
    bpm: (bpm) => {
      showBpm(bpm);
      renderChips();
    },
    stop: (reason) => {
      const hadExercise = exercise;
      endExercise();
      if (reason === "timer") {
        setTimer(null);
        toast("Tempo scaduto: studio finito.", { duration: 5000 });
      } else if (reason === "spring") {
        toast("La molla è scarica: gira la chiavetta.", { duration: 4000 });
      } else if (hadExercise) {
        toast("Esercizio completato.");
      }
      showPlaying(false);
      writeSettings();
    },
  },
});

const progress = createProgress((value) => {
  $("loadingBar").value = value;
  $("loadingValue").textContent = `${value}%`;
});

let stage;
try {
  stage = createStage($("stage"), {
    toggle: () => void toggle(),
    bpm: (bpm) => setBpm(bpm),
    nudge: (steps) => setBpm(settings.bpm + steps),
    picked: () => toast(`Tempo: ${settings.bpm} BPM.`, { key: "bpm", duration: 1300 }),
    wind: (amount) => wind(amount),
    knob: () => setAccent(ACCENTS[(ACCENTS.indexOf(settings.accent) + 1) % ACCENTS.length]),
    tuner: () => showPanel("tuner"),
    instrument: () => tuner.next(),
    session: () => toggleSession(),
    clock: () => focusClock(),
    scale: () => focusScale(),
    background: () => showPanel(null),
    resetSession: () => void resetSession(),
    fileLoaded: (url, loaded, total) => progress.file(url, loaded, total),
    roomLoading: (fraction) => progress.room(fraction),
    materialsFailed: () => toast("Materiali non caricati: grafica semplificata.", { error: true }),
  });
} catch (error) {
  console.error(error);
  $("stage").textContent = "La grafica 3D non è disponibile su questo browser. I comandi qui sotto funzionano lo stesso.";
  stage = { ready: Promise.resolve(), frame() {}, dial: { show() {}, setInstrument() {} }, clock: { setSession() {} }, setFinish() {}, spinKey() {}, focus() {} };
}

function showSession() {
  stage.clock.setSession({ elapsed, running: session.running });
  $("sessionToggle").textContent = session.running ? "Pausa" : elapsed() ? "Riprendi" : "Avvia sessione";
  $("sessionReset").hidden = !elapsed();
  renderSession();
}
function renderSession() {
  const time = sessionDigits(elapsed()).text;
  $("sessionTime").textContent = time;
  $("sessionChip").hidden = !elapsed() && !session.running;
  $("sessionChip").textContent = `${session.running ? "Sessione" : "In pausa"} ${time}`;
}
function toggleSession() {
  const done = session.toggle(Date.now());
  saveSession();
  showSession();
  toast({ started: "Sessione avviata.", resumed: "Sessione ripresa.", paused: "Sessione in pausa." }[done], { key: "session" });
}
async function resetSession() {
  if (!elapsed()) return toast("La sessione è già a zero.", { key: "session" });
  if (!(await ask(`Azzerare la sessione (${sessionDigits(elapsed()).text})?`, "Azzera"))) return;
  session.reset();
  saveSession();
  showSession();
  toast("Sessione azzerata.", { key: "session" });
}

// ---- tempo and transport ----
function showBpm(bpm) {
  settings.bpm = bpm;
  $("bpmValue").value = bpm;
  $("bpmSlider").value = bpm;
  $("tempoName").value = tempoName(bpm);
  save();
}

/** A tempo chosen by hand: it ends the exercise. */
function setBpm(value) {
  const bpm = clampBpm(value, settings.bpm);
  if (bpm === settings.bpm) return;
  if (exercise) {
    endExercise();
    toast("Esercizio interrotto: hai cambiato il tempo.");
  }
  showBpm(bpm);
  player.setBpm(bpm);
}

function showPlaying(on) {
  $("playBtn").textContent = on ? "■ Ferma" : "▶ Avvia";
  $("playBtn").setAttribute("aria-pressed", String(on));
  setKeepAwake("metronome", on);
}

async function start() {
  if (settings.windUp && spring.energy <= 0) {
    toast("La molla è scarica: gira la chiavetta.", { error: true });
    return false;
  }
  if (openPanelName === "tuner") closePanel(); // the microphone would hear the ticks
  showPlaying(true);
  try {
    await player.start();
    void warnIfSilent();
    return true;
  } catch (error) {
    showPlaying(false);
    toast(error.message, { error: true });
    return false;
  }
}

async function warnIfSilent() {
  const why = await player.silence();
  if (!why || !player.running) return;
  if (why === "blocked") warnBlocked();
  else toast("Il volume è a zero: alza il cursore accanto ad Avvia.", { error: true, duration: 6000, key: "audio" });
}
function warnBlocked() {
  toast("L'audio è bloccato.", { error: true, duration: 0, key: "audio", action: { label: "Riavvia audio", onClick: () => { player.rebuild(); void confirmAudio(); } } });
}
async function confirmAudio() {
  if (await player.silence() === "blocked") warnBlocked();
  else toast("Audio riavviato.", { key: "audio" });
}

function stop() {
  player.stop();
  if (exercise) {
    endExercise();
    toast("Esercizio interrotto.");
  }
  showPlaying(false);
  writeSettings();
}

const toggle = () => (player.running ? stop() : start());

function wind(amount) {
  stage.spinKey(amount);
  void player.ratchet(Math.max(1, Math.round(amount * 25))).catch(() => {});
  if (!settings.windUp) return;
  spring.wind(amount);
  save();
  renderChips();
}

const accentLabel = (accent) => (accent ? `ogni ${accent} battiti` : "spento");
function setAccent(accent) {
  settings.accent = accent;
  $("accentSelect").value = String(accent);
  player.setAccent();
  save();
  toast(`Campanello ${accentLabel(accent)}.`);
}

$("playBtn").addEventListener("click", () => void toggle());
$("bpmDown").addEventListener("click", () => setBpm(settings.bpm - 1));
$("bpmUp").addEventListener("click", () => setBpm(settings.bpm + 1));
$("bpmSlider").addEventListener("input", (event) => setBpm(Number(event.target.value)));
$("volume").value = settings.volume;
$("volume").addEventListener("input", (event) => {
  settings.volume = Number(event.target.value);
  player.setVolume();
  save();
});

const tap = createTap();
let tapFlash = null;
const tapNow = () => {
  const bpm = tap(performance.now() / 1000);
  if (bpm) setBpm(bpm);
  $("tapBtn").classList.add("beat");
  clearTimeout(tapFlash);
  tapFlash = setTimeout(() => $("tapBtn").classList.remove("beat"), 120);
  toast(bpm ? `Tap: ${bpm} BPM.` : "Tap: continua a battere.", { key: "tap" });
};

// the tempo written by hand, or chosen by its name
for (const [name] of TEMPI) $("tempoName").append(new Option(name, name));
$("tempoName").addEventListener("change", (event) => {
  const [name, , bpm] = TEMPI.find(([entry]) => entry === event.target.value);
  setBpm(bpm);
  event.target.blur(); // or the next keys would search inside the list
  toast(`${name}: ${bpm} BPM.`, { key: "bpm" });
});
const bpmField = $("bpmValue");
// selected at once; without preventDefault Safari would undo it on mouse up and append the digits
bpmField.addEventListener("focus", () => bpmField.select());
bpmField.addEventListener("mouseup", (event) => event.preventDefault());
bpmField.addEventListener("input", () => { bpmField.value = bpmField.value.replace(/\D/g, ""); });
bpmField.addEventListener("change", () => {
  const typed = Number(bpmField.value);
  if (!typed) return void (bpmField.value = settings.bpm);
  setBpm(typed);
  bpmField.value = settings.bpm;
  const clamped = typed < BPM_MIN || typed > BPM_MAX;
  toast(clamped ? `Si va da ${BPM_MIN} a ${BPM_MAX}: impostato ${settings.bpm} BPM.` : `Tempo: ${settings.bpm} BPM.`, { key: "bpm" });
});
bpmField.addEventListener("keydown", (event) => { if (event.key === "Enter") bpmField.blur(); });
$("tapBtn").addEventListener("pointerdown", tapNow);
$("tapBtn").addEventListener("click", (event) => { if (!event.detail) tapNow(); }); // keyboard

document.addEventListener("keydown", (event) => {
  const target = event.target;
  // where letters are being written (the tempo field takes digits only)
  const writing = target.closest("select, dialog, textarea") || (target.matches('input[type="text"]') && target !== bpmField);
  if (writing || event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  const inField = target.matches("input"); // arrows and space belong to the field itself
  const step = event.shiftKey ? 5 : 1;
  if (key === "t" || key === "c") {
    if (event.repeat) return void event.preventDefault();
    if (key === "t") tapNow();
    else toggleSession();
  } else if (event.key === "Escape") closePanel();
  else if (inField) return;
  else if (event.code === "Space" && !target.closest("button")) void toggle();
  else if (event.key === "ArrowUp" || event.key === "ArrowRight") setBpm(settings.bpm + step);
  else if (event.key === "ArrowDown" || event.key === "ArrowLeft") setBpm(settings.bpm - step);
  else return;
  event.preventDefault();
});

// ---- panels ----
let openPanelName = null;
const tuner = initTuner({ settings, save, dial: stage.dial });

function showPanel(name) {
  if (openPanelName === "tuner" && name !== "tuner") tuner.close();
  stage.focus(name === "tuner" ? "tuner" : "metronome");
  openPanelName = name;
  $("drawer").hidden = !name;
  for (const panel of document.querySelectorAll(".panel")) {
    panel.hidden = panel.id !== `panel-${name}`;
    if (!panel.hidden) $("drawerTitle").textContent = panel.dataset.title;
  }
  for (const button of document.querySelectorAll(".tabs button")) button.setAttribute("aria-expanded", String(button.dataset.panel === name));
  if (name === "tuner") {
    if (player.running) {
      stop();
      toast("Metronomo fermato per accordare.");
    }
    void tuner.open();
  }
}
const closePanel = () => showPanel(null);
/** The flip clock in close-up: there a tap starts and pauses the session. */
function focusClock() {
  showPanel(null);
  stage.focus("clock");
}
/** The scale plate in close-up, to read the tempo names. */
function focusScale() {
  showPanel(null);
  stage.focus("scale");
}
document.querySelectorAll(".tabs button").forEach((button) => button.addEventListener("click", () => {
  showPanel(openPanelName === button.dataset.panel ? null : button.dataset.panel);
}));
$("drawerClose").addEventListener("click", closePanel);

function ask(text, yes) {
  const dialog = $("confirmDialog");
  $("confirmText").textContent = text;
  $("confirmYes").textContent = yes;
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true }));
}

// ---- exercise ----
const form = $("exerciseForm");
const readForm = () => normalizeExercise(Object.fromEntries(new FormData(form)));
const fillForm = (value) => Object.entries(value).forEach(([key, entry]) => { form.elements[key].value = entry; });
const describe = (e) => `${e.from} → ${e.to} BPM, ${e.step} ogni ${e.every} ${e.unit === "bars" ? "battute" : "secondi"}`;

function endExercise() {
  if (!exercise) return;
  exercise = null;
  player.setExercise(null);
  $("exerciseGo").textContent = "Avvia esercizio";
  renderChips();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (exercise) return stop();
  const value = readForm();
  fillForm(value);
  player.stop();
  showBpm(value.from);
  exercise = value;
  player.setExercise(value);
  // set after player.stop/start: the exercise begins with the first bar
  if (await start()) {
    $("exerciseGo").textContent = "Interrompi esercizio";
    toast("Esercizio avviato.");
    renderChips();
  } else {
    endExercise();
  }
});

function renderExercises() {
  $("exerciseList").replaceChildren(...settings.exercises.map((item) => {
    const row = document.createElement("li");
    const use = document.createElement("button");
    use.type = "button";
    use.textContent = item.name;
    const small = document.createElement("small");
    small.textContent = describe(item);
    use.append(small);
    use.addEventListener("click", () => {
      fillForm(item);
      toast(`«${item.name}» caricato.`);
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "danger";
    remove.textContent = "✕";
    remove.setAttribute("aria-label", `Elimina ${item.name}`);
    remove.addEventListener("click", async () => {
      if (!(await ask(`Eliminare l'esercizio «${item.name}»?`, "Elimina"))) return;
      settings.exercises = settings.exercises.filter((other) => other !== item);
      writeSettings();
      renderExercises();
      toast("Esercizio eliminato.");
    });
    row.append(use, remove);
    return row;
  }));
}

$("exerciseSave").addEventListener("click", () => {
  const value = readForm();
  if (!value.name) {
    toast("Scrivi un nome per salvare l'esercizio.", { error: true });
    form.elements.name.focus();
    return;
  }
  const index = settings.exercises.findIndex((item) => item.name === value.name);
  if (index < 0) settings.exercises.push(value);
  else settings.exercises[index] = value;
  writeSettings();
  renderExercises();
  toast(index < 0 ? "Esercizio salvato." : "Esercizio aggiornato.");
});

// ---- timer ----
function setTimer(minutes) {
  player.setTimer(minutes);
  $("timerClear").hidden = !minutes;
  renderChips();
}
function chooseTimer(value) {
  const minutes = Math.min(120, Math.max(1, Math.round(value)));
  setTimer(minutes);
  toast(`Timer impostato: ${minutes} ${minutes === 1 ? "minuto" : "minuti"}.`);
}
document.querySelectorAll("[data-minutes]").forEach((button) => button.addEventListener("click", () => chooseTimer(Number(button.dataset.minutes))));
$("timerForm").addEventListener("submit", (event) => {
  event.preventDefault();
  chooseTimer(Number(event.target.elements.minutes.value));
  event.target.reset();
});
$("timerClear").addEventListener("click", () => {
  setTimer(null);
  toast("Timer annullato.");
});

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
function renderChips() {
  const left = player.timeLeft();
  $("timerChip").hidden = left === null;
  setText($("timerLeft"), left === null ? "–:––" : formatTime(left));
  if (left !== null) setText($("timerChip"), `⏱ ${formatTime(left)}`);
  $("exerciseChip").hidden = !exercise;
  if (exercise) setText($("exerciseChip"), `Esercizio ${exercise.from} → ${exercise.to} · ora ${settings.bpm}`);
  $("springChip").hidden = !settings.windUp;
  if (settings.windUp) setText($("springChip"), `Molla ${Math.ceil(spring.energy * 100)}%`);
}

$("sessionToggle").addEventListener("click", toggleSession);
$("sessionReset").addEventListener("click", () => void resetSession());
setInterval(() => {
  renderSession();
  if (session.running) saveSession(); // if the app is closed abruptly little is lost
}, 1000);

// ---- options ----
function setFinish(name) {
  settings.finish = name;
  stage.setFinish(name);
  for (const button of $("finishes").children) button.setAttribute("aria-pressed", String(button.dataset.finish === name));
  save();
}
for (const [id, label] of Object.entries(FINISHES)) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.finish = id;
  button.style.setProperty("--swatch", SWATCHES[id]);
  button.textContent = label;
  button.addEventListener("click", () => {
    setFinish(id);
    toast(`Finitura: ${label}.`);
  });
  $("finishes").append(button);
}
for (const accent of ACCENTS) $("accentSelect").append(new Option(accent ? accentLabel(accent) : "Spento", String(accent)));
$("accentSelect").value = String(settings.accent);
$("accentSelect").addEventListener("change", (event) => setAccent(Number(event.target.value)));
$("windUp").checked = settings.windUp;
$("windUp").addEventListener("change", (event) => {
  settings.windUp = event.target.checked;
  if (settings.windUp) spring.wind(1);
  writeSettings();
  renderChips();
  toast(settings.windUp ? "Carica a molla attiva." : "Carica a molla disattivata.");
});
$("resetBtn").addEventListener("click", async () => {
  if (!(await ask("Ripristinare le impostazioni iniziali? Gli esercizi salvati restano.", "Ripristina"))) return;
  stop();
  setTimer(null);
  Object.assign(settings, normalizeSettings({ exercises: settings.exercises }));
  spring.wind(-1);
  showBpm(settings.bpm);
  setFinish(settings.finish);
  $("volume").value = settings.volume;
  player.setVolume();
  $("accentSelect").value = "0";
  player.setAccent();
  $("windUp").checked = false;
  writeSettings();
  renderChips();
  toast("Impostazioni ripristinate.");
});

$("wipeBtn").addEventListener("click", async () => {
  if (!(await ask("Cancellare tutto? Impostazioni, esercizi salvati, sessione e file scaricati. L'app si ricarica da zero.", "Cancella tutto"))) return;
  stop();
  showPanel(null); // closes the microphone too
  wiping = true;
  clearTimeout(saveTimer);
  try {
    await player.shutdown();
    sessionStorage.setItem(RESET_DONE, await resetEverything());
    window.location.reload();
  } catch (error) {
    wiping = false;
    console.error(error);
    toast("Ripristino non riuscito: riprova.", { error: true });
  }
});

// ---- start ----
initPwa();
showBpm(settings.bpm);
setFinish(settings.finish);
renderExercises();
renderChips();
showSession();
const wiped = sessionStorage.getItem(RESET_DONE);
if (wiped) {
  sessionStorage.removeItem(RESET_DONE);
  toast(wiped === "all" ? "Ripristino completato." : "Dati cancellati. Sei offline: l'app scaricata è stata tenuta.", { duration: 6000 });
}
// the sound is loaded at the first touch, inside a user gesture as iOS requires
// every gesture also wakes an audio context the browser has suspended meanwhile; with a finger
// only the end of the touch counts, and capture runs this before the button's own handler
for (const gesture of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) {
  window.addEventListener(gesture, (event) => {
    const pressed = (event.type === "click" || event.type === "keydown") && !event.target.closest?.(".toasts");
    if (pressed && player.revive()) void confirmAudio();
    void player.unlock().catch(() => {});
  }, { capture: true });
}
setInterval(renderChips, 500);

function animate(now) {
  stage.frame(now, {
    phase: player.phase(now),
    swing: settings.windUp ? spring.swing() : 1,
    bpm: settings.bpm,
    accentStep: ACCENTS.indexOf(settings.accent),
  });
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);

// the start-up screen leaves once the materials are in and have been drawn
void stage.ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
  progress.done();
  $("loading").classList.add("done");
  setTimeout(() => $("loading").remove(), 500);
})));
