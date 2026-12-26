// Renderer, lights, table, camera and pointer interaction.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createMetronome } from "./model.js";
import { createDial, DIAL_RADIUS } from "./dial.js";
import { CLOCK, createClock } from "./clock.js";
import { radialTexture, woodTexture } from "./textures.js";
import { createReflection } from "./reflection.js";
import { loadRoom, loadSurfaces } from "./surfaces.js";
import { bpmFromPosition, weightPosition } from "../engine/tempo.js";
import { armAngle } from "../engine/beat.js";

// Two layouts: on wide screens the clock stands large at the right and the tuner lies at the left;
// on narrow ones both come in front of the metronome.
const LAYOUTS = {
  wide: {
    view: { target: [0.45, 1.72, 0.3], azimuth: 0.16, polar: 1.24, width: 7.4, height: 4.95 },
    clock: { x: 2.82, z: 0.8, scale: 2.05, turn: -0.28 },
    dial: { x: -1.75, z: 0.95, scale: 0.55, turn: 0.22 },
  },
  narrow: {
    view: { target: [0, 1.45, 0.8], azimuth: 0.12, polar: 1.2, width: 3.1, height: 5.3 },
    clock: { x: 0.52, z: 2.0, scale: 1.36, turn: -0.12 },
    dial: { x: -0.8, z: 2.05, scale: 0.42, turn: 0.2 },
  },
};
const TUNER_VIEW = { target: [0, 1.45, 2.7], azimuth: 0, polar: 1.46, width: 2.6, height: 2.9 };
// the tuner lies flat when not in use; raised, it faces the camera
const UP = { position: new THREE.Vector3(0, 1.45, 2.7), scale: 1 };
const DIAL_BACK = 0.33; // from its center to the back of the case

const ROOM_TURN = 0.35;

/** The photographed room plus two neutral soft boxes: the long highlights of a product photo. */
function studio(pmrem, room) {
  const set = new THREE.Scene();
  set.background = room;
  set.backgroundRotation.y = ROOM_TURN;
  set.backgroundIntensity = 0.55;
  const panel = (width, height, power, x, y, z) => {
    const box = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power * 1.04), side: THREE.DoubleSide }));
    box.position.set(x, y, z);
    box.lookAt(0, 1.5, 0);
    set.add(box);
  };
  panel(1.6, 7, 2.6, -7, 3, 4);
  panel(1, 6, 1.8, 7.5, 3, 1.5);
  panel(6, 2.5, 1.2, 0, 8, 2);
  return pmrem.fromScene(set, 0.015).texture;
}

/**
 * @param on {toggle(), bpm(bpm), nudge(steps), picked(), wind(amount), knob(), tuner(), instrument(), clock(), scale(), session(),
 *   resetSession(), background(), materialsFailed(), fileLoaded(url, loaded, total), roomLoading(fraction)}
 */
