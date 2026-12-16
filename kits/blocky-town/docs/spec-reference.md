# Spec reference (`spec.json`)

```json
{
  "resolution": [1080, 1920],
  "fps": 30,
  "engine": "EEVEE",          // EEVEE (fast, GPU) | CYCLES (CPU ok, slower) | WORKBENCH (preview only)
  "samples": 32,
  "characters": { "<id>": { ... } },
  "sets": { "<id>": { ... } },
  "shots": [ { ... } ]
}
```

## characters
| field | values | default |
|---|---|---|
| `body` | robe color hex | `#2A3F8F` |
| `trim` | belt / gold details hex | `#E3B341` |
| `head` | head color hex | `#F4F1EA` |
| `collar` | collar color | `#FFFFFF` |
| `hat` | `none`, `crown_board` (emperor), `helmet` (guard), `scholar`, `cap`, `bowler` | `none` |
| `hat_color` | for `cap` | `#3B5BA9` |
| `height` | 0.8–1.2 | 1.0 |

## sets
| field | values |
|---|---|
| `world` | `interior` (dark, warm, walls + carpet), `day`, `sunset`, `night` |
| `sky`, `sky_strength` | override sky color / brightness |
| `floor`, `walls` | colors (walls only in `interior`) |
| `carpet`, `carpet_color` | interior carpet on/off and color |
| `props` | list of props (below) |

## props (in sets or per shot)
Every prop: `type`, `at` [x, y, z], optional `scale`, `turn` (degrees), `color`.

| type | extra fields | notes |
|---|---|---|
| `throne` | | red + gold |
| `vase` | `heads` (number of dragon heads) | bronze vase with dragon heads, balls, toads |
| `column` | `height` | |
| `candles` | `glow` | adds warm point light |
| `table` | | |
| `tree` | | |
| `house` | `roof` | |
| `wall` | `size` [w, h] | |
| `banner` | | red banner with gold emblem |
| `box` | `size` [x, y, z] | crates, chests |
| `ball` | `radius` | bronze ball |
| `hill` | | big background hill |
| `sun` | | glowing disc for sunsets |

Coordinates: x = left/right, y = depth (positive goes away from the default camera), z = up. Characters are ~1.8 units tall; heads sit at z ≈ 1.4.

## shots
```json
{
  "set": "throne_room",
  "duration": 2.0,
  "cast": [ { "who": "emperor", "at": [0, 3.6, 0.85], "face": "angry", "turn": 0 } ],
  "props": [ { "type": "ball", "at": [0.5, 0, 0.8] } ],
  "anim": [ { "who": "emperor", "action": "shake", "from": 0.3, "to_time": 1.2 } ],
  "camera": { "type": "push_in", "target": "emperor", "distance": 4, "height": 1.6, "angle": 0, "lens": 35, "amount": 0.3, "dof": false }
}
```

### faces
`neutral`, `angry`, `sad`, `happy`, `shocked`, `smug`, `talk`

### actions (`anim`)
| action | fields |
|---|---|
| `walk` | `to` [x,y,z], optional `start` |
| `jump` | `height` |
| `shake` | head shakes no |
| `nod` | head nods yes |
| `talk` | body pulses while speaking |
| `tremble` | fear shake |
All take `from` and `to_time` in seconds within the shot (default: whole shot).

### camera
| field | meaning |
|---|---|
| `type` | `push_in`, `pull_out`, `orbit`, `crane_up`, `pan`, `static` |
| `target` | a cast id or [x, y, z] |
| `distance`, `height`, `angle` | start position: distance from target, camera height, angle around target in degrees (0 = straight from the front) |
| `amount` | push/pull strength (0.3 = 30%) |
| `degrees` | orbit sweep |
| `rise` | crane height gain |
| `shift` | pan width |
| `lens` | mm, 24 wide … 85 tight |
| `dof`, `fstop` | depth of field for close-ups |

## Blocky characters (`"style": "blocky"`)
| field | default |
|---|---|
| `shirt` | `#2F6FE0` |
| `pants` | `#24324F` |
| `skin` | `#F2C9A0` |
| `hair` | `#6B3E1E` |
| `shoes` | `#F2F2F2` |
| `logo`, `logo_color` | true, `#FFD84A` (diamond on the shirt) |
| `height` | 1.0 |

Extra actions for blocky characters: `wave`, `cheer`, `pullup`.

## Town props
| type | extra fields |
|---|---|
| `building` | `size` [w, d, h], `roof` |
| `skyscraper` | `size` [w, h] |
| `road` | `length` (use `turn: 90` to run left-right) |
| `car` | |
| `lamp` | |
| `fence` | `length` |
| `pole` | |
| `cloud` | |
| `mountain` | |

World `city`: bright blue sky, green ground, strong sun.
