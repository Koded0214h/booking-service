// The outside of the danfo.
//
// The walls are drawn flat, like a paper cut-out that goes all the way round
// the bus: `u` is the distance along the outline and `y` is the height. Windows
// and wheel arches are holes in that cut-out. `bend` then wraps it around the
// bus, which is what gives smooth corners and a raked windscreen.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import { mergeByMaterial } from "./merge.js";
import { lampTexture, plaidTexture, plateTexture, textTexture } from "./textures.js";

// Metres. The bus faces +x, up is +y, and its right-hand side is +z.
const A = 2.9; // half the length
const B = 0.95; // half the width
const R = 0.24; // corner radius seen from above
const SILL = 0.36;
const BELT = 1.24; // just under the windows
const TOP = 2.04; // where the roof starts
const WALL = 0.045;
export const WHEELS = { front: 1.72, rear: -1.72, radius: 0.35 };
const SCREEN_START = 1.2; // in front of this the body leans back

const corner = (Math.PI * R) / 2;
const halfEnd = B - R;
const side = 2 * (A - R);
const PERIMETER = 4 * halfEnd + 2 * side + 4 * corner;

// Distance along the outline for a point on each face, starting at the back.
const uRight = (x) => halfEnd + corner + (x + A - R);
const uFront = (z) => halfEnd + corner * 2 + side + (halfEnd - z);
const uLeft = (x) => halfEnd * 3 + corner * 3 + side + (A - R - x);
const uBack = (z) => (z >= 0 ? z : PERIMETER + z);

function outline(u) {
  const arc = (cx, cz, from, t) => {
    const angle = from - (t / corner) * (Math.PI / 2);
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    return { x: cx + nx * R, z: cz + nz * R, nx, nz };
  };
  let t = u;
  if (t <= halfEnd) return { x: -A, z: t, nx: -1, nz: 0 };
  if ((t -= halfEnd) <= corner) return arc(-A + R, halfEnd, Math.PI, t);
  if ((t -= corner) <= side) return { x: -A + R + t, z: B, nx: 0, nz: 1 };
  if ((t -= side) <= corner) return arc(A - R, halfEnd, Math.PI / 2, t);
  if ((t -= corner) <= 2 * halfEnd) return { x: A, z: halfEnd - t, nx: 1, nz: 0 };
  if ((t -= 2 * halfEnd) <= corner) return arc(A - R, -halfEnd, 0, t);
  if ((t -= corner) <= side) return { x: A - R - t, z: -B, nx: 0, nz: -1 };
  if ((t -= side) <= corner) return arc(-A + R, -halfEnd, -Math.PI / 2, t);
  return { x: -A, z: -halfEnd + (t - corner), nx: -1, nz: 0 };
}

// Lean the walls in towards the roof and the windscreen back.
function shape3d(x, y, z) {
  const up = Math.max(0, (y - BELT) / (TOP - BELT));
  const down = Math.max(0, (BELT - y) / (BELT - SILL));
  const front = Math.max(0, (x - SCREEN_START) / (A - SCREEN_START));
  const back = Math.max(0, (-x - 2) / (A - 2));
  return new THREE.Vector3(
    x - front * (0.5 * up + 0.07 * down * down) + back * (0.1 * up + 0.03 * down * down),
    y,
    z * (1 - 0.1 * up ** 1.3 - 0.035 * down ** 2),
  );
}

function surface(u, y, out = 0) {
  const p = outline(u);
  return shape3d(p.x + p.nx * out, y, p.z + p.nz * out);
}

// Directions on the bodywork at a point: along it, up it, and straight out.
function surfaceFrame(u, y) {
  const e = 0.004;
  const along = surface(u + e, y).sub(surface(u - e, y)).normalize();
  const up = surface(u, y + e).sub(surface(u, y - e)).normalize();
  const out = along.clone().cross(up).normalize();
  return { along, up, out };
}

const surfaceNormal = (u, y) => surfaceFrame(u, y).out;

// Split triangles until they follow the curves to within `TOLERANCE`. Flat
// panels keep a few big triangles; only corners and the nose get many.
const TOLERANCE = 0.002;
const LONGEST = 0.5;

function refine(flat) {
  const source = flat.index ? flat.toNonIndexed() : flat;
  const { position, normal, uv } = source.attributes;
  const vertex = (i) => {
    const v = { u: position.getX(i), y: position.getY(i), z: position.getZ(i), n: [normal.getX(i), normal.getY(i), normal.getZ(i)], uv: [uv.getX(i), uv.getY(i)] };
    v.at = surface(v.u, v.y);
    return v;
  };
  const middle = (a, b) => {
    const half = (p, q) => (p + q) / 2;
    const v = { u: half(a.u, b.u), y: half(a.y, b.y), z: half(a.z, b.z), n: a.n.map((c, i) => half(c, b.n[i])), uv: [half(a.uv[0], b.uv[0]), half(a.uv[1], b.uv[1])] };
    v.at = surface(v.u, v.y);
    return v;
  };
  // How badly a straight edge misses the curve. Both triangles sharing an edge
  // get the same answer, so no cracks appear between them.
  const miss = (a, b) => {
    const length = Math.hypot(a.u - b.u, a.y - b.y);
    if (length > LONGEST) return length;
    let worst = 0;
    for (const t of [0.3, 0.5, 0.7]) {
      const on = surface(a.u + (b.u - a.u) * t, a.y + (b.y - a.y) * t);
      worst = Math.max(worst, Math.hypot(on.x - a.at.x - (b.at.x - a.at.x) * t, on.z - a.at.z - (b.at.z - a.at.z) * t));
    }
    return worst > TOLERANCE ? worst : 0;
  };

  const done = [];
  const todo = [];
  for (let i = 0; i < position.count; i += 3) todo.push([vertex(i), vertex(i + 1), vertex(i + 2)]);
  while (todo.length) {
    const [a, b, c] = todo.pop();
    const edges = [miss(a, b), miss(b, c), miss(c, a)];
    const worst = Math.max(...edges);
    if (worst === 0) {
      done.push(a, b, c);
    } else if (worst === edges[0]) {
      const m = middle(a, b);
      todo.push([a, m, c], [m, b, c]);
    } else if (worst === edges[1]) {
      const m = middle(b, c);
      todo.push([b, m, a], [m, c, a]);
    } else {
      const m = middle(c, a);
      todo.push([c, m, b], [m, a, b]);
    }
  }
  return done;
}

