// Puts the bus on the road: camera, light, animation and clicks.
// React tells it what to show; it tells React which seat was clicked.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

import { createBody, WHEELS } from "./body.js";
import { createInterior } from "./interior.js";
import { roadTexture, seededRandom, underShadowTexture } from "./textures.js";

const FOV = 26;
const CUT_CLOSED = 3.2; // the bus is cut off above this height
const CUT_OPEN = 1.345; // just above the window sills
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const spring = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const radians = THREE.MathUtils.degToRad;
const mix = THREE.MathUtils.lerp;

// Camera angles. `turn` goes round the bus from the front, `tilt` looks down.
const VIEWS = {
  wide: { outside: { turn: -40, tilt: 13 }, inside: { turn: -34, tilt: 52 } },
  tall: { outside: { turn: -34, tilt: 15 }, inside: { turn: -13, tilt: 56 } },
};
const SIZES = {
  outside: new THREE.Box3(new THREE.Vector3(-2.95, 0, -1.2), new THREE.Vector3(2.95, 2.75, 1.2)),
  inside: new THREE.Box3(new THREE.Vector3(-2.95, 0.3, -1.0), new THREE.Vector3(2.95, 1.6, 1.0)),
};

// Tufts of grass in the earth beside the road
function createGrass() {
  const random = seededRandom(11);
  const blades = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.011, 0.2, 4).translate(0, 0.1, 0),
    new THREE.MeshLambertMaterial(),
    1500,
  );
  const blade = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < blades.count; ) {
    const farSide = random() > 0.25;
    const x = (random() - 0.5) * 15;
    const z = farSide ? 2.35 + random() ** 1.6 * 2.6 : -5 - random() * 1.2;
    const size = 0.5 + random() * 0.9;
    for (let n = 0; n < 12 && i < blades.count; n++, i++) {
      blade.position.set(x + (random() - 0.5) * 0.2, 0, z + (random() - 0.5) * 0.2);
      blade.rotation.set((random() - 0.5) * 0.9, random() * 3, (random() - 0.5) * 0.9);
      blade.scale.setScalar(size * (0.6 + random() * 0.6));
      blade.updateMatrix();
      blades.setMatrixAt(i, blade.matrix);
      blades.setColorAt(i, color.setHSL(0.2 + random() * 0.07, 0.42, 0.2 + random() * 0.14));
    }
  }
  blades.receiveShadow = true;
  return blades;
}

