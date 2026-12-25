import * as THREE from 'three';

/** Replaced by the full lounge in the lighting stage. */
export function buildRoom(world: THREE.Group): {
  root: THREE.Group;
  setBright: (b: boolean) => void;
  tick: (t: number) => boolean;
} {
  const root = new THREE.Group();
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 9),
    new THREE.MeshStandardMaterial({ color: '#24150d', roughness: 0.8 }),
  );
  floor.position.z = -0.78;
  root.add(floor);
  world.add(root);
  return { root, setBright: () => {}, tick: () => false };
}
