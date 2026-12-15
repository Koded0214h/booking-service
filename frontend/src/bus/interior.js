// Floor, dashboard, the 18 seats and the people in them.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { SEAT_NUMBERS, seatPosition } from "../seats.js";
import { mergeByMaterial } from "./merge.js";
import { adireTexture } from "./textures.js";

const ROW_X = [1.5, 0.74, -0.02, -0.78, -1.54, -2.28];
const COLUMN_Z = [-0.63, -0.21, 0.21, 0.63];
const CUSHION = 0.9; // height people sit at

// Join many coloured shapes into one mesh, so a person is drawn in one go.
function merged(parts, material) {
  const geometries = parts.map(([geometry, color]) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    g.deleteAttribute("uv");
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function limb(from, to, radius) {
  const length = from.distanceTo(to);
  const geometry = new THREE.CapsuleGeometry(radius, length, 6, 14);
  const turn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), to.clone().sub(from).normalize());
  const middle = from.clone().add(to).multiplyScalar(0.5);
  return geometry.applyQuaternion(turn).translate(middle.x, middle.y, middle.z);
}

const ball = (x, y, z, sx, sy, sz) => new THREE.SphereGeometry(1, 28, 20).scale(sx, sy, sz).translate(x, y, z);

const OUTFITS = [
  { skin: "#5b3721", top: "#f3efe4", bottom: "#26324f", head: "fila", accent: "#a3202c" },
  { skin: "#7a4a2c", top: "#c8306a", bottom: "#c8306a", head: "gele", accent: "#f0a51e" },
  { skin: "#432716", top: "#1f7a52", bottom: "#33373b", head: "short", accent: "#15110f" },
  { skin: "#8a5836", top: "#e8791f", bottom: "#2a4b8d", head: "afro", accent: "#1a1411" },
  { skin: "#62402a", top: "#5aa0c8", bottom: "#4a4138", head: "cap", accent: "#1c2b4a" },
  { skin: "#4c2d1b", top: "#7b4fa3", bottom: "#7b4fa3", head: "gele", accent: "#39b3a6" },
  { skin: "#704529", top: "#d9c08a", bottom: "#d9c08a", head: "fila", accent: "#1f5c3d" },
  { skin: "#583520", top: "#d8d9d4", bottom: "#22262a", head: "braids", accent: "#191210" },
];

// Which clothes each seat's passenger wears, so neighbours never match.
const CLOTHES = [0, 2, 4, 6, 1, 3, 5, 7, 0, 1, 2, 6, 3, 4, 5, 7, 0, 1];

function dress(number) {
  const { top, bottom } = OUTFITS[CLOTHES[number - 1]];
  const { head, accent } = OUTFITS[(number * 3) % OUTFITS.length];
  return { skin: OUTFITS[(number * 5) % OUTFITS.length].skin, top, bottom, head, accent };
}

function headwear(kind, color) {
  const skull = (r, cut) =>
    new THREE.SphereGeometry(r, 28, 18, 0, Math.PI * 2, 0, cut).scale(1, 1.14, 0.95).rotateZ(0.28).translate(-0.035, 0.775, 0);
  if (kind === "short") return [[skull(0.108, 1.5), color]];
  if (kind === "afro") return [[ball(-0.055, 0.83, 0, 0.145, 0.14, 0.15), color]];
  if (kind === "braids") {
    const strands = [-0.07, -0.025, 0.025, 0.07].map((z) => [limb(V(-0.12, 0.79, z), V(-0.145, 0.48, z * 1.25), 0.02), color]);
    return [[skull(0.11, 1.65), color], ...strands];
  }
  if (kind === "cap") {
    const peak = new THREE.CylinderGeometry(0.085, 0.085, 0.012, 24).scale(1.1, 1, 0.9).translate(0.075, 0.83, 0);
    return [[skull(0.112, 1.35), color], [peak, color]];
  }
  if (kind === "fila") {
    const cap = new THREE.CylinderGeometry(0.093, 0.108, 0.13, 28).rotateX(0.18).rotateZ(0.14).translate(-0.045, 0.895, 0);
    const fold = ball(-0.055, 0.955, 0.035, 0.09, 0.035, 0.1);
    return [[skull(0.106, 1.5), "#15110f"], [cap, color], [fold, color]];
  }
  // gele: wide, folded headtie
  const folds = [0, 1, 2, 3].map((i) =>
    new THREE.TorusGeometry(0.105 + i * 0.016, 0.034, 12, 36).scale(1, 1.18, 1).rotateX(Math.PI / 2 + (i % 2 ? 0.2 : -0.16)).translate(-0.05 - i * 0.012, 0.845 + i * 0.037, 0),
  );
  return [[ball(-0.06, 0.87, 0, 0.11, 0.1, 0.11), color], ...folds.map((g) => [g, color]), [ball(-0.13, 0.96, 0.08, 0.07, 0.05, 0.1), color]];
}

