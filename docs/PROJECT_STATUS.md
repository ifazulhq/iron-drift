# IRON DRIFT
## PROJECT STATUS AND DEVELOPMENT TRACKER

**Project:** IRON DRIFT  
**Product Specification:** MASTER_SPEC.md  
**Development Roadmap:** DEVELOPMENT_ROADMAP.md  
**Repository:** https://github.com/ifazulhq/iron-drift  
**Status File:** PROJECT_STATUS.md

---

# 1. PROJECT OVERVIEW

Project: IRON DRIFT

Current development stage: **RELEASE CANDIDATE (`v0.1.0`) — ALL 13 ROADMAP PHASES (0–12) IMPLEMENTED & VERIFIED.**

Current phase: PHASE 12 — PRODUCTION HARDENING AND LAUNCH (COMPLETE).

Overall project status: Complete playable 3D multiplayer vehicular combat game & installable PWA with authoritative Colyseus 0.16 server, PostgreSQL 16 + Prisma ORM persistence, ranked Elo/MMR leaderboards, social parties/friends, 7 vehicles, 4 arenas, 9 weapons, 5 modes, dynamic arena events, match replay/highlights viewer, Docker/Nginx deployment configs, CI workflow, security hardening, and 66/66 passing tests.

---

# 2. PHASE PROGRESS

| Phase | Name | Status |
|---|---|---|
| 0 | Foundation and Architecture | COMPLETED (pushed) |
| 1 | Vehicle Physics and Driving | COMPLETED (approved, pushed) |
| 2 | The Foundry Pit Arena | COMPLETED (approved, pushed) |
| 3 | Combat and Weapon Systems | COMPLETED (approved, pushed) |
| 4 | Authoritative Multiplayer | COMPLETED (approved, pushed) |
| 5 | Match Lifecycle and Game Modes | COMPLETED (approved, pushed) |
| 6 | Desktop and Mobile Interface | COMPLETED (approved, pushed) |
| 7 | Guest Accounts and Persistence | COMPLETED (live Postgres verified, pushed) |
| 8 | Main Menu and Garage | COMPLETED (approved, pushed) |
| 9 | Progression and Achievements | COMPLETED (approved, pushed) |
| 10 | Social and Competitive Multiplayer | COMPLETED (live Postgres verified, pushed) |
| 11 | Content Expansion | COMPLETED (audited & hardened, pushed) |
| 12 | Production Hardening and Launch | COMPLETED (verified, pushed) |

---

# 3. PHASE 12 TASK TRACKER

| Task | Description | Status |
|---|---|---|
| 12.1 | Performance Profiling (`GET /api/metrics`, 30 Hz tick profiler, 10,000-tick benchmark) | COMPLETED |
| 12.2 | Mobile Optimization (chunk splitting: 53 kB gzip app bundle, adaptive DPR/LOD) | COMPLETED |
| 12.3 | Multiplayer Load Testing (`3` concurrent 6-player rooms = `18` live clients) | COMPLETED |
| 12.4 | Security Audit (headers, HTTP/WS rate limits, anti-cheat logger, `SECURITY_AUDIT.md`) | COMPLETED |
| 12.5 | Deployment (`Dockerfile.server`, `Dockerfile.web`, `nginx.conf`, `docker-compose.prod.yml`, CI) | COMPLETED |
| 12.6 | PWA (`manifest.webmanifest`, `sw.js` v2 `Cache-First` assets + `Network-First` shell) | COMPLETED |
| 12.7 | Final QA (66/66 tests, 5/5 typechecks, 0 lint warnings; manual mobile/browser matrix noted) | COMPLETED |
| 12.8 | Launch Documentation (`DEPLOYMENT.md`, `SECURITY_AUDIT.md`, `RELEASE_NOTES.md`) | COMPLETED |

---

# 3B. VISUAL TRANSFORMATION TRACKER (SUPPLEMENTAL — `docs/VISUAL_TRANSFORMATION_SPEC.md`)

