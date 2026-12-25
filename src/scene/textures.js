// Textures drawn on canvas: no external images.
import * as THREE from "three";
import { SCALE_LEFT, SCALE_RIGHT, TEMPI, weightPosition } from "../engine/tempo.js";

function canvas(width, height) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  return [element, element.getContext("2d")];
}

export function toTexture(element, { color = true } = {}) {
  const texture = new THREE.CanvasTexture(element);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// same sequence on every load, so the grain does not change
function random(seed) {
  return () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
}

export function woodTexture([base, dark, light], seed = 5) {
  const [element, g] = canvas(1024, 1024);
  const next = random(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 520; i += 1) {
    let x = next() * 1024;
    const phase = next() * 6;
    const sway = 4 + next() * 18;
    g.strokeStyle = next() > 0.35 ? dark : light;
    g.globalAlpha = 0.05 + next() * 0.22;
    g.lineWidth = 0.6 + next() ** 3 * 9;
    g.beginPath();
    for (let y = 0; y <= 1024; y += 32) g.lineTo(x + Math.sin(y / 170 + phase) * sway, y);
    g.stroke();
  }
  const texture = toTexture(element);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Roughness variation: fine scratches and a few finger smudges on the lacquer. */
export function wearTexture() {
  const [element, g] = canvas(1024, 1024);
  const next = random(11);
  g.fillStyle = "#c8c8c8";
  g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 14; i += 1) {
    const x = next() * 1024;
    const y = next() * 1024;
    const r = 40 + next() * 130;
    const smudge = g.createRadialGradient(x, y, 0, x, y, r);
    smudge.addColorStop(0, "rgba(255,255,255,0.22)");
    smudge.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = smudge;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  for (let i = 0; i < 700; i += 1) {
    const x = next() * 1024;
    const y = next() * 1024;
    const angle = next() * Math.PI;
    const length = 6 + next() * 40;
    g.strokeStyle = next() > 0.5 ? "rgba(255,255,255,0.35)" : "rgba(0,0,0,0.2)";
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    g.stroke();
  }
  return toTexture(element, { color: false });
}

export function brushedTexture() {
  const [element, g] = canvas(128, 1024);
  const next = random(23);
  g.fillStyle = "#777";
  g.fillRect(0, 0, 128, 1024);
  for (let x = 0; x < 128; x += 1) {
    g.fillStyle = `rgba(${next() > 0.5 ? "255,255,255" : "0,0,0"},${next() * 0.35})`;
    g.fillRect(x, 0, 1, 1024);
  }
  return toTexture(element, { color: false });
}

export function radialTexture(stops) {
  const [element, g] = canvas(512, 512);
  const gradient = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  stops.forEach(([at, color]) => gradient.addColorStop(at, color));
  g.fillStyle = gradient;
  g.fillRect(0, 0, 512, 512);
  return toTexture(element);
}

/**
 * The scale plate. `area` is its rectangle in world units, `yOf(position)` the height of a weight position.
 */
export function scaleTexture({ width, bottom, top, yOf, ground, ink }) {
  const px = 1536 / width; // pixels per world unit
  const [element, g] = canvas(1536, Math.round((top - bottom) * px));
  const X = (x) => 768 + x * px;
  const Y = (y) => (top - y) * px;
  const at = (bpm) => Y(yOf(weightPosition(bpm)));
  g.fillStyle = ground;
  g.fillRect(0, 0, element.width, element.height);
  g.strokeStyle = g.fillStyle = ink;
  g.textBaseline = "middle";
  g.textAlign = "center";
  const font = (size, weight = 700) => `${weight} ${Math.round(size * px)}px "Avenir Next Condensed", "Arial Narrow", Arial, sans-serif`;
  const line = (x0, y0, x1, y1, thickness) => {
    g.lineWidth = thickness * px;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };

  const axis = 0.215;
  for (const x of [-axis, axis]) line(X(x), at(40), X(x), at(208), 0.005);
  const side = (values, sign) => values.forEach((bpm) => {
    line(X(sign * axis), at(bpm), X(sign * 0.265), at(bpm), 0.0055);
    g.font = font(0.053);
    g.fillText(String(bpm), X(sign * 0.325), at(bpm));
  });
  side(SCALE_LEFT, -1);
  side(SCALE_RIGHT, 1);

  g.font = font(0.037, 600);
  for (const [name, , mark] of TEMPI) g.fillText(name.toUpperCase(), X(0), at(mark), 0.39 * px);

  g.font = `italic 600 ${Math.round(0.1 * px)}px Didot, "Bodoni 72", Georgia, serif`;
  g.fillText("Cadenza", X(0), Y(bottom + 0.085));
  line(X(-0.3), Y(bottom + 0.018), X(0.3), Y(bottom + 0.018), 0.003);
  const texture = toTexture(element);
  texture.anisotropy = 16;
  return texture;
}

/** Engraving of the medallion: white metal, dark grooves. */
export function medallionTexture() {
  const [element, g] = canvas(512, 512);
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = g.fillStyle = "#4a4540";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const [radius, width] of [[232, 8], [212, 3], [150, 3]]) {
    g.lineWidth = width;
    g.beginPath();
    g.arc(256, 256, radius, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 72; i += 1) {
    const a = (i * Math.PI) / 36;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 218, 256 + Math.sin(a) * 218);
    g.lineTo(256 + Math.cos(a) * 228, 256 + Math.sin(a) * 228);
    g.stroke();
  }
  const around = (text, radius, from, step) => [...text].forEach((letter, i) => {
    const a = from + i * step;
    g.save();
    g.translate(256 + Math.cos(a) * radius, 256 + Math.sin(a) * radius);
    g.rotate(a + Math.PI / 2);
    g.fillText(letter, 0, 0);
    g.restore();
  });
  g.font = '700 40px Didot, "Bodoni 72", Georgia, serif';
  around("CADENZA", 181, -Math.PI / 2 - 3 * 0.2, 0.2);
  around("· METRONOMO ·", 181, Math.PI / 2 + 6 * 0.17, -0.17);
  g.font = 'italic 600 170px Didot, "Bodoni 72", Georgia, serif';
  g.fillText("C", 256, 262);
  return toTexture(element);
}
