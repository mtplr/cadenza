<p align="center"><img src="icons/icon.svg" alt="" width="96" /></p>

<h1 align="center">Cadenza</h1>

<p align="center"><b>A mechanical metronome in 3D, right in your browser.</b><br />
Wind it, drag the weight, practice against the clock and tune your instrument. No account, no backend, works offline.</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue" />
  <img alt="PWA" src="https://img.shields.io/badge/PWA-installable-orange" />
  <a href="https://github.com/mtplr/cadenza/actions/workflows/pages.yml"><img alt="Build status" src="https://github.com/mtplr/cadenza/actions/workflows/pages.yml/badge.svg?branch=main" /></a>
</p>

<p align="center"><b><a href="https://mtplr.github.io/cadenza/">Open the app</a></b></p>

![Cadenza: the metronome, the flip clock and the tuner on a wooden table](docs/hero.jpg)

> The interface is in Italian.

## Features

**Metronome**
- Drag the weight or use the slider, from 40 to 208 BPM, with the classic tempo names (Grave to Prestissimo)
- Tap tempo, accent bell every 2, 3, 4 or 6 beats, recorded mechanical ticks
- Optional wind-up spring: turn the key to keep it going
- Four finishes: glossy black, mahogany, walnut, ivory

**Practice**
- Speed exercise: from one tempo to another, one step every few bars or seconds; save your favorites
- Practice timer that counts only while the metronome plays
- Study session stopwatch on the flip clock, next to the time and date

**Tuner**
- Chromatic, flute, B♭ clarinet, B♭ trumpet, F horn, trombone, four saxophones, guitar and ukulele, with written pitch for transposing instruments
- Lights up green (±6 cents), yellow (±11) or red; reference A from 415 to 466 Hz
- It rests next to the metronome: one tap picks it up

**If something goes wrong**
- Blocked audio can be restarted from the warning itself
- *Ripristina tutto e ricarica* (in *Opzioni*) erases settings, saved exercises, the session and the downloaded files, then reloads the app. Offline it erases the data only

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/scale.jpg" alt="Close-up of the scale plate with the red reading line" /><br /><sub>Tap the weight to read the scale</sub></td>
    <td width="50%"><img src="docs/tuner.jpg" alt="Tuner lit green on an in-tune A" /><br /><sub>Tuner: in tune</sub></td>
  </tr>
  <tr>
    <td><img src="docs/clock.jpg" alt="Flip clock with the study session stopwatch" /><br /><sub>Flip clock and study session</sub></td>
    <td><img src="docs/exercise.jpg" alt="Speed exercise panel" /><br /><sub>Speed exercise</sub></td>
  </tr>
</table>

<table>
  <tr>
    <td><img src="docs/finish-nero.jpg" alt="Glossy black finish" /></td>
    <td><img src="docs/finish-mogano.jpg" alt="Mahogany finish" /></td>
    <td><img src="docs/finish-noce.jpg" alt="Walnut finish" /></td>
    <td><img src="docs/finish-avorio.jpg" alt="Ivory finish" /></td>
  </tr>
</table>

<p align="center"><img src="docs/phone.jpg" alt="Cadenza on a phone" width="300" /></p>

## Quick start

Use it at **https://mtplr.github.io/cadenza/**, or run it locally: download the code and, from its folder,

```sh
python3 -m http.server 5180
```

then open <http://localhost:5180>. Opening `index.html` as a file will not work.

**Install as an app:** use *Installa* (Chrome, Edge, Android) or *Share → Add to Home Screen* (iOS Safari). The microphone and installation require HTTPS or `localhost`.

## Keyboard

| Key | Does |
|---|---|
| `Space` | Start or stop |
| `←` `→` `↑` `↓` | Change the tempo by 1 BPM (5 with `Shift`) |
| `T` | Tap tempo |
| `C` | Start or pause the study session |
| `Esc` | Close the panel |

## Privacy

Everything stays on your device: settings and exercises are saved in the browser, and the audio from the microphone is never recorded or sent anywhere.

## Development

- No build step: plain ES modules, [three.js](https://threejs.org) in `vendor/`.
- Tests: `npm test` (Node 22 or newer).
- On every release, bump `CACHE_VERSION` in `sw.js` and add new served files to `APP_SHELL`.
- A push to `main` runs the tests and publishes to GitHub Pages.

## License

[MIT](LICENSE) © Matteo Paolieri. Third-party sounds, textures and libraries keep their own licenses: see [vendor/LICENSES.md](vendor/LICENSES.md).