export function createStage(host, on) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.append(renderer.domElement);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", "Metronomo: trascina il peso per cambiare velocità, tocca l'asta per avviare, tocca il peso per leggere la scala, tocca l'accordatore per aprirlo, tocca l'orologio per avviare la sessione");
  canvas.setAttribute("role", "img");

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.5;

  const key = new THREE.DirectionalLight(0xfff0de, 2.2);
  key.position.set(-3.5, 6.5, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 6, bottom: -3, near: 1, far: 16 });
  key.shadow.bias = -0.0004;
  key.shadow.radius = 6;
  const rim = new THREE.DirectionalLight(0xbfd2ff, 0.9);
  rim.position.set(5, 3.5, -3.5);
  const fill = new THREE.DirectionalLight(0xeef2ff, 0.5);
  fill.position.set(3, 2, 5);
  scene.add(key, rim, fill);

  // round table fading into the background (drawn wood until the photo arrives)
  const wood = woodTexture(["#3b2414", "#160b04", "#6d4526"], 31);
  wood.repeat.set(2, 2);
  const tableMaterial = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.5, transparent: true, alphaMap: radialTexture([[0, "#fff"], [0.45, "#fff"], [1, "#000"]]) });
  const table = new THREE.Mesh(new THREE.CircleGeometry(7, 96), tableMaterial);
  table.rotation.x = -Math.PI / 2;
  table.receiveShadow = true;
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 2.9),
    new THREE.MeshBasicMaterial({ map: radialTexture([[0, "rgba(0,0,0,0.85)"], [0.55, "rgba(0,0,0,0.5)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = 0.005;
  const reflection = createReflection(5);
  scene.add(table, reflection, contact);

  const metronome = createMetronome();
  const dial = createDial();
  // the flip clock, on the table at the other side
  const twelve = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hourCycle?.startsWith("h1") ?? false;
  const clock = createClock({ twelve, reduced });
  scene.add(metronome.group, dial.group, clock.group);

  let failed = false;
  const fail = (error) => {
    console.warn(error);
    if (!failed) on.materialsFailed();
    failed = true;
  };
  // every loader of three.js reports here
  THREE.DefaultLoadingManager.onProgress = on.fileLoaded;
  const room$ = loadRoom(on.roomLoading).then((room) => {
    scene.environment = studio(pmrem, room);
    scene.environmentIntensity = 0.8;
    scene.background = room;
    scene.backgroundRotation.y = ROOM_TURN;
    scene.backgroundBlurriness = 0.55;
    scene.backgroundIntensity = 0.045;
  }, fail);
  const surfaces$ = loadSurfaces().then((surfaces) => {
    metronome.setSurfaces(surfaces);
    clock.setSurfaces(surfaces);
    tableMaterial.map = surfaces.table.color;
    tableMaterial.normalMap = surfaces.table.normal;
    tableMaterial.roughnessMap = surfaces.table.rough;
    tableMaterial.color.set(0x8f7b70);
    tableMaterial.roughness = 0.75;
    tableMaterial.clearcoat = 0.45;
    tableMaterial.clearcoatRoughness = 0.18;
    tableMaterial.needsUpdate = true;
  }, fail);

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enablePan: false, enableZoom: false, enableDamping: true, rotateSpeed: 0.5,
    minAzimuthAngle: -0.85, maxAzimuthAngle: 0.95, minPolarAngle: 1.05, maxPolarAngle: 1.52,
  });

  let layout = LAYOUTS.wide;
  function arrange(aspect) {
    layout = aspect < 1.1 ? LAYOUTS.narrow : LAYOUTS.wide;
    const c = layout.clock;
    clock.group.scale.setScalar(c.scale);
    clock.group.position.set(c.x, (CLOCK.height / 2 + CLOCK.feet) * c.scale, c.z);
    clock.group.rotation.y = c.turn;
  }
  function viewOf(name) {
    if (name === "tuner") return TUNER_VIEW;
    if (name === "scale") return metronome.scaleView;
    if (name !== "clock") return layout.view;
    const { position, scale, rotation } = clock.group;
    return { target: position.toArray(), azimuth: rotation.y, polar: 1.34, width: CLOCK.width * scale.x * 1.12, height: CLOCK.height * scale.x * 1.5 };
  }

  let view = "metronome";
  let flight = null; // camera moving towards a view
  let faded = 0; // rod and weight see-through in the close-up of the scale
  let raised = 0; // 0 = the tuner lies on the table, 1 = in front of the camera
  const rest = new THREE.Vector3(); // where the tuner lies
  const distanceFor = ({ width, height }) => {
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    return Math.max(height / 2 / tan, width / 2 / tan / camera.aspect) + 0.45;
  };
  const place = (spherical, target) => {
    camera.position.setFromSpherical(spherical).add(target);
    controls.target.copy(target);
    camera.lookAt(target);
  };
  const goal = (name) => {
    const v = viewOf(name);
    return { target: new THREE.Vector3(...v.target), spherical: new THREE.Spherical(distanceFor(v), v.polar, v.azimuth) };
  };
  function flyTo(name) {
    view = name;
    flight = goal(name);
    if (reduced) {
      place(flight.spherical, flight.target);
      flight = null;
    }
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    arrange(camera.aspect);
    placeDial();
    const next = goal(view);
    const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
    spherical.radius = next.spherical.radius;
    place(spherical, next.target);
    if (flight) flight = next;
  }
  {
    arrange((host.clientWidth || 1) / (host.clientHeight || 1));
    camera.aspect = (host.clientWidth || 1) / (host.clientHeight || 1);
    const start = goal(view);
    if (!reduced) start.spherical.theta = 1.1;
    place(start.spherical, start.target);
  }
  new ResizeObserver(resize).observe(host);
  resize();
  flyTo("metronome");

  // ---- pointer ----
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let drag = null;
  let lastEmptyTap = 0;

  const aim = (event) => {
    const box = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster;
  };
  const targets = { metronome: [...metronome.hits, dial.hit, ...clock.hits], tuner: [dial.symbolHit, dial.hit], clock: clock.hits, scale: [metronome.plate] };
  const partAt = (event) => aim(event).intersectObjects(targets[view], false)[0]?.object.userData.part;

  const pick = (event) => bpmFromPosition(metronome.positionFromPlate(aim(event).ray));

  // close-up of the scale: the wheel moves the reading line, down = faster (as the weight does)
  let scrolled = 0;
  let wheelDone = 0;
  canvas.addEventListener("wheel", (event) => {
    if (view !== "scale") return;
    event.preventDefault();
    // a mouse wheel notch is one BPM; a trackpad sends many small movements, added up
    const notch = event.deltaMode !== 0 || Math.abs(event.deltaY) >= 30 || (event.wheelDeltaY && event.wheelDeltaY % 120 === 0);
    scrolled = notch ? Math.sign(event.deltaY) : scrolled + event.deltaY / 30;
    const steps = Math.trunc(scrolled);
    if (!steps) return;
    scrolled -= steps;
    on.nudge(steps);
    clearTimeout(wheelDone);
    wheelDone = setTimeout(() => on.picked(), 450); // one confirmation when the wheel stops
  }, { passive: false });

  canvas.addEventListener("pointerdown", (event) => {
    if (drag || !event.isPrimary) return;
    const part = partAt(event);
    flight = null;
    drag = { part, x: event.clientX, y: event.clientY, lastY: event.clientY, moved: false };
    if (part) {
      controls.enabled = false;
      canvas.setPointerCapture(event.pointerId);
    }
  }, { capture: true });

  canvas.addEventListener("pointermove", (event) => {
    if (!drag) {
      const part = partAt(event);
      canvas.style.cursor = view === "tuner" && part === "dial" ? "default" : { weight: "ns-resize", rod: "pointer", key: "grab", knob: "pointer", dial: "pointer", symbol: "pointer", clock: "pointer", reset: "pointer", plate: "ns-resize" }[part] ?? "default";
      return;
    }
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6) drag.moved = true;
    if (!drag.moved) return;
    if (drag.part === "weight") on.bpm(bpmFromPosition(metronome.positionFromRay(aim(event).ray)));
    else if (drag.part === "plate") on.bpm(pick(event));
    else if (drag.part === "key") {
      const delta = Math.abs(event.clientY - drag.lastY);
      drag.lastY = event.clientY;
      on.wind(delta / 500);
    }
  });

  const release = (event) => {
    if (!drag) return;
    const { part, moved } = drag;
    drag = null;
    controls.enabled = true;
    if (event.type === "pointercancel") return;
    if (moved) {
      if (part === "weight" || part === "plate") on.picked();
      return;
    }
    if (part === "plate") {
      on.bpm(pick(event));
      on.picked();
    } else if (part === "rod") on.toggle();
    else if (part === "weight") {
      if (view === "metronome") on.scale(); // a tap on the weight: read the scale
    } else if (part === "knob") on.knob();
    else if (part === "key") on.wind(0.12);
    else if (part === "dial") {
      if (view === "metronome") on.tuner();
    } else if (part === "symbol") on.instrument();
    else if (part === "clock" || part === "reset") {
      if (view !== "clock") on.clock(); // first tap on the clock: come closer
      else if (part === "clock") on.session();
      else {
        clock.press();
        on.resetSession();
      }
    } else {
      // the background: back to the whole table; twice, the camera is straightened too
      if (view === "metronome" && event.timeStamp - lastEmptyTap < 350) flyTo(view);
      lastEmptyTap = event.timeStamp;
      on.background();
    }
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  // ---- animation ----
  let angle = 0;
  let weightAt = weightPosition(96);
  let weightGoal = weightAt;
  let keyTurn = 0;
  let knobOut = 0;
  let previous = performance.now();
  let slow = 0;

  function placeDial() {
    const { x, z, scale, turn } = layout.dial;
    rest.set(x, DIAL_BACK * scale, z);
    dial.group.position.lerpVectors(rest, UP.position, raised);
    dial.group.position.y += Math.sin(Math.PI * raised) * 0.5; // picked up, not dragged
    dial.group.scale.setScalar(THREE.MathUtils.lerp(scale, UP.scale, raised));
    dial.group.rotation.set((-Math.PI / 2) * (1 - raised), 0, turn * (1 - raised));
    dial.stand(raised > 0.6);
  }
  placeDial();

  function frame(now, { phase, swing, bpm, accentStep }) {
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    const ease = (rate) => 1 - Math.exp(-rate * dt);

    // the arm follows the audio exactly; only start and stop are eased
    const wanted = armAngle(phase, swing);
    if (phase !== null && (phase >= -0.3 || Math.abs(wanted - angle) < 0.08)) angle = wanted;
    else angle += (wanted - angle) * ease(phase === null ? 6 : 14);
    metronome.setAngle(angle);

    weightGoal = weightPosition(bpm);
    weightAt = drag?.part === "weight" || drag?.part === "plate" ? weightGoal : weightAt + (weightGoal - weightAt) * ease(10);
    metronome.setWeight(weightAt);
    metronome.mark(bpm);

    keyTurn *= 1 - ease(8);
    metronome.key.rotation.x += keyTurn * ease(8);
    if (phase !== null && swing > 0) metronome.key.rotation.x -= dt * 0.04;
    knobOut += (accentStep * 0.028 - knobOut) * ease(12);
    metronome.knob.position.x = knobOut;

    raised += ((view === "tuner" ? 1 : 0) - raised) * (reduced ? 1 : ease(6));
    faded += ((view === "scale" ? 1 : 0) - faded) * (reduced ? 1 : ease(6));
    metronome.fade(faded);
    placeDial();
    dial.update(dt);
    clock.update(dt);

    if (flight) {
      const current = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      const k = ease(4);
      current.radius += (flight.spherical.radius - current.radius) * k;
      current.theta += (flight.spherical.theta - current.theta) * k;
      current.phi += (flight.spherical.phi - current.phi) * k;
      const target = controls.target.clone().lerp(flight.target, k);
      place(current, target);
      if (Math.abs(current.theta - flight.spherical.theta) < 0.002 && target.distanceTo(flight.target) < 0.002) flight = null;
    } else {
      controls.update();
    }
    renderer.render(scene, camera);

    // slow phone: lower the quality once
    slow = dt > 0.034 && !document.hidden ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 90 && renderer.shadowMap.enabled) {
      renderer.shadowMap.enabled = false;
      renderer.setPixelRatio(1);
      reflection.visible = false;
      scene.traverse((object) => { if (object.material) object.material.needsUpdate = true; });
      resize();
    }
  }

  return {
    frame,
    /** Settles when the photographed materials are in place, or have failed. */
    ready: Promise.allSettled([room$, surfaces$]),
    dial,
    clock,
    setFinish: (name) => metronome.setFinish(name),
    spinKey(amount) { keyTurn += amount * Math.PI * 4; },
    /** "metronome" (the whole table), "tuner", "clock" or "scale". */
    focus(name) { if (name !== view) flyTo(name); },
  };
}
