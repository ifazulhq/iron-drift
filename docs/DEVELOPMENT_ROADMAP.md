# IRON DRIFT
## COMPLETE DEVELOPMENT ROADMAP

**Total Phases:** 13  
**Phase Range:** Phase 0 – Phase 12  
**Execution:** Sequential and milestone-based  
**Approval:** User approval required between major phases

---

# DEVELOPMENT GOVERNANCE

This roadmap is the authoritative implementation sequence for IRON DRIFT.

MASTER_SPEC.md defines the complete product.

DEVELOPMENT_ROADMAP.md defines the implementation sequence.

PROJECT_STATUS.md records actual development progress.

Antigravity must read the relevant phase before implementing it.

A phase is not complete merely because its files exist.

It is complete only after its acceptance criteria have been satisfied and verification results have been recorded.

Do not skip phases.

Do not begin a subsequent major phase without explicit user approval.

---

# PHASE 0 — FOUNDATION AND ARCHITECTURE

## Objective

Establish a stable, maintainable development foundation.

## Tasks

### 0.1 — Workspace Inspection
- Inspect the current workspace.
- Confirm available tools.
- Identify existing files.
- Avoid overwriting existing work.

### 0.2 — Monorepo Initialization
- Initialize pnpm workspace.
- Create apps/web.
- Create apps/server.
- Create packages/shared.
- Create packages/ui.
- Create packages/assets.

### 0.3 — TypeScript Configuration
- Configure root TypeScript.
- Configure client TypeScript.
- Configure server TypeScript.
- Configure shared package compilation.
- Enable strict type checking.

### 0.4 — Client Initialization
- Install compatible PlayCanvas version.
- Configure Vite.
- Create HTML entry.
- Initialize PlayCanvas Application.
- Configure basic renderer.
- Verify canvas rendering.

### 0.5 — Server Initialization
- Install Node.js and Colyseus dependencies.
- Initialize TypeScript server.
- Configure server bootstrap.
- Create health endpoint.
- Verify server startup.

### 0.6 — Shared Package
- Create common types.
- Create vehicle configuration definitions.
- Create shared constants.
- Configure client and server imports.

### 0.7 — Database Foundation
- Configure PostgreSQL connection.
- Initialize Prisma.
- Create initial schema structure.
- Create migration workflow.
- Do not implement all progression models yet.

### 0.8 — Environment Configuration
- Create .env.example.
- Separate client-safe and server-only variables.
- Never expose database credentials to the client.

### 0.9 — Development Scripts
Provide commands for:
- Client development.
- Server development.
- Type checking.
- Linting.
- Testing.
- Production builds.

### 0.10 — Documentation
Create:
- README.md.
- ARCHITECTURE.md.
- PROJECT_STATUS.md.

## Deliverables

- Working monorepo.
- PlayCanvas application startup.
- Colyseus server startup.
- Shared package imports.
- Prisma foundation.
- Development scripts.

## Acceptance Criteria

- Client starts without errors.
- Server starts without errors.
- Health endpoint responds.
- Shared package imports successfully.
- TypeScript checks pass.
- Lint passes.
- Environment configuration is documented.
- No secrets are committed.

---

# PHASE 1 — VEHICLE PHYSICS AND DRIVING

## Objective

Build a complete, playable vehicle movement prototype.

The vehicles must feel responsive and satisfying before multiplayer is introduced.

## Tasks

### 1.1 — Vehicle Entity Foundation
- Create vehicle entity architecture.
- Create vehicle configuration definitions.
- Separate simulation from rendering.
- Create visual vehicle hierarchy.
- Prepare component attachment points.

### 1.2 — Vehicle Classes
Implement:
- Viper.
- Bruiser.
- Titan.

Use exact base configuration values from MASTER_SPEC.md.

### 1.3 — Input System
Implement:
- Accelerate.
- Brake.
- Reverse.
- Steering.
- Drift.
- Boost.

Create an input abstraction independent of keyboard or touch.

### 1.4 — Acceleration and Braking
Implement:
- Forward acceleration.
- Reverse acceleration.
- Braking.
- Speed limits.
- Acceleration curves.
- Velocity handling.

### 1.5 — Steering
Implement:
- Heading.
- Yaw.
- Turning.
- Speed-sensitive steering.
- Vehicle rotation smoothing.