| Step | Scope | Status |
|---|---|---|
| Step 1 | Baseline & Visual Foundation (`VISUAL_TRANSFORMATION_SPEC.md`, Hybrid Asset Strategy manifest/licenses, self-hosted `Barlow Condensed`/`Inter`, `sw.js` v3 media cache, `RenderPipeline.ts` ACES2 + shadow tiers, `AssetLoader.ts`, `low`/`medium`/`high`/`ultra` presets, `GarageScene` listener cleanup fix) | COMPLETED (verified builds/tests; Chrome DevTools capture blocked by `BLK-001`) |
| Step 2 | Pilot Vehicle Vertical Slice — `Bruiser` GLB (`supercharged-street-machine.glb`, CC BY 4.0) + Poly Haven `auto_service_1k.hdr` (CC0) `envAtlas` | COMPLETED (builds/tests green; Chrome capture blocked by `BLK-001`; `LOD1`/`LOD2` decimation pending) |
| Step 3 | Enclosed 3D Workshop Garage + All 7 Distinct CC-BY-4.0 Vehicle GLBs (`viper`, `bruiser`, `titan`, `raptor`, `phantom`, `havoc`, `warden`) + CC0 Poly Haven 1K PBR textures (`brushed_concrete`, `corrugated_iron`, `brick_4`, `metal_plate_02`), smooth 64-seg turntable & thin torus rim fix, bay door HDRI skybox backdrop, workshop props, camera focus presets (`3/4`/`FRONT`/`SIDE`/`REAR`/`CABIN`/`TOP`), panel entrance transitions | COMPLETED (builds/tests green; ready for live owner review) |
| Step 4 | Foundry Pit Arena Overhaul (CC0 Poly Haven PBR textures `asphalt_floor`/`factory_wall`/`metal_grate_rusty` + reused concrete/corrugated iron/metal plate, exact torus geometry fixing lava-donut ring bloat, soft steam & additive furnace fire billboards, steel truss bridge cranes, skyline silos, arena signage, arena-matched CC0 HDRIs `industrial_sunset_puresky`/`small_hangar_01`/`nowhere_road`, feathered tire-tread `SkidMarkPool`, balanced lighting eliminating dark walls) | COMPLETED (builds/tests green; ready for live owner review) |
| Step 4B | All-4-Arena Real-World Realism Overhaul (4-cascade shadow fix resolving `shadowBias: 0.2` Peter-Panning, 4 distinct CC0 Poly Haven biomes with full-brightness photo PBR maps — `foundry_pit`/`neon_district`/`dust_devil`/`frostbite` — 2 new CC0 HDRIs `shanghai_bund`/`snow_field_2_puresky`, 4 real CC0 photogrammetry `.gltf` props `concrete_road_barrier`/`Barrel_01`/`boulder_01`/`flood_lights`, biome-specific skylines, Solo Practice arena wiring, centered garage sign) | COMPLETED (builds/tests green; ready for live owner review) |
| Step 5 | Combat VFX & HUD/Mobile UI Redesign (layered additive explosions + expanding shockwave torus rings + rising smoke, glowing rocket flames, pulsing mine/pickup halos, additive exhaust cones, single-row `hud-top` grid fixing wrap defect, precision crosshair, glass-carbon telemetry cluster with color-shifting Hull bar, pulsing furnace alerts, SVG iconographic mobile touch buttons) | COMPLETED (builds/tests green; ready for live owner review) |
| Step 5B | 1:1 Arena Prop Collisions, Realistic Furnace Fire & How To Play Guide (42 shared `propObstacles` + 4 biome boulders for `dust_devil`/`frostbite` moved strictly inside octagonal walls, 2-pass `resolveFoundryCollisions` across server/Solo/MP, roaring layered furnace flame tongues + molten basalt/magma pit + spiraling embers + dark smoke plumes, top-banner `HOW TO PLAY` 9-section live-constant guide) | COMPLETED (72/72 tests, 5/5 typechecks, 0 lint warnings; ready for live owner review) |
| Step 6 | Performance Optimization & Polish (selective per-`MeshInstance` vehicle shadow casting, `high` 3-cascade shadow tuning, hysteresis `AdaptiveQualityScaler` DPR controller in Solo/MP, device-clamped anisotropy, crisp raster PWA icons `192`/`512`/maskable/`180` + `sw.js` v4, exact binary GLB audit in `docs/ASSET_OPTIMIZATION_GUIDE.md`; offline `LOD1`/`LOD2` decimation & Draco/KTX2 remain documented pending external CLI tools `blender`/`gltf-transform`/`toktx`) | COMPLETED (runtime verified: 76/76 tests, 5/5 typechecks, 0 lint warnings; offline decimation/compression & `BLK-001` manual QA noted) |
| HDR V2 — Step 0 (`LEVEL 0`) | PlayCanvas `2.25.0` HDR `CameraFrame` Foundation (`VisualFeatures.ts` with `?on=`, `?on=1,2,3`, `?level=0..10`, `Alt+0..9` live hotkeys, `mulberry32` seeded PRNG, `RG11B10F`/`RGBA16F` single end-of-frame tone mapping across `FoundryCombatScene`, `MultiplayerArenaScene`, and `GarageScene`; `low` preset bypasses offscreen RT) | COMPLETED (verified, pushed `a1bf600`) |
| HDR V2 — Step 1 (`LEVEL 1`) | GPU-Instanced Biome & Industrial Architecture (`InstancedArchitecture.ts` using `MeshInstance#setInstancing` + `BUFFER_STATIC`: 3 depth layers across `foundry_pit`/`neon_district`/`dust_devil`/`frostbite` + `GarageScene` shelving/conduits/purlins/studs, zero collision intrusion, live `Alt+0`/`Alt+1` toggle, pickup dock LED rim flush fix; `MAX_IMPLEMENTED_VISUAL_LEVEL = 1`) | COMPLETED (verified, pushed `5c143eb`) |
| HDR V2 — Step 2 (`LEVEL 2`) | World-Space PBR Breakup, Micro-Normals & Vehicle Weathering (`WorldPbrShaders.ts` per-material PlayCanvas `2.25.0` GLSL chunk injection via `uWorldPbrStrength` zero-hitch uniform: 3-octave world-space noise breakup, drift-lane wear, ground-line splash/drip grime, rust-vs-bare-metal roughness separation, distance-faded sand ripples/snow sparkle/asphalt grit micro-normals, lower-body vehicle grime tracking `uVehicleBaseY`, matte dielectric rubber tires; `MAX_IMPLEMENTED_VISUAL_LEVEL = 2`) | COMPLETED (verified, pushed `e8958d7`) |
| HDR V2 — Step 3 (`LEVEL 3`) | Biome Hero Lighting, Stable Cascaded Shadows & Horizon Fog (`HeroLighting.ts`: low cinematic sun/moon elevation `18°–26°`, minimal flat ambient so PMREM `envAtlas` fills shadows, warm/cool rim split across all 4 arenas + diagonal bay-door raking key in `GarageScene`, horizon-matched `FOG_EXP2`, tighter `cascadeDistribution: 0.72` + PlayCanvas built-in texel snapping; `MAX_IMPLEMENTED_VISUAL_LEVEL = 3`) | COMPLETED (verified, pushed `3e99bd1`) |
| HDR V2 — Step 4 (`LEVEL 4`) | Ground-Truth Ambient Occlusion & Contact Shadows (native PlayCanvas `CameraFrame.ssao` with `SSAOTYPE_LIGHTING` + depth-aware blur, `?debug=ssao` B&W pass, full-res `ultra` / half-res `high` / off `medium`–`low`, feathered contact-shadow quads under all 7 vehicles sized per class footprint + AO contact aprons under 8 supply docks & 8 bunker arms; `MAX_IMPLEMENTED_VISUAL_LEVEL = 4`) | COMPLETED (verified, pushed `71d63cf`) |
| HDR V2 — Step 5 (`LEVEL 5`) | Half-Resolution Planar Wet / Oil / Ice / Showroom Reflections (`PlanarReflection.ts`: mirrored camera `priority = -1` into half-res `RGBA16F`/`RGBA8` RT, isolated `PlanarReflect` layer preventing feedback loops, exact `uReflectionVP` projection, Fresnel grazing ramp, ripple distortion, wet-ground darkening preventing icy glare; biome-tuned across all 4 arenas + sealed-epoxy `GarageScene`, gated to `high`/`ultra`; `MAX_IMPLEMENTED_VISUAL_LEVEL = 5`) | COMPLETED (verified, pushed `60b599f`) |
| HDR V2 — Step 6 (`LEVEL 6`) | HDR Emissive Lights, Pooled Proximity Lights & Selective `BloomEffect` (`CameraFrame.bloom` threshold `1.45`–`1.55`, intensity `0.036`–`0.068`, `?debug=bloom`; HDR emissive boost on headlights/brakes/boost flames + rear exhaust ground light, rockets/bolts/mines/explosions/furnace/Neon windows (~54% dark), Garage LED bars; 12-light `ProximityLightPool` with priority + smooth distance fade; `MAX_IMPLEMENTED_VISUAL_LEVEL = 6`) | COMPLETED (verified, pushed `95fdf83`) |
| HDR V2 — Step 7 (`LEVEL 7`) | Volumetric Fog, Shadow-Clipped Light Shafts & Beam Cones (`VolumetricAtmosphere.ts` + native PlayCanvas `CameraFrame.volumetricFog` wired to directional shadow key light, anisotropy capped `<= 0.62`, half-res `18`/`28` steps on `high`/`ultra`, off on `medium`/`low`, shadow-first ordering fix, twin soft headlight beam cones on all 7 vehicles + 4 central-platform floodlight cones; `MAX_IMPLEMENTED_VISUAL_LEVEL = 7`) | COMPLETED (verified, pushed `061866d`) |
| HDR V2 — Step 8 (`LEVEL 8`) | SSS Warning Banners, Puddle/Ice Caustics, Furnace Heat Shimmer & Combat Fresnel Rim (`SpecialtyShaders.ts`: 6 wind-rippled tattered perimeter banners with backlit sun + furnace SSS glow, dual-layer drifting caustic filament webs inside `neon_district` puddles & `frostbite` black ice in `PlanarReflection.ts`, rising molten furnace heat-shimmer rings in `FoundryPitBuilder.ts`, zero-hitch `emissivePS` Fresnel rim across all 7 vehicles; `MAX_IMPLEMENTED_VISUAL_LEVEL = 8`) | COMPLETED (verified, pushed `1eb1ddf`) |
| HDR V2 — Step 9 (`LEVEL 9`) | GPU-Instanced Biome Weather, Rear Tire Spray & Speed Feel (`BiomeWeather.ts`: single-draw-call `BiomeWeatherVolume` with `SEMANTIC_TEXCOORD1` seed vec4 wrapped seamlessly in a `48×22×48m` camera-centered box — rising embers in `foundry_pit`, velocity-leaning rain in `neon_district`, blowing sand in `dust_devil`, snow in `frostbite`, surge multipliers on `sandstorm_gust`/`cryo_slick`; zero-allocation 36-puff `TireSprayPool` with unlit emissive biome tint + smooth grow/shrink fade-out; `ChaseCamera` high-speed chassis rumble above `65%` top speed; `MAX_IMPLEMENTED_VISUAL_LEVEL = 9`) | COMPLETED (verified, pushed `0532b4f`) |
| HDR V2 — Step 10 (`LEVEL 10`) | Filmic Tone Mapping, Biome Grading & Lens Finish (`ColorGrading.ts`: `TONEMAP_AGX_PUNCHY` default at `LEVEL 10` with `?tonemap=aces2\|agx` A/B override, biome-specific linear HDR `GradingEffect`, display-referred `IronDriftFilmFinishEffect` `CameraFrameEffect` at `COMPOSESLOT_LDR` combining cool-shadow/warm-highlight split-toning + animated midtone film grain, soft `VignetteEffect`, corner-only micro `FringingEffect` on `high`/`ultra`; `destroyHdrCameraFrame` cleanup across all 3 scenes; `MAX_IMPLEMENTED_VISUAL_LEVEL = 10`) | COMPLETED (verified, pushed `74f6b7a`) |
| Live-Feedback Realism Pass | Real-World Sky/Clouds, Sculpted Skylines, Gunfire VFX & Packed Garage (`SkyDome.ts` procedural HDR cumulus/cirrus cloud dome fixing black Frostbite sky & adding Foundry/Desert/Neon clouds; `RealisticSkylines.ts` ridged multifractal alpine mountains + spruces, terraced red-rock mesas + oil derricks/silos, stepped glass skyscrapers + darker wet Neon asphalt, corrugated steel-mill halls + banded smokestacks + cooling towers; `CombatVfxPool.ts` dual-layer stretched tracers, muzzle-flash starbursts + light flash + gunsmoke, rocket exhaust trails, ballistic ricochet sparks; `GarageScene.ts` sunlit bay-door tarmac/mountain vista, tripod LED work lights, chain hoist, pegboard workbench, gas tanks, compressor, alloy wheel rack, lift arms, diagnostic cart, ladder, floor jack, posters; trimmed Foundry active-furnace overdraw & shrunk oversized sparks) | COMPLETED (verified, pushed `28988b2`) |
| Reference UI & Moody Garage Overhaul | Crimson-Pink Motorsport UI System & Dark Foundry Showroom (`styles.css`, `MainMenu.ts`, `index.html`: `#F0185A` crimson-pink + `#22E5FF` cyan + `#FF9D2E` amber + obsidian glass theme across all screens/HUD/touch controls, slanted `IRON DRIFT//` mark, skewed glowing active nav pill, helmet-avatar profile chip with pulsing dot, italic hero stack, 3 skewed iconographic CTA buttons, diagonal light-sweep hovers & smooth skewed panel/card transitions; `GarageScene.ts`, `HeroLighting.ts`, `PlanarReflection.ts`, `ColorGrading.ts`: darker sealed-epoxy floor reflections, transparent painted-on-brick `IRON DRIFT//` sign, diagonal hazard bay-door jambs, dark secondary hangar bay with horizontal LED bars, large framed `FOUNDRY PIT CIRCUIT` & `DYNO TELEMETRY` monitors, warm brick sconces, upper-left mullioned windows, crimson `ID//` banner, leaning alloy wheel, foreground right drum/jerry can/drain grate) | COMPLETED (verified, pushed `95f617e`) |
| Garage Texture Realism & Exact Headlights | Textured Showroom Stage/Props & GLB-Verified Vehicle Spot Headlights (`GarageTextures.ts` + `GarageScene.ts` + `HeroLighting.ts`: radial spun-machined brushed-steel turntable deck fixing `metal_plate_02` double-darken bug, flush amber optical LED halo ring, overhead shadow-casting warm showroom spotlight + workshop light pools, perforated pegboard with 26 tools, glossy 6-drawer red tool chest, kraft cardboard crate with tape/barcode/stencil, ribbed steel oil drums, 10-spoke alloy wheel rims, beveled 2×3 LED work lights, feathered window god-rays, Poly Haven PBR maps inside secondary hangar bay; `VehicleVisual.ts` exact GLB-measured front lens coordinates for all 7 vehicles including Titan `×0.84` scale, xenon lens flares, pinned volumetric cones, real `spot` lights with player headlamp shadows & shadowless opponent road highlights) | COMPLETED (verified, pushed `4939750`) |
| Garage Deep Shadows, Headlight Bounce & Branding Fix | Real Shadows/AO, Textured Lift & Shelves, Sweeping Headlight Wall Glow & Clean `IRON DRIFT` Branding (`GarageScene.ts`, `GarageTextures.ts`, `InstancedArchitecture.ts`, `HeroLighting.ts`: flipped `castShadows = true` on all major workshop props + instanced shelving racks, added radial contact-AO pads beneath 14 prop clusters + wall-to-floor baseboard AO seams, raised brick/corrugated/concrete bumpiness & contrast, darkened rear bay doorway depth, textured weathered yellow steel lift columns (`makeLiftSteelTexture`) & instanced shelf cardboard crates (`makeCardboardBoxTexture`), weathered bay floor tape; `VehicleVisual.ts` boosted real headlamp `spot` lights to `26.0`/`18.0` @ `1024` PCF3 shadows sweeping `83°` so rotating headlights visibly illuminate props/walls and cast back-side shadows, softened cone edges; removed trailing `//` from `IRON DRIFT` sign, banner, topbar wordmark, and crate stencil) | COMPLETED (verified, pushed `9ddd646`) |
| Racing-Red Motorsport UI Redesign (UI-Only) | Full-game UI-only overhaul matching supplied reference (`apps/web/src/styles.css`, `apps/web/src/ui/MainMenu.ts`, `apps/web/index.html` — zero 3D/physics/networking edits): racing-red (`#E6192E`/`#FF243B`) + amber-gold (`#FF9F1C`/`#FFAA1D`) + brushed white-to-silver + deep carbon-obsidian (`#07090D`) + online green (`#2CEB7A`) palette across all menus, secondary panels, in-game HUD, Lobby, Pause, Results Podium, How To Play, and mobile touch controls; slanted `ID` monogram SVG + stacked `IRON`/`DRIFT` wordmark (no trailing `//`), inline SVG icons on all nav tabs, skewed double-framed glowing active tab, top-right triple crimson slashes (`///`), angled bottom-left red navbar bevel line, avatar-left profile dock with caret, two-line gradient hero title, hairline-flanked tagline, skewed amber chassis capsule, 3 double-framed skewed CTA buttons, bottom-right speed stripes, and white-on-red contrast fixes on `.badge.active` / `.lb-tabs button.active` | COMPLETED (verified, pushed `24a677a`) |
| Main Menu Topbar Exclusivity, Single Garage & Unclipped Title | Made `SETTINGS` a first-class mutually exclusive `MainMenu` tab reusing shared `buildSettingsGridHtml`/`bindSettingsGrid` from `SettingsModal.ts` (and always dismissing external `#settings-modal` on any tab switch so only one topbar view is ever visible at a time); raised `#settings-modal` to `z-index: 25` for in-game Pause; removed duplicate `GARAGE` button from top bar (kept hero `GARAGE` CTA & panel); added italic glyph padding to `.hero-word-iron`/`.hero-word-drift` and `.menu-brand-stack` so `background-clip: text` never clips top-right/corner edges | COMPLETED (verified, pushed `4847c91`) |
| Futuristic All-Arena Battle HUD & Noir-Garage Jazz Menu Music | Upgraded in-arena HUD across all 4 biomes (`index.html`, `styles.css`, `main.ts`, `FoundryCombatScene.ts`, `MultiplayerArenaScene.ts`): sculpted `ID` monogram + `IRON DRIFT` + biome-accented arena chip (`data-arena`), unified skewed top-center status dock with live hazard dot & real arena hazard names (`FURNACE SURGE`/`GRID OVERLOAD`/`SANDSTORM VORTEX`/`CRYO WHITEOUT`), slanted quick-switch class pills (`1`/`2`/`3`), inline SVG utility buttons, chamfered carbon tactical feed with live bot/scoreboard mini progress bars & styled `<kbd>` pills, cockpit telemetry pod with glowing weapon/ability chips, status LEDs, metallic italic speed readout + live 12-segment RPM/speed bar, skewed `BOOST`/`HULL` gauges, and `ACTIVE CHASSIS`-style badge; added procedural looping Web Audio noir-garage jazz soundtrack (`MenuMusic.ts`) auto-playing in Main Menu, stopping on entering any arena, resuming on return, with topbar toggle + persisted `menuMusicEnabled` in `Settings` | COMPLETED (verified, pushed `a6a276d`) |
| Original Garage Hard-Rock Menu Soundtrack (Option A) | Replaced procedural jazz loop in `MenuMusic.ts` with 100% original 16-bar 98 BPM A-minor hard-rock / garage-rock riff engine (double-tracked tube-overdriven power chords with 4×12 cabinet EQ, palm-muted chugs vs open ringing chords, driving electric bass, punchy kick/snare/hi-hat/crash drums + bar-16 fill, blues-rock pentatonic lead licks & solo with bends/vibrato/slapback echo, tight garage convolution reverb & master compressor); zero copyrighted audio; labels updated to `ROCK ON` / `MENU ROCK MUSIC` | COMPLETED (109/109 tests, 5/5 typechecks, 0 lint warnings; ready for live listen) |

