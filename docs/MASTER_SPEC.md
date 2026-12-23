# IRON DRIFT
## MASTER PRODUCT SPECIFICATION

**Project:** IRON DRIFT  
**Tagline:** SURVIVE. DESTROY. DOMINATE.  
**Genre:** 3D Multiplayer Vehicular Arena Brawler  
**Primary Platform:** Web Browser  
**Secondary Platform:** Progressive Web App (PWA)  
**Future Platform:** Android and iOS through Capacitor  
**Art Direction:** Realistic Cinematic Industrial Combat  
**Product Scope:** Full Game Platform  
**Development Strategy:** Phased, incremental and test-driven

---

# 1. PRODUCT VISION

IRON DRIFT is a premium-quality, realistic 3D multiplayer vehicular combat game designed primarily for desktop and mobile web browsers.

Players control powerful combat vehicles inside industrial arenas, competing in fast-paced multiplayer battles involving drifting, boosting, ramming, weapons, environmental hazards and tactical pickups.

The game must combine:

- Responsive arcade vehicle physics.
- Satisfying vehicular combat.
- Real-time multiplayer.
- Competitive game modes.
- Persistent guest player identities.
- Vehicle customization.
- Player progression.
- Social experiences.
- High-quality cinematic presentation.

IRON DRIFT must function as an actual multiplayer game.

It must not be implemented as a static website, visual prototype, fake multiplayer experience or collection of non-functional interface screens.

The ultimate goal is to create a browser-based game that feels like a dedicated commercial gaming product.

## 1.1 Core Design Principles

1. Gameplay quality takes priority over unnecessary features.
2. Driving must feel responsive and satisfying.
3. Combat must provide clear visual and audio feedback.
4. Multiplayer outcomes must be server-authoritative.
5. Mobile devices must be treated as first-class platforms.
6. Visual quality must remain balanced with performance.
7. Player progression must be meaningful.
8. Competitive gameplay must not become pay-to-win.
9. Systems must be modular, maintainable and testable.
10. Existing verified functionality must never be sacrificed for unnecessary refactoring.

---

# 2. PLATFORM REQUIREMENTS

## 2.1 Desktop Web

Support modern desktop browsers.

Controls:
- Keyboard.
- Mouse.
- Optional gamepad support.

Target:
- 60 FPS on capable hardware.
- Support for higher refresh rates.
- Responsive UI.
- Fullscreen gameplay where supported.

## 2.2 Mobile Web

Mobile browsers are a primary target, not an afterthought.

Requirements:
- Landscape gameplay.
- Touch controls.
- Multi-touch support.
- Floating joystick.
- Adaptive HUD.
- Responsive screen layout.
- Device safe-area support.
- Performance quality presets.
- Network recovery.

## 2.3 Progressive Web App

Implement:
- Web app manifest.
- Service worker.
- Installable experience.
- Application icons.
- Static asset caching.
- Offline application shell.
- Network status handling.

Offline caching must never be confused with offline multiplayer support.

## 2.4 Future Capacitor Packaging

Prepare the application for future Capacitor packaging.

Keep native-dependent capabilities behind platform adapters.

Do not make Capacitor a dependency of the initial web release.

---

# 3. TECHNOLOGY STACK

## Client

- PlayCanvas Engine.
- TypeScript.
- ES Modules.
- Vite.
- WebGL 2 compatibility baseline.
- Optional WebGPU rendering.
- Web Audio API.
- PlayCanvas Screen and Element components.
- HTML/CSS for appropriate application interfaces.

## Multiplayer Backend

- Node.js.
- TypeScript.
- Colyseus 0.16.
- colyseus.js 0.16.
- @colyseus/core.
- @colyseus/schema.
- WebSocket transport.

## Database

- PostgreSQL.
- Prisma ORM.
- Prisma migrations.

## Development Infrastructure

- pnpm workspace monorepo.
- TypeScript strict mode.
- ESLint.
- Automated testing.
- Environment-based configuration.
- Git version control.

Pin compatible package versions and commit the lockfile.

Do not silently upgrade dependencies or introduce incompatible APIs.

---

# 4. GAME MODES

## 4.1 Free For All

- Six individual players.
- 180-second match.
- Every player competes independently.
- Elimination and combat scoring.
- Respawning during normal match.
- Highest score wins.

## 4.2 Team Deathmatch

- Two teams.
- Three players per team.
- Shared team score.
- Individual player statistics.
- Team-based competition.
- Server-authoritative scoring.

## 4.3 Overtime

