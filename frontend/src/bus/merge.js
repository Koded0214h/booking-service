// The graphics card is fast at triangles and slow at separate objects. This
// joins every mesh in a group that shares a material, so a bus made of hundreds
// of parts is drawn in a couple of dozen steps.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export function mergeByMaterial(group) {
  group.updateMatrixWorld(true);
  const toGroup = group.matrixWorld.clone().invert();
  const batches = new Map();
  group.traverse((object) => {
    if (!object.isMesh) return;
    const key = `${object.material.uuid} ${object.castShadow} ${object.receiveShadow}`;
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(object);
  });

  const merged = new THREE.Group();
  for (const meshes of batches.values()) {
    const geometries = meshes.map((mesh) => {
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geometry.applyMatrix4(toGroup.clone().multiply(mesh.matrixWorld));
      const count = geometry.attributes.position.count;
      if (!geometry.attributes.uv) geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      return geometry;
    });
    const mesh = new THREE.Mesh(mergeGeometries(geometries), meshes[0].material);
    mesh.castShadow = meshes[0].castShadow;
    mesh.receiveShadow = meshes[0].receiveShadow;
    merged.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }
  return merged;
}
