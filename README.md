# Arrows Den

**Play it: [arrows-den.pages.dev](https://arrows-den.pages.dev)**

A free 3D pool game that runs in the browser, on an accurate simulation of a 9-foot table.

- **9-ball** and **8-ball**, with full rules, alone or with two players on one screen
- **Practice**, a free table where you can place the balls anywhere
- **Coach me**, which suggests a shot and explains your last miss
- A **pool guide** to look things up in, and layouts you can save or share as a link

There is no account, server, tracking or advertising. Everything you do stays in your browser.

## Run it

You need the Node version in `.node-version`.

```bash
npm ci
npm run dev
```

## Test it

```bash
npm test
```

runs the physics, rules, coach and guide tests, including random-play property tests.

```bash
npx playwright install chromium webkit
npm run build
npm run test:browser
```

runs the built site in real browsers, with the same security headers that Cloudflare will send.

`npm run lint` and `npm run typecheck` check the code.

## Deploy to Cloudflare Pages

The site is static. There are no Pages Functions, variables or bindings.

### From a Git repository

1. Push this repository to GitHub or GitLab.
2. In the Cloudflare dashboard, open **Workers & Pages**, create a **Pages** project and connect the repository.
3. Set the build command to `npm run build` and the output directory to `dist`. Leave the framework preset at None.
4. Deploy. Cloudflare reads the Node version from `.node-version`.

Every push to the main branch then publishes, and other branches get preview addresses.

### From your computer

```bash
npm run build
```

```bash
npx wrangler pages deploy dist
```

Wrangler asks you to log in and to name the project the first time.

### After deploying

`public/_headers` sets the security policy and caching. Open the site once, then switch off your network and reload: it should still work. If you add Cloudflare Web Analytics or another script, the security policy will block it, on purpose.

## Where things are

| Folder                     | Contents                                           |
| -------------------------- | -------------------------------------------------- |
| `src/physics`              | The simulation. No browser or 3D code              |
| `src/rules`                | 9-ball and 8-ball                                  |
| `src/coach`                | Shot finding, scoring, explanations, shot analysis |
| `src/guide`                | The pool guide, as data                            |
| `src/scene`                | Table, balls, room, people, cameras, sound         |
| `src/ui`                   | Panels and controls                                |
| `src/state`, `src/workers` | Shared state, saved data, background work          |
| `tests`                    | Unit, property and browser tests                   |

## How far to trust the physics

The engine models sliding, rolling, spin, throw, squirt, swerve, jumps, cushion rebound and pocket shape, using published constants. It has not been compared with a real table. Results are most reliable for ordinary shots at normal speed. They are least certain for balls that rattle in the pocket, extreme spin, masse shots and where balls finish after a break. Use **Settings, Match my table** to set the cloth speed from your own table.

The simulator cannot see your stance, grip or stroke. [docs/PHYSICS.md](docs/PHYSICS.md) lists the models, sources and limits, and [docs/DECISIONS.md](docs/DECISIONS.md) explains the main choices.