### 1.6 — Arcade Grip
Implement:
- Forward velocity.
- Lateral velocity.
- Lateral friction.
- Grip behavior.
- Velocity alignment.

### 1.7 — Drift
Implement:
- Drift activation.
- Reduced lateral friction.
- Increased yaw.
- Rear visual yaw.
- Drift boost generation.
- Skid marks.
- Tire screech.

### 1.8 — Boost
Implement:
- Boost gauge.
- Boost consumption.
- Acceleration multiplier.
- Exhaust flames.
- Camera FOV effect.
- Boost regeneration through drifting.

### 1.9 — Collision Foundation
Implement:
- Vehicle bounds.
- Static obstacle collision.
- Vehicle collision detection.
- Collision response.
- Knockback.

Damage attribution and full combat are handled in Phase 3.

### 1.10 — Chase Camera
Implement:
- Third-person following.
- Spring smoothing.
- Collision avoidance.
- Dynamic FOV.
- Speed feedback.
- Impact shake.

### 1.11 — Vehicle Visual Feedback
Implement:
- Wheel rotation.
- Suspension visuals.
- Vehicle lean.
- Drift animation.
- Boost effects.

### 1.12 — Physics Testing
Test all three classes.

Verify:
- Maximum speed.
- Acceleration.
- Braking.
- Steering.
- Drift friction.
- Boost consumption.
- Collision stability.

## Deliverables

A locally playable driving prototype.

## Acceptance Criteria

- All three vehicles are selectable in a development test scene.
- Vehicle classes have distinct handling.
- Drift works.
- Boost works.
- Collision response works.
- Camera follows correctly.
- No major physics instability.
- Physics unit tests pass.

---

# PHASE 2 — THE FOUNDRY PIT ARENA

## Objective

Build the complete launch arena.

## Tasks

### 2.1 — Arena Foundation
- Create octagonal layout.
- Establish 140m x 140m dimensions.
- Configure coordinate system.
- Create ground plane.

### 2.2 — Perimeter Walls
- Build angled steel walls.
- Configure wall height and collision.
- Add industrial material treatment.

### 2.3 — Central Platform
- Build 30m central platform.
- Set 2.5m elevation.
- Add four access ramps.
- Configure collision.

### 2.4 — Pillar Bunkers
- Create four L-shaped bunkers.
- Position symmetrically.
- Configure cover and collision.

### 2.5 — Boost Pads
- Place east and west boost strips.
- Create activation detection.
- Add visual indicators.
- Configure boost rewards.

### 2.6 — Furnace Hazard
- Build central furnace pit.
- Create warning state.
- Create active state.
- Implement 45-second cycle.
- Implement 10-second active duration.
- Implement four-second warning.
- Implement 30 DPS damage.

### 2.7 — Spawn System
- Create six spawn locations.
- Define vehicle orientation.
- Configure spawn safety.
- Prepare enemy-distance evaluation.

### 2.8 — Pickup Locations
- Create pickup coordinates.
- Create pickup pad visuals.
- Configure spawn positions.

### 2.9 — Arena Environment
Add:
- Industrial machinery.
- Ventilation.
- Overhead cranes.
- Warning lights.
- Steam vents.
- Furnace lighting.
- Environmental props.

### 2.10 — Arena Optimization
- Instance repeated objects.
- Reduce draw calls.
- Use optimized collision geometry.
- Add LODs.
- Optimize lighting.

## Deliverables

Fully playable Foundry Pit environment.

## Acceptance Criteria

- Arena dimensions are correct.
- All ramps are accessible.
- Vehicles cannot escape arena bounds.
- Bunkers have working collisions.
- Boost pads activate correctly.
- Furnace timing works.
- Hazard damage works.
- Spawn locations are valid.
- Performance is acceptable.

---

# PHASE 3 — COMBAT AND WEAPON SYSTEMS

## Objective

Implement the complete combat experience.

## Tasks

### 3.1 — Health System
- Vehicle HP.
- Maximum HP.
- Damage.
- Healing.
- Death state.

### 3.2 — Damage System
- Damage sources.
- Damage attribution.
- Last-damager tracking.
- Assist tracking.
- Damage validation.

