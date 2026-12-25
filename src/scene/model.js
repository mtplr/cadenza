// The metronome: lacquered pyramid case, scale plate, rod with sliding weight, winding key and accent knob.
import * as THREE from "three";
import { brushedTexture, medallionTexture, scaleTexture, toTexture, wearTexture, woodTexture } from "./textures.js";
import { keyPlate, knurled, taperedBox, trapezoid } from "./shapes.js";

const HEIGHT = 3.6;
const halfWidth = (y) => 1 - (0.55 * y) / HEIGHT;
const halfDepth = (y) => 0.75 - (0.37 * y) / HEIGHT;
const TILT = Math.atan(0.37 / HEIGHT);
const PIVOT = 0.8;
const ROD = 3.15;
const WEIGHT = 0.28;
const APRON = 1.25;
const PLATE = { width: 1.24, bottom: 1.33, top: 3.38 };
const SCALE_TOP = 3.08;
const SCALE_SPAN = 1.57;
/** Height of the weight's top edge (where the tempo is read) for a position 0..1. */
const yOf = (position) => SCALE_TOP - SCALE_SPAN * position;

const NICKEL = 0xe4e7ec;
const BRASS = 0xd8ac62;
// `tint` darkens and warms the photographed veneer; `wood` draws it while the photo is missing
const FINISH = {
  nero: { color: 0x050506, roughness: 0.28, plate: "#0c0c0e", ink: "#f1e8d1", metal: NICKEL },
  mogano: { surface: "mogano", wood: ["#5a1c0e", "#1f0703", "#a2452a"], tint: 0x8d4636, roughness: 0.55, plate: "#1a0d08", ink: "#f4e1b6", metal: BRASS },
  noce: { surface: "noce", wood: ["#4a2f1a", "#1a0f07", "#8a6238"], tint: 0x8f7260, roughness: 0.6, plate: "#161008", ink: "#f1ddb1", metal: BRASS },
  avorio: { color: 0xd8ccab, roughness: 0.26, plate: "#ded2ad", ink: "#140d07", metal: NICKEL },
};

function mesh(geometry, material, parent, { x = 0, y = 0, z = 0, cast = true, receive = true } = {}) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = cast;
  object.receiveShadow = receive;
  parent.add(object);
  return object;
}

