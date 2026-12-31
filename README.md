# Overdrive: a 3D racing game made by prompting AI

This repo shows how far four prompts to Claude can go: a playable 3D arcade racer, then a full graphics rebuild. It has the game, the exact prompts, and a guide to prompting for realistic graphics.

![The same track after prompt 1 and after prompt 2](docs/before-after.jpg)

Every car, building, texture, cloud and sound is generated in code. There are no downloaded models, images or audio files.

**Contents:** [Prompting guide](#how-to-prompt-ai-for-realistic-graphics) · [Full prompts](#the-full-prompts) · [What each round improved](#what-we-improved) · [Run it](#run-it) · [Controls](#controls) · [Code map](#code-map) · [Known limits](#known-limits) · [License](#license)

| | |
|---|---|
| ![Port Halden](docs/port-halden.jpg) | ![Costa Veyra](docs/costa-veyra.jpg) |
| ![Skarn Pass](docs/skarn-pass.jpg) | ![Cirrus Array](docs/cirrus-array.jpg) |

## How to prompt AI for realistic graphics

"Make it look realistic" gives the AI nothing to build. The prompt that worked named the technique, the surface and the result.

### 1. Name techniques, not adjectives

These phrases are from our actual prompt.

| Phrase we used | What it produced | File |
|---|---|---|
| "procedural noise and normal mapping to create detailed asphalt, concrete, rocks, and natural terrain" | Tileable materials computed on the GPU at load | `js/textures.js` |
| "roughness maps that distinguish wet and dry road surfaces" | Dry, damp and flooded road in one shader | `js/surface.js` |
| "realistic puddles, surface imperfections, and reflections" | Puddles, cracks, repairs and faded paint | `js/surface.js` |
| "planar reflections to realistically mirror vehicles and their surroundings" | A second, mirrored render of the scene | `js/post.js` |
| "ambient occlusion to improve environmental depth and contact shadows" | Screen-space occlusion | `js/post.js` |
| "low-angle sunlight, warm golden-hour lighting" | New sun direction and colour on every track | `js/world.js` |
| "volumetric fog, atmospheric scattering, and subtle light shafts" | A physical sky, height fog and shadowed shafts | `js/sky.js`, `js/post.js` |
| "metallic paint, clear-coat shading, realistic glass, and rubber textures" | A separate material for each car part | `js/cars.js` |
| "velocity-based motion blur ... without excessively blurring the player's vehicle" | Blur from depth, with a mask around the car | `js/post.js` |
| "ACES filmic tone mapping, HDR lighting, and cinematic color grading" | The final image pass | `js/post.js` |
| "level-of-detail (LOD) systems, instanced rendering, frustum culling" | Light models and picture trees at a distance | `js/world.js`, `js/foliage.js` |

### 2. Use this shape

> **[Technique]** on **[surface or object]** so that **[visible result]**, but **[limit]**.

For example: *Add velocity-based motion blur to the scene so that speed feels extreme, but keep the player's car sharp.*

The limit matters. Without "without excessively blurring the player's vehicle", the car would smear along with everything else.

### 3. Fix the light first

Light changes every surface at once. Ask in this order:

1. Sun angle and colour, sky, shadows
2. Tone mapping and exposure
3. Surface materials
4. Reflections and ambient occlusion
5. Fog, light shafts, bloom
6. Motion blur, camera shake, particles

Judge materials only after the light is settled, or you will tune them twice.

### 4. Ask for imperfection

Clean surfaces look fake. Ask for cracks, repairs, stains, worn paint, tyre marks and uneven colour. Also ask for variation at several sizes, or a repeating texture becomes obvious from far away.

### 5. Say what must not change

Our prompt ended with "while preserving the existing gameplay mechanics". The physics and AI files were left byte for byte the same during the graphics rebuild, so the handling and difficulty stayed put.

### 6. Make the AI look at its own work

Code can run without errors and still look wrong. Have the AI take screenshots, list what is wrong, fix it and look again. These faults only showed up in screenshots:

| What the screenshot showed | Cause | Fix |
|---|---|---|
| Gravel the size of fists | Texture scale and bump strength too high | Smaller tiles, softer normals |
| A sharp patch of road around the car | Blur mask bigger than the car | Tighter mask |
| The car wobbling under nitro | Heat haze applied to the car too | Haze only behind the exhaust |
| Wet road that looked dry | Exposure and light shafts too strong | Lower both |
| Repeating pattern on hills | One texture scale everywhere | Blend scales and fade detail with distance |

### 7. Set a budget

Ask for named quality presets, a frame-rate target and automatic scaling. Then ask for the numbers: draw calls and triangles per frame. A high-quality frame here is about 330 to 670 draw calls and 0.8 to 2.1 million triangles at 1280 x 720.

### Prompts you can copy

These are written for this guide, based on what worked. They are not the prompts we sent.

**Start with an audit**

```text
Before changing anything, take screenshots of the game and list the ten things that
make it look least realistic, worst first. For each, name the rendering technique
that would fix it and its performance cost.
```

**Road**

```text
Rebuild the road material with procedural noise. Include visible aggregate, cracks,
rectangular repairs, worn lane paint and darker tyre tracks. Use a roughness map so
that dry, damp and flooded areas reflect differently. Puddles should mirror the
scene with planar reflections. Vary it at three scales so no tiling shows at 300 m.
```

**Light**

```text
Move the sun to about 10 degrees above the horizon with warm light and long, soft
shadows. Compute the sky with Rayleigh and Mie scattering, and take the fog colour
from the sky in the same direction. Use HDR with ACES tone mapping. Keep detail in
the shadows.
```

**Cars**

```text
Rebuild the cars as smooth high-poly bodies with shut lines, rolled wheel arches,
projector headlights, a cockpit and drilled brake discs. Use separate materials for
metallic clear-coat paint, tinted glass, rubber, metal and carbon fibre. Add a
low-detail version for distant cars.
```

**Review loop**

```text
Take screenshots on every track, at speed and standing still. List every visual
fault you can see, fix them, and take the screenshots again. Repeat until a pass
finds nothing significant. Do not change the physics, AI or controls.
```

## The full prompts

Exactly as sent, typos included. The game was called Overtide until prompt 3.

<details>
<summary><b>Prompt 1: build the game</b></summary>

```text
Create a polished, high-energy 3D arcade racing game inspired by the gameplay and cinematic intensity of Asphalt 9: Legends, while developing original cars, tracks, visuals, and branding.
1. Research and Gameplay
Before development, research Asphalt 9's gameplay videos, mechanics, controls, progression system, physics, and player experience. Identify what makes the game exciting, engaging, and satisfying, and use those insights to inform the design.
2. Core Racing Mechanics

* High-speed racing against intelligent, computer-controlled opponents.
* Responsive steering, acceleration, braking, and drifting.
* Nitro boosts that recharge through drifting, jumps, and skillful driving.
* Ramps, aerial stunts, shortcuts, and environmental obstacles.
* Dynamic third-person camera with cinematic effects, motion blur, and speed effects.
* Arcade-style driving physics that prioritize fun while maintaining a convincing sense of speed and vehicle weight.

3. AI Opponents
Develop competitive AI drivers that:

* Overtake players and other opponents.
* Navigate corners, obstacles, and shortcuts intelligently.
* Strategically use nitro and drifting.
* Have distinct driving behaviors, including aggressive, defensive, and balanced styles.
* Provide challenging but fair competition without relying excessively on rubber-banding.

4. Tracks and Vehicles

* Create multiple original racing environments, including urban streets, mountain highways, coastal roads, and futuristic cities.
* Include realistic lighting, detailed environments, and dramatic scenery.
* Offer multiple unlockable vehicles with different acceleration, top speed, handling, and nitro capabilities.

5. User Interface and Progression

* Cinematic main menu and interactive 3D car selection.
* In-race speedometer, nitro meter, position indicator, minimap, and lap counter.
* Rewards, vehicle upgrades, and unlockable tracks.
* Post-race leaderboard and performance statistics.

6. Development Expectations
Prioritize a fully playable, visually impressive racing experience, rather than a static prototype or interface demonstration. Ensure smooth performance, functional vehicle physics, intelligent opponents, and satisfying controls.
Test the game extensively, identify gameplay and performance issues, and iteratively improve it. The final product should feel like a professionally developed arcade racing game with its own distinct identity.
```

</details>

<details>
<summary><b>Prompt 2: make it realistic</b></summary>

```text
Upgrade the game's graphics and rendering pipeline to achieve a realistic, visually immersive, AAA-inspired racing experience. Prioritize photorealistic environments, high-quality vehicle rendering, cinematic lighting, and an intense sense of speed.
1. Environment and Track Rendering

* Use procedural noise and normal mapping to create detailed asphalt, concrete, rocks, and natural terrain.
* Implement physically based rendering (PBR) with roughness maps that distinguish wet and dry road surfaces.
* Add realistic puddles, surface imperfections, and reflections on wet asphalt.
* Implement ambient occlusion to improve environmental depth and contact shadows.
* Introduce low-angle sunlight, warm golden-hour lighting, and dynamic shadows cast by vehicles, buildings, and vegetation.
* Add volumetric fog, atmospheric scattering, and subtle light shafts to create cinematic depth.
* Increase environmental detail and reduce the current low-poly appearance.

2. Vehicle Rendering

* Replace simplistic car models with detailed, high-poly sports car meshes featuring aerodynamic bodywork, realistic wheels, headlights, and exhaust systems.
* Implement physically based materials with metallic paint, clear-coat shading, realistic glass, and rubber textures.
* Use planar reflections to realistically mirror vehicles and their surroundings on wet roads.
* Add realistic suspension movement, wheel rotation, body roll, and tire smoke during drifting.
* Implement velocity-based motion blur that intensifies at higher speeds without excessively blurring the player's vehicle.

3. Nitro and Cinematic Effects

* Create bright, animated blue exhaust flames with realistic particle effects and heat distortion.
* Apply immersive bloom to nitro flames, headlights, and reflective surfaces.
* Dynamically increase the camera's field of view during acceleration and nitro activation.
* Add subtle camera shake and peripheral motion blur to enhance the sensation of extreme speed.
* Implement ACES filmic tone mapping, HDR lighting, and cinematic color grading to balance highlights, shadows, and saturation.

4. Performance Optimization

* Use level-of-detail (LOD) systems, instanced rendering, frustum culling, and optimized shaders.
* Introduce adjustable graphics settings: Low, Medium, High, and Ultra.
* Target a stable 60 FPS on capable desktop browsers while preserving responsive controls.

Final objective: Make the game feel like a professionally developed, modern 3D arcade racer rather than a low-poly browser prototype. Every visual improvement should contribute to realism, immersion, and the sensation of high-speed racing while preserving the existing gameplay mechanics.
```

</details>

<details>
<summary><b>Prompt 3: rename, leaderboard and this README</b></summary>

```text
For this game, call it Overdrive. Instead of having top 10 in the game at the end, have it so it shows top players of the day, with their time to beat. Also push to my github.

below while updating game, have a list of what you did. This is for the ReadMe
how we improved the game, the prompts used. make a read me about how to prompt AI to make the game look realistic, use the prompts i told you above, such as procedural noise.
```

</details>

<details>
<summary><b>Prompt 4: bots on the leaderboard, and going public</b></summary>

```text
Ignore it then, have the leaderboard be with bots. this project is for prompting AI. make a X post for this project, and have this public on Github for anyone to use and see how it was made
```

</details>

## What we improved

### Version 1: a complete game

- Arcade driving model with drifting, jumps, barrel rolls, takedowns and slipstreaming
- Four-stage nitro: burn, boost, perfect and Overdrive
- Seven rivals with aggressive, balanced or defensive styles. They drive the same physics as the player, and they never get extra speed to catch up
- Four tracks, each with two shortcuts
- Six cars, upgrades, paint, credits, stars and three difficulties
- Rookie made easier after a clumsy test bot averaged about fifth in the first race

### Version 2: realistic rendering

| Before | After |
|---|---|
| ![Before](docs/before.jpg) | ![After](docs/port-halden.jpg) |

The same track in both. The scene also moved from night to sunset, so part of the difference is the lighting.

| Area | Before | After |
|---|---|---|
| Sky | Colour gradient | Rayleigh and Mie scattering with ray-marched clouds |
| Surfaces | Flat colours | Six procedural PBR materials with normal, roughness and occlusion maps |
| Road | One painted texture | Aggregate, cracks, repairs, worn paint, tyre tracks, damp patches and puddles |
| Reflections | Static environment map | Planar mirror on wet roads, plus a live reflection cube on the player's car |
| Light | Midday or night | Low sun, long shadows, haze coloured by the sky, shadowed light shafts |
| Buildings | Flat lit windows | Rooms traced behind the glass, brick, shopfronts |
| Trees | Stacked cones | Leaf cards with wind, and picture cards at a distance |
| Cars | A few thousand triangles | About 95,000 each: clear-coat paint, tinted glass, cockpit, drilled discs, treaded tyres |
| Motion blur | Zoom blur over the whole screen | Per-pixel velocity blur that leaves the player's car sharp |
| Nitro | Orange cones | Blue flames with shock diamonds, heat haze and a wider view |
| Colour | Basic tone mapping | HDR, bloom, ACES and a colour grade per track |
| Settings | Auto, High, Low | Auto, Low, Medium, High and Ultra |

### Version 3: Overdrive

- Renamed from Overtide to Overdrive. Saves from the old name still load
- The results screen shows the fastest times of the day on that track and difficulty, with the time to beat
- The other names on the board are the seven AI drivers, and the game says so. Their times come from simulated races and change every day
- The time to beat also shows when you choose a track

![Daily leaderboard](docs/leaderboard.jpg)

## Run it

There is no build step. The page needs a web server, because browsers block modules opened straight from disk.

```sh
git clone https://github.com/michelledong200/overdrive.git
cd overdrive
npm start          # or: python3 -m http.server 8000
```

Open <http://localhost:8000>. three.js 0.160.0 and the fonts load from a CDN, so you need to be online.

`npm test` races the AI on every track without graphics. `npm run test:human` does the same with a deliberately clumsy keyboard player. Both need Node.

## Controls

| Action | Key |
|---|---|
| Steer | A, D or arrow keys |
| Accelerate | W or up |
| Brake, or drift while steering | S or down |
| 360 spin | Double-tap S |
| Nitro | Space |
| Perfect nitro | Space again as the bar crosses the white zone |
| Overdrive | Double-tap Space on a full bar |
| Camera, reset, pause | C, R, Esc |

Gamepad and touch controls are built in too.

## Code map

| File | What it does |
|---|---|
| `js/car.js`, `js/ai.js`, `js/race.js`, `js/track.js` | Physics, rivals, race rules and track shapes. No graphics, so they run in Node |
| `js/data.js` | Cars, tracks, prices and difficulty |
| `js/cars.js` | Car models and paint |
| `js/world.js`, `js/foliage.js` | Scenery, trees and level of detail |
| `js/textures.js`, `js/surface.js`, `js/sky.js` | Procedural materials, road and building shaders, sky |
| `js/post.js` | Reflections, occlusion, light shafts, blur, bloom and grading |
| `js/fx.js`, `js/audio.js` | Particles, and synthesised sound and music |
| `js/board.js`, `js/save.js` | Daily leaderboard against the AI drivers, and saved progress |
| `js/main.js`, `index.html` | Menus, HUD, cameras and the main loop |

## Known limits

- **Leaderboard:** you race the AI drivers' times, not other people's.
- **Performance:** not yet measured on a real graphics card. Tests ran with software rendering, which checks that frames are correct but not how fast they are.
- **Realism:** it looks like a stylised racer, not a scanned one. Matching a studio game would take professionally made models.
- **Progress** is saved in one browser and does not move between devices.

## License

[MIT](LICENSE). Use, change and share it freely. The gameplay was inspired by Asphalt 9: Legends, but this project is not affiliated with it and uses none of its assets.