// Origin is where they sit; they face +x like the bus.
function person({ skin, top, bottom, head, accent }, driving = false) {
  const parts = [
    [new THREE.CapsuleGeometry(0.125, 0.25, 8, 24).scale(0.82, 1, 1.22).rotateZ(0.1).translate(-0.075, 0.28, 0), top],
    [ball(-0.1, 0.475, 0, 0.1, 0.075, 0.195), top],
    [ball(-0.03, 0.08, 0, 0.14, 0.1, 0.17), bottom],
    [new THREE.CylinderGeometry(0.043, 0.052, 0.12, 16).translate(-0.075, 0.585, 0), skin],
    [ball(-0.03, 0.735, 0, 0.098, 0.122, 0.09), skin],
    [ball(0.064, 0.73, 0, 0.018, 0.022, 0.016), skin],
    ...headwear(head, accent),
  ];
  for (const s of [1, -1]) {
    const shoulder = V(-0.09, 0.45, s * 0.185);
    const elbow = driving ? V(0.1, 0.27, s * 0.23) : V(0.01, 0.2, s * 0.205);
    const hand = driving ? V(0.36, 0.33, s * 0.14) : V(0.22, 0.13, s * 0.09);
    const knee = V(0.35, 0.06, s * 0.1);
    parts.push(
      [limb(shoulder, elbow, 0.05), top],
      [limb(elbow, hand, 0.034), skin],
      [ball(hand.x + 0.03, hand.y, hand.z, 0.045, 0.028, 0.036), skin],
      [ball(-0.035, 0.735, s * 0.09, 0.02, 0.03, 0.012), skin],
      [limb(V(0, 0.06, s * 0.09), knee, 0.072), bottom],
      [limb(knee, V(0.36, -0.3, s * 0.1), 0.054), bottom],
      [ball(0.41, -0.37, s * 0.1, 0.1, 0.045, 0.045), "#1b1715"],
    );
  }
  return parts;
}

