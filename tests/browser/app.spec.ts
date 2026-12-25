import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Page } from '@playwright/test';

/** Every test fails on a console error, a policy violation or a request to another site. */
const test = base.extend<{ table: Page }>({
  table: async ({ page, baseURL }, run) => {
    const bad: string[] = [];
    page.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
    page.on('pageerror', (e) => bad.push(e.message));
    page.on('request', (r) => {
      const u = r.url();
      if (!u.startsWith(baseURL!) && !/^(blob|data):/.test(u)) bad.push(`outside request: ${u}`);
    });
    await page.goto('/?test');
    await page.waitForFunction(() => '__llb' in window);
    await run(page);
    expect(bad).toEqual([]);
  },
});
interface Probe {
  phase: string;
  shots: number;
  aim: number;
  speed: number;
  pocket: number | null;
  balls: { id: number; x: number; y: number }[];
  message: string | null;
}
const probe = (p: Page): Promise<Probe> =>
  p.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const s = (window as any).__llb.session.getState();
    return {
      phase: s.phase,
      shots: s.shots,
      aim: s.input.aim,
      speed: s.input.speed,
      pocket: s.readout?.pocket ?? null,
      balls: s.balls,
      message: s.message?.text ?? null,
    };
  });
const settled = async (p: Page, shots: number): Promise<void> => {
  await expect.poll(async () => (await probe(p)).phase, { timeout: 3000 }).not.toBe('aim');
  await p.waitForTimeout(400);
  await p.keyboard.press('Space'); // skip to the end
  await expect.poll(async () => (await probe(p)).shots, { timeout: 25000 }).toBe(shots);
};
const menu = async (p: Page, name: string): Promise<void> => {
  const m = p.getByRole('button', { name: 'Menu' });
  if (await m.isVisible()) await m.click();
  await p.getByRole('button', { name, exact: true }).click();
};

test('opens on a playable table and breaks @webkit', async ({ table: p }) => {
  await expect(p.getByRole('button', { name: 'Shoot' })).toBeEnabled();
  await p.getByRole('button', { name: 'Shoot' }).click();
  await settled(p, 1);
  expect((await probe(p)).balls.length).toBeGreaterThan(0);
});

test('a newcomer can pot a ball with the lesson and the keys', async ({ table: p }) => {
  await menu(p, 'Lessons');
  await p.getByRole('button', { name: /Controls/ }).click();
  await p.getByRole('button', { name: 'Try it' }).last().click();
  const n = (await probe(p)).balls.length;
  // Turn until the guide runs into the pocket, as the lesson says.
  let found = false;
  for (const [key, count] of [
    ['ArrowLeft', 30],
    ['ArrowRight', 60],
  ] as const)
    for (let i = 0; i < count && !found; i++) {
      await p.keyboard.press(key);
      await p.waitForTimeout(110);
      found = (await probe(p)).pocket !== null;
    }
  expect(found).toBe(true);
  await p.keyboard.press('Space');
  await expect(p.getByText('Good.').locator('visible=true')).toBeVisible({ timeout: 20000 });
  expect((await probe(p)).balls.length).toBe(n - 1);
});

test('coach answers, shows a plan and puts the table back @webkit', async ({ table: p }) => {
  await p.getByRole('button', { name: 'Practice' }).click();
  const before = (await probe(p)).balls;
  const t0 = Date.now();
  await p.getByRole('button', { name: 'Coach me' }).click();
  const show = p
    .getByRole('button', { name: /^Show me/ })
    .locator('visible=true')
    .first();
  await expect(show).toBeVisible({ timeout: 15000 });
  test.info().annotations.push({ type: 'coach', description: `${Date.now() - t0} ms` });
  await show.click();
  await expect.poll(async () => (await probe(p)).phase).not.toBe('aim');
  await expect.poll(async () => (await probe(p)).phase, { timeout: 30000 }).toBe('aim');
  expect((await probe(p)).balls).toEqual(before);
});

test('works offline after the first visit', async ({ table: p, context }) => {
  await p.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await p.waitForFunction(async () => (await caches.keys()).length > 0);
  await p.reload();
  await context.setOffline(true);
  await p.reload();
  await p.waitForFunction(() => '__llb' in window);
  await p.getByRole('button', { name: 'Shoot' }).click();
  await settled(p, 1);
  await p.getByRole('button', { name: 'Practice' }).click();
  await p.getByRole('button', { name: 'Coach me' }).click();
  await expect(
    p
      .getByRole('button', { name: /^Show me/ })
      .locator('visible=true')
      .first(),
  ).toBeVisible({ timeout: 15000 });
  await context.setOffline(false);
});

