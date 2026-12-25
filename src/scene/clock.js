// Flip clock: walnut case, chrome frame, two flap units for the time, small drums for the session.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { toTexture, woodTexture } from "./textures.js";
import { knurled } from "./shapes.js";
import { clockParts, sessionDigits } from "../engine/session.js";

export const CLOCK = { width: 1.16, height: 0.6, depth: 0.42, feet: 0.045 };
const FRONT = CLOCK.depth / 2;
const FLAP = { width: 0.27, height: 0.32, y: 0.042 };
const FLIP_SECONDS = 0.32;
const DIGIT_FONT = '"Helvetica Neue", "Avenir Next Condensed", Helvetica, Arial, sans-serif';

function canvas2d(width, height) {
  const element = document.createElement("canvas");
  element.width = width;
  element.height = height;
  return [element, element.getContext("2d")];
}

function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = object.receiveShadow = true;
  parent.add(object);
  return object;
}

const roundedRect = (path, width, height, radius) => {
  const w = width / 2;
  const h = height / 2;
  path.moveTo(-w + radius, -h);
  path.lineTo(w - radius, -h);
  path.quadraticCurveTo(w, -h, w, -h + radius);
  path.lineTo(w, h - radius);
  path.quadraticCurveTo(w, h, w - radius, h);
  path.lineTo(-w + radius, h);
  path.quadraticCurveTo(-w, h, -w, h - radius);
  path.lineTo(-w, -h + radius);
  path.quadraticCurveTo(-w, -h, -w + radius, -h);
  return path;
};

/** A rounded frame with a bevel, open in the middle. */
function frame(width, height, border, depth, radius) {
  const shape = roundedRect(new THREE.Shape(), width, height, radius);
  shape.holes.push(roundedRect(new THREE.Path(), width - border * 2, height - border * 2, radius * 0.6));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 3, curveSegments: 16 });
}

/** Half of a card: the UVs take the upper or lower half of the same drawing. */
function half(upper) {
  const geometry = new THREE.PlaneGeometry(FLAP.width, FLAP.height / 2 - 0.0025);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, uv.getY(i) / 2 + (upper ? 0.5 : 0));
  return geometry;
}

/** One split-flap unit: the upper card falls and shows the next value. */
function flapUnit(card) {
  const group = new THREE.Group();
  const paint = () => new THREE.MeshStandardMaterial({ roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.16 });
  const materials = [paint(), paint(), paint(), paint()];
  const [topNext, bottomNow, frontNow, backNext] = materials;
  const show = (material, value) => {
    material.map = material.emissiveMap = card(value);
    material.needsUpdate = true;
  };
  const top = half(true);
  const bottom = half(false);
  const offset = FLAP.height / 4 + 0.0012;
  mesh(top, topNext, group, 0, offset, 0);
  mesh(bottom, bottomNow, group, 0, -offset, 0);
  const flap = new THREE.Group();
  flap.position.z = 0.004;
  group.add(flap);
  mesh(top, frontNow, flap, 0, offset, 0);
  mesh(bottom, backNext, flap, 0, offset, -0.0005).rotation.x = Math.PI;

  let value = null;
  let turning = 1;
  const settle = () => {
    for (const material of materials) show(material, value);
    flap.rotation.x = 0;
    turning = 1;
  };
  return {
    group,
    set(next, animate) {
      if (next === value) return;
      const previous = value;
      value = next;
      if (previous === null || !animate) return settle();
      show(topNext, next);
      show(bottomNow, previous);
      show(frontNow, previous);
      show(backNext, next);
      flap.rotation.x = 0;
      turning = 0;
    },
    update(dt) {
      if (turning >= 1) return;
      turning = Math.min(1, turning + dt / FLIP_SECONDS);
      flap.rotation.x = Math.PI * turning * turning; // it falls
      if (turning === 1) settle();
    },
  };
}

/** A digit drum seen through its window, with the neighboring figures peeping in. */
function drum(texture) {
  const group = new THREE.Group();
  const radius = 0.11;
  const wheel = new THREE.Group();
  group.add(wheel);
  const barrel = mesh(new THREE.CylinderGeometry(radius, radius, 0.072, 60, 1, true), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.45, emissive: 0xffffff, emissiveMap: texture, emissiveIntensity: 0.14 }), wheel);
  barrel.rotation.z = Math.PI / 2;
  group.position.z = -radius + 0.034;
  let angle = 0;
  let goal = 0;
  let digit = 0;
  return {
    group,
    set(next) {
      const steps = (next - digit + 10) % 10;
      goal += (steps * Math.PI) / 5;
      digit = next;
    },
    update(k) {
      angle += (goal - angle) * k;
      wheel.rotation.x = angle;
    },
  };
}