- Maximum 30 seconds.
- No respawns.
- Existing health is preserved.
- Match-specific tie-breaking rules.
- Server-controlled transition.

## 4.4 Future Game Modes

Prepare extensible architecture for:

- Core Control.
- Last Car Standing.
- Chaos Rush.
- Limited-life survival.
- Objective-based combat.

These must not compromise the launch modes.

---

# 5. VEHICLE SYSTEM

Three selectable launch vehicles.

## 5.1 VIPER — Light Interceptor

- Maximum HP: 100.
- Top speed: 34 m/s.
- Boost speed: 48 m/s.
- Turn rate: 2.8 rad/s.
- Ram multiplier: 0.8x.

Signature ability: Phase Dash.

Identity:
- High mobility.
- Fast directional changes.
- Drift-oriented gameplay.
- Lower durability.

## 5.2 BRUISER — Balanced Muscle

- Maximum HP: 140.
- Top speed: 29 m/s.
- Boost speed: 42 m/s.
- Turn rate: 2.3 rad/s.
- Ram multiplier: 1.1x.

Signature ability: Shock Ram.

Identity:
- Balanced performance.
- Versatile combat.
- Strong offensive potential.

## 5.3 TITAN — Heavy Juggernaut

- Maximum HP: 200.
- Top speed: 24 m/s.
- Boost speed: 36 m/s.
- Turn rate: 1.8 rad/s.
- Ram multiplier: 1.5x.

Signature ability: Fortress Mode.

Identity:
- High durability.
- Heavy impact.
- Reduced mobility.

Signature abilities must have server-controlled activation, cooldowns and counterplay.

Vehicle cosmetics must not modify competitive vehicle statistics.

---

# 6. VEHICLE PHYSICS

## Arcade Grip

Normal lateral friction: 6.0.

Drift lateral friction: 1.4.

Drift yaw multiplier: 1.35x.

Visual rear yaw: 20 degrees.

## Drift

- Boost generation: 25 units/second.
- Only while drifting above 15 m/s.
- Drift visual effects.
- Tire screech audio.
- Skid marks.
- Vehicle body tilt.

## Boost

- Maximum gauge: 100.
- Consumption: 35 units/second.
- Acceleration multiplier: 1.8x.
- Exhaust flame effects.
- Camera FOV increase from 60 to 72 degrees.

## Ramming

Relative closing speed determines impact severity.

Damage formula:

damage = (relativeSpeed - 10) * 1.8 * attackerRamMultiplier

Initial activation threshold: relative speed above 12 m/s.

Implement collision cooldowns and repeated-contact protection.

Server-authoritative damage is mandatory.

---

# 7. COMBAT SYSTEM

## Primary Autocannon

- Infinite ammunition.
- Five rounds per second.
- Six damage per hit.
- Heat-based firing cooldown.
- Server-authoritative validation.

## Special Weapons

### Homing Rocket
- Forward firing.
- 35-degree acquisition cone.
- 1.5 rad/s steering.
- 45 splash damage.
- 5m splash radius.

### Proximity Mine
- Dropped behind vehicle.
- One-second arming period.
- 4.5m trigger radius.
- 55 damage.
- Knock-up impulse.

### EMP Shockwave
- 10m radius.
- 20 damage.
- Full enemy boost drain.
- 40% movement slow.
- 2.5-second duration.

### Nano-Repair
- Restores 50 HP.
- Removes eligible debuffs.

## Expansion Weapons

- Tesla Arc.
- Aegis Shield.
- Orbital Strike.
- Gravity Pulse.

Launch weapons must be thoroughly balanced before introducing the expansion weapons.

---

# 8. PICKUP SYSTEM

- Arena-based pickup pads.
- Server-authoritative collection.
- 12-second respawn interval.
- Pickup ownership validation.
- Visual availability state.
- Collection effects.
- Clear pickup indicators.

A player may carry one special weapon at a time.

Define replacement behavior consistently.

---

# 9. ELIMINATION AND RESPAWN

At zero HP:

- Vehicle destruction.
- Explosion.
- Wreckage visual effect.
- Last-damager attribution.
- Kill score.
- Assist score.
- Death statistics.

Scoring:
- Kill: +100.
- Assist: +50.

Attribution window: six seconds.

Respawn:
- Three-second death spectator period.
- Farthest safe spawn from active enemies.
- 2.5-second spawn invulnerability.

Overtime:
- No respawning.

---

# 10. ARENA DESIGN

Launch arena: THE FOUNDRY PIT.

Dimensions: 140m x 140m.

Shape: Octagonal.

Perimeter walls:
- 8m angled steel walls.