export function createInterior() {
  const group = new THREE.Group();
  const fixed = new THREE.Group(); // everything that never changes
  const adire = adireTexture();
  const cloth = new THREE.MeshStandardMaterial({ map: adire, roughness: 0.85 });
  const bookedCloth = new THREE.MeshStandardMaterial({ map: adire, color: "#596074", roughness: 0.9 });
  const hoverCloth = new THREE.MeshStandardMaterial({ map: adire, roughness: 0.8, emissive: "#4a6fe0", emissiveIntensity: 0.4 });
  const pickedCloth = new THREE.MeshStandardMaterial({ color: "#00a064", roughness: 0.6, emissive: "#00794c", emissiveIntensity: 0.5 });
  const frame = new THREE.MeshStandardMaterial({ color: "#24282b", roughness: 0.6 });
  const floor = new THREE.MeshStandardMaterial({ color: "#3c4144", roughness: 0.95 });
  const people = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });

  const block = (w, h, d, r, material, x, y, z) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };

  fixed.add(block(5.55, 0.05, 1.78, 0.02, floor, -0.02, 0.465, 0));
  for (let i = 0; i < 5; i++) fixed.add(block(4, 0.006, 0.012, 0.002, frame, -0.6, 0.493, 0.14 + i * 0.04));

  // Cab
  fixed.add(block(0.36, 0.3, 1.62, 0.07, frame, 2.45, 1.0, 0));
  fixed.add(block(0.1, 0.14, 0.36, 0.05, frame, 2.28, 1.13, COLUMN_Z[0]));
  const steering = new THREE.Group();
  steering.add(new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.015, 12, 48), frame));
  for (const turn of [0, 2.1, -2.1]) {
    const spoke = block(0.17, 0.026, 0.012, 0.005, frame, 0, 0, 0);
    spoke.geometry.translate(0.085, 0, 0);
    spoke.rotation.z = turn - Math.PI / 2;
    steering.add(spoke);
  }
  steering.position.set(2.02, 1.2, COLUMN_Z[0]);
  steering.rotation.set(0, -Math.PI / 2, 0);
  steering.rotateX(-0.75);
  fixed.add(steering);

  // Seats share their shapes; only the cloth changes.
  const upholstery = mergeGeometries([
    new RoundedBoxGeometry(0.46, 0.15, 0.4, 4, 0.055).rotateZ(0.04).translate(0.02, 0.83, 0),
    new RoundedBoxGeometry(0.12, 0.52, 0.4, 4, 0.05).rotateZ(0.14).translate(-0.21, 1.13, 0),
    new RoundedBoxGeometry(0.09, 0.15, 0.25, 4, 0.04).rotateZ(0.14).translate(-0.265, 1.46, 0),
  ]);
  const leg = new RoundedBoxGeometry(0.34, 0.3, 0.3, 2, 0.02);
  const hitShape = new THREE.BoxGeometry(0.6, 1.05, 0.42);

  const makeSeat = (x, z, material) => {
    const base = new THREE.Mesh(leg, frame);
    base.position.set(x, 0.62, z);
    fixed.add(base);
    const seat = new THREE.Group();
    const cover = new THREE.Mesh(upholstery, material);
    base.castShadow = base.receiveShadow = cover.castShadow = cover.receiveShadow = true;
    seat.add(cover);
    seat.position.set(x, 0, z);
    group.add(seat);
    return { seat, cover };
  };

  makeSeat(ROW_X[0], COLUMN_Z[0], bookedCloth);
  const driver = merged(person({ skin: "#51301c", top: "#f0c22a", bottom: "#2b3136", head: "cap", accent: "#8c1d22" }, true), people);
  driver.position.set(ROW_X[0] + 0.02, CUSHION, COLUMN_Z[0]);
  group.add(driver);

  const seats = new Map();
  const targets = [];
  for (const number of SEAT_NUMBERS) {
    const { row, column } = seatPosition(number);
    const x = ROW_X[row];
    const z = COLUMN_Z[column];
    const { seat, cover } = makeSeat(x, z, cloth);
    const target = new THREE.Mesh(hitShape);
    target.visible = false; // only used to find out what was clicked
    target.position.set(0.02, 1.05, 0);
    target.userData.seat = number;
    seat.add(target);
    targets.push(target);
    seats.set(number, {
      seat,
      cover,
      passenger: null,
      freeLabel: V(x - 0.2, 1.36, z),
      bookedLabel: V(x + 0.08, 1.2, z),
    });
  }
  group.add(mergeByMaterial(fixed));

  return {
    group,
    targets,
    seats,
    paintSeat(number, look) {
      const material = { booked: bookedCloth, picked: pickedCloth, hover: hoverCloth }[look] ?? cloth;
      seats.get(number).cover.material = material;
    },
    // Returns the passenger when one has just sat down.
    setPassenger(number, sitting) {
      const entry = seats.get(number);
      if (sitting === Boolean(entry.passenger)) return null;
      if (!sitting) {
        entry.seat.remove(entry.passenger);
        entry.passenger.geometry.dispose();
        entry.passenger = null;
        return null;
      }
      entry.passenger = merged(person(dress(number)), people);
      entry.passenger.position.set(0.02, CUSHION, 0);
      entry.seat.add(entry.passenger);
      return entry.passenger;
    },
  };
}
