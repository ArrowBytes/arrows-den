# Physics

The engine is in `src/physics`: plain TypeScript, no dependencies, SI units, double precision. Every constant, with its source, is in [`src/physics/constants.ts`](../src/physics/constants.ts).

## How it works

Between events each ball follows a closed-form path. The engine finds the earliest next event, moves every ball exactly to it, resolves it and repeats until nothing moves. There is no fixed time step for ball motion.

| Part                     | Model                                                                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Sliding                  | Constant friction `mu_s g` against the contact-point slip. Slip direction does not change, so position is quadratic in time. |
| Rolling                  | Constant deceleration `mu_r g`                                                                                               |
| Vertical spin            | Decays separately at a constant rate                                                                                         |
| Air                      | Projectile, constant spin                                                                                                    |
| Ball to ball             | Restitution along the centre line, Coulomb friction that cannot reverse slip, fully 3D                                       |
| Racks and frozen groups  | Contact forces in the whole group are integrated together over the 0.2 to 0.4 ms impact (Hertz law)                          |
| Cushion, ball on cloth   | Mathavan, Jackson and Parkin (2010): slip at the nose and at the cloth together, contact at 63.5% of ball diameter           |
| Cushion, ball in the air | Rigid 3D impulse with friction                                                                                               |
| Pockets                  | Angled facings, rounded points, shelf, circular drop edge, back liner. Balls rattle, hang and are spat out                   |
| Cue strike               | Impulse along the cue with tip efficiency and cue mass; sideways end mass gives squirt                                       |
| Jump, swerve, masse      | The same strike with an elevated cue. No special cases                                                                       |

Contact times come from quartics (ball to ball, rounded points) and quadratics (cushion lines, landings). Roots are isolated on monotone pieces and polished. Contacts leave with at least 1 mm/s separation, so touching balls cannot produce endless events. A run that still exceeds its event limit is flagged as truncated; the property tests check that this never happens.

## Sources

- pooltool, by Evan Kiefl (documentation and published default parameters). No code was copied.
- Mathavan, Jackson and Parkin, "A theoretical analysis of billiard ball dynamics under cushion impacts", Proc. IMechE C 224 (2010), 1863 to 1873. Equations were derived again from the geometry and compared with pooltool's published description.
- Dr. Dave Alciatore, "Pool Physics Property Constants" (drdavepoolinfo.com).
- WPA Recommended Equipment Specifications.

**Not read:** the PDFs of Dr. Dave's technical proofs (TP A.14, A.30, A.31) refused automated download. The friction law `0.00995 + 0.108 exp(-1.088 v)` is therefore taken from the project brief. The squirt formula was derived by hand from an end-mass model and calibrated to published ranges. It has not been checked line by line against TP A.31.

## Discrepancies found

1. **Tip offset.** The usual table-frame impulse formula and this engine agree, but offsets here are measured in the cue's own frame, as you see them looking down the cue. That is what the tip diagram shows, and it stays correct at any elevation. A test compares the two forms.
2. **Cushion restitution.** Mathavan fitted 0.98 for a snooker table; pooltool uses 0.85. Neither met the WPA requirement that a firm stroke runs 4 to 4.5 table lengths. With friction 0.14, a value of 0.96 does. "Firm" was taken as 12 mph, which is a judgement.
3. **Cluster impacts.** Resolving a tight rack one pair at a time sends nearly all the energy down its outer rows. Group resolution replaced it. For a single pair it gives the ordinary restitution.
4. **Reverse english at 45 degrees.** An early test expected reverse english to shorten the rebound clearly at any angle. In the Mathavan model the nose friction is already at its limit near 45 degrees, so the extra effect there is small. The test now checks a clear effect at steeper angles and only the right direction at 45. This is a change to a test, so it is recorded here.

## What the model gives

| Quantity                                         | Result                 | Usual published range    |
| ------------------------------------------------ | ---------------------- | ------------------------ |
| Rolling half-ball deflection, ideal balls        | 33.7°                  | 33.7° (theory)           |
| Squirt at maximum side, standard shaft           | 2.2°                   | about 1.5 to 3°          |
| Same, low-deflection shaft                       | 1.2°                   | about 1 to 1.8°          |
| Throw, stun, 0.5 m/s, cuts of 15 / 30 / 45 / 60° | 1.3 / 2.4 / 3.4 / 4.2° | up to about 5° when slow |
| Throw, stun, 4 m/s, same cuts                    | 2.2 / 1.3 / 0.9 / 0.7° | about 1° when fast       |

Squirt is calibrated, so its match is by design. Throw is not.

## Known limits

- No real table was measured. Everything rests on published values.
- Balls are identical, perfectly round and clean unless you change ball cleanliness. Cloth has no nap direction, wear or roll-off.
- Cushions behave the same along their whole length and at any temperature.
- Tip contact is instantaneous. The tip does not grip, so chalk and tip shape appear only through the miscue limit.
- Vertical squirt is ignored. Miscues are random within a risk band (from 0.5 R to 0.62 R) and their path is approximate.
- Hops slower than 0.12 m/s are absorbed (under 0.75 mm high).
- A cue cannot hit another ball, and a double hit is detected but not simulated.
- Pocket liners and rail tops are simple surfaces. Whether a ball rattles in or out near the limit is less certain than any other result.
- The spread of balls after a break is plausible, not validated. Tiny rack gaps change it completely, as they do on a real table.
- The skill levels used for landing areas and coaching are estimates, not data from real players.