Central platform:
- 30m diameter.
- 2.5m height.
- Four access ramps.

Other structures:
- Four L-shaped pillar bunkers.
- Two boost pads.
- Central furnace hazard.
- Six spawn positions.
- Pickup positions.

## Furnace Hazard

- 45-second cycle.
- 10-second active period.
- Four-second warning.
- 30 DPS.

The arena must feature realistic industrial visual design.

Use modular geometry, instancing, baked lighting and simplified collision meshes.

---

# 11. VISUAL IDENTITY

Art direction: REALISTIC CINEMATIC INDUSTRIAL COMBAT.

The game should use convincing automotive materials, realistic lighting and industrial environments.

## Color palette

Background: #101214.

Surface: #1B2024.

Primary accent: #E87532.

Secondary accent: #39B9D8.

Danger: #E44949.

Success: #53B77B.

Primary text: #F2F2EF.

Secondary text: #969DA3.

## Typography

- Condensed display headings.
- Highly readable body typography.
- Tabular numerals for competitive information.

## Visual priorities

1. High-quality vehicle models.
2. Convincing materials.
3. Industrial environments.
4. Realistic lighting.
5. Shadows and reflections.
6. Vehicle damage feedback.
7. Particle effects.
8. Exhaust and smoke.
9. Camera movement.
10. Audio-visual synchronization.

Avoid unnecessary effects that significantly reduce mobile performance.

---

# 12. CAMERA SYSTEM

Implement a third-person chase camera.

Requirements:
- Spring-arm smoothing.
- Collision avoidance.
- Dynamic FOV.
- Speed-based FOV effects.
- Camera shake.
- Impact feedback.
- Drift camera effects.
- Respawn spectator camera.
- Optional camera sensitivity settings.

Camera movement must remain smooth and should not interfere with player control.

---

# 13. USER INTERFACE

## Main Navigation

- Home.
- Play.
- Garage.
- Loadout.
- Career.
- Leaderboard.
- Social.
- Settings.

## Garage

- 3D vehicle preview.
- Vehicle rotation.
- Zoom.
- Vehicle selection.
- Paint.
- Wheels.
- Decals.
- Lighting.
- Underglow.
- Exhaust.
- Body customization.

## Matchmaking

- Public queue.
- Private room creation.
- Room code.
- Joining state.
- Ready state.
- Match countdown.
- Connection status.

## In-Game HUD

- Match timer.
- Scoreboard.
- Health.
- Boost.
- Weapon.
- Kill feed.
- Ping.
- FPS.
- Damage indicators.
- Combat notifications.

## Results

- Final ranking.
- Winner.
- Kills.
- Deaths.
- Assists.
- Damage dealt.
- XP earned.
- Rewards.
- Rematch option.

---

# 14. DESKTOP CONTROLS

- W: Accelerate.
- S: Reverse/brake.
- A/D: Steering.
- Space: Drift.
- Shift: Boost.
- Left mouse: Primary weapon.
- Right mouse/E: Special weapon.
- Esc: Pause.

Allow remappable controls.

Support optional gamepads through a dedicated input abstraction.

---

# 15. MOBILE CONTROLS

- Floating joystick.
- Fire button.
- Special weapon button.
- Boost button.
- Drift button.
- Auto-accelerate.
- Adjustable sensitivity.
- Adjustable button size.
- Adjustable opacity.
- Left-handed layout.

Use touch identifiers for strict multi-touch handling.

Prevent touch controls from interfering with normal browser navigation.

Provide a rotate-device overlay when landscape orientation is required but unavailable.

---

# 16. MULTIPLAYER ARCHITECTURE

The server is authoritative.

Server responsibilities:

- Vehicle simulation.
- Health.
- Damage.
- Collisions.
- Weapons.
- Pickups.
- Score.
- Match lifecycle.
- Respawns.
- Match outcomes.

Initial targets:

- Server simulation: 30 Hz.
- State broadcasting: 20 Hz.
- Client rendering: 60 FPS target.
- Interpolation buffer: 100ms initial.

Implement:

- Input sequencing.
- Server acknowledgements.
- Prediction.
- Reconciliation.
- Snapshot interpolation.
- Bounded extrapolation.
- Network jitter measurement.
- Reconnection.
- Rate limiting.

Use shared TypeScript simulation logic for client prediction and server simulation.

Do not assume identical floating-point behavior across platforms.

---

# 17. PLAYER ACCOUNTS

Support guest-first access.

A player should be able to enter the game without mandatory registration.