export async function createBus({ canvas, getArea, placeLabel, onPick }) {
  // The sign writing is drawn with this font, so it has to be there first.
  await Promise.race([
    Promise.all([document.fonts.load("80px Danfo"), document.fonts.load("800 80px 'Hanken Grotesk Variable'")]),
    new Promise((resolve) => setTimeout(resolve, 2500)),
  ]);

  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // only redone when something moved
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.localClippingEnabled = true;
  renderer.debug.checkShaderErrors = false; // checking makes the first frame wait

  const scene = new THREE.Scene();
  const room = new THREE.PMREMGenerator(renderer);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.62;
  room.dispose();

  // Early morning sun, low and warm
  const sun = new THREE.DirectionalLight("#fff0d2", 2.7);
  sun.position.set(5.5, 9, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -5.5, right: 5.5, top: 4.5, bottom: -4.5, near: 2, far: 22 });
  scene.add(sun, new THREE.HemisphereLight("#e6f0ff", "#a8754f", 0.55));

  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 13).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: roadTexture(innerWidth < 800 ? 2048 : 3072), transparent: true, color: "#f2f2f2" }),
  );
  road.receiveShadow = true;
  scene.add(road, createGrass());

  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), CUT_CLOSED);
  const bus = new THREE.Group();
  const body = createBody([cut]);
  const interior = createInterior();
  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(6.9, 2.9).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: underShadowTexture(), transparent: true, opacity: 0.6, depthWrite: false }),
  );
  shade.position.y = 0.006;
  const sprung = new THREE.Group(); // everything that rocks on the suspension
  sprung.add(body.group, interior.group);
  bus.add(sprung, shade);
  scene.add(bus);
  for (const wheel of body.wheels) bus.add(wheel); // wheels stay on the ground

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
  const state = { open: 0, dragTurn: 0, dragTilt: 0, picked: null, hover: null, booked: new Set() };
  let view = "outside";

  // Drawing happens only when something changed, which saves battery.
  const animations = new Set();
  let frame = 0;
  let disposed = false;
  const redraw = () => {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  };

  // On slower graphics cards, moving pictures are drawn a little less sharp to
  // stay smooth. As soon as things stand still, the full sharpness comes back.
  const sharpest = Math.min(devicePixelRatio, 2);
  let movingSharpness = sharpest;
  let sharpness = 0;
  let lastFrame = 0;
  let slowFrames = 0;
  const sharpen = (wanted) => {
    if (wanted === sharpness) return;
    sharpness = wanted;
    renderer.setPixelRatio(wanted);
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
  };
  const keepSmooth = (now) => {
    slowFrames = now - lastFrame > 26 && now - lastFrame < 400 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    lastFrame = now;
    if (slowFrames > 3 && movingSharpness > 0.8) {
      movingSharpness = Math.max(0.8, movingSharpness * 0.75);
      slowFrames = 0;
    }
  };
  let settle = 0;
  const animate = (seconds, step, curve = ease) =>
    new Promise((done) => {
      if (calm) {
        step(1);
        renderer.shadowMap.needsUpdate = true;
        redraw();
        return done();
      }
      let start = null;
      animations.add(function tick(now) {
        start ??= now;
        const t = Math.min(1, (now - start) / 1000 / seconds);
        step(curve(t));
        if (t === 1) {
          animations.delete(tick);
          done();
        }
      });
      redraw();
    });

  // The distance at which the whole bus just fits in the free area of the page.
  function fit(size, turn, tilt, area, height) {
    const focal = height / 2 / Math.tan(radians(FOV / 2));
    const centre = size.getCenter(new THREE.Vector3());
    const towards = new THREE.Vector3(Math.cos(tilt) * Math.cos(turn), Math.sin(tilt), Math.cos(tilt) * Math.sin(turn));
    const right = new THREE.Vector3(0, 1, 0).cross(towards).normalize();
    const up = towards.clone().cross(right);
    let distance = 0;
    for (const x of [size.min.x, size.max.x])
      for (const y of [size.min.y, size.max.y])
        for (const z of [size.min.z, size.max.z]) {
          const corner = new THREE.Vector3(x, y, z).sub(centre);
          distance = Math.max(
            distance,
            (Math.abs(corner.dot(right)) * focal) / (area.width / 2) + corner.dot(towards),
            (Math.abs(corner.dot(up)) * focal) / (area.height / 2) + corner.dot(towards),
          );
        }
    return { centre, distance };
  }

  function placeCamera() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const area = getArea();
    const views = VIEWS[area.width > area.height * 0.95 ? "wide" : "tall"];
    const turn = radians(mix(views.outside.turn, views.inside.turn, state.open) + state.dragTurn);
    const tilt = radians(THREE.MathUtils.clamp(mix(views.outside.tilt, views.inside.tilt, state.open) + state.dragTilt, mix(5, 36, state.open), 80));
    const outside = fit(SIZES.outside, turn, tilt, area, height);
    const inside = fit(SIZES.inside, turn, tilt, area, height);
    const distance = mix(outside.distance, inside.distance, state.open);
    const centre = outside.centre.lerp(inside.centre, state.open);
    camera.position
      .set(Math.cos(tilt) * Math.cos(turn), Math.sin(tilt), Math.cos(tilt) * Math.sin(turn))
      .multiplyScalar(distance)
      .add(centre);
    camera.lookAt(centre);
    camera.aspect = width / height;
    // Shift the picture so the bus sits in the free area, not the page centre.
    camera.setViewOffset(width, height, width / 2 - (area.left + area.width / 2), height / 2 - (area.top + area.height / 2), width, height);
    camera.updateMatrixWorld();
  }

  const point = new THREE.Vector3();
  let drag = null;
  function draw(now) {
    frame = 0;
    const moving = animations.size > 0 || drag?.moved;
    if (animations.size) renderer.shadowMap.needsUpdate = true;
    for (const step of [...animations]) step(now);
    clearTimeout(settle);
    if (moving) {
      keepSmooth(now);
      sharpen(movingSharpness);
      if (movingSharpness !== sharpest) {
        settle = setTimeout(() => {
          sharpen(sharpest);
          redraw();
        }, 160);
      }
    } else {
      sharpen(sharpest);
    }
    placeCamera();
    renderer.render(scene, camera);
    for (const [number, seat] of interior.seats) {
      point.copy(state.booked.has(number) ? seat.bookedLabel : seat.freeLabel).applyMatrix4(sprung.matrixWorld).project(camera);
      placeLabel(number, ((point.x + 1) / 2) * canvas.clientWidth, ((1 - point.y) / 2) * canvas.clientHeight);
    }
    if (animations.size) redraw();
  }

  function paintSeats() {
    for (const number of interior.seats.keys()) {
      const look = state.booked.has(number) ? "booked" : number === state.picked ? "picked" : number === state.hover ? "hover" : "free";
      interior.paintSeat(number, look);
    }
    redraw();
  }

  function setView(next, seconds = 1.5) {
    view = next;
    const from = state.open;
    const to = next === "inside" ? 1 : 0;
    const turn = state.dragTurn;
    const tilt = state.dragTilt;
    return animate(seconds, (t) => {
      state.open = mix(from, to, t);
      state.dragTurn = mix(turn, 0, t);
      state.dragTilt = mix(tilt, 0, t);
      cut.constant = mix(CUT_CLOSED, CUT_OPEN, state.open);
    });
  }

  const rock = (amount, seconds = 0.9) =>
    animate(seconds, (t) => {
      const wave = Math.sin(t * Math.PI * 5) * (1 - t) ** 2;
      sprung.rotation.z = wave * amount;
      sprung.position.y = -Math.abs(wave) * amount * 0.9;
    }, (t) => t);

  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const drive = (seconds, from, to, curve) =>
    animate(seconds, (t) => {
      bus.position.x = mix(from, to, t);
      for (const wheel of body.wheels) wheel.rotation.z = (wheel.rotation.y ? 1 : -1) * (bus.position.x / WHEELS.radius);
    }, curve);

  // Drive in from behind, then open up so the seats can be chosen.
  // `shouldOpen` is asked at the last moment, when the seats have loaded.
  async function arrive(shouldOpen) {
    if (!calm) {
      await drive(1.7, -11, 0, easeOut);
      rock(0.016);
      await pause(350);
    }
    const open = !disposed && shouldOpen();
    if (open) await setView("inside");
    return open;
  }

  function flashLights() {
    return animate(1, (t) => {
      const flash = t < 1 ? (Math.sin(t * Math.PI * 4 - Math.PI / 2) + 1) * 2.2 : 0;
      body.lamp.emissiveIntensity = 0.35 + flash;
    }, (t) => t);
  }

  // A danfo leaves when it is full: close up, flash the lights, go.
  async function depart() {
    await setView("outside", 1.3);
    if (calm || disposed) return; // no driving off for people who prefer less motion
    rock(0.018, 1);
    await flashLights();
    if (!disposed) await drive(2.4, 0, 15, (t) => t ** 2.4);
  }

  // Dragging turns the bus; a click without dragging picks a seat.
  const ray = new THREE.Raycaster();
  const seatAt = (event) => {
    if (view !== "inside") return null;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2),
      camera,
    );
    const number = ray.intersectObjects(interior.targets)[0]?.object.userData.seat;
    return number && !state.booked.has(number) ? number : null;
  };
  const onDown = (event) => {
    if (event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, turn: state.dragTurn, tilt: state.dragTilt, moved: false };
    canvas.setPointerCapture(event.pointerId);
  };
  const onMove = (event) => {
    if (!drag) {
      const hover = seatAt(event);
      canvas.style.cursor = hover ? "pointer" : "grab";
      if (hover !== state.hover) {
        state.hover = hover;
        paintSeats();
      }
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    canvas.style.cursor = "grabbing";
    state.dragTurn = drag.turn + dx * 0.3;
    if (event.pointerType === "mouse") state.dragTilt = THREE.MathUtils.clamp(drag.tilt + dy * 0.15, -40, 40);
    redraw();
  };
  const onUp = (event) => {
    const clicked = drag && !drag.moved;
    drag = null;
    canvas.style.cursor = "grab";
    if (!clicked) return;
    const number = seatAt(event);
    if (number) onPick(number);
  };
  const onCancel = () => (drag = null);
  const onLeave = () => {
    if (state.hover === null) return;
    state.hover = null;
    paintSeats();
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);
  canvas.addEventListener("pointerleave", onLeave);

  const resize = () => {
    sharpness = 0; // the canvas has a new size, so set it again
    renderer.shadowMap.needsUpdate = true;
    if (frame) cancelAnimationFrame(frame);
    draw(performance.now());
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);

  // Prepare everything on the graphics card before the bus is shown.
  placeCamera();
  await renderer.compileAsync(scene, camera);

  let first = true;
  return {
    arrive,
    depart,
    flashLights,
    setView,
    redraw,
    setHover(number) {
      state.hover = number;
      paintSeats();
    },
    update(bookedNumbers, picked) {
      state.booked = new Set(bookedNumbers);
      state.picked = picked;
      for (const number of interior.seats.keys()) {
        const passenger = interior.setPassenger(number, state.booked.has(number));
        if (!passenger || first) continue;
        // Somebody just got in: they drop into the seat and the bus rocks.
        const seatHeight = passenger.position.y;
        animate(0.55, (t) => {
          passenger.scale.setScalar(Math.max(0.01, t));
          passenger.position.y = seatHeight + (1 - t) * 0.7;
        }, spring);
        rock(0.02, 1.1);
      }
      first = false;
      renderer.shadowMap.needsUpdate = true;
      paintSeats();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      animations.clear();
      watcher.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      canvas.removeEventListener("pointerleave", onLeave);
      scene.traverse((object) => {
        object.geometry?.dispose();
        for (const material of [object.material].flat()) {
          material?.map?.dispose();
          material?.dispose();
        }
      });
      scene.environment.dispose();
      renderer.dispose();
    },
  };
}
