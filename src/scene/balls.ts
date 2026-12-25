import * as THREE from 'three';
import { S } from '../physics/ball';
import {
  poseAt,
  segmentIndexAt,
  type BallPos,
  type PhysicsParams,
  type Pose,
  type SimResult,
} from '../physics';
import { ballTexture, radialTexture } from './textures';

const axis = new THREE.Vector3();
const dq = new THREE.Quaternion();

/** Ball meshes, contact shadows and playback of a recorded simulation. */
export class Balls {
  readonly root = new THREE.Group();
  private readonly meshes = new Map<number, THREE.Mesh>();
  private readonly blobs = new Map<number, THREE.Mesh>();
  private readonly geo: THREE.SphereGeometry;
  private readonly blobGeo = new THREE.PlaneGeometry(1, 1);
  private readonly blobMat: THREE.MeshBasicMaterial;
  private readonly pose = {} as Pose;

  constructor(
    private readonly p: PhysicsParams,
    detail: number,
    private readonly shadows: boolean,
  ) {
    this.geo = new THREE.SphereGeometry(p.R, detail, detail / 2);
    // Put the texture's poles on the z axis so numbers sit on the equator.
    this.geo.rotateX(Math.PI / 2);
    this.blobMat = new THREE.MeshBasicMaterial({
      map: radialTexture('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)', 0.42),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
  }

  private mesh(id: number): THREE.Mesh {
    let m = this.meshes.get(id);
    if (!m) {
      const mat = new THREE.MeshPhysicalMaterial({
        map: ballTexture(id),
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.1,
      });
      m = new THREE.Mesh(this.geo, mat);
      m.castShadow = this.shadows;
      m.userData.ball = id;
      this.root.add(m);
      this.meshes.set(id, m);
      // Start with the number facing up and a little toward the player.
      m.quaternion.setFromEuler(
        new THREE.Euler(-0.9 + ((id * 0.7) % 0.6), 0.4 * Math.sin(id * 2.1), id * 1.7),
      );
      const b = new THREE.Mesh(this.blobGeo, this.blobMat);
      this.root.add(b);
      this.blobs.set(id, b);
    }
    return m;
  }

  private put(id: number, x: number, y: number, z: number): void {
    const m = this.mesh(id);
    m.visible = true;
    m.position.set(x, y, z);
    const b = this.blobs.get(id)!;
    const h = z - this.p.R;
    b.visible = h > -0.004 && h < 0.4;
    const s = this.p.R * (2.5 + h * 18);
    b.scale.set(s, s, 1);
    b.position.set(x, y, 0.0007);
  }

  set(balls: readonly BallPos[]): void {
    for (const [id, m] of this.meshes) {
      m.visible = false;
      this.blobs.get(id)!.visible = false;
    }
    for (const b of balls) this.put(b.id, b.x, b.y, this.p.R);
  }

  /** Move every ball to time t and roll it through the elapsed dt. */
  play(r: SimResult, t: number, dt: number): void {
    for (const [id, segs] of r.paths) {
      const s = segs[segmentIndexAt(segs, t)]!;
      const m = this.mesh(id);
      if (s.s >= S.Pocketed) {
        m.visible = false;
        this.blobs.get(id)!.visible = false;
        continue;
      }
      const q = poseAt(s, t, this.p, this.pose);
      this.put(id, q.x, q.y, q.z);
      if (dt !== 0) {
        const w = Math.hypot(q.wx, q.wy, q.wz);
        if (w > 1e-4) {
          axis.set(q.wx / w, q.wy / w, q.wz / w);
          m.quaternion.premultiply(dq.setFromAxisAngle(axis, w * dt)).normalize();
        }
      }
    }
  }

  position(id: number): THREE.Vector3 | null {
    const m = this.meshes.get(id);
    return m?.visible ? m.position : null;
  }

  pickables(): THREE.Object3D[] {
    return [...this.meshes.values()].filter((m) => m.visible);
  }

  saveSpins(): Map<number, THREE.Quaternion> {
    return new Map([...this.meshes].map(([id, m]) => [id, m.quaternion.clone()]));
  }

  loadSpins(s: Map<number, THREE.Quaternion>): void {
    for (const [id, q] of s) this.meshes.get(id)?.quaternion.copy(q);
  }
}