Implement:
- Persistent guest identity.
- Secure session.
- Profile.
- Display name.
- Career statistics.
- Match history.
- XP.
- Inventory.
- Vehicle ownership.

Prepare optional account linking.

Web session credentials must be protected using appropriate secure cookie practices.

Future native applications should use secure platform storage.

---

# 18. PROGRESSION

Implement:

- Player levels.
- XP.
- Vehicle mastery.
- Achievements.
- Career statistics.
- Unlockable cosmetics.
- Seasonal progression.
- Player titles.

All progression rewards must be validated and awarded by the backend.

Do not create pay-to-win mechanics.

---

# 19. DATABASE

Use PostgreSQL and Prisma.

Core models:

- Player.
- PlayerSession.
- Vehicle.
- PlayerVehicle.
- Cosmetic.
- PlayerInventory.
- Match.
- MatchParticipant.
- PlayerStats.
- Achievement.
- PlayerAchievement.
- Season.
- LeaderboardEntry.

Persist meaningful events rather than every simulation tick.

Use transactional match-result persistence.

---

# 20. SECURITY

Implement server-side validation.

Protect against:
- Invalid movement.
- Impossible acceleration.
- Invalid cooldowns.
- Duplicate attacks.
- Invalid projectile ownership.
- Pickup distance manipulation.
- Unauthorized room access.
- Forged scores.
- Forged match results.
- Session abuse.

All competitive outcomes must originate from trusted server logic.

---

# 21. PERFORMANCE

Implement:

- Object pooling.
- Preallocated math objects.
- Instancing.
- LODs.
- Efficient asset loading.
- Texture compression.
- Draw-call optimization.
- Adaptive resolution.
- Scalable shadows.
- Scalable particles.
- Frame-time monitoring.

Target 60 FPS on capable hardware and provide adaptive fallbacks for weaker devices.

Never compromise the authoritative simulation to improve client-side visual performance.

---

# 22. SOUND DESIGN

Implement:
- Engine idle.
- Acceleration.
- Engine pitch changes.
- Braking.
- Tire screech.
- Drift.
- Boost.
- Autocannon.
- Rockets.
- Explosions.
- Collision.
- Pickup collection.
- Elimination.
- UI interactions.
- Match countdown.
- Victory and defeat.

Use audio pooling and sensible concurrency limits.

Respect mobile browser audio activation restrictions.

Provide volume controls.

---

# 23. SOCIAL AND COMPETITIVE SYSTEMS

Public matchmaking.

Private rooms.

Room codes.

Future parties.

Friends.

Ranked matchmaking.

Competitive divisions.

Leaderboards.

Match history.

Spectator mode.

Seasonal competitions.

All competitive ranking updates must be server-authoritative.

---

# 24. FUTURE CONTENT

Additional vehicles:

- Raptor.
- Phantom.
- Havoc.
- Warden.

Additional arenas:

- Neon District.
- Dust Devil.
- Frostbite.

Additional modes:

- Core Control.
- Last Car Standing.
- Chaos Rush.

Additional weapons and environmental events.

All future content must use extensible existing systems.

---

# 25. NON-NEGOTIABLE ENGINEERING RULES

1. No fake multiplayer.
2. No fake matchmaking.
3. No hardcoded fake player statistics presented as real.
4. No client-authoritative combat.
5. No non-functional buttons.
6. No silent replacement of working functionality.
7. No unnecessary architectural rewrites.
8. No unverified completion claims.
9. No uncontrolled dependency upgrades.
10. No skipped acceptance tests.
11. No premature progression implementation that compromises core gameplay.
12. No uncontrolled generation of the complete project in a single operation.

Maintain a clean, modular, strongly typed codebase.

Every major feature must have appropriate tests.

The full implementation sequence is defined in DEVELOPMENT_ROADMAP.md.

Current progress is tracked in PROJECT_STATUS.md.

Both files are mandatory references.

---

# 26. FINAL PRODUCT ACCEPTANCE

IRON DRIFT is not complete until:

- Real six-player matches work.
- Both launch modes work.
- Driving and combat work.
- Vehicle physics are stable.
- Server authority is maintained.
- Mobile controls work.
- Guest identities persist.
- Player progression works.
- Main menu and garage work.
- Matchmaking works.
- Private rooms work.
- Database persistence works.
- Security testing is completed.
- Performance has been measured.
- PWA installation works.
- Production deployment is verified.

The product must be complete, playable, stable, maintainable and visually polished.

The DEVELOPMENT_ROADMAP.md defines how to achieve this.

The PROJECT_STATUS.md defines what has actually been achieved.