function bend(flat, out) {
  const vertices = refine(flat);
  const position = new Float32Array(vertices.length * 3);
  const normal = new Float32Array(vertices.length * 3);
  const uv = new Float32Array(vertices.length * 2);
  vertices.forEach((v, i) => {
    surface(v.u, v.y, v.z + out).toArray(position, i * 3);
    // Turn the flat cut-out's normal the same way its surface was turned.
    const frame = surfaceFrame(THREE.MathUtils.clamp(v.u, 0.01, PERIMETER - 0.01), v.y);
    frame.along.multiplyScalar(v.n[0]).addScaledVector(frame.up, v.n[1]).addScaledVector(frame.out, v.n[2]).normalize().toArray(normal, i * 3);
    uv.set(v.uv, i * 2);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
}

function roundedRect(path, u0, y0, u1, y1, r) {
  path.moveTo(u0 + r, y0);
  path.lineTo(u1 - r, y0);
  path.absarc(u1 - r, y0 + r, r, -Math.PI / 2, 0);
  path.lineTo(u1, y1 - r);
  path.absarc(u1 - r, y1 - r, r, 0, Math.PI / 2);
  path.lineTo(u0 + r, y1);
  path.absarc(u0 + r, y1 - r, r, Math.PI / 2, Math.PI);
  path.lineTo(u0, y0 + r);
  path.absarc(u0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  return path;
}

const W0 = 1.33;
const W1 = 1.9;
const WINDOWS = [
  ...[[1.36, 2.5], [0.2, 1.16], [-1.0, 0.04], [-2.46, -1.16]].flatMap(([x0, x1]) => [
    [uRight(x0), W0, uRight(x1), W1],
    [uLeft(x1), W0, uLeft(x0), W1],
  ]),
  [uFront(0.79), W0, uFront(-0.79), W1 + 0.01],
  [uBack(0.07), W0 + 0.04, uBack(0.7), W1],
  [uBack(-0.7), W0 + 0.04, uBack(-0.07), W1],
];

function wallShape(grow = 0) {
  const shape = new THREE.Shape();
  shape.moveTo(0, SILL);
  const arches = [uRight(WHEELS.rear), uRight(WHEELS.front), uLeft(WHEELS.front), uLeft(WHEELS.rear)];
  for (const u of arches) {
    shape.lineTo(u - 0.44, SILL);
    shape.absarc(u, SILL, 0.44, Math.PI, 0, true);
  }
  shape.lineTo(PERIMETER, SILL);
  shape.lineTo(PERIMETER, TOP);
  shape.lineTo(0, TOP);
  for (const [u0, y0, u1, y1] of WINDOWS) {
    shape.holes.push(roundedRect(new THREE.Path(), u0 - grow, y0 - grow, u1 + grow, y1 + grow, 0.08));
  }
  return shape;
}

// The roof is a stack of rings, each a bit further in and a bit higher.
function roofGeometry() {
  const around = 160;
  const insets = [0, 0.004, 0.015, 0.035, 0.065, 0.1, 0.15, 0.22, 0.32, 0.45, 0.6, 0.78, B - 0.001];
  const points = [];
  const index = [];
  for (const inset of insets) {
    const edge = Math.min(1, inset / 0.15);
    const crown = Math.max(0, (inset - 0.15) / (B - 0.15));
    const y = TOP + 0.12 * Math.sqrt(1 - (1 - edge) ** 2) + 0.06 * Math.sin((crown * Math.PI) / 2);
    const r = Math.max(R - inset, 0);
    for (let i = 0; i < around; i++) {
      const p = outline((i / around) * PERIMETER);
      // Same outline, pulled in by `inset`.
      const cx = Math.sign(p.x) * Math.min(Math.abs(p.x), A - Math.max(inset, R));
      const cz = Math.sign(p.z) * Math.min(Math.abs(p.z), B - Math.max(inset, R));
      const onCorner = Math.abs(p.nx) > 0 && Math.abs(p.nz) > 0;
      const x = onCorner ? cx + p.nx * r : p.nx ? p.nx * (A - inset) : cx;
      const z = onCorner ? cz + p.nz * r : p.nz ? p.nz * (B - inset) : cz;
      const q = shape3d(x, TOP, z);
      points.push(q.x, y, q.z);
    }
  }
  for (let ring = 0; ring < insets.length - 1; ring++)
    for (let i = 0; i < around; i++) {
      const a = ring * around + i;
      const b = ring * around + ((i + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Yellow paint with harmattan dust building up towards the ground.
function dusty(geometry) {
  const paint = new THREE.Color("#ffc40a");
  const dust = new THREE.Color("#a8713c");
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const low = THREE.MathUtils.smoothstep(0.9 - position.getY(i), 0, 0.6);
    const patchy = Math.sin(position.getX(i) * 5.3) * Math.sin(position.getX(i) * 2.1 + position.getZ(i) * 3);
    const amount = low * (0.36 + patchy * 0.1);
    paint.clone().lerp(dust, amount).toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function wheel(materials) {
  const group = new THREE.Group();
  const r = WHEELS.radius;
  const lathe = (points, material) => {
    const mesh = new THREE.Mesh(
      new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), 56).rotateX(Math.PI / 2),
      material,
    );
    mesh.castShadow = true;
    group.add(mesh);
  };
  lathe([[0.205, -0.095], [0.3, -0.105], [r - 0.012, -0.085], [r, -0.06], [r, 0.06], [r - 0.012, 0.085], [0.3, 0.105], [0.205, 0.095]], materials.tyre);
  lathe([[0.001, 0.05], [0.055, 0.05], [0.065, 0.028], [0.12, 0.022], [0.15, 0.05], [0.185, 0.055], [0.195, 0.1], [0.212, 0.104]], materials.rim);
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const slot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.012, 16).rotateX(Math.PI / 2), materials.black);
    slot.position.set(Math.cos(angle) * 0.163, Math.sin(angle) * 0.163, 0.052);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 6).rotateX(Math.PI / 2), materials.chrome);
    nut.position.set(Math.cos(angle) * 0.085, Math.sin(angle) * 0.085, 0.032);
    group.add(slot, nut);
  }
  return mergeByMaterial(group);
}

export function createBody(clippingPlanes) {
  const group = new THREE.Group();
  const standard = (options) => new THREE.MeshStandardMaterial({ clippingPlanes, ...options });
  const lamp = lampTexture();
  const materials = {
    paint: new THREE.MeshPhysicalMaterial({ clippingPlanes, vertexColors: true, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.16, side: THREE.DoubleSide }),
    lining: standard({ color: "#c9c4b4", roughness: 0.9, side: THREE.DoubleSide }),
    black: standard({ color: "#15181a", roughness: 0.55 }),
    rubber: standard({ color: "#101213", roughness: 0.8, side: THREE.DoubleSide }),
    stripe: standard({ color: "#121414", roughness: 0.4 }),
    gap: standard({ color: "#3b2b06", roughness: 0.9 }),
    chrome: standard({ color: "#d9dcdd", roughness: 0.22, metalness: 1 }),
    steel: standard({ color: "#6f767a", roughness: 0.45, metalness: 0.8 }),
    tyre: standard({ color: "#1c1d1e", roughness: 0.92 }),
    rim: standard({ color: "#c9c7bd", roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ clippingPlanes, color: "#0d1a1d", roughness: 0.04, transparent: true, opacity: 0.5, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
    lamp: standard({ map: lamp, emissiveMap: lamp, roughness: 0.3, metalness: 0.2, emissive: "#ffe9b8", emissiveIntensity: 0.35 }),
    lens: new THREE.MeshPhysicalMaterial({ clippingPlanes, color: "#ffffff", roughness: 0.03, transparent: true, opacity: 0.22, envMapIntensity: 2 }),
    amber: standard({ color: "#ff8a1f", roughness: 0.25, emissive: "#ff6a00", emissiveIntensity: 0.25 }),
    red: standard({ color: "#b3141c", roughness: 0.25, emissive: "#7d0008", emissiveIntensity: 0.4 }),
  };
  const add = (geometry, material, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  // Put an object on the bodywork, facing outwards.
  const attach = (object, u, y, out = 0) => {
    object.position.copy(surface(u, y, out));
    object.lookAt(object.position.clone().add(surfaceNormal(u, y)));
    group.add(object);
    return object;
  };
  const box = (w, h, d, r, material) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), material);
    mesh.castShadow = true;
    return mesh;
  };
  // Paint and stickers sit on the bodywork; the offset stops them sinking into it.
  const onTop = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 };
  for (const material of [materials.stripe, materials.gap]) Object.assign(material, onTop);
  const flat = (u0, y0, u1, y1, out, material) =>
    add(bend(new THREE.ShapeGeometry(roundedRect(new THREE.Shape(), u0, y0, u1, y1, Math.min(0.02, (u1 - u0) / 2.1, (y1 - y0) / 2.1))), out), material, false);
  const decal = (u0, y0, u1, y1, out, texture) => {
    const plane = new THREE.PlaneGeometry(u1 - u0, y1 - y0).translate((u0 + u1) / 2, (y0 + y1) / 2, 0);
    return add(bend(plane, out), standard({ map: texture, transparent: true, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), false);
  };

  // Walls, lining and roof
  const bevel = { bevelSize: 0.012, bevelThickness: 0.012, bevelOffset: -0.012, bevelSegments: 2, curveSegments: 8 };
  add(dusty(bend(new THREE.ExtrudeGeometry(wallShape(), { depth: WALL - 0.024, ...bevel }), -WALL + 0.012)), materials.paint);
  add(bend(new THREE.ShapeGeometry(wallShape(0.02), 14), -WALL - 0.004), materials.lining, false);
  add(dusty(roofGeometry()), materials.paint);
  const gutter = new THREE.Shape();
  roundedRect(gutter, 0, TOP - 0.02, PERIMETER, TOP + 0.012, 0.01);
  add(bend(new THREE.ExtrudeGeometry(gutter, { depth: 0.02, bevelEnabled: false }), 0), materials.rubber);

  // Glass, each pane in a black rubber seal
  for (const [u0, y0, u1, y1] of WINDOWS) {
    add(bend(new THREE.ShapeGeometry(roundedRect(new THREE.Shape(), u0, y0, u1, y1, 0.08)), -0.024), materials.glass, false);
    const seal = roundedRect(new THREE.Shape(), u0 - 0.018, y0 - 0.018, u1 + 0.018, y1 + 0.018, 0.095);
    seal.holes.push(roundedRect(new THREE.Path(), u0 + 0.016, y0 + 0.016, u1 - 0.016, y1 - 0.016, 0.066));
    add(bend(new THREE.ExtrudeGeometry(seal, { depth: 0.03, bevelEnabled: false, curveSegments: 6 }), -0.024), materials.rubber, false);
  }
  for (const x of [0.68, -0.48, -1.8]) {
    flat(uRight(x) - 0.012, W0, uRight(x) + 0.012, W1, -0.016, materials.black);
    flat(uLeft(x) - 0.012, W0, uLeft(x) + 0.012, W1, -0.016, materials.black);
  }

  // The two black stripes every Lagos danfo wears
  flat(0.001, 1.07, PERIMETER - 0.001, 1.125, 0.003, materials.stripe);
  flat(0.001, 0.965, PERIMETER - 0.001, 1.02, 0.003, materials.stripe);

  // Door gaps, sliding door rail, handles
  const gap = (u, y0, y1) => flat(u - 0.006, y0, u + 0.006, y1, 0.005, materials.gap);
  for (const toU of [uRight, uLeft]) {
    gap(toU(1.26), SILL + 0.03, TOP - 0.05);
    gap(toU(2.6), 0.5, W0 + 0.05);
  }
  gap(uRight(0.12), SILL + 0.03, TOP - 0.05);
  flat(uRight(-2.3), 1.2, uRight(0.12), 1.222, 0.005, materials.black);
  for (const u of [uBack(0.8), uBack(-0.8)]) gap(u, 0.62, TOP - 0.05);
  for (const u of [uRight(1.4), uRight(0.26), uLeft(1.4)]) attach(box(0.15, 0.035, 0.035, 0.015, materials.black), u, 0.91, 0.02);
  attach(box(0.1, 0.03, 0.035, 0.012, materials.black), uBack(0.12), 0.9, 0.02);
  for (const y of [0.75, 1.5]) for (const z of [0.83, -0.83]) attach(box(0.035, 0.1, 0.03, 0.01, materials.gap), uBack(z), y, 0.01);

  for (const toU of [uRight, uLeft]) {
    const [a, b] = [toU(WHEELS.rear + 0.5), toU(WHEELS.front - 0.5)].sort((m, n) => m - n);
    flat(a, SILL + 0.005, b, SILL + 0.055, 0.004, materials.stripe);
    attach(box(0.08, 0.035, 0.025, 0.01, materials.amber), toU(2.46), 0.87, 0.006);
  }
  attach(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 28).rotateX(Math.PI / 2), materials.black), uLeft(-2.42), 0.82, 0.01);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 16, 1, true).rotateZ(Math.PI / 2), materials.rim);
  exhaust.position.set(-2.8, 0.3, -0.5);
  group.add(exhaust);

  // Face
  const grille = new THREE.Shape();
  roundedRect(grille, uFront(0.66), 0.63, uFront(-0.66), 0.91, 0.07);
  add(bend(new THREE.ExtrudeGeometry(grille, { depth: 0.012, bevelEnabled: false }), 0.002), materials.black, false);
  for (let i = 0; i < 6; i++) flat(uFront(0.36), 0.668 + i * 0.038, uFront(-0.36), 0.682 + i * 0.038, 0.02, materials.steel);
  attach(new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.011, 12, 40), materials.chrome), uFront(0), 0.77, 0.026);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.07, 32), standard({ map: textTexture("D", { width: 128, height: 128, color: "#ffb700", background: "#121414", font: "92px Danfo" }), roughness: 0.4 }));
  attach(badge, uFront(0), 0.77, 0.025);
  for (const z of [0.52, -0.52]) {
    attach(new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.014, 14, 48), materials.chrome), uFront(z), 0.77, 0.026);
    attach(new THREE.Mesh(new THREE.CircleGeometry(0.108, 40), materials.lamp), uFront(z), 0.77, 0.022);
    const lens = new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.4), materials.lens);
    attach(lens, uFront(z), 0.77, 0.02);
    attach(box(0.2, 0.075, 0.03, 0.014, materials.amber), uFront(z * 1.06), 0.585, 0.008);
  }
  for (const z of [0.34, -0.3]) {
    const wiper = box(0.5, 0.012, 0.012, 0.005, materials.black);
    attach(wiper, uFront(z), W0 + 0.035, 0.03);
    wiper.rotateZ(0.09);
  }

  // Bumpers, plates, lights at the back, mirrors
  const bumper = (u0, u1) => {
    const shape = roundedRect(new THREE.Shape(), u0, 0.36, u1, 0.52, 0.03);
    add(bend(new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3 }), 0.01), materials.black);
  };
  bumper(uRight(2.38), uLeft(2.38));
  bumper(PERIMETER - halfEnd - corner - 0.1, PERIMETER - 0.02);
  bumper(0.02, halfEnd + corner + 0.1);
  const plate = standard({ map: plateTexture(), roughness: 0.5 });
  attach(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.158), plate), uFront(0), 0.445, 0.112);
  attach(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.158), plate), uBack(0.3), 0.72, 0.014);
  for (const z of [0.72, -0.72]) {
    attach(box(0.12, 0.2, 0.035, 0.015, materials.red), uBack(z), 0.8, 0.012);
    attach(box(0.12, 0.09, 0.035, 0.015, materials.amber), uBack(z), 0.64, 0.012);
  }
  for (const s of [1, -1]) {
    const mirror = box(0.07, 0.25, 0.16, 0.03, materials.black);
    mirror.position.set(2.42, 1.5, s * 1.12);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 8).rotateX(Math.PI / 2), materials.black);
    arm.position.set(2.42, 1.42, s * 0.99);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.21).rotateY(-Math.PI / 2), materials.chrome);
    face.position.set(2.383, 1.5, s * 1.12);
    group.add(mirror, arm, face);
  }

  // Sign writing
  const danfo = (text, width, height, size, background) =>
    textTexture(text, { width, height, color: background ? "#ffb700" : "#141616", background, font: `${size}px Danfo` });
  decal(uFront(0.84), 1.915, uFront(-0.84), 2.025, 0.006, danfo("NO  SHAKING", 1680, 110, 104, "#121414"));
  decal(uRight(-1.02), 0.57, uRight(0.0), 0.79, 0.004, danfo("LAGOS–IBADAN", 1024, 220, 150));
  decal(uLeft(0.0), 0.57, uLeft(-1.02), 0.79, 0.004, danfo("LAGOS–IBADAN", 1024, 220, 150));
  decal(uFront(0.52), 1.14, uFront(-0.52), 1.285, 0.006, danfo("LAGOS–IBADAN", 1024, 143, 112));

  // Underneath
  const under = box(4.9, 0.14, 1.5, 0.04, materials.black);
  under.position.y = 0.37;
  group.add(under);
  for (const x of [WHEELS.front, WHEELS.rear])
    for (const s of [1, -1]) {
      // A wheel box: the arch, closed on the inside.
      const dark = standard({ color: "#25292b", roughness: 1, side: THREE.DoubleSide });
      const well = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.32, 32, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), dark);
      well.add(new THREE.Mesh(new THREE.CircleGeometry(0.45, 32, 0, Math.PI).translate(0, 0, -s * 0.16), dark));
      well.position.set(x, SILL, s * 0.75);
      group.add(well);
    }

  const wheels = [];
  for (const x of [WHEELS.front, WHEELS.rear])
    for (const s of [1, -1]) {
      const w = wheel(materials);
      w.position.set(x, WHEELS.radius, s * 0.8);
      if (s < 0) w.rotation.y = Math.PI;
      wheels.push(w);
    }

  // Roof rack and somebody's luggage
  const rack = new THREE.Group();
  const tube = (from, to, r = 0.015) => {
    const path = new THREE.LineCurve3(new THREE.Vector3(...from), new THREE.Vector3(...to));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(path, 1, r, 10), materials.steel);
    mesh.castShadow = true;
    rack.add(mesh);
  };
  const [x0, x1, z0, y0, y1] = [-2.3, 0.75, 0.7, 2.3, 2.44];
  for (const z of [z0, -z0]) {
    tube([x0, y1, z], [x1, y1, z]);
    tube([x0, y0, z], [x1, y0, z]);
    for (let i = 0; i <= 5; i++) tube([x0 + (i * (x1 - x0)) / 5, 2.14, z], [x0 + (i * (x1 - x0)) / 5, y1, z], 0.012);
  }
  for (const x of [x0, x1]) tube([x, y1, -z0], [x, y1, z0]);
  for (let i = 0; i <= 12; i++) tube([x0 + (i * (x1 - x0)) / 12, y0, -z0], [x0 + (i * (x1 - x0)) / 12, y0, z0], 0.01);
  const bag = (x, z, w, h, d, turn, colors) => {
    const geometry = new RoundedBoxGeometry(w, h, d, 6, 0.07);
    const mesh = new THREE.Mesh(geometry, standard({ map: plaidTexture(...colors), roughness: 0.75 }));
    mesh.position.set(x, y0 + h / 2, z);
    mesh.rotation.y = turn;
    mesh.castShadow = mesh.receiveShadow = true;
    const zip = new THREE.Mesh(new RoundedBoxGeometry(w * 0.86, 0.012, 0.025, 2, 0.005), materials.black);
    zip.position.y = h / 2;
    mesh.add(zip);
    for (const s of [1, -1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 8, 24, Math.PI), standard({ color: colors[0], roughness: 0.8 }));
      handle.position.set(0, h / 2 - 0.015, s * d * 0.22);
      handle.rotation.x = s * 0.9;
      mesh.add(handle);
    }
    rack.add(mesh);
  };
  bag(-1.75, 0.16, 0.78, 0.46, 0.5, 0.12, ["#c22a35", "#23428f"]);
  bag(-0.86, -0.22, 0.72, 0.4, 0.46, -0.16, ["#2450a8", "#c22a35"]);
  const spare = wheel(materials);
  spare.rotation.x = -Math.PI / 2;
  spare.position.set(0.2, y0 + 0.11, 0.24);
  rack.add(spare);
  for (const [x, color] of [[-0.3, "#e9c229"], [-0.06, "#2a6fb5"]]) {
    const keg = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.36, 0.26, 4, 0.04), standard({ color, roughness: 0.5 }));
    keg.position.set(x, y0 + 0.18, 0.5);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 16), materials.red);
    cap.position.set(0, 0.2, 0.07);
    keg.add(cap);
    keg.castShadow = true;
    rack.add(keg);
  }
  group.add(rack);

  return { group: mergeByMaterial(group), wheels, lamp: materials.lamp };
}
