# Giggle Hills

A 2D physics hill-climbing game in plain HTML, CSS and JavaScript. Drive a small red jeep, land flips and
react to a cartoon commentator. No framework, no build step, no dependencies.

Built by Midnight Builds ([@codenchaos_404](https://instagram.com/codenchaos_404)).

## Features
- Custom physics: chassis, two sprung wheels, wheelies and air control
- New random track every run, with hills, kickers and three bridge styles
- Frontflips, backflips, air time and perfect landings
- Animated driver with a cartoon crash
- Distance milestones at 200 m, 500 m and 1000 m
- Coins, fuel, best distance, keyboard and touch controls

## Run
Open `index.html`, or serve the folder:

```bash
python -m http.server 5500
```
Then visit http://127.0.0.1:5500/

## Controls
| Action | Keyboard | Touch |
|---|---|---|
| Accelerate, rotate backward | Right arrow / D | GAS |
| Brake or reverse, rotate forward | Left arrow / A | BRAKE |
| Pause | P | Pause button |
| Restart | R | Restart button |

## Project structure
| File | Purpose |
|---|---|
| `js/config.js` | Tuning values |
| `js/terrain.js` | Track and bridges |
| `js/vehicle.js` | Physics and stunt detection |
| `js/driver.js` | Head and crash animation |
| `js/render.js` | Canvas drawing |
| `js/sound.js`, `js/voices.js` | Your recordings: effects and voices |
| `js/milestones.js` | Achievement popup |
| `js/game.js` | Game loop, input and UI |

## Audio
The game plays only your recordings. A missing file is silent; no sound is generated.

- Effects (`sounds/effects/`, paths editable in `js/config.js`): `start`, `fuel_empty`, `game_over`,
  `front_wheel_impact`, `engine`, `coin`, `hard_land`, `multi_flip` (all `.mp3`)
- Milestones: `sounds/achievements/milestone_200.mp3`, `milestone_500.mp3`, `milestone_1000.mp3`
- Voices: `sounds/voices/<category>/<category>_01.mp3` to `_04.mp3`, for
  `crash`, `backflip`, `frontflip`, `high_jump`, `perfect_landing`, `low_fuel`, `restart`

Only commit audio you have the right to share.

## Note
Inspired by classic hill-climbing games. Not affiliated with Hill Climb Racing or its publisher.
All artwork is drawn in code.