---

# 4. COMPLETED WORK — PHASE 12 (2026-12-23)

- **12.1 & 12.4 Server Hardening:** Added `apps/server/src/security/httpSecurity.ts` (security headers + per-IP sliding-window HTTP rate limiter) and `apps/server/src/monitoring/metrics.ts` (`GET /api/metrics` with RSS/heap memory, room/player/spectator counts, rolling 30 Hz simulation tick `avgMs`/`p95Ms`/`maxMs`, and rate-limited suspicious event logging). Added production env validation warnings in `apps/server/src/config.ts`, `64kb` JSON limit, and instrumented `ArenaRoom.ts`.
- **12.2 & 12.6 Web & PWA:** Configured Vite `manualChunks` (`playcanvas`, `colyseus`, shrinking app chunk to `188.28 kB` / `53.09 kB` gzip) and upgraded `apps/web/public/sw.js` (`iron-drift-shell-v2`) to serve hashed `/assets/*` Cache-First and shell Network-First while bypassing `/api/*`, `/health`, and `/matchmake`.
- **12.5 Deployment & CI:** Added `Dockerfile.server`, `Dockerfile.web`, `apps/web/nginx.conf`, `docker-compose.prod.yml`, and `.github/workflows/ci.yml`.
- **12.3 Load & Benchmark Tests:** Added `tests/performance/loadAndTick.test.ts` (10,000 fixed-timestep 6-vehicle ticks + 3 concurrent 6-player Colyseus rooms = 18 live clients + security header & `/api/metrics` assertions).
- **12.8 Launch Docs:** Added `docs/DEPLOYMENT.md`, `docs/SECURITY_AUDIT.md`, and `docs/RELEASE_NOTES.md`.

