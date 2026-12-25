// Tuner: chrome bezel, ivory face and needle; it lights up green, yellow or red.
import * as THREE from "three";
import { toTexture } from "./textures.js";
import { ICONS, SAX_LETTER } from "./icons.js";
import { GREEN_CENTS, tuneZone, YELLOW_CENTS } from "../theory/pitch.js";

const ANGLE = (1.3 * Math.PI) / 180; // needle radians per cent
export const DIAL_RADIUS = 1.12;
const GLOW = { green: 0x00e85a, yellow: 0xffb000, red: 0xff0d00 };
const ARC = { green: "#1f9d50", yellow: "#e0a100", red: "#cc2f24" };
const SYMBOL_AT = [-0.5, -0.55];

function canvas2d(size) {
  const element = document.createElement("canvas");
  element.width = element.height = size;
  return [element, element.getContext("2d")];
}

export function createDial() {
  const group = new THREE.Group();
  const chrome = new THREE.MeshStandardMaterial({ color: 0xe8eaee, metalness: 1, roughness: 0.14 });
  const lacquer = new THREE.MeshPhysicalMaterial({ color: 0x060607, clearcoat: 1, clearcoatRoughness: 0.06, roughness: 0.3 });

  const [canvas, g] = canvas2d(1024);
  const texture = toTexture(canvas);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.06, DIAL_RADIUS, 0.3, 80), lacquer);
  body.rotation.x = Math.PI / 2;
  body.position.z = -0.17;
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.075, 24, 120), chrome);
  const faceMaterial = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6, emissive: 0x000000, emissiveMap: texture });
  const face = new THREE.Mesh(new THREE.CircleGeometry(1, 100), faceMaterial);
  face.position.z = -0.012;
  // the ring of light around the face
  // no tone mapping on the ring: it would bleach the color
  const ringMaterial = new THREE.MeshStandardMaterial({ color: 0x30302e, roughness: 0.25, emissive: 0x000000, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.936, 0.032, 16, 140), ringMaterial);
  ring.position.z = 0.002;
  // it throws the color on the table and on the metronome
  const light = new THREE.PointLight(0xffffff, 0, 6, 1.6);
  light.position.set(0, -0.95, 0.8);

  const needle = new THREE.Group();
  needle.position.set(0, -0.2, 0.035);
  const shape = new THREE.Shape([[-0.022, -0.14], [0.022, -0.14], [0.004, 0.9], [-0.004, 0.9]].map(([x, y]) => new THREE.Vector2(x, y)));
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: 0x1d1612, roughness: 0.35, metalness: 0.5 }));
  needle.add(blade);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.07, 32, 20), chrome);
  hub.position.set(0, -0.2, 0.045);

  // the instrument symbol, lower left: a click moves to the next one
  const [symbolCanvas, s] = canvas2d(256);
  const symbolTexture = toTexture(symbolCanvas);
  const symbol = new THREE.Mesh(new THREE.CircleGeometry(0.15, 48), new THREE.MeshStandardMaterial({ map: symbolTexture, roughness: 0.5 }));
  symbol.position.set(...SYMBOL_AT, 0.006);
  const symbolRing = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.014, 12, 60), chrome);
  symbolRing.position.set(...SYMBOL_AT, 0.008);

  // the stand it leans on
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 1.1, 24), chrome);
  strut.position.set(0, -0.62, -0.68);
  strut.rotation.x = 0.75;

  group.add(body, bezel, face, ring, needle, hub, symbol, symbolRing, strut);
  // lying on the table it needs no stand
  const stand = (up) => { strut.visible = up; };
  group.traverse((object) => { object.castShadow = true; });
  group.add(light);

  const invisible = new THREE.MeshBasicMaterial({ visible: false });
  const hit = new THREE.Mesh(new THREE.CircleGeometry(DIAL_RADIUS, 40), invisible);
  hit.position.z = 0.06;
  hit.userData.part = "dial";
  const symbolHit = new THREE.Mesh(new THREE.CircleGeometry(0.27, 32), invisible);
  symbolHit.position.set(...SYMBOL_AT, 0.08);
  symbolHit.userData.part = "symbol";
  group.add(hit, symbolHit);

  let target = 0;
  let drawn = null;
  let zone = null;

  function draw(note) {
    if (drawn === note) return;
    drawn = note;
    const gradient = g.createRadialGradient(512, 420, 80, 512, 512, 540);
    gradient.addColorStop(0, "#fbf4df");
    gradient.addColorStop(1, "#d9cba6");
    g.fillStyle = gradient;
    g.fillRect(0, 0, 1024, 1024);
    g.textAlign = "center";
    g.textBaseline = "middle";
    const cy = 512 + 0.2 * 512;
    const arc = (color, from, to) => {
      g.strokeStyle = color;
      g.lineWidth = 26;
      g.beginPath();
      g.arc(512, cy, 436, -Math.PI / 2 + from * ANGLE, -Math.PI / 2 + to * ANGLE);
      g.stroke();
    };
    const green = GREEN_CENTS + 0.5;
    const yellow = YELLOW_CENTS + 0.5;
    for (const sign of [-1, 1]) {
      const span = (a, b) => (sign > 0 ? [a, b] : [-b, -a]);
      arc(ARC.red, ...span(yellow, 50));
      arc(ARC.yellow, ...span(green, yellow));
    }
    arc(ARC.green, -green, green);
    g.strokeStyle = g.fillStyle = "#2a211a";
    for (let cent = -50; cent <= 50; cent += 5) {
      const major = cent % 25 === 0;
      const a = cent * ANGLE;
      const at = (r) => [512 + Math.sin(a) * r, cy - Math.cos(a) * r];
      g.lineWidth = major ? 8 : 4;
      g.beginPath();
      g.moveTo(...at(major ? 370 : 390));
      g.lineTo(...at(420));
      g.stroke();
      if (major) {
        g.font = '600 34px "Avenir Next Condensed", Arial, sans-serif';
        g.fillText(cent > 0 ? `+${cent}` : String(cent), ...at(335));
      }
    }
    g.font = "700 96px Georgia, serif";
    g.fillText("♭", 190, 660);
    g.fillText("♯", 834, 660);
    g.font = 'italic 600 46px Didot, "Bodoni 72", Georgia, serif';
    g.fillText("Cadenza", 512, 470);
    g.font = 'bold 150px Didot, "Bodoni 72", Georgia, serif';
    g.fillText(note, 526, 870, 330); // clear of the instrument symbol
    texture.needsUpdate = true;
  }

  function setInstrument(id) {
    s.fillStyle = "#efe4c4";
    s.fillRect(0, 0, 256, 256);
    s.strokeStyle = s.fillStyle = "#2a211a";
    s.lineCap = s.lineJoin = "round";
    s.textAlign = "center";
    s.textBaseline = "middle";
    const icon = ICONS[id] ?? (SAX_LETTER[id] ? ICONS.sax : null);
    if (!icon) {
      s.font = '600 176px "Avenir Next", Arial, sans-serif';
      s.fillText("#", 128, 136); // chromatic
    } else {
      s.save();
      s.translate(128 - 12 * 7.5, 128 - 12 * 7.5);
      s.scale(7.5, 7.5);
      for (const [d, width] of icon) {
        s.lineWidth = width * 1.15;
        s.stroke(new Path2D(d));
      }
      s.restore();
      if (SAX_LETTER[id]) {
        s.font = '700 62px "Avenir Next Condensed", Arial, sans-serif';
        s.fillText(SAX_LETTER[id], 62, 190);
      }
    }
    symbolTexture.needsUpdate = true;
  }

  function lightUp(next) {
    if (next === zone) return;
    zone = next;
    const color = GLOW[zone] ?? 0x000000;
    ringMaterial.emissive.set(color);
    ringMaterial.emissiveIntensity = 1;
    faceMaterial.emissive.set(color);
    faceMaterial.emissiveIntensity = 0.2;
    light.color.set(color);
    light.intensity = zone ? 11 : 0;
  }

  draw("–");
  setInstrument("chromatic");

  return {
    group,
    hit,
    symbolHit,
    stand,
    setInstrument,
    /** null = nothing heard. */
    show(reading) {
      if (!reading) {
        target = 0;
        lightUp(null);
        draw("–");
        return;
      }
      target = -Math.max(-50, Math.min(50, reading.cents)) * ANGLE;
      lightUp(tuneZone(reading.cents));
      draw(reading.note);
    },
    update(dt) { needle.rotation.z += (target - needle.rotation.z) * Math.min(1, dt * 12); },
  };
}