test('sound starts only after the player acts @webkit', async ({ page: p }) => {
  await p.addInitScript(() => {
    const list: AudioContext[] = [];
    const Real = window.AudioContext;
    Object.assign(window, { audio: list });
    window.AudioContext = class extends Real {
      constructor() {
        super();
        list.push(this);
      }
    };
  });
  await p.goto('/?test');
  await p.waitForFunction(() => '__llb' in window);
  const states = (): Promise<string[]> =>
    p.evaluate(() => (window as unknown as { audio: AudioContext[] }).audio.map((a) => a.state));
  expect(await states()).toEqual([]);
  await p.getByRole('button', { name: 'Shoot' }).click();
  await expect.poll(states).toEqual(['running']);
});

test('no accessibility violations in any view', async ({ table: p }) => {
  test.setTimeout(90_000);
  const scan = async (what: string): Promise<void> => {
    const r = await new AxeBuilder({ page: p })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      r.violations.map((v) => `${what}: ${v.id} ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`),
    ).toEqual([]);
  };
  await scan('table');
  for (const name of ['Lessons', 'Drills', 'Progress', 'Layouts', 'Settings', 'Keyboard shortcuts']) {
    await menu(p, name);
    await expect(p.locator('aside')).toBeVisible();
    await scan(name);
    await p.keyboard.press('Escape');
    await expect(p.locator('aside')).toHaveCount(0);
  }
  await menu(p, 'Lessons');
  await p.getByRole('button', { name: /Stance/ }).click();
  await scan('lesson');
});

test('a layout survives as a link, and a broken link or broken storage does no harm', async ({
  table: p,
}) => {
  await p.getByRole('button', { name: 'Practice' }).click();
  const link = await p.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 100));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (window as any).__llb.link();
  });
  const before = (await probe(p)).balls;
  await p.goto('about:blank');
  await p.goto(link);
  await p.waitForFunction(() => '__llb' in window);
  const after = (await probe(p)).balls;
  expect(after.length).toBe(before.length);
  for (const b of before) {
    const q = after.find((o) => o.id === b.id)!;
    expect(Math.hypot(q.x - b.x, q.y - b.y)).toBeLessThan(0.001);
  }
  await p.evaluate(() => {
    for (const k of Object.keys(localStorage)) localStorage.setItem(k, '{"version":1,"shots":"x"');
    localStorage.setItem('llb.progress', '[]');
    localStorage.setItem('llb.settings', 'null');
  });
  await p.goto('about:blank');
  await p.goto('/?test#t=zzzz');
  await expect(p.getByRole('button', { name: 'Shoot' })).toBeEnabled();
});

test('progress is recorded, exported, cleared and imported', async ({ table: p }) => {
  await menu(p, 'Drills');
  await p
    .getByRole('button', { name: /^Short/ })
    .first()
    .click();
  await p.evaluate(() => {
    // Line the drill's straight shot up exactly.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { session, actions } = (window as any).__llb;
    const [c, o] = session.getState().balls;
    actions.setInput({ aim: Math.atan2(o.y - c.y, o.x - c.x) });
  });
  await p.waitForTimeout(200);
  await p.keyboard.press('Space');
  await settled(p, 1);
  await expect(p.getByText('Good.').locator('visible=true')).toBeVisible();
  await menu(p, 'Progress');
  await expect(p.getByText('1 of 1 pots made')).toBeVisible();
  const wait = p.waitForEvent('download');
  await p.getByRole('button', { name: 'Export' }).click();
  const file = await (await wait).path();
  await p.getByRole('button', { name: 'Clear' }).click();
  await p.getByRole('button', { name: 'Clear for good' }).click();
  await expect(p.getByText('Nothing recorded yet')).toBeVisible();
  await p.getByLabel('Progress file').setInputFiles(file);
  await expect(p.getByText('1 of 1 pots made')).toBeVisible();
});

test('survives losing the graphics context', async ({ table: p }) => {
  await p.evaluate(async () => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    const x = gl.getExtension('WEBGL_lose_context')!;
    x.loseContext();
    await new Promise((r) => setTimeout(r, 300));
    x.restoreContext();
  });
  await expect(p.getByText('The graphics stopped')).toHaveCount(0);
  await p.getByRole('button', { name: 'Shoot' }).click();
  await settled(p, 1);
});

test('says so when WebGL2 is missing', async ({ page: p }) => {
  await p.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await p.goto('/');
  await expect(p.getByText('needs WebGL2')).toBeVisible();
});

test('fine aim: a hundredth of a degree with Shift and on the touch strip', async ({
  table: p,
  isMobile,
}) => {
  const a0 = (await probe(p)).aim;
  const deg = async (): Promise<number> => (((await probe(p)).aim - a0) * 180) / Math.PI;
  await p.keyboard.press('Shift+ArrowLeft');
  expect(await deg()).toBeCloseTo(0.01, 6);
  if (!isMobile) return;
  const strip = p.getByRole('application', { name: /^Fine aim/ }).locator('visible=true');
  const box = (await strip.boundingBox())!;
  await p.mouse.move(box.x + 40, box.y + 20);
  await p.mouse.down();
  await p.mouse.move(box.x + 60, box.y + 20, { steps: 5 });
  await p.mouse.up();
  expect(await deg()).toBeCloseTo(0.01 - 0.2, 6);
  // Comfortable targets for a thumb.
  for (const b of await p.locator('button:visible').all()) {
    const r = (await b.boundingBox())!;
    expect(Math.min(r.width, r.height), await b.innerText()).toBeGreaterThanOrEqual(40);
  }
});