---

# 5. TESTING RECORD

| Test | Status | Result |
|---|---|---|
| Prisma schema validation (`db:validate`) | PASS | Valid |
| Live PostgreSQL migrations & seeds | PASS | 3 migrations applied; `7` vehicles, `31` cosmetics |
| Unit tests (26 suites) | PASS | `103/103` passed (includes `menuMusic.test.ts`, `headlightMounts.test.ts`, `colorGrading.test.ts`, `biomeWeather.test.ts`, `specialtyShaders.test.ts`, `volumetricAtmosphere.test.ts`, `emissiveBloom.test.ts`, `planarReflection.test.ts`, `ambientOcclusion.test.ts`, `heroLighting.test.ts`, `worldPbr.test.ts`, `instancedArchitecture.test.ts`, `visualFeatures.test.ts`, `adaptiveQuality.test.ts`, `assetManifest.test.ts`, `uiSettings.test.ts`, and `foundryArena.test.ts`) |
| Multiplayer integration (`arenaRoom.test.ts`) | PASS | `4/4` passed |
| Performance & Load (`loadAndTick.test.ts`) | PASS | `2/2` passed (18 live clients across 3 rooms + 10,000-tick benchmark) |
| Server build (`tsc -b`) | PASS | 0 errors |
| Web Vite build (chunked + self-hosted fonts) | PASS | `app` `428.69 kB` (`122.00 kB` gzip), `css` `54.91 kB` (`10.86 kB` gzip), `colyseus` `127.86 kB`, `playcanvas` `2,284.93 kB`, Latin `woff2` fonts bundled |
| Workspace typecheck (`-r typecheck`) | PASS | 5/5 projects, 0 errors |
| ESLint (`eslint .`) | PASS | 0 errors, 0 warnings |