### 3.3 — Autocannon
- Projectile creation.
- Fire rate.
- Cooldown.
- Hit detection.
- Six damage.
- Muzzle flash.
- Impact feedback.

### 3.4 — Homing Rocket
- Forward launch.
- Target selection.
- 35-degree cone.
- Homing movement.
- Splash damage.
- Five-metre radius.
- Explosion effect.

### 3.5 — Proximity Mine
- Rear deployment.
- Arming timer.
- Proximity detection.
- Detonation.
- Knock-up effect.

### 3.6 — EMP
- Radial range.
- Damage.
- Boost drain.
- Movement slow.
- Duration management.

### 3.7 — Nano-Repair
- HP restoration.
- Debuff removal.
- Eligibility validation.

### 3.8 — Signature Abilities
Implement:
- Viper Phase Dash.
- Bruiser Shock Ram.
- Titan Fortress Mode.

### 3.9 — Pickup System
- Spawn.
- Collection.
- Replacement.
- Cooldown.
- Respawn.
- Visual states.

### 3.10 — Destruction
- Zero HP.
- Vehicle explosion.
- Wreckage.
- Death notification.
- Elimination attribution.

### 3.11 — Combat Feedback
- Hit markers.
- Damage indicators.
- Impact effects.
- Camera shake.
- Hit-stop.
- Explosion audio.

### 3.12 — Combat Tests
Test all weapons, damage and cooldown behavior.

## Deliverables

A complete local combat prototype.

## Acceptance Criteria

- All launch weapons work.
- Weapon cooldowns are correct.
- Damage is applied correctly.
- Healing works.
- Elimination works.
- Assists are tracked.
- No duplicate damage events.
- Combat tests pass.

---

# PHASE 4 — AUTHORITATIVE MULTIPLAYER

## Objective

Turn the local game into a real six-player multiplayer experience.

## Tasks

### 4.1 — Colyseus Room
- Create ArenaRoom.
- Configure maximum six players.
- Define room lifecycle.
- Configure room disposal.

### 4.2 — Network Schemas
Create:
- ArenaState.
- PlayerSchema.
- ProjectileSchema.
- PickupSchema.

Include all required authoritative fields.

### 4.3 — Player Joining
- Handle room joining.
- Create player entity.
- Assign unique player identity.
- Initialize vehicle.
- Broadcast player state.

### 4.4 — Input Protocol
- Create input messages.
- Add sequence numbers.
- Validate input.
- Track acknowledged inputs.

### 4.5 — Server Simulation
- 30 Hz simulation.
- Fixed timestep.
- Shared physics package.
- Server-owned vehicle states.

### 4.6 — State Synchronization
- 20 Hz patches.
- State listeners.
- Entity spawning.
- Entity removal.
- Snapshot timestamps.

### 4.7 — Client Prediction
- Local input prediction.
- Predicted movement.
- Acknowledgement processing.
- Reconciliation.

### 4.8 — Remote Interpolation
- Snapshot buffering.
- Linear interpolation.
- Hermite interpolation where appropriate.
- Quaternion slerp.
- Bounded extrapolation.

### 4.9 — Combat Networking
Synchronize:
- Weapons.
- Projectiles.
- Damage.
- Pickups.
- Health.
- Eliminations.

### 4.10 — Disconnect Handling
- Connection loss.
- Timeout.
- Reconnection.
- Player removal.
- Room cleanup.

### 4.11 — Multiplayer Validation
Test:
- Two clients.
- Three clients.
- Six concurrent clients.
- Movement.
- Combat.
- Collisions.
- Reconnection.
- Delayed packets.

## Deliverables

Real six-player multiplayer arena prototype.

## Acceptance Criteria

- Six real clients can join.
- Movement synchronizes.
- Combat synchronizes.
- Server controls health and score.
- Client prediction works.
- Remote interpolation works.
- Invalid input is rejected.
- Reconnection is functional.
- No fake player simulation.

---

# PHASE 5 — MATCH LIFECYCLE AND GAME MODES

## Objective

Implement complete playable matches.

## Tasks

### 5.1 — Match State Machine
Implement:
- WAITING.
- COUNTDOWN.
- ACTIVE.
- OVERTIME.
- RESULTS.
- DISPOSED.