export function createMetronome() {
  const group = new THREE.Group();

  const lacquer = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05, roughnessMap: wearTexture() });
  const metal = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.16 });
  const satin = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.32, roughnessMap: brushedTexture() });
  const hole = new THREE.MeshStandardMaterial({ color: 0x020202, roughness: 0.9 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.75 });
  const engraved = medallionTexture();
  const badge = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.3, map: engraved, bumpMap: engraved, bumpScale: 2 });
  // rod and weight have their own materials: in the close-up of the scale they turn see-through
  const rodMetal = metal.clone();
  const rodSatin = satin.clone();
  const rodHole = hole.clone();
  const plateMaterial = new THREE.MeshLambertMaterial(); // matte: reflections would wash out the printed scale

  // case: body, wider lower part, a metal band around it and rubber feet
  mesh(taperedBox({ y0: 0.09, y1: HEIGHT, halfWidth: [halfWidth(0.09), halfWidth(HEIGHT)], halfDepth: [halfDepth(0.09), halfDepth(HEIGHT)], radius: 0.09 }), lacquer, group);
  const base = (y) => ({ w: halfWidth(y) + 0.03, d: halfDepth(y) + 0.16 });
  const slab = (y0, y1, grow, radius, material) => mesh(taperedBox({
    y0, y1,
    halfWidth: [base(y0).w + grow, base(y1).w + grow],
    halfDepth: [base(y0).d + grow, base(y1).d + grow],
    radius,
  }), material, group);
  slab(0.08, APRON, 0, 0.07, lacquer);
  slab(0.11, 0.155, 0.012, 0.012, lacquer); // plinth moulding
  slab(APRON - 0.085, APRON - 0.062, 0.006, 0.008, metal);
  for (const x of [-0.82, 0.82]) {
    for (const z of [-0.66, 0.66]) {
      mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.07, 32), rubber, group, { x, y: 0.035, z });
      mesh(new THREE.TorusGeometry(0.104, 0.012, 12, 40), metal, group, { x, y: 0.072, z }).rotation.x = Math.PI / 2;
    }
  }

  // everything on the slanted front face
  const face = new THREE.Group();
  face.position.z = halfDepth(0);
  face.rotation.x = -TILT;
  group.add(face);

  // metal frame, scale plate and the four screws that hold it
  mesh(trapezoid({ y0: PLATE.bottom - 0.035, y1: PLATE.top + 0.035, half0: 0.665, half1: 0.44, width: PLATE.width }), satin, face, { z: 0.006, cast: false });
  const plate = mesh(trapezoid({ y0: PLATE.bottom, y1: PLATE.top, half0: 0.625, half1: 0.405, width: PLATE.width }), plateMaterial, face, { z: 0.013, cast: false });
  plate.userData.part = "plate";
  const screw = (x, y, turn) => {
    const head = mesh(new THREE.SphereGeometry(0.022, 24, 12), metal, face, { x, y, z: 0.012, cast: false });
    head.scale.z = 0.45;
    mesh(new THREE.BoxGeometry(0.034, 0.006, 0.004), hole, face, { x, y, z: 0.022, cast: false }).rotation.z = turn;
  };
  screw(-0.565, PLATE.bottom + 0.05, 0.5);
  screw(0.565, PLATE.bottom + 0.05, -0.9);
  screw(-0.36, PLATE.top - 0.05, 1.3);
  screw(0.36, PLATE.top - 0.05, 0.1);

  // engraved medallion on the lower part
  mesh(new THREE.CircleGeometry(0.19, 64), badge, face, { y: 0.66, z: 0.167, cast: false });
  mesh(new THREE.TorusGeometry(0.192, 0.012, 16, 80), metal, face, { y: 0.66, z: 0.167 });

  // the handle slot at the top, with its catch for the rod
  const slot = mesh(new THREE.CapsuleGeometry(0.038, 0.17, 6, 20), hole, face, { y: 3.235, z: 0.018, cast: false });
  slot.rotation.z = Math.PI / 2;
  slot.scale.z = 0.2;
  mesh(new THREE.TorusGeometry(0.043, 0.008, 12, 48), metal, face, { y: 3.235, z: 0.02 }).scale.x = 2.9;
  mesh(new THREE.BoxGeometry(0.05, 0.028, 0.03), metal, face, { y: 3.268, z: 0.03 });

  // slot on top of the lower case, with its collar, where the rod comes out
  mesh(new THREE.BoxGeometry(0.86, 0.016, 0.17), satin, face, { y: APRON + 0.002, z: 0.09, cast: false });
  mesh(new THREE.BoxGeometry(0.76, 0.012, 0.095), hole, face, { y: APRON + 0.008, z: 0.09, cast: false });

  // rod and weight
  const rod = new THREE.Group();
  rod.position.set(0, PIVOT, 0.09);
  face.add(rod);
  mesh(new THREE.BoxGeometry(0.05, ROD, 0.022), rodSatin, rod, { y: ROD / 2 });
  mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.022, 24), rodSatin, rod, { y: ROD }).rotation.x = Math.PI / 2;
  const weight = new THREE.Group();
  rod.add(weight);
  mesh(taperedBox({ y0: -WEIGHT / 2, y1: WEIGHT / 2, halfWidth: [0.115, 0.165], halfDepth: [0.07, 0.07], radius: 0.022 }), rodMetal, weight);
  for (const y of [WEIGHT / 2 - 0.045, WEIGHT / 2 - 0.07]) mesh(new THREE.BoxGeometry(0.2, 0.007, 0.01), rodHole, weight, { y, z: 0.068, cast: false });
  // the spring clip that holds the weight on the rod
  mesh(new THREE.BoxGeometry(0.075, 0.12, 0.012), rodSatin, weight, { y: -0.04, z: 0.072 });
  mesh(new THREE.SphereGeometry(0.018, 20, 12), rodMetal, weight, { y: -0.065, z: 0.08 });

  // winding key and accent knob on the right side
  const sideX = (y) => halfWidth(y) + (y < APRON ? 0.02 : -0.01);
  function sideControl(y) {
    const control = new THREE.Group();
    control.position.set(sideX(y), y, 0);
    group.add(control);
    mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.035, 48), metal, control, { x: 0.012 }).rotation.z = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.085, 0.014, 12, 48), satin, control, { x: 0.032 }).rotation.y = Math.PI / 2;
    const spin = new THREE.Group();
    control.add(spin);
    return spin;
  }
  const key = sideControl(0.62);
  mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.24, 32), metal, key, { x: 0.14 }).rotation.z = Math.PI / 2;
  mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.06, 32), metal, key, { x: 0.245 }).rotation.z = -Math.PI / 2;
  mesh(keyPlate(), metal, key, { x: 0.26 });

  const knob = sideControl(1.62);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 24), metal, knob, { x: 0.1 }).rotation.z = Math.PI / 2;
  mesh(knurled({ radius: 0.082, length: 0.09, teeth: 44 }), satin, knob, { x: 0.27 });
  mesh(new THREE.SphereGeometry(0.052, 32, 20), metal, knob, { x: 0.32 });

  // generous invisible areas, so that fingers can grab the parts
  const invisible = new THREE.MeshBasicMaterial({ visible: false });
  const hit = (name, geometry, parent, at) => {
    const object = mesh(geometry, invisible, parent, { ...at, cast: false, receive: false });
    object.userData.part = name;
    return object;
  };
  const hits = [
    hit("weight", new THREE.BoxGeometry(0.62, 0.52, 0.3), weight),
    hit("rod", new THREE.BoxGeometry(0.34, ROD - 0.5, 0.2), rod, { y: ROD / 2 + 0.25 }),
    hit("key", new THREE.BoxGeometry(0.55, 0.55, 0.55), key, { x: 0.24 }),
    hit("knob", new THREE.BoxGeometry(0.5, 0.42, 0.42), knob, { x: 0.22 }),
  ];
  const moving = [];
  rod.traverse((object) => { if (object.isMesh && object.material !== invisible) moving.push(object); });
  let seeThrough = 0;

  // the red reading line of the close-up, with the BPM it points at: it rides on the top edge of the weight
  const reader = new THREE.Group();
  reader.visible = false;
  face.add(reader);
  const overlay = (map) => new THREE.MeshBasicMaterial({ color: map ? 0xffffff : 0xff2416, map, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false });
  const lineMaterial = overlay(null);
  const tag = document.createElement("canvas");
  tag.width = 256;
  tag.height = 120;
  const tagTexture = toTexture(tag);
  const tagMaterial = overlay(tagTexture);
  const line = mesh(new THREE.PlaneGeometry(1, 0.007), lineMaterial, reader, { z: 0.014, cast: false, receive: false }); // on the plate: no parallax with the marks
  const label = mesh(new THREE.PlaneGeometry(0.2, 0.094), tagMaterial, reader, { z: 0.015, cast: false, receive: false });
  line.renderOrder = label.renderOrder = 10;
  let marked = null;
  function mark(bpm) {
    if (bpm === marked) return;
    marked = bpm;
    const g = tag.getContext("2d");
    g.clearRect(0, 0, 256, 120);
    g.fillStyle = "#d81f12";
    g.beginPath();
    g.roundRect(4, 4, 248, 112, 26);
    g.fill();
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = '700 84px "Avenir Next Condensed", Arial, sans-serif';
    g.fillText(String(bpm), 128, 64);
    tagTexture.needsUpdate = true;
  }
  function placeReader(y) {
    const half = 0.625 - (0.22 * (y - PLATE.bottom)) / (PLATE.top - PLATE.bottom); // the plate narrows
    reader.position.y = y;
    line.scale.x = half * 2;
    label.position.x = half + 0.035;
  }

  const drawn = {};
  let surfaces = null;
  let current = "nero";
  let plateTexture = null;

  function dress() {
    const finish = FINISH[current];
    const photo = surfaces?.[finish.surface];
    if (finish.wood && !photo) drawn[current] ??= woodTexture(finish.wood);
    lacquer.map = photo?.color ?? drawn[current] ?? null;
    lacquer.normalMap = photo?.normal ?? null;
    lacquer.roughnessMap = photo?.rough ?? surfaces?.smudges ?? lacquer.roughnessMap;
    lacquer.clearcoatRoughnessMap = surfaces?.smudges ?? null;
    lacquer.clearcoatRoughness = surfaces ? 0.09 : 0.05;
    lacquer.color.set(photo ? finish.tint : finish.wood ? 0xffffff : finish.color);
    lacquer.roughness = finish.roughness;
    lacquer.needsUpdate = true;
    metal.color.set(finish.metal);
    satin.color.set(finish.metal);
    badge.color.set(finish.metal);
    rodMetal.color.set(finish.metal);
    rodSatin.color.set(finish.metal);
    if (surfaces) {
      rodMetal.roughnessMap = surfaces.smudges;
      rodMetal.roughness = 0.34;
      rodMetal.needsUpdate = true;
      metal.roughnessMap = surfaces.smudges;
      metal.roughness = 0.34;
      metal.needsUpdate = true;
    }
  }

  return {
    group,
    hits,
    plate,
    /** Where to look for a close-up of the scale (the middle of the slanted plate). */
    scaleView: {
      target: [0, (SCALE_TOP - SCALE_SPAN / 2) * Math.cos(TILT), halfDepth((SCALE_TOP - SCALE_SPAN / 2) * Math.cos(TILT))],
      azimuth: 0, polar: Math.PI / 2 - TILT, width: 1.5, height: 1.82,
    },
    /** 0 = solid rod and weight, 1 = almost invisible, to read what is behind. */
    fade(amount) {
      reader.visible = amount > 0.01;
      lineMaterial.opacity = tagMaterial.opacity = amount * amount;
      if (Math.abs(amount - seeThrough) < 0.002) return;
      seeThrough = amount;
      for (const material of [rodMetal, rodSatin, rodHole]) {
        if (material.transparent !== amount > 0.01) material.needsUpdate = true;
        material.transparent = amount > 0.01;
        material.depthWrite = amount <= 0.01;
        material.opacity = 1 - 0.84 * amount;
      }
      for (const object of moving) object.castShadow = amount < 0.5;
    },
    key,
    knob,
    setFinish(name) {
      current = Object.hasOwn(FINISH, name) ? name : "nero";
      const finish = FINISH[current];
      dress();
      plateTexture?.dispose();
      plateTexture = scaleTexture({ ...PLATE, yOf, ground: finish.plate, ink: finish.ink });
      plateMaterial.map = plateTexture;
      plateMaterial.needsUpdate = true;
    },
    setSurfaces(loaded) {
      surfaces = loaded;
      dress();
    },
    setAngle(angle) { rod.rotation.z = angle; },
    mark,
    setWeight(position) {
      weight.position.y = yOf(position) - WEIGHT / 2 - PIVOT;
      placeReader(yOf(position));
    },
    /** Position (0..1) of the scale under a world ray: where the reading line should go. */
    positionFromPlate(ray) {
      face.updateWorldMatrix(true, false);
      const local = ray.clone().applyMatrix4(face.matrixWorld.clone().invert());
      const point = local.at((0.014 - local.origin.z) / local.direction.z, new THREE.Vector3());
      return (SCALE_TOP - point.y) / SCALE_SPAN;
    },
    /** Weight position (0..1) for a world ray, following the current tilt of the rod. */
    positionFromRay(ray) {
      face.updateWorldMatrix(true, false);
      const inverse = face.matrixWorld.clone().invert();
      const local = ray.clone().applyMatrix4(inverse);
      const t = (rod.position.z - local.origin.z) / local.direction.z;
      const point = local.at(t, new THREE.Vector3());
      const along = point.x * -Math.sin(rod.rotation.z) + (point.y - PIVOT) * Math.cos(rod.rotation.z);
      return (SCALE_TOP - (along + WEIGHT / 2 + PIVOT)) / SCALE_SPAN;
    },
  };
}