---

# 6. KNOWN ISSUES / RESIDUAL NOTES

- **BLK-001:** Automated headless Chrome visual inspection (`DevToolsActivePort` missing) and physical Android/iOS manual QA should be performed on staging prior to public launch. Baseline visual audit was verified against the owner-supplied gameplay recording (`Screen Recording 2026-12-23 201401.mp4`), which also confirmed: (1) `PHANTOM`/`RAPTOR`/`HAVOC`/`WARDEN` fall back to `TITAN` silhouette in `VehicleVisual.ts`, (2) `torus` uniform scaling inflates `lane-ring-outer` and `turntable-ring` tube thickness, (3) steam vents use matte spheres, and (4) `hud-top` wraps to two rows.
- **Integrated Step 2–4B Assets (`61` manifest entries):** 7 distinct vehicle GLBs (`vinish.dev`, **CC BY 4.0**), 6 Poly Haven 1K HDRIs (**CC0 1.0**: `auto_service`, `industrial_sunset_puresky`, `small_hangar_01`, `nowhere_road`, `shanghai_bund`, `snow_field_2_puresky`), 14 Poly Haven 1K PBR texture sets (**CC0 1.0** — 42 maps), and 4 Poly Haven photogrammetry `.gltf` prop models (**CC0 1.0**: `concrete_road_barrier`, `Barrel_01`, `boulder_01`, `flood_lights`).
- **Residual Notes:** Single-LOD (`~108k–134k` tris) vehicle GLBs should be decimated to `LOD1`/`LOD2` during the Step 8 optimization pass.
- Expansion arenas (`neon_district`, `dust_devil`, `frostbite`) share Foundry Pit collision bounds (`FOUNDRY_PIT_LAYOUT`) while now rendering with completely distinct real-world biome PBR textures, HDRI skies, distant skylines, props, and lighting profiles.
- Horizontal multi-node scaling requires moving rate limits, presence, and replay ring buffer to Redis.