### 5.2 — Countdown
- Five-second countdown.
- Ready checks.
- Match start.
- Spawn activation.

### 5.3 — Match Timer
- 180-second duration.
- Server-controlled timer.
- Client timer presentation.

### 5.4 — Free For All
- Individual scoring.
- Elimination tracking.
- Leaderboard.
- Winner selection.

### 5.5 — Team Deathmatch
- Team assignment.
- Three-player teams.
- Team scoring.
- Individual statistics.

### 5.6 — Respawn
- Three-second spectator period.
- Safe spawn selection.
- Invulnerability.
- Overtime restrictions.

### 5.7 — Overtime
- 30-second limit.
- No respawns.
- Defined tie-breaking conditions.

### 5.8 — Kill Feed
- Elimination messages.
- Assist information.
- Maximum three visible entries.
- Four-second fade.

### 5.9 — Match Results
- Final score.
- Kills.
- Deaths.
- Assists.
- Damage.
- Winner.
- Team results.

### 5.10 — Match Lifecycle Tests
Test all transitions and invalid state changes.

## Deliverables

Complete FFA and TDM matches.

## Acceptance Criteria

- Matches start correctly.
- Match timer works.
- Both modes work.
- Overtime works.
- Respawns work.
- Results are accurate.
- Match cleanup works.

---

# PHASE 6 — DESKTOP AND MOBILE INTERFACE

## Objective

Create a complete responsive gameplay interface.

## Tasks

### 6.1 — UI Foundation
- Establish UI architecture.
- Define typography.
- Define colors.
- Define spacing.
- Create reusable UI components.

### 6.2 — Desktop Controls
- Keyboard movement.
- Mouse firing.
- Special weapon.
- Drift.
- Boost.
- Pause.
- Optional gamepad abstraction.

### 6.3 — Floating Joystick
- Touch start.
- Touch move.
- Touch end.
- Touch identifier tracking.
- Steering.
- Acceleration.
- Reverse.

### 6.4 — Combat Buttons
- Fire.
- Special.
- Boost.
- Drift.

### 6.5 — Multi-Touch
- Independent finger tracking.
- Simultaneous controls.
- No accidental control cancellation.

### 6.6 — HUD
- Health.
- Boost.
- Weapon.
- Timer.
- Scoreboard.
- Kill feed.
- Ping.
- FPS.

### 6.7 — Responsive Layout
- Desktop.
- Tablet.
- Mobile landscape.
- Different aspect ratios.
- Safe-area handling.

### 6.8 — Settings
- Control sensitivity.
- Button sizing.
- Opacity.
- Left-handed mode.
- Auto-accelerate.
- Graphics presets.
- Audio settings.

### 6.9 — Orientation
- Landscape detection.
- Rotate-device overlay.
- Fullscreen support where available.

### 6.10 — UI Testing
Test on desktop and actual mobile browsers.

## Deliverables

Fully functional desktop and mobile gameplay interface.

## Acceptance Criteria

- All controls work.
- Simultaneous touch input works.
- HUD reflects authoritative state.
- UI does not obstruct essential gameplay.
- Mobile screen layouts are correct.
- Desktop controls work.

---

# PHASE 7 — GUEST ACCOUNTS AND PERSISTENCE

## Objective

Introduce persistent player identities and backend data.

## Tasks

### 7.1 — Guest Identity
- Anonymous player creation.
- Unique player identifier.
- Secure identity issuance.

### 7.2 — Session Management
- Secure session.
- Cookie handling.
- Expiration.
- Recovery.
- Revocation.

### 7.3 — Database Models
Implement Prisma models for:
- Player.
- PlayerSession.
- Match.
- MatchParticipant.
- PlayerStats.

### 7.4 — Profile System
- Display name.
- Profile information.
- Player statistics.

### 7.5 — Match Persistence
- Match completion.
- Participant results.
- Scores.
- Kills.
- Deaths.
- Assists.

### 7.6 — Statistics
- Total matches.
- Wins.
- Losses.
- Kills.
- Deaths.
- Win rate.

### 7.7 — Recovery
- Reopen browser.
- Restore guest identity.
- Recover profile.
- Handle expired sessions.

### 7.8 — Persistence Testing
- Duplicate result protection.
- Transaction integrity.
- Session recovery.
- Database failure handling.

