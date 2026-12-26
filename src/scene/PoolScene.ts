import * as THREE from 'three';
import { computePreview, type Preview } from '../coach/preview';
import { marginOfError } from '../coach/aim';
import type { SimResult } from '../physics';
import {
  aimAt,
  canMove,
  cueBall,
  currentShot,
  endReplay,
  finishShot,
  moveBall,
  setInput,
  useSession,
  type Session,
} from '../state/session';
import { live } from '../state/live';
import { activeAids, reducedMotion, STACKED, useSettings, world } from '../state/settings';
import { Balls } from './balls';
import { CameraRig } from './cameraRig';
import { CueMesh } from './cue';
import { disposeTree } from './dispose';
import { Overlay, type OverlayInput } from './overlay';
import { sound } from './sound';
import { buildTable } from './tableMesh';

const QUALITY = [
  { ratio: 0.7, shadow: 0, detail: 24 },
  { ratio: 1, shadow: 0, detail: 32 },
  { ratio: 1.25, shadow: 1024, detail: 40 },
  { ratio: 1.6, shadow: 2048, detail: 48 },
  { ratio: 2, shadow: 2048, detail: 64 },
] as const;

const TAP_PX = 6;

export class PoolScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  /** Physics coordinates live inside this group. */
  private readonly world = new THREE.Group();
  private rig!: CameraRig;
  private balls!: Balls;
  private cue!: CueMesh;
  private overlay!: Overlay;
  private table: THREE.Group | null = null;
  private lights = new THREE.Group();
  private key!: THREE.SpotLight;
  private ambient!: THREE.HemisphereLight;
  private lamp: THREE.Group | null = null;
  private lampGlow: THREE.MeshBasicMaterial | null = null;
  private room: {
    root: THREE.Group;
    setBright: (b: boolean) => void;
    tick: (t: number, still: boolean) => boolean;
  } | null = null;
  private env: THREE.WebGLRenderTarget | null = null;

  private raf = 0;
  private lastFrame = 0;
  private dirty = true;
  private previewAfter = 0;
  private previewAt = 0;
  private marginCost = 0;
  private previewDirty = true;
  private preview: Preview | null = null;
  private readoutAt = 0;
  private readoutPending = false;
  private level: number;
  private slow = 0;
  private fast = 0;
  private lost = false;
  private disposed = false;

  private play: {
    result: SimResult;
    t: number;
    wind: number;
    next: number;
    replay: boolean;
    spins: Map<number, THREE.Quaternion>;
  } | null = null;
  private lastSpins = new Map<number, THREE.Quaternion>();
  private readonly pointers = new Map<
    number,
    { x: number; y: number; sx: number; sy: number; button: number; moved: boolean }
  >();
  private dragBall: number | null = null;
  private aimingUntil = 0;
  private readonly ray = new THREE.Raycaster();
  private readonly unsub: (() => void)[] = [];
  private readonly ro: ResizeObserver;
  /** Extra overlay content computed elsewhere (landing area, diamond system). */
  extras: Pick<OverlayInput, 'landing' | 'diamonds' | 'reveal'> = {
    landing: null,
    diamonds: [],
    reveal: null,
  };
  private zones: OverlayInput['zones'] = [];
  onPreview: ((s: Session, q: Preview | null) => void) | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly onContext: (lost: boolean) => void,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.domElement.className = 'block h-full w-full touch-none outline-none';
    r.domElement.tabIndex = -1;
    r.domElement.setAttribute('aria-hidden', 'true');
    host.appendChild(r.domElement);
    this.world.rotation.x = -Math.PI / 2;
    this.scene.add(this.world);
    this.scene.background = new THREE.Color('#0b0806');
    this.scene.fog = new THREE.Fog('#0b0806', 4, 18);
    this.level = this.startLevel();
    this.buildEnvironment();
    this.buildLights();
    this.build();
    this.listen();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize();
    live.invalidate = () => {
      this.dirty = true;
    };
    this.raf = requestAnimationFrame(this.frame);
    // Room detail is not needed to play; fetch it after the table is up.
    void import('./room').then((m) => {
      if (this.disposed) return;
      this.room = m.buildRoom(this.world);
      this.reflectRoom();
      this.applyLighting();
    });
  }

  // ---- construction ------------------------------------------------------------------------------

  private startLevel(): number {
    const q = useSettings.getState().quality;
    if (q === 'low') return 1;
    if (q === 'medium') return 2;
    if (q === 'high') return 4;
    return matchMedia('(pointer: coarse)').matches ? 2 : 3;
  }

  private applyQuality(): void {
    const q = QUALITY[this.level]!;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.ratio));
    const shadows = q.shadow > 0;
    if (this.renderer.shadowMap.enabled !== shadows) {
      this.renderer.shadowMap.enabled = shadows;
      this.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material;
        if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true;
      });
    }
    if (this.key && shadows && this.key.shadow.mapSize.x !== q.shadow) {
      this.key.shadow.mapSize.setScalar(q.shadow);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
    this.resize();
  }

  /** What the balls reflect: a long lamp overhead and a dim warm room. */
  private buildEnvironment(): void {
    const s = new THREE.Scene();
    const box = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      color: string,
      k: number,
    ): void => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k) }),
      );
      m.position.set(x, y, z);
      s.add(m);
    };
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(12, 5, 9),
      new THREE.MeshBasicMaterial({ color: '#1a100a', side: THREE.BackSide }),
    );
    s.add(shell);
    box(2.6, 0.04, 0.34, 0, 1.05, 0, '#ffdca6', 26);
    box(3, 0.9, 0.1, 0.5, 0.6, -4.3, '#ff9a4a', 0.9);
    box(0.1, 0.7, 2.4, -5.8, 0.8, 0.5, '#d9542b', 0.5);
    box(12, 0.02, 9, 0, -0.9, 0, '#2a1a10', 0.7);
    box(2.9, 0.02, 1.6, 0, -0.35, 0, '#1a6a70', 0.45);
    const gen = new THREE.PMREMGenerator(this.renderer);
    this.env = gen.fromScene(s, 0.02);
    this.scene.environment = this.env.texture;
    gen.dispose();
    disposeTree(s);
  }

  /** Once the real room exists, the balls reflect that instead of the stand-in. */
  private reflectRoom(): void {
    if (!this.room || !this.lampGlow) return;
    const hide = [this.balls.root, this.cue.root, this.overlay.root];
    const was = hide.map((o) => o.visible);
    for (const o of hide) o.visible = false;
    const { background } = this.scene;
    const glow = this.lampGlow.color.clone();
    this.lampGlow.color.multiplyScalar(11);
    this.lamp!.visible = true;
    const gen = new THREE.PMREMGenerator(this.renderer);
    const next = gen.fromScene(this.scene, 0, 0.05, 20, {
      size: 256,
      position: new THREE.Vector3(0, 0.3, 0),
    });
    gen.dispose();
    this.lampGlow.color.copy(glow);
    this.scene.background = background;
    hide.forEach((o, i) => (o.visible = was[i]!));
    this.env?.dispose();
    this.env = next;
    this.scene.environment = next.texture;
    this.dirty = true;
  }

  private buildLights(): void {
    this.key = new THREE.SpotLight('#ffe0b2', 1, 0, 1.12, 0.55, 1.6);
    this.key.position.set(0, 0, 1.32);
    this.key.castShadow = true;
    this.key.shadow.camera.near = 0.3;
    this.key.shadow.camera.far = 2.6;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.004;
    this.key.shadow.radius = 5;
    this.lights.add(this.key, this.key.target);
    for (const x of [-0.85, 0.85]) {
      const l = new THREE.SpotLight('#ffe0b2', 1, 0, 1.15, 0.8, 1.6);
      l.position.set(x, 0, 1.25);
      l.target.position.set(x * 1.1, 0, 0);
      l.userData.fill = true;
      this.lights.add(l, l.target);
    }
    this.ambient = new THREE.HemisphereLight('#ffdcb8', '#20120a', 0.2);
    this.ambient.position.set(0, 0, 1);
    this.lights.add(this.ambient);
    this.world.add(this.lights);
  }

  applyLighting(): void {
    const bright = useSettings.getState().lighting === 'bright';
    this.renderer.toneMappingExposure = bright ? 1.25 : 1.05;
    this.key.intensity = bright ? 5.2 : 4.6;
    this.ambient.intensity = bright ? 1.1 : 0.22;
    this.scene.environmentIntensity = bright ? 0.75 : 0.42;
    for (const l of this.lights.children)
      if (l.userData.fill) (l as THREE.SpotLight).intensity = bright ? 3.4 : 2.6;
    this.room?.setBright(bright);
    this.dirty = true;
  }

  /** The working lamp above the table: shade, brass trim and glowing underside. */
  private buildLamp(): THREE.Group {
    const g = new THREE.Group();
    const L = 1.9;
    const brass = new THREE.MeshStandardMaterial({ color: '#8f6a32', metalness: 1, roughness: 0.34 });
    const shade = new THREE.MeshStandardMaterial({
      color: '#16302a',
      roughness: 0.45,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(2.2) });
    const prof = [
      [0.21, 0],
      [0.205, 0.02],
      [0.11, 0.15],
      [0.055, 0.19],
    ] as const;
    const s = new THREE.Shape();
    prof.forEach(([y, z], i) => (i ? s.lineTo(y, z) : s.moveTo(y, z)));
    [...prof].reverse().forEach(([y, z]) => s.lineTo(-y, z));
    const body = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false });
    body.rotateY(Math.PI / 2);
    body.rotateX(Math.PI / 2);
    body.translate(-L / 2, 0, 0);
    g.add(new THREE.Mesh(body, shade));
    this.lampGlow = glow;
    const under = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.06, 0.36), glow);
    under.rotation.x = Math.PI;
    under.position.z = -0.002;
    g.add(under);
    for (const y of [-0.21, 0.21]) {
      const rod = new THREE.CylinderGeometry(0.006, 0.006, L, 8);
      rod.rotateZ(Math.PI / 2);
      const m = new THREE.Mesh(rod, brass);
      m.position.set(0, y, 0);
      g.add(m);
    }
    for (const x of [-0.62, 0.62]) {
      const rod = new THREE.CylinderGeometry(0.007, 0.007, 0.6, 8);
      rod.rotateX(Math.PI / 2);
      const m = new THREE.Mesh(rod, brass);
      m.position.set(x, 0, 0.48);
      g.add(m);
    }
    g.position.z = 1.36;
    return g;
  }

  /** (Re)build everything that depends on the table size, pockets or ball friction. */
  private build(): void {
    const { p, table } = world();
    if (this.table) {
      disposeTree(this.table);
      disposeTree(this.balls.root);
      disposeTree(this.cue.root);
      this.overlay.dispose();
      disposeTree(this.overlay.root);
    }
    const q = QUALITY[this.level]!;
    this.table = buildTable(table, true).root;
    this.balls = new Balls(p, q.detail, true);
    this.cue = new CueMesh(p, true);
    this.overlay = new Overlay(p, table);
    const rig = new CameraRig(table);
    if (this.rig) {
      rig.aspect = this.rig.aspect;
      Object.assign(rig.inset, this.rig.inset);
    }
    this.rig = rig;
    this.world.add(this.table, this.balls.root, this.cue.root, this.overlay.root);
    if (!this.lamp) {
      this.lamp = this.buildLamp();
      this.world.add(this.lamp);
    }
    this.applyQuality();
    this.applyLighting();
    this.balls.set(useSession.getState().balls);
    this.previewDirty = this.dirty = true;
  }

  // ---- events ------------------------------------------------------------------------------------

  private listen(): void {
    const el = this.renderer.domElement;
    const on = <K extends keyof HTMLElementEventMap>(
      k: K,
      f: (e: HTMLElementEventMap[K]) => void,
      o?: AddEventListenerOptions,
    ): void => {
      el.addEventListener(k, f as EventListener, o);
      this.unsub.push(() => el.removeEventListener(k, f as EventListener));
    };
    on('pointerdown', this.down);
    on('pointermove', this.move);
    on('pointerup', this.up);
    on('pointercancel', this.up);
    on('contextmenu', (e) => e.preventDefault());
    on(
      'wheel',
      (e) => {
        e.preventDefault();
        this.rig.zoomBy(useSession.getState().camera, Math.exp(e.deltaY * 0.0009));
        this.dirty = true;
      },
      { passive: false },
    );
    on(
      'webglcontextlost' as never,
      ((e: Event) => {
        e.preventDefault();
        this.lost = true;
        this.onContext(true);
      }) as never,
    );
    on(
      'webglcontextrestored' as never,
      (() => {
        this.lost = false;
        this.env?.dispose();
        this.buildEnvironment();
        this.reflectRoom();
        this.scene.traverse((o) => {
          const m = (o as THREE.Mesh).material;
          if (m) for (const x of Array.isArray(m) ? m : [m]) x.needsUpdate = true;
        });
        this.onContext(false);
        this.dirty = true;
      }) as never,
    );
    this.unsub.push(
      useSession.subscribe((s, o) => {
        if (s.phase !== o.phase) this.phaseChanged(s, o);
        if (s.balls !== o.balls && s.phase === 'aim') this.balls.set(s.balls);
        if (
          s.input !== o.input ||
          s.balls !== o.balls ||
          s.elevation !== o.elevation ||
          s.phase !== o.phase ||
          s.idealAim !== o.idealAim
        )
          this.previewDirty = true;
        if (s.camera !== o.camera) this.rig.resetLook();
        this.dirty = true;
      }),
    );
    let w = world();
    let { quality, lighting } = useSettings.getState();
    this.unsub.push(
      useSettings.subscribe((s) => {
        const n = world(s);
        if (n !== w) {
          w = n;
          this.build();
        }
        if (s.quality !== quality) {
          quality = s.quality;
          this.level = this.startLevel();
          this.applyQuality();
        }
        if (s.lighting !== lighting) {
          lighting = s.lighting;
          this.applyLighting();
        }
        this.previewDirty = this.dirty = true;
      }),
    );
  }

  private phaseChanged(s: Session, o: Session): void {
    if (s.phase === 'run' && s.last) {
      const { result } = s.last;
      const spins = this.balls.saveSpins();
      this.lastSpins = spins;
      this.play = { result, t: 0, wind: reducedMotion() ? 0 : 0.13, next: 0, replay: false, spins };
      live.skip = false;
    } else if (s.phase === 'replay' && s.last) {
      this.balls.set(s.last.start);
      this.balls.loadSpins(this.lastSpins);
      this.play = { result: s.last.result, t: 0, wind: 0, next: 0, replay: true, spins: this.lastSpins };
      live.skip = false;
    } else if (o.phase !== 'aim') {
      this.play = null;
      this.balls.set(s.balls);
    }
  }

  private tablePoint(e: { clientX: number; clientY: number }): { x: number; y: number } | null {
    this.castFrom(e);
    const { p } = world();
    const { origin: a, direction: d } = this.ray.ray;
    if (Math.abs(d.y) < 1e-6) return null;
    const t = (p.R - a.y) / d.y;
    return t > 0 ? { x: a.x + d.x * t, y: -(a.z + d.z * t) } : null;
  }
  private castFrom(e: { clientX: number; clientY: number }): void {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(
      new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
      this.rig.camera,
    );
  }
  private pickBall(e: PointerEvent): number | null {
    // Generous radius: fingers and small far-away balls.
    const { p } = world();
    this.castFrom(e);
    let best: { id: number; d: number } | null = null;
    const v = new THREE.Vector3();
    const limit = e.pointerType === 'touch' ? 2.2 : 1.25;
    for (const b of useSession.getState().balls) {
      v.set(b.x, p.R, -b.y);
      const d = this.ray.ray.distanceToPoint(v);
      if (d < p.R * limit && (!best || d < best.d)) best = { id: b.id, d };
    }
    return best?.id ?? null;
  }

  private readonly down = (e: PointerEvent): void => {
    sound.unlock();
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.renderer.domElement.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
      sx: e.clientX,
      sy: e.clientY,
      button: e.button,
      moved: false,
    });
    const s = useSession.getState();
    if (s.panel !== 'none') useSession.setState({ panel: 'none' });
    this.dragBall = null;
    if (this.pointers.size === 1 && e.button === 0 && s.phase === 'aim') {
      const id = this.pickBall(e);
      if (id !== null && canMove(id, s)) this.dragBall = id;
    }
  };

  private readonly move = (e: PointerEvent): void => {
    const q = this.pointers.get(e.pointerId);
    const s = useSession.getState();
    if (!q) {
      if (e.pointerType === 'mouse' && s.phase === 'aim') {
        const id = this.pickBall(e);
        this.renderer.domElement.style.cursor = id !== null && canMove(id, s) ? 'grab' : 'crosshair';
      }
      return;
    }
    const dx = e.clientX - q.x;
    const dy = e.clientY - q.y;
    q.x = e.clientX;
    q.y = e.clientY;
    if (Math.hypot(q.x - q.sx, q.y - q.sy) > TAP_PX) q.moved = true;
    if (!q.moved) return;
    this.dirty = true;
    if (this.pointers.size === 2) {
      // Two fingers: look around and pinch to zoom.
      const o = [...this.pointers.entries()].find(([id]) => id !== e.pointerId)![1];
      const now = Math.hypot(q.x - o.x, q.y - o.y);
      const was = Math.hypot(q.x - dx - o.x, q.y - dy - o.y);
      if (was > 0 && now > 0) this.rig.zoomBy(s.camera, was / now);
      this.rig.orbit(s.camera, dx / 2, dy / 2);
      return;
    }
    if (this.dragBall !== null) {
      const t = this.tablePoint(e);
      if (t) moveBall(this.dragBall, t.x, t.y);
      return;
    }
    if (q.button === 2 || e.altKey || s.phase !== 'aim') {
      this.rig.orbit(s.camera, dx, dy);
      return;
    }
    this.aimingUntil = performance.now() + 250;
    document.documentElement.dataset.aiming = '1';
    const fine = e.shiftKey;
    if (!fine && (s.camera === 'top' || s.camera === 'orbit')) {
      const t = this.tablePoint(e);
      if (t) aimAt(t.x, t.y);
      return;
    }
    // Fine aim: one hundredth of a degree per pixel. Otherwise slow drags are precise, quick ones cover ground.
    const perPx = fine ? 0.01 : 0.045 + Math.min(0.2, Math.abs(dx) * 0.006);
    setInput({ aim: s.input.aim - (dx * perPx * Math.PI) / 180 });
  };

  private readonly up = (e: PointerEvent): void => {
    const q = this.pointers.get(e.pointerId);
    this.pointers.delete(e.pointerId);
    delete document.documentElement.dataset.aiming;
    const s = useSession.getState();
    if (q && !q.moved && q.button === 0 && s.phase === 'aim' && e.type === 'pointerup') {
      const id = this.pickBall(e);
      const b = s.balls.find((o) => o.id === id);
      if (b && b.id !== 0) aimAt(b.x, b.y);
      else if (id === null) {
        const t = this.tablePoint(e);
        const { table } = world();
        if (t && Math.abs(t.x) < table.halfL + 0.1 && Math.abs(t.y) < table.halfW + 0.1) aimAt(t.x, t.y);
      }
    }
    this.dragBall = null;
  };

  // ---- frame -------------------------------------------------------------------------------------

  private readonly frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const raw = this.lastFrame ? (now - this.lastFrame) / 1000 : 0.016;
    this.lastFrame = now;
    if (this.lost || document.hidden) return;
    const dt = Math.min(raw, 0.05);
    const s = useSession.getState();
    if (this.play) this.advancePlay(s, raw);
    if (this.previewDirty && s.phase === 'aim' && now >= this.previewAfter) this.refreshPreview(s, now);
    if (this.readoutPending && now - this.readoutAt > 90) this.publish(now);
    // While the balls roll the controls are away; keep the framing so that the view holds still.
    if (s.phase === 'aim' && now - this.measured > 150) {
      this.measured = now;
      this.measure();
    }
    const c = cueBall(s.balls);
    const mesh = this.balls.position(0);
    const running = s.phase !== 'aim';
    const start = running && s.last ? cueBall(s.last.start)! : c;
    const focus = s.camera === 'follow' && mesh ? mesh : (start ?? { x: 0, y: 0 });
    const aim = running && s.last ? s.last.input.aim : s.input.aim;
    const moving = this.rig.update(
      s.camera,
      { cue: focus, aim, running, instant: reducedMotion() || now < this.aimingUntil },
      dt,
    );
    const alive = this.room?.tick(now / 1000, reducedMotion() || this.level === 0) ?? false;
    if (!this.dirty && !moving && !this.play && !alive) return;
    this.dirty = false;
    this.placeCue(s);
    this.overlay.root.visible = s.phase === 'aim';
    // Seen from far overhead the table itself must not fade into the dark.
    (this.scene.fog as THREE.Fog).near = Math.max(4, this.rig.camera.position.y * 1.6);
    (this.scene.fog as THREE.Fog).far = Math.max(18, this.rig.camera.position.y * 4);
    const high = this.rig.camera.position.y > 1.25;
    if (this.lamp) this.lamp.visible = !high;
    const ceiling = this.room?.root.userData.ceiling as THREE.Object3D | undefined;
    const mist = this.room?.root.userData.mist as THREE.Object3D | undefined;
    // From above, the edge of the lit air would draw a line across the room.
    if (mist) mist.visible = !!this.room!.root.userData.misty && this.rig.camera.position.y < 0.6;
    if (ceiling) ceiling.visible = this.rig.camera.position.y < 1.66;
    this.renderer.render(this.scene, this.rig.camera);
    this.watchSpeed(raw);
  };

  private advancePlay(s: Session, raw: number): void {
    const q = this.play!;
    if (q.wind > 0) {
      q.wind -= raw;
      this.dirty = true;
      return;
    }
    if (q.next === 0 && q.t === 0) sound.strike(s.last?.shot.speed ?? 2, q.result.strike?.miscue ?? false);
    const rate = q.replay ? s.replaySpeed : 1;
    // Balls trickling to rest are not worth waiting for: once everything is slow, run faster.
    const dt = live.skip ? q.result.duration : Math.min(raw, 0.1) * rate;
    const t = Math.min(q.t + dt, q.result.duration);
    // Integrate visual rotation in short steps so fast spin stays smooth.
    const steps = live.skip ? 1 : Math.max(1, Math.ceil((t - q.t) / 0.008));
    for (let k = 1; k <= steps; k++)
      this.balls.play(q.result, q.t + ((t - q.t) * k) / steps, (t - q.t) / steps);
    const first = q.next;
    while (q.next < q.result.events.length && q.result.events[q.next]!.t <= t) q.next++;
    if (!live.skip && q.next > first) sound.events(q.result.events.slice(first, q.next), q.t, rate);
    q.t = t;
    if (t >= q.result.duration) {
      this.play = null;
      live.skip = false;
      if (q.replay) endReplay();
      else finishShot();
    }
  }

  private refreshPreview(s: Session, now: number): void {
    this.previewDirty = false;
    this.previewAt = now;
    const cue = cueBall(s.balls);
    if (!cue || s.game?.phase === 'over') {
      this.preview = null;
      this.drawOverlay(s, null);
      this.dirty = true;
      return;
    }
    const { p, table } = world();
    const shot = currentShot(s);
    const t0 = performance.now();
    this.preview = computePreview(s.balls, shot, table, p);
    // On a slow device a full rack can take longer than a frame to predict. Give the frames in between back to
    // the cue and camera, so aiming stays smooth and only the guide lines trail by a moment.
    const cost = performance.now() - t0;
    this.previewAfter = cost > 9 ? now + cost * 2.5 : 0;
    this.drawOverlay(s, null);
    this.readoutPending = true;
    if (now - this.readoutAt > 90) this.publish(now);
    this.dirty = true;
  }

  setZones(z: OverlayInput['zones']): void {
    this.zones = z;
    this.redraw();
  }

  redraw(): void {
    const s = useSession.getState();
    if (s.phase === 'aim') this.drawOverlay(s, null);
    this.dirty = true;
  }

  private drawOverlay(s: Session, margin: OverlayInput['margin']): void {
    const { aids, preset } = activeAids();
    this.overlay.update({
      preview: this.preview,
      cue: cueBall(s.balls) ?? null,
      shot: currentShot(s),
      balls: s.balls,
      aids,
      margin,
      landing: this.extras.landing,
      diamonds: aids.diamonds ? this.extras.diamonds : [],
      ideal: s.idealAim,
      reveal: this.extras.reveal,
      zones: this.zones,
      arc: s.input.elevation > 0.15 && preset !== 'none' && preset !== 'reveal',
    });
  }

  /** Slower follow-up work and the numbers React shows, at about ten times a second. */
  private publish(now: number): void {
    this.readoutPending = false;
    this.readoutAt = now;
    const s = useSession.getState();
    if (s.phase !== 'aim') return;
    const q = this.preview;
    useSession.setState({ readout: q });
    this.onPreview?.(s, q);
    const { aids } = activeAids();
    // The search replays the shot some twenty times. A break has no margin worth showing, and a costly layout
    // waits until the aim comes to rest.
    const wanted = aids.margin && q?.contact && q.pocket !== null && s.game?.phase !== 'break';
    if (wanted && this.marginCost > 6 && now - this.previewAt < 140) {
      live.margin = null;
      this.readoutPending = true;
    } else if (wanted) {
      const t0 = performance.now();
      const { p, table } = world();
      const m = marginOfError(s.balls, currentShot(s), q.contact!.ball, q.pocket!, table, p);
      this.marginCost = performance.now() - t0;
      live.margin = m;
      this.drawOverlay(s, m);
    } else live.margin = null;
    this.previewDirty = false;
    this.dirty = true;
  }

  private placeCue(s: Session): void {
    const running = s.phase !== 'aim';
    const c = running && s.last ? cueBall(s.last.start) : cueBall(s.balls);
    const q = this.play;
    this.cue.root.visible =
      !!c && (!running || (!!q && q.t < 0.35)) && s.game?.phase !== 'over' && s.camera !== 'follow';
    if (!c || !this.cue.root.visible) return;
    const shot = running && s.last ? s.last.shot : currentShot(s);
    this.cue.fade(!running && shot.elevation > 0.3 && (s.camera === 'cue' || s.camera === 'standing'));
    let pull = live.pull;
    if (q) {
      const back = 0.05 + Math.min(0.2, shot.speed * 0.03);
      pull = q.wind > 0 ? back * (q.wind / 0.13) ** 0.6 : -Math.min(0.05, q.t * shot.speed * 0.5);
    }
    this.cue.place(c.x, c.y, shot, Math.max(pull, -0.05));
  }

  /** Automatic quality: step down when frames are slow for a while, up when there is clear headroom. */
  private watchSpeed(raw: number): void {
    if (useSettings.getState().quality !== 'auto' || raw > 0.25) return;
    if (raw > 0.024) this.slow++;
    else this.slow = Math.max(0, this.slow - 0.5);
    this.fast = raw < 0.0175 ? this.fast + 1 : 0;
    if (this.slow > 45 && this.level > 0) {
      this.level--;
      this.slow = 0;
      this.cap = this.level;
      this.applyQuality();
    } else if (this.fast > 900 && this.level < Math.min(this.cap, 3)) {
      this.level++;
      this.fast = 0;
      this.applyQuality();
    }
  }
  private cap: number = QUALITY.length - 1;

  /** Find out which parts of the screen the controls cover, so that the table can be framed beside them. */
  private measure(): void {
    const box = this.host.getBoundingClientRect();
    const { width: w, height: h } = box;
    if (!w || !h) return;
    // Standing at the table you also see the room beyond it.
    const room = useSession.getState().camera === 'top' || h < 520 ? 0.07 : 0.27;
    const want = { l: 0.012, r: 0.012, t: room, b: 0.02 };
    const stacked = matchMedia(STACKED).matches;
    for (const el of document.querySelectorAll<HTMLElement>('[data-cover]')) {
      const q = el.getBoundingClientRect();
      if (!q.width || !q.height) continue;
      const x = (q.left + q.right) / 2 - box.left;
      const y = (q.top + q.bottom) / 2 - box.top;
      const edge = el.dataset.cover === 'side' && !stacked ? (x > w / 2 ? 'r' : 'l') : y > h / 2 ? 'b' : 't';
      const size = {
        l: (q.right - box.left) / w,
        r: (box.right - q.left) / w,
        t: (q.bottom - box.top) / h,
        b: (box.bottom - q.top) / h,
      }[edge];
      want[edge] = Math.max(want[edge], size + 0.01);
    }
    want.l = Math.min(want.l, 0.42);
    want.r = Math.min(want.r, 0.42);
    want.t = Math.min(want.t, 0.45);
    want.b = Math.min(want.b, 0.45);
    Object.assign(this.rig.inset, want);
  }
  private measured = 0;

  private resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h, false);
    this.rig.aspect = w / h;
    this.measure();
    this.overlay.resize(w, h);
    this.dirty = true;
  }

  /** For tests and the performance read-out. */
  stats(): { level: number; calls: number; triangles: number } {
    return {
      level: this.level,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    for (const u of this.unsub) u();
    this.overlay.dispose();
    disposeTree(this.scene);
    this.env?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    live.invalidate = () => {};
  }
}