test('ghost drill: break, ball in hand with the playing cue, then a scored miss', async ({ table: p }) => {
  await menu(p, 'Drills');
  await p.getByRole('button', { name: /^3 balls/ }).click();
  await p.keyboard.press('Space');
  await settled(p, 1);
  const s = await p.evaluate(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const q = (window as any).__llb.session.getState();
    return { placing: q.placing, cue: q.input.cue, hold: q.hold };
  });
  expect(s).toEqual({ placing: true, cue: 'playing', hold: null });
  await expect(p.getByRole('button', { name: 'Show me' })).toHaveCount(0);
});

test('questions hide the guides that would answer them', async ({ table: p }) => {
  await menu(p, 'Lessons');
  await p.getByRole('button', { name: /Tangent/ }).click();
  await p.getByRole('button', { name: 'On your own' }).locator('visible=true').click();
  await expect(p.getByText('Where does it go?').locator('visible=true')).toBeVisible();
  await expect(p.getByText('° cut')).toHaveCount(0);
});

test('Space shoots after a button was clicked with the mouse', async ({ table: p }) => {
  await p.getByRole('button', { name: 'Practice' }).click();
  await p.keyboard.press('Space');
  await settled(p, 1);
});

test('8-ball for two plays a legal turn', async ({ table: p }) => {
  await p.getByRole('button', { name: '8-Ball' }).click();
  await p.getByRole('button', { name: 'Shoot' }).click();
  await settled(p, 1);
  expect((await probe(p)).balls.length).toBeGreaterThan(8);
});

/** Where a spot on the table is drawn on the screen. */
const screenAt = (p: Page, x: number, y: number): Promise<{ x: number; y: number }> =>
  p.evaluate(
    ([x, y]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const cam = (window as any).__llb.scene.rig.camera;
      const v = cam.position.clone().set(x, 0.028575, -y!).project(cam);
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
    },
    [x, y],
  );
/** A real press, drag and release: by finger where the project has a touch screen, otherwise by mouse. */
const drag = async (
  p: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  finger: boolean,
): Promise<void> => {
  const steps = 8;
  const at = (i: number): { x: number; y: number } => ({
    x: from.x + ((to.x - from.x) * i) / steps,
    y: from.y + ((to.y - from.y) * i) / steps,
  });
  if (finger) {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
    for (let i = 1; i <= steps; i++)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i)] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    return;
  }
  await p.mouse.move(from.x, from.y);
  await p.mouse.down();
  for (let i = 1; i <= steps; i++) await p.mouse.move(at(i).x, at(i).y);
  await p.mouse.up();
};

test('dragging across the table turns the aim, both ways @webkit', async ({ table: p, isMobile }) => {
  await p.waitForTimeout(800); // the opening camera move
  const { width, height } = p.viewportSize()!;
  const from = { x: width * 0.1, y: height * 0.52 };
  const right = { x: from.x + 60, y: from.y };
  const a0 = (await probe(p)).aim;
  await drag(p, from, right, isMobile);
  const a1 = (await probe(p)).aim;
  expect(a1).toBeLessThan(a0 - 0.03);
  await drag(p, right, from, isMobile);
  expect((await probe(p)).aim).toBeCloseTo(a0, 6);
});

test('dragging the cue ball places it, and clicking the cloth aims there @webkit', async ({
  table: p,
  isMobile,
}) => {
  await p.keyboard.press('4'); // overhead
  await p.waitForTimeout(1500);
  const cue = (await probe(p)).balls.find((b) => b.id === 0)!;
  await drag(p, await screenAt(p, cue.x, cue.y), await screenAt(p, cue.x - 0.1, cue.y + 0.2), isMobile);
  const s = await probe(p);
  const moved = s.balls.find((b) => b.id === 0)!;
  expect(moved.x).toBeCloseTo(cue.x - 0.1, 1);
  expect(moved.y).toBeCloseTo(cue.y + 0.2, 1);
  const goal = { x: 0, y: -0.3 };
  const spot = await screenAt(p, goal.x, goal.y);
  await (isMobile ? p.touchscreen.tap(spot.x, spot.y) : p.mouse.click(spot.x, spot.y));
  expect((await probe(p)).aim).toBeCloseTo(Math.atan2(goal.y - moved.y, goal.x - moved.x), 1);
});