## Deliverables

Persistent guest-first player system.

## Acceptance Criteria

- Guest identity is stable.
- Player profile persists.
- Match history persists.
- Results cannot be duplicated.
- Secure sessions work.

---

# PHASE 8 — MAIN MENU AND GARAGE

## Objective

Build the complete premium application interface.

## Tasks

### 8.1 — Main Menu
- Home.
- Play.
- Garage.
- Loadout.
- Career.
- Leaderboard.
- Social.
- Settings.

### 8.2 — Cinematic Garage
- Industrial environment.
- 3D vehicle showcase.
- Vehicle rotation.
- Camera controls.
- Vehicle lighting.

### 8.3 — Vehicle Selection
- Viper.
- Bruiser.
- Titan.
- Vehicle statistics.
- Selection persistence.

### 8.4 — Cosmetic System
- Paint.
- Wheels.
- Decals.
- Body kits.
- Lighting.
- Underglow.
- Exhaust.

### 8.5 — Loadout
- Special weapon selection where permitted.
- Cosmetic selection.
- Vehicle ability display.

### 8.6 — Matchmaking Interface
- Public queue.
- Private room.
- Join code.
- Queue status.

### 8.7 — Match Results Presentation
- Results screen.
- Podium.
- Player statistics.
- XP preview.

## Deliverables

Complete main menu and garage.

## Acceptance Criteria

- All menu actions work.
- Vehicle selection persists.
- Garage displays real 3D vehicles.
- Cosmetics work.
- Navigation works.
- Mobile menus are responsive.

---

# PHASE 9 — PROGRESSION AND ACHIEVEMENTS

## Objective

Create a meaningful persistent progression ecosystem.

## Tasks

### 9.1 — XP System
- Match XP.
- Performance rewards.
- Victory rewards.
- Server-side validation.

### 9.2 — Account Levels
- Level thresholds.
- Level-up feedback.
- Rewards.

### 9.3 — Vehicle Mastery
- Individual vehicle XP.
- Mastery levels.
- Milestone rewards.

### 9.4 — Achievements
- Achievement definitions.
- Unlock conditions.
- Progress tracking.
- Reward presentation.

### 9.5 — Cosmetic Inventory
- Owned cosmetics.
- Equipped cosmetics.
- Unlock history.

### 9.6 — Career Statistics
- Match history.
- Lifetime statistics.
- Performance summaries.

### 9.7 — Seasonal Foundation
- Season structure.
- Seasonal progression.
- Seasonal challenges.

## Deliverables

Complete persistent progression system.

## Acceptance Criteria

- XP is accurate.
- Progress survives reload.
- Achievements unlock correctly.
- Rewards cannot be duplicated.
- Cosmetic inventory is consistent.

---

# PHASE 10 — SOCIAL AND COMPETITIVE MULTIPLAYER

## Objective

Expand multiplayer into a complete competitive ecosystem.

## Tasks

### 10.1 — Public Matchmaking
- FFA queue.
- TDM queue.
- Player readiness.
- Queue management.
- Match assignment.

### 10.2 — Private Rooms
- Create room.
- Generate code.
- Join code.
- Room capacity.
- Ready state.
- Start match.

### 10.3 — Party System
- Party creation.
- Invites.
- Membership.
- Match queue integration.

### 10.4 — Friends
- Friend requests.
- Friend list.
- Online status.
- Invitations.

### 10.5 — Ranked Mode
- Competitive rating.
- Rank calculation.
- Rank progression.
- Match eligibility.

### 10.6 — Leaderboards
- Global leaderboard.
- Seasonal leaderboard.
- Rank ordering.
- Pagination.

### 10.7 — Spectator System
- Watch available matches.
- Follow players.
- Spectator camera.
- Restricted authoritative access.

### 10.8 — Competitive Validation
- Rating integrity.
- Match result validation.
- Duplicate result protection.
- Party restrictions.

## Deliverables

Complete social and competitive systems.

## Acceptance Criteria

- Public matchmaking works.
- Private rooms work.
- Room codes work.
- Parties work.
- Ranked updates are server-authoritative.
- Leaderboards reflect persisted results.

---

# PHASE 11 — CONTENT EXPANSION

## Objective

