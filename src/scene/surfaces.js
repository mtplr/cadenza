// Photographic materials and room light (see vendor/LICENSES.md). They load after the first frame:
// until then, and if a file is missing, the scene keeps its drawn textures.
import * as THREE from "three";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { toTexture } from "./textures.js";

const DIR = "vendor/textures/";

export async function loadRoom(onFraction) {
  const texture = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(`${DIR}room.hdr`, ({ loaded, total }) => {
    if (total) onFraction?.(loaded / total);
  });
  // the lamps of the room are very orange: kept, they would turn nickel into brass
  const pixels = texture.image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const grey = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    for (let c = 0; c < 3; c += 1) pixels[i + c] += (grey - pixels[i + c]) * 0.6;
  }
  // many phones cannot filter float textures and would draw the room black: hand it over as half float
  const half = new Uint16Array(pixels.length);
  for (let i = 0; i < pixels.length; i += 1) half[i] = THREE.DataUtils.toHalfFloat(Math.min(pixels[i], 65504));
  texture.image.data = half;
  texture.type = THREE.HalfFloatType;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

async function load(file, { color = false, turn = false, repeat = 1 } = {}) {
  const texture = await new THREE.TextureLoader().loadAsync(DIR + file);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 16;
  texture.repeat.set(repeat, repeat);
  if (turn) {
    texture.center.set(0.5, 0.5);
    texture.rotation = Math.PI / 2; // veneer photos have the grain lying down
  }
  return texture;
}

/** The veneer photos are very even: more contrast, so the figure shows on a small object. */
function figure(texture, amount) {
  const { image } = texture;
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  g.drawImage(image, 0, 0);
  const frame = g.getImageData(0, 0, canvas.width, canvas.height);
  const data = frame.data;
  const mean = [0, 0, 0];
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c += 1) mean[c] += data[i + c];
  for (let c = 0; c < 3; c += 1) mean[c] /= data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c += 1) data[i + c] = mean[c] + (data[i + c] - mean[c]) * amount;
  }
  g.putImageData(frame, 0, 0);
  texture.image = canvas;
  texture.needsUpdate = true;
}

async function wood(name, { contrast, ...options } = {}) {
  const [color, normal, rough] = await Promise.all([
    load(`${name}-color.jpg`, { ...options, color: true }),
    load(`${name}-normal.jpg`, options),
    load(`${name}-rough.jpg`, options),
  ]);
  if (contrast) figure(color, contrast);
  return { color, normal, rough };
}

/** Fingerprints and fine scratches, lifted to a roughness multiplier that stays glossy. */
async function smudges() {
  const image = await new THREE.ImageLoader().loadAsync(`${DIR}smudges.jpg`);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext("2d");
  g.fillStyle = "#6e6e6e";
  g.fillRect(0, 0, 1024, 1024);
  g.globalCompositeOperation = "lighter";
  g.drawImage(image, 0, 0, 1024, 1024);
  g.drawImage(image, 0, 0, 1024, 1024);
  const texture = toTexture(canvas, { color: false });
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export async function loadSurfaces() {
  const [table, mogano, noce, marks] = await Promise.all([
    wood("table", { repeat: 2.4 }),
    wood("mogano", { turn: true, contrast: 2.8 }),
    wood("noce", { turn: true, contrast: 1.3 }),
    smudges(),
  ]);
  return { table, mogano, noce, smudges: marks };
}