export function createClock({ twelve, reduced }) {
  const group = new THREE.Group();

  const walnut = new THREE.MeshPhysicalMaterial({ map: woodTexture(["#4a2f1a", "#1a0f07", "#8a6238"], 9), roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.08 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe4e7ec, metalness: 1, roughness: 0.18 });
  const satin = new THREE.MeshStandardMaterial({ color: 0xb9bcc2, metalness: 1, roughness: 0.42 });
  const fascia = new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.38, metalness: 0.2 });
  const black = new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 0.85 });

  const { width, height, depth, feet } = CLOCK;
  mesh(new RoundedBoxGeometry(width, height, depth, 5, 0.055), walnut, group);
  for (const x of [-0.46, 0.46]) {
    for (const z of [-0.13, 0.13]) mesh(new THREE.CylinderGeometry(0.045, 0.038, feet, 24), black, group, x, -height / 2 - feet / 2 + 0.004, z);
  }

  // front: chrome frame, black fascia, recesses for drums and flaps
  mesh(frame(1.09, 0.53, 0.022, 0.028, 0.035), chrome, group, 0, 0, FRONT - 0.006);
  mesh(new THREE.PlaneGeometry(1.05, 0.49), fascia, group, 0, 0, FRONT + 0.002);
  const recess = (x, w, h) => {
    mesh(new THREE.PlaneGeometry(w, h), black, group, x, FLAP.y, FRONT + 0.004);
    mesh(frame(w + 0.022, h + 0.022, 0.011, 0.01, 0.012), satin, group, x, FLAP.y, FRONT + 0.002);
  };
  recess(-0.335, 0.34, 0.17);
  recess(0, FLAP.width + 0.012, FLAP.height + 0.012);
  recess(0.292, FLAP.width + 0.012, FLAP.height + 0.012);

  // the cards: black with white figures, the hinge line across
  const cards = new Map();
  const card = (label) => {
    if (!cards.has(label)) {
      const [element, g] = canvas2d(256, 304);
      const shade = g.createLinearGradient(0, 0, 0, 304);
      shade.addColorStop(0, "#232325");
      shade.addColorStop(0.49, "#161617");
      shade.addColorStop(0.51, "#222224");
      shade.addColorStop(1, "#101011");
      g.fillStyle = shade;
      g.fillRect(0, 0, 256, 304);
      const [figures, period] = label.split("|");
      g.fillStyle = "#f4f1e8";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = `700 206px ${DIGIT_FONT}`;
      g.fillText(figures, 128, 160, 224);
      if (period) {
        g.font = `600 30px ${DIGIT_FONT}`;
        g.textAlign = "left";
        g.fillText(period, 16, 278);
      }
      const texture = toTexture(element);
      texture.anisotropy = 16;
      cards.set(label, texture);
    }
    return cards.get(label);
  };
  const units = [0, 0.292].map((x) => {
    const unit = flapUnit(card);
    unit.group.position.set(x, FLAP.y, FRONT + 0.012);
    group.add(unit.group);
    // the pins of the hinge
    for (const side of [-1, 1]) mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 16), chrome, group, x + side * (FLAP.width / 2 + 0.006), FLAP.y, FRONT + 0.016).rotation.z = Math.PI / 2;
    return unit;
  });

  // session drums: figures drawn turned, because the cylinder lies on its side
  const [strip, s] = canvas2d(1280, 128);
  s.fillStyle = "#121213";
  s.fillRect(0, 0, 1280, 128);
  s.fillStyle = "#f4f1e8";
  s.textAlign = "center";
  s.textBaseline = "middle";
  s.font = `700 112px ${DIGIT_FONT}`;
  for (let n = 0; n <= 10; n += 1) {
    s.save();
    s.translate(n * 128, 64);
    s.rotate(Math.PI / 2);
    s.fillText(String(n % 10), 0, 4, 110);
    s.restore();
  }
  const figures = toTexture(strip);
  figures.anisotropy = 16;
  const drums = [-0.463, -0.386, -0.284, -0.207].map((x) => {
    const one = drum(figures);
    one.group.position.x = x;
    one.group.position.y = FLAP.y;
    one.group.position.z += FRONT + 0.004;
    group.add(one.group);
    return one;
  });
  // black masks above and below, so that only the window shows the drums
  const mask = (y, h) => mesh(new THREE.PlaneGeometry(0.34, h), fascia, group, -0.335, y, FRONT + 0.04);
  mask(FLAP.y + 0.097, 0.026);
  mask(FLAP.y - 0.097, 0.026);
  for (const dy of [-0.02, 0.02]) mesh(new THREE.SphereGeometry(0.007, 12, 8), chrome, group, -0.3352, FLAP.y + dy, FRONT + 0.044);

  // lettering, redrawn when the date or the session unit changes
  const [print, p] = canvas2d(2100, 980);
  const lettering = toTexture(print);
  lettering.anisotropy = 16;
  const label = mesh(new THREE.PlaneGeometry(1.05, 0.49), new THREE.MeshStandardMaterial({ map: lettering, transparent: true, metalness: 0.35, roughness: 0.35, emissive: 0xffffff, emissiveMap: lettering, emissiveIntensity: 0.18 }), group, 0, 0, FRONT + 0.032);
  label.castShadow = false;
  function write(date, hours) {
    const X = (x) => 1050 + x * 2000;
    const Y = (y) => 490 - y * 2000;
    p.clearRect(0, 0, 2100, 980);
    p.fillStyle = "#e6e8ec";
    p.textBaseline = "middle";
    p.textAlign = "left";
    p.font = 'italic 700 104px Didot, "Bodoni 72", Georgia, serif';
    p.fillText("Cadenza", X(-0.49), Y(-0.183));
    p.textAlign = "right";
    p.font = `600 68px ${DIGIT_FONT}`;
    p.fillText(date, X(0.49), Y(-0.183));
    p.textAlign = "center";
    p.font = `600 48px ${DIGIT_FONT}`;
    p.fillText("SESSIONE", X(-0.335), Y(0.165));
    p.fillText(hours ? "ORE      MIN" : "MIN      SEC", X(-0.335), Y(-0.09));
    p.font = `600 28px ${DIGIT_FONT}`;
    p.fillText("AZZERA", X(0.484), Y(-0.03));
    lettering.needsUpdate = true;
  }

  // running lamp and reset button
  const lamp = new THREE.MeshStandardMaterial({ color: 0x3a0d08, roughness: 0.2, emissive: 0xff2a12, emissiveIntensity: 0 });
  mesh(new THREE.SphereGeometry(0.014, 20, 14), lamp, group, -0.47, 0.165, FRONT + 0.034);
  mesh(new THREE.TorusGeometry(0.018, 0.004, 10, 28), chrome, group, -0.47, 0.165, FRONT + 0.036);
  mesh(new THREE.TorusGeometry(0.025, 0.005, 12, 36), chrome, group, 0.484, FLAP.y, FRONT + 0.034);
  const button = mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.03, 32), satin, group, 0.484, FLAP.y, FRONT + 0.042);
  button.rotation.x = Math.PI / 2;

  // glass: only its reflections are added
  const glass = mesh(new THREE.PlaneGeometry(1.05, 0.49), new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.06, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), group, 0, 0, FRONT + 0.046);
  glass.castShadow = glass.receiveShadow = false;

  // side knobs and screws, top speaker slots
  for (const y of [0.1, -0.1]) mesh(knurled({ radius: 0.055, length: 0.05, teeth: 36 }), satin, group, width / 2 + 0.02, y, 0.02);
  for (let i = 0; i < 9; i += 1) mesh(new THREE.BoxGeometry(0.022, 0.006, 0.22), black, group, -0.16 + i * 0.04, height / 2 + 0.001, -0.02);

  const invisible = new THREE.MeshBasicMaterial({ visible: false });
  const hit = (part, geometry, x, y, z) => {
    const object = new THREE.Mesh(geometry, invisible);
    object.position.set(x, y, z);
    object.userData.part = part;
    group.add(object);
    return object;
  };
  const hits = [
    hit("reset", new THREE.BoxGeometry(0.14, 0.2, 0.1), 0.48, 0.02, FRONT + 0.08),
    hit("clock", new THREE.BoxGeometry(width, height, depth), 0, 0, 0),
  ];

  let session = { elapsed: 0, running: false };
  let shown = "";
  let written = "";
  let wait = 0;
  let pressed = 0;

  return {
    group,
    hits,
    setSurfaces(surfaces) {
      walnut.map = surfaces.noce.color;
      walnut.normalMap = surfaces.noce.normal;
      walnut.roughnessMap = surfaces.noce.rough;
      walnut.color.set(0x8a6c58);
      walnut.needsUpdate = true;
    },
    setSession(next) {
      session = next;
      lamp.emissiveIntensity = next.running ? 2.6 : 0;
      wait = 0;
    },
    press() { pressed = 1; },
    update(dt) {
      wait -= dt;
      if (wait <= 0) {
        wait = 0.2;
        const time = clockParts(new Date(), twelve);
        const { digits, hours } = sessionDigits(session.elapsed());
        units[0].set(time.period ? `${time.hours}|${time.period}` : time.hours, !reduced);
        units[1].set(time.minutes, !reduced);
        if (digits !== shown) {
          shown = digits;
          [...digits].forEach((digit, i) => drums[i].set(Number(digit)));
        }
        if (written !== `${time.date}|${hours}`) {
          written = `${time.date}|${hours}`;
          write(time.date, hours);
        }
      }
      for (const unit of units) unit.update(dt);
      const k = reduced ? 1 : 1 - Math.exp(-14 * dt);
      for (const one of drums) one.update(k);
      pressed *= Math.exp(-10 * dt);
      button.position.z = FRONT + 0.042 - pressed * 0.018;
    },
  };
}
