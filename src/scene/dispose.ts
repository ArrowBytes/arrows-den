import * as THREE from 'three';

/** Free every geometry, material and texture under an object. */
export function disposeTree(root: THREE.Object3D): void {
  const mats = new Set<THREE.Material>();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) mats.add(x);
    if (o instanceof THREE.Light) o.dispose();
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
  for (const m of mats) {
    for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
    m.dispose();
  }
  root.removeFromParent();
}
