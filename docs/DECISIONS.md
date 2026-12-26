# Decisions

**Tools**

- TypeScript stays on 6.0 because typescript-eslint did not support a later version when the project began.
- No bloom pass. Soft glows sit around the few light sources instead. Full-screen bloom costs integrated graphics more than it adds, and responsive controls rank above atmosphere.
- The room has no real lights. Its light is computed once per vertex when it is built. Only the table and balls are lit live.
- Physics previews run on the main thread because they must appear in the same frame. When a prediction is slow, frames in between go to the cue and camera, and the guides trail slightly. Coaching, landing areas, diamond systems and lesson solutions run in a worker.

**Rules**

- 9-ball follows the WPA rules in force from September 2025, with the changes of February 2026.
- The rack puts the 1 on the foot spot by default. The WPA's 9 on the spot is an option in Settings.
- The three-point break rule applies only with two players.
- A scooped jump is a foul, as the brief asks, although the 2026 changes relaxed how some miscues are judged.
- 8-ball calls follow your aim unless you pick a ball and pocket, so you never have to fill in a form before an obvious shot.

**Physics**

- Tip positions are measured in the cue's frame. See [PHYSICS.md](PHYSICS.md) for this, the cushion calibration and the cluster solver.
- Side pocket shelf depth, hole sizes and point rounding are the middle of WPA ranges or pooltool's published table.

**Teaching**

- The target pocket is inferred from the aim: the pocket the object ball is heading for, within about 3 degrees. Drills name it themselves.
- Skill levels are spreads of aim, speed and tip position. They were set so that success rates look sensible against the measured margins of error.
- The coach plays each option many times with your skill level. A made ball is worth half a point plus up to another half for the position it leaves; misses count by what they leave your opponent.
- Drills are data. The engine finds the exact aim for each demonstration, and a test proves that every shot can be made with default settings.
- Unaided attempts hide all guides and show the correct line afterwards.

**Interface**

- A mouse or touch press gives keyboard focus back to the table, so Space always shoots. Keyboard users keep normal focus.
- A new version waits for you to press Reload. It never interrupts a rack.

## After the first release

- The place is called Arrows Den. Saved settings and progress keep their old storage keys, so nobody loses anything.
- The default view is a person standing behind the shot. The controls report the space they take and the camera frames the whole table in what is left; where a wall or a narrow screen makes that impossible it steps round toward the end of the table. A browser test checks all six pockets at 48 cue-ball and aim combinations on each screen size.
- Windows taller than they are wide use the phone layout, with the controls under the table.
- The coach is one card: what went wrong last time, the ghost ball for this shot, and the next ball. It sets tip and speed but leaves the aim to the player until asked. The automatic review after every shot is gone.
- Lessons were replaced by a pool guide to look things up in. Their text and drawings were kept; exercises and tests were removed. Drills stay.
- The people in the lounge are drawn at 30 pictures a second and hold still with reduced motion or on the lowest quality.