Expand the game using established modular systems.

## Tasks

### 11.1 — New Vehicles
- Raptor.
- Phantom.
- Havoc.
- Warden.

### 11.2 — New Arenas
- Neon District.
- Dust Devil.
- Frostbite.

### 11.3 — Additional Weapons
- Tesla Arc.
- Aegis Shield.
- Orbital Strike.
- Gravity Pulse.

### 11.4 — New Modes
- Core Control.
- Last Car Standing.
- Chaos Rush.

### 11.5 — Dynamic Arena Events
- Moving obstacles.
- Hazard zones.
- Industrial events.
- Temporary environmental modifiers.

### 11.6 — Replay System
- Match event recording.
- Event reconstruction.
- Replay camera.
- Highlight playback.

### 11.7 — Seasonal Content
- New cosmetics.
- Seasonal challenges.
- Exclusive titles.
- Limited-time events.

## Deliverables

Extensible expanded content system.

## Acceptance Criteria

- New content uses existing architecture.
- Existing modes remain functional.
- Balance tests pass.
- Performance remains acceptable.

---

# PHASE 12 — PRODUCTION HARDENING AND LAUNCH

## Objective

Prepare IRON DRIFT for public production deployment.

## Tasks

### 12.1 — Performance Profiling
- CPU.
- GPU.
- Memory.
- Frame time.
- Draw calls.
- Asset loading.
- Server tick duration.

### 12.2 — Mobile Optimization
- Adaptive resolution.
- Particle scaling.
- Shadow scaling.
- LOD tuning.
- Device testing.

### 12.3 — Multiplayer Load Testing
- Multiple concurrent rooms.
- Multiple six-player matches.
- Server resource monitoring.
- Network simulation.

### 12.4 — Security Audit
- Session security.
- Input validation.
- Rate limiting.
- Room access.
- Database security.
- Anti-cheat checks.

### 12.5 — Deployment
- Production client hosting.
- Multiplayer server hosting.
- PostgreSQL deployment.
- HTTPS.
- WebSocket security.
- Environment configuration.

### 12.6 — PWA
- Manifest.
- Service worker.
- Icons.
- Installation.
- Cache validation.

### 12.7 — Final QA
- Desktop.
- Android Chrome.
- iOS Safari.
- Touch controls.
- Match lifecycle.
- Reconnection.
- Persistence.
- Performance.

### 12.8 — Launch Documentation
- Deployment instructions.
- Environment documentation.
- Operational instructions.
- Troubleshooting.
- Release notes.

## Deliverables

Production-ready IRON DRIFT web game and PWA.

## Acceptance Criteria

- Real multiplayer works in production.
- All launch modes work.
- Guest persistence works.
- Mobile experience is stable.
- Performance has been measured.
- Security review is completed.
- PWA installs correctly.
- Deployment is documented.

---

# GLOBAL PHASE ACCEPTANCE RULES

Every phase must:

1. Be implemented according to MASTER_SPEC.md.
2. Follow its defined tasks.
3. Respect phase dependencies.
4. Include appropriate tests.
5. Pass TypeScript validation.
6. Pass linting.
7. Preserve existing functionality.
8. Update documentation.
9. Update PROJECT_STATUS.md.
10. Produce a detailed completion report.

A failed test must be reported honestly.

Do not mark unverified tasks as completed.

Do not skip unfinished acceptance criteria.

Do not proceed to the next major phase without explicit user approval.

---

# PHASE DEPENDENCY POLICY

The normal execution order is:

Phase 0
→ Phase 1
→ Phase 2
→ Phase 3
→ Phase 4
→ Phase 5
→ Phase 6
→ Phase 7
→ Phase 8
→ Phase 9
→ Phase 10
→ Phase 11
→ Phase 12

A phase may contain preparatory interfaces or documented placeholders for future integration, but it must not silently implement incomplete later-phase functionality.

If a technical dependency requires an adjustment, document the dependency and obtain approval before changing the roadmap.

---

# COMPLETION POLICY

The entire project is complete only when all phases have passed their acceptance criteria.

The project must be:
- Playable.
- Multiplayer-capable.
- Secure.
- Persistent.
- Mobile-friendly.
- Performant.
- Visually polished.
- Maintainable.
- Production-deployable.