# IRON DRIFT --- VISUAL TRANSFORMATION SPECIFICATION

## Complete Visual Upgrade, Asset Production, Rendering and UI/UX Requirements

**Document:** `VISUAL_TRANSFORMATION_SPEC.md`\
**Project:** IRON DRIFT\
**Document type:** Supplemental product and implementation
specification\
**Applies to:** Existing IRON DRIFT repository and all relevant
development phases\
**Visual target:** Ultra-detailed realistic automotive game aesthetic\
**Environment target:** Complete visual overhaul across the game\
**UI target:** Premium, immersive and balanced\
**Platform target:** Desktop web first, mobile web/PWA support, future
Capacitor packaging

------------------------------------------------------------------------

# 1. PURPOSE AND AUTHORITY

This document defines the complete visual transformation required for
IRON DRIFT.

It supplements, rather than replaces:

-   `docs/MASTER_SPEC.md`
-   `docs/DEVELOPMENT_ROADMAP.md`
-   `docs/PROJECT_STATUS.md`

The three existing documents remain authoritative for the product,
overall phase sequence and verified project status. This document is the
authoritative detailed reference for visual quality, 3D assets,
rendering, environments, vehicle presentation, UI/UX and visual
acceptance.

The current game already contains implementation work. The objective is
to upgrade its presentation while preserving working gameplay, physics,
networking, persistence and application behaviour.

## 1.1 Primary objective

Transform the current game from a basic-looking 3D browser game into a
polished, premium-feeling automotive combat game with:

-   Ultra-detailed and believable vehicles.
-   Cohesive, richly detailed environments.
-   High-quality materials, lighting and shadows.
-   A convincing automotive garage and vehicle showcase.
-   A distinctive, readable and responsive interface.
-   Strong visual feedback during driving and combat.
-   Consistent quality on desktop and mobile devices.

The target is a realistic game aesthetic similar in visual character to
the supplied reference images. Do not interpret this as a request to
copy proprietary assets, branding, maps or exact geometry from another
game. Recreate the visual qualities using original or properly licensed
assets.

## 1.2 What this document does not authorize

This document does not authorize:

-   Rebuilding the project from scratch.
-   Replacing PlayCanvas or the established client engine.
-   Replacing Colyseus or the established multiplayer architecture.
-   Rewriting vehicle physics merely to improve appearance.
-   Changing server-authoritative gameplay rules.
-   Removing working features.
-   Replacing real functionality with mockups.
-   Adding unlicensed or ripped game assets.
-   Claiming photorealism where the delivered assets do not support it.
-   Making unverified performance or visual-quality claims.

------------------------------------------------------------------------

# 2. VISUAL DIRECTION

## 2.1 Overall art direction

**Realistic automotive game aesthetic with cinematic presentation.**

The game should feel grounded, tactile and believable. Vehicle
proportions, materials, lighting, scale and environmental detail must
work together.

The intended character is:

-   Realistic rather than cartoonish.
-   Detailed rather than primitive.
-   Automotive rather than generic sci-fi.
-   Cinematic without excessive post-processing.
-   Industrial and rugged where appropriate to the arena.
-   Premium and clean in menus and garage screens.
-   Readable during fast multiplayer gameplay.

Avoid a generic neon cyberpunk treatment. Orange and cyan may remain as
controlled gameplay accent colours, but they must not dominate every
surface or turn the world into a glowing abstract environment.

## 2.2 Reference-image interpretation

Use the user-provided reference images as visual direction for:

-   Believable muscle-car proportions and bodywork.
-   Detailed tyres, rims, headlights, windows and bumpers.
-   Natural daylight and outdoor environments.
-   Roads, vegetation, buildings and distant scenery.
-   Automotive workshop and garage interiors.
-   Layered environmental detail and atmospheric depth.
-   Realistic but game-appropriate lighting and materials.

Use the supplied images as a quality and mood reference, not as a source
for copying another product's protected assets.

## 2.3 Visual consistency

Every game area must belong to the same visual world:

-   Main menu.
-   Garage.
-   Vehicle selection.
-   Loadout.
-   Matchmaking and lobby.
-   Foundry Pit arena.
-   Combat HUD.
-   Pause screen.
-   Match results.
-   Career and leaderboard screens.
-   Future arenas and content.

Do not create one polished garage surrounded by visibly primitive
gameplay environments.

------------------------------------------------------------------------

# 3. VISUAL QUALITY TIERS

## 3.1 Ultra vehicle quality

Vehicles are the highest-priority visual asset category.

A vehicle must not be considered finished merely because a basic mesh
has been imported. Each launch vehicle needs an approved model, material
setup, component hierarchy, animation setup, collision representation
and optimization profile.

## 3.2 Complete environment quality

All environments must be upgraded, not only the main arena. This
includes the garage and all menu presentation environments, as well as
the Foundry Pit and future arena pipeline.

## 3.3 Balanced premium UI

The interface must look premium and feel responsive, but must not
overwhelm the player with constant animation, excessive glow, oversized
panels or unnecessary decoration.

The game world remains the visual hero.

------------------------------------------------------------------------

# 4. VEHICLE ASSET PRODUCTION

## 4.1 Vehicle modelling requirements

Each launch vehicle --- Viper, Bruiser and Titan --- must have a
distinct, recognisable silhouette and construction.

Required visible details:

-   Correct overall proportions and wheelbase.
-   Curved body panels and coherent panel gaps.
-   Front and rear bumpers.
-   Hood and trunk geometry.
-   Wheel arches and fenders.
-   Grille and air intakes.
-   Headlight and taillight housings.
-   Side mirrors.
-   Door handles.
-   Windows and windshield.
-   Windscreen wipers where visible.
-   Exhaust outlets.
-   Underbody details where exposed.
-   Badges or original fictional vehicle markings.
-   Distinctive body kit or design language per class.

Do not use one generic car mesh with three different colours as the
final vehicle roster.

## 4.2 Vehicle component hierarchy

Where practical, separate vehicle components so they can be animated,
damaged, customized or visually controlled independently:

-   Main body.
-   Front bumper.
-   Rear bumper.
-   Hood.
-   Doors.
-   Mirrors.
-   Glass.
-   Headlights.
-   Taillights.
-   Front-left wheel.
-   Front-right wheel.
-   Rear-left wheel.
-   Rear-right wheel.
-   Brake discs and calipers.
-   Interior.
-   Exhaust.
-   Optional spoilers and cosmetic attachments.

The render hierarchy must be separate from the authoritative physics
representation. Visual detail must not create unnecessary server physics
cost.

## 4.3 Wheels and tyres

Wheels require particular attention because they are continuously
visible during gameplay.

Include:

-   Detailed rim geometry.
-   Tyre sidewall and tread.
-   Correct wheel proportions.
-   Brake disc.
-   Brake caliper.
-   Rotational animation.
-   Front-wheel steering animation.
-   Suspension movement.
-   Correct contact with the ground.

Use simplified collision shapes independent of high-detail wheel meshes.

## 4.4 Vehicle interiors

Visible windows must not reveal empty or obviously unfinished interiors.

Include, according to camera visibility and asset budget:

-   Dashboard.
-   Steering wheel.
-   Seats.
-   Centre console.
-   Instrument cluster.
-   Door panels.
-   Interior trim.
-   Glass tint and reflections.

Interior quality can use a lower detail tier during distant gameplay,
but garage and close-up showcase views should use the highest available
quality.

## 4.5 Vehicle materials

Use physically based materials with appropriate texture maps where
available:

-   Base colour/albedo.
-   Normal.
-   Roughness.
-   Metallic.
-   Ambient occlusion.
-   Emissive for lights and selected details.
-   Clearcoat or equivalent paint treatment where supported.

Paint should not look like a flat, uniformly shiny plastic surface. Use
controlled clearcoat, roughness variation and reflections.

Rubber must look different from painted metal. Glass must look different
from opaque plastic. Headlight lenses must look different from emissive
light sources.

Avoid excessive metallic values, mirror-like reflections on every
surface and noisy normal maps.

## 4.6 Vehicle lighting

Implement convincing vehicle lights:

-   Headlight lens and beam presentation.
-   Tail lights.
-   Brake lights.
-   Reverse lights where appropriate.
-   Weapon muzzle lighting where relevant.
-   Boost exhaust glow.

Light sources must be used carefully. Do not create dozens of expensive
real-time lights per vehicle. Use emissive materials and selective
dynamic lights.

## 4.7 Vehicle animation and feedback

Implement visual feedback without changing authoritative vehicle
physics:

-   Wheel spin based on vehicle speed.
-   Front wheel steering based on steering state.
-   Suspension compression and rebound.
-   Body roll during turning.
-   Pitch under acceleration and braking.
-   Rear visual yaw during drift.
-   Exhaust effects during boost.
-   Tyre smoke and skid marks.
-   Brake-light activation.
-   Damage state visuals.
-   Destruction and wreckage presentation.

All visual animations must follow the authoritative or predicted vehicle
state and must not independently determine gameplay outcomes.

## 4.8 Vehicle damage presentation

Create staged visual damage states where feasible:

-   Clean.
-   Light damage.
-   Heavy damage.
-   Critical damage.
-   Destroyed.

Possible visual elements:

-   Scratches.
-   Dents.
-   Broken lights.
-   Smoke.
-   Sparks.
-   Detached cosmetic parts.
-   Wreckage.

Damage visuals must not create inconsistent collision geometry or allow
clients to infer unverified gameplay state.

## 4.9 Vehicle asset acceptance

A launch vehicle is visually accepted only when:

-   Its silhouette is distinct.
-   Proportions are believable.
-   Wheels and tyres are detailed.
-   Body materials are convincing.
-   Glass and lights are properly represented.
-   No obvious missing geometry exists.
-   No major mesh intersections or floating components are visible.
-   Wheel rotation and steering work.
-   Suspension visuals work.
-   The vehicle looks good in the garage and at gameplay camera
    distance.
-   Its mobile LOD is usable.
-   Its asset licence and source are recorded.

------------------------------------------------------------------------

# 5. 3D ASSET PIPELINE

## 5.1 Asset sourcing

Use one of the following:

1.  Original assets created specifically for IRON DRIFT.
2.  Properly licensed commercial assets.
3.  Permissively licensed assets whose terms allow the intended use.

Record source, author, licence, attribution requirements, modifications
and permitted distribution for every externally sourced asset.

Do not rip models, textures, sounds or other content from commercial
games.

Do not use a model merely because a download page is accessible. Confirm
the licence.

## 5.2 Asset formats

Preferred interchange format:

-   GLB/glTF for 3D models and scene assets.

Texture formats should be selected based on browser and PlayCanvas
support, with compressed GPU textures preferred for production where the
asset pipeline supports them.

Keep editable source assets where practical, and export optimized
runtime versions.

## 5.3 Asset directory organisation

Adapt the existing repository rather than imposing a duplicate
structure. A recommended logical organisation is:

``` text
assets/
  vehicles/
    viper/
      source/
      runtime/
      textures/
      previews/
      metadata/
    bruiser/
    titan/
  environments/
    foundry-pit/
    garage/
    shared/
  materials/
  textures/
  lighting/
  audio/
  ui/
  vfx/
  manifests/
```

Do not move existing assets without checking their import paths and
dependencies.

## 5.4 Asset metadata

For each major asset, record:

-   Asset ID.
-   Display name.
-   Asset category.
-   Source.
-   Licence.
-   File format.
-   File size.
-   Texture dimensions.
-   Polygon or triangle count where available.
-   LOD availability.
-   Material count.
-   Dependencies.
-   Intended quality tier.
-   Approval status.

## 5.5 Asset validation

Validate:

-   File integrity.
-   Supported format.
-   Correct scale.
-   Correct orientation.
-   Pivot placement.
-   Material assignments.
-   Texture references.
-   Mesh bounds.
-   LODs.
-   Runtime loading.
-   Performance impact.

Missing or broken assets must produce visible development diagnostics
rather than silently rendering a generic replacement as though the asset
were approved.

------------------------------------------------------------------------

# 6. ENVIRONMENT TRANSFORMATION

## 6.1 Environment-wide standards

All environments must use coherent scale, material response, lighting
and asset quality.

Avoid empty spaces filled with repeated cubes, flat untextured floors,
repetitive props and obvious primitive placeholders in final
presentation.

Use modular environment kits for efficient production and reuse.

## 6.2 Foundry Pit

Preserve the established arena dimensions and gameplay layout from
MASTER_SPEC.md.

The visual overhaul must not alter gameplay-critical dimensions or
collision locations without explicit design approval.

Improve:

-   Octagonal perimeter wall detailing.
-   Steel wall panels and support structures.
-   Concrete and asphalt ground surfaces.
-   Central raised platform.
-   Four access ramps.
-   Four L-shaped bunkers.
-   Furnace pit.
-   East and west boost pads.
-   Spawn locations.
-   Pickup pads.
-   Industrial machinery.
-   Pipes and conduits.
-   Structural beams.
-   Warning lights.
-   Catwalks and railings.
-   Ventilation systems.
-   Drainage and surface markings.
-   Signs and original arena branding.
-   Debris and controlled environmental clutter.

Keep gameplay lanes readable. Decorative assets must not obstruct
vehicle movement or hide critical pickups and hazards.

## 6.3 Ground and surface materials

Use distinct material treatment for:

-   Asphalt.
-   Concrete.
-   Painted metal.
-   Bare steel.
-   Rusted metal.
-   Rubber.
-   Grates.
-   Warning stripes.
-   Oil stains.
-   Dust and debris.

Use roughness and normal variation to avoid flat surfaces, but avoid
excessive texture noise.

## 6.4 Environmental storytelling

Use restrained details to make the arena feel like a real location:

-   Industrial warning signs.
-   Maintenance equipment.
-   Cable runs.
-   Pipe junctions.
-   Work lights.
-   Stains and wear.
-   Barriers.
-   Service access points.
-   Original fictional signage.

Decorative storytelling must not compromise performance or competitive
readability.

## 6.5 Furnace hazard presentation

The furnace must have clear and consistent states:

-   Dormant.
-   Warning.
-   Active.
-   Cooling down.

Use floor emissive changes, warning lights, steam, heat distortion if
affordable, sound cues and readable danger indicators.

The visual warning must match the server-authoritative hazard timing.
Visual effects must not become the source of damage or timing logic.

## 6.6 Garage environment

Create a detailed automotive workshop/showroom that supports vehicle
inspection and customization.

Include:

-   Vehicle display area.
-   Workshop floor.
-   Vehicle lift or service bay.
-   Tool cabinets.
-   Tyres and wheels.
-   Workbenches.
-   Industrial lighting.
-   Wall details.
-   Storage shelves.
-   Service equipment.
-   Original signage.
-   Appropriate reflections and shadows.

Keep the selected vehicle clearly visible and well lit.

The garage should feel like a coherent environment rather than a vehicle
placed on a dark empty platform.

## 6.7 Main menu environment

The main menu should use a visually strong 3D vehicle and environment
composition.

Include:

-   Hero vehicle.
-   Controlled camera framing.
-   Environmental depth.
-   Appropriate lighting.
-   Subtle animation.
-   Readable menu hierarchy.
-   Responsive layout.

Do not let UI panels obscure the hero vehicle unnecessarily.

## 6.8 Future arena pipeline

Neon District, Dust Devil and Frostbite must each have a distinct
environmental identity while maintaining the same asset and rendering
standards.

Do not simply recolour Foundry Pit and call it a new arena.

------------------------------------------------------------------------

# 7. RENDERING AND LIGHTING

## 7.1 Rendering baseline

Use the existing PlayCanvas rendering architecture.

Inspect the actual installed PlayCanvas version and supported rendering
features before implementation. Do not assume an API exists because it
appears in a newer version's documentation.

Maintain WebGL 2 as the dependable compatibility baseline where required
by the existing target. Treat WebGPU as an optional enhancement only
after browser and device capability checks.

## 7.2 Physically based rendering

Use physically based material workflows consistently.

Set material values according to real material categories rather than
applying one generic shiny material to every object.

## 7.3 Lighting

Use a deliberate lighting hierarchy:

-   Primary directional or environment lighting.
-   Carefully placed local lights.
-   Baked or precomputed lighting for static elements where suitable.
-   Reflection probes or supported reflection techniques.
-   Emissive materials for signage and light fixtures.

Do not rely on an excessive number of real-time shadow-casting lights.

## 7.4 Shadows

Prioritize:

-   Vehicle-ground contact shadows.
-   Main structural shadows.
-   Bunker and platform shadows.
-   Correct shadow direction.
-   Stable shadow filtering.

Use shadow quality tiers. Reduce shadow resolution and distance on
weaker devices.

## 7.5 Reflections

Use reflection probes or other supported techniques appropriate to the
environment.

Prioritize reflective automotive paint and selected metal surfaces.

Do not use expensive real-time planar reflections everywhere.

## 7.6 Sky and atmosphere

For outdoor environments, use:

-   High-quality sky presentation.
-   Natural cloud treatment.
-   Appropriate sun direction.
-   Atmospheric depth.
-   Distance fog where suitable.
-   Coherent horizon and terrain transitions.

For indoor environments, use believable local lighting and avoid an
overly dark image where important vehicle details disappear.

## 7.7 Post-processing

Use restrained post-processing:

-   Tone mapping.
-   Exposure control.
-   Colour grading.
-   Bloom only where justified.
-   Ambient occlusion where affordable.
-   Motion effects only when they do not reduce readability.
-   Optional depth of field for menu/garage presentation, not normal
    competitive gameplay.

Avoid excessive bloom, chromatic aberration, vignette, motion blur and
sharpening.

------------------------------------------------------------------------

# 8. CAMERA SYSTEM AND PRESENTATION

## 8.1 Gameplay chase camera

Improve the existing camera without changing vehicle simulation.

Requirements:

-   Stable third-person follow.
-   Appropriate vehicle framing.
-   Spring smoothing.
-   Collision avoidance.
-   Configurable distance and height.
-   Speed-sensitive FOV.
-   Drift response.
-   Boost response.
-   Collision shake.
-   Smooth transitions after respawn.

## 8.2 Camera readability

The player must be able to see:

-   Vehicle position.
-   Nearby opponents.
-   Arena boundaries.
-   Ramps and obstacles.
-   Pickups.
-   Hazards.
-   Incoming projectiles.

Camera effects must never hide important gameplay information.

## 8.3 Garage camera

Provide:

-   Controlled orbit.
-   Smooth zoom.
-   Good default three-quarter view.
-   Close inspection views.
-   Consistent vehicle framing.
-   Lighting that reveals body shape and materials.

## 8.4 Menu camera

Use a cinematic composition with subtle movement. Respect reduced-motion
preferences and provide a performance-friendly mode.

------------------------------------------------------------------------

# 9. VISUAL EFFECTS

## 9.1 Driving effects

-   Tyre smoke.
-   Skid marks.
-   Dust.
-   Sparks from appropriate impacts.
-   Exhaust.
-   Boost flames.
-   Brake effects.
-   Suspension response.

## 9.2 Combat effects

-   Autocannon muzzle flash.
-   Projectile trails.
-   Rocket exhaust.
-   Rocket explosion.
-   Mine warning and detonation.
-   EMP shockwave.
-   Repair effect.
-   Hit effects.
-   Vehicle damage smoke.
-   Vehicle destruction.
-   Wreckage and debris.

## 9.3 Effect quality

Every effect must:

-   Have a clear gameplay purpose.
-   Be readable at the gameplay camera distance.
-   Be pooled where appropriate.
-   Respect quality settings.
-   Avoid unbounded particle creation.
-   Clean up correctly.
-   Avoid unnecessary allocation in update loops.

Effects must be driven by validated gameplay events, not become an
alternate gameplay authority.

------------------------------------------------------------------------

# 10. COMPLETE UI/UX REDESIGN

## 10.1 Design philosophy

Create a premium automotive game interface.

It should be:

-   Clean.
-   Confident.
-   Readable.
-   Consistent.
-   Responsive.
-   Fast.
-   Immersive without clutter.

Do not use generic admin dashboard patterns for the game interface.

## 10.2 Visual language

Use a restrained palette consistent with the game's industrial
automotive identity.

Suggested starting palette, subject to visual validation:

-   Deep charcoal: `#101214`
-   Elevated surface: `#1B2024`
-   Primary text: `#F2F2EF`
-   Secondary text: `#A4ABB1`
-   Warm accent: `#E87532`
-   Cool secondary accent: `#39B9D8`
-   Danger: `#E44949`
-   Success: `#53B77B`

Use accents to communicate interaction and gameplay state, not to
decorate every element.

## 10.3 Typography

Use a coherent type system:

-   Condensed or strong display face for major headings.
-   Highly legible sans-serif for interface text.
-   Tabular numerals for timers, scores and statistics.
-   Consistent hierarchy and spacing.

Ensure font licensing and mobile readability.

## 10.4 Main navigation

Design:

-   Home.
-   Play.
-   Garage.
-   Loadout.
-   Career.
-   Leaderboard.
-   Social.
-   Settings.

All navigation items must perform their actual intended actions.

## 10.5 Main menu

Include:

-   Player identity.
-   Primary Play action.
-   Navigation.
-   Selected vehicle or hero scene.
-   Relevant progression summary.
-   Notifications where implemented.
-   Settings access.

Do not display fake online counts, fake friends or fake match data.

## 10.6 Garage and customization

Include:

-   Large 3D vehicle showcase.
-   Vehicle name and class.
-   Vehicle statistics.
-   Vehicle selection.
-   Paint selection.
-   Wheels.
-   Decals.
-   Body cosmetics.
-   Lighting cosmetics.
-   Exhaust cosmetics.
-   Ownership and unlock status.

Only show customization options that actually exist or are clearly
labelled as unavailable/future content.

## 10.7 Matchmaking and private rooms

Include:

-   Public queue selection.
-   Game mode.
-   Queue state.
-   Search/cancel action.
-   Private room creation.
-   Room code.
-   Join room.
-   Player slots.
-   Ready state.
-   Connection state.

All states must reflect actual server responses.

## 10.8 In-game HUD

Preserve essential information:

-   Match timer.
-   Player/team score.
-   Health.
-   Boost.
-   Active weapon.
-   Special weapon state.
-   Kill feed.
-   Ping.
-   FPS where appropriate.
-   Damage direction or feedback.
-   Match notifications.

The HUD must not obstruct the vehicle or important arena space.

## 10.9 Results and podium

Include:

-   Winner.
-   Final ranking.
-   Team result where applicable.
-   Kills.
-   Deaths.
-   Assists.
-   Damage dealt.
-   XP and rewards when implemented.
-   Rematch or return actions.

Do not show rewards before they are confirmed by the backend.

## 10.10 Animation rules

Use animation for:

-   Navigation transitions.
-   Panel entrance and exit.
-   Vehicle presentation.
-   Button feedback.
-   Matchmaking state.
-   Results reveal.
-   Notifications.

Use consistent timing and easing.

Avoid excessive animation during combat.

Support reduced-motion settings.

------------------------------------------------------------------------

# 11. MOBILE VISUAL AND UX REQUIREMENTS

Mobile is a first-class platform.

## 11.1 Responsive presentation

Support:

-   Desktop wide screens.
-   Standard laptop screens.
-   Tablets.
-   Mobile landscape.
-   Different aspect ratios.
-   Safe areas and notches.

## 11.2 Touch controls

Preserve the established touch control architecture.

Improve visual design and usability of:

-   Floating joystick.
-   Fire.
-   Special weapon.
-   Boost.
-   Drift.
-   Optional auto-accelerate.

Ensure touch targets are sufficiently large and separated.

## 11.3 Mobile visual quality

Provide quality tiers rather than forcing desktop-level settings on
every phone.

The user should be able to choose a graphics preset, with an optional
automatic recommendation.

Do not automatically assume that every mobile device supports the same
rendering features.

## 11.4 Mobile readability

-   Use readable text sizes.
-   Keep the HUD away from screen cutouts.
-   Keep buttons inside safe areas.
-   Avoid tiny weapon icons.
-   Avoid excessive transparency.
-   Ensure the vehicle remains visible.
-   Avoid blocking the player's field of view.

------------------------------------------------------------------------

# 12. PERFORMANCE AND OPTIMIZATION

## 12.1 Performance principle

Visual quality must be maximized within the actual device budget.

Do not optimize by simply removing all visual detail. Use asset
optimization, LODs, culling, batching, texture compression and scalable
effects.

## 12.2 LOD system

Create appropriate LODs for:

-   Vehicles.
-   Wheels.
-   Environment structures.
-   Props.
-   Distant scenery.

LOD transitions should not be visually distracting.

## 12.3 Texture optimization

-   Use appropriate texture dimensions.
-   Compress textures for supported devices.
-   Avoid unnecessarily large textures.
-   Reuse materials where practical.
-   Stream or load assets when appropriate.
-   Avoid duplicate texture downloads.

## 12.4 Geometry optimization

-   Use instancing for repeated props.
-   Reduce unnecessary material slots.
-   Remove hidden geometry where practical.
-   Use simplified collision meshes.
-   Separate visual detail from physics representation.

## 12.5 Runtime performance

-   Pool projectiles and effects.
-   Avoid repeated allocations in hot update loops.
-   Limit dynamic lights.
-   Limit shadow casters.
-   Use frustum culling.
-   Use appropriate distance culling.
-   Monitor GPU and CPU frame time.
-   Monitor memory and asset loading.

## 12.6 Quality presets

Provide a practical set of presets, such as:

-   Low.
-   Medium.
-   High.
-   Ultra.

Map each preset to actual settings such as shadow quality, render
resolution, effects, LOD distances, texture choices and reflection
quality.

Do not label a preset Ultra unless the settings genuinely enable the
highest supported quality.

## 12.7 Performance verification

Measure actual devices and record:

-   Average FPS.
-   Frame-time distribution.
-   GPU and CPU bottlenecks where measurable.
-   Memory.
-   Loading time.
-   Draw calls.
-   Asset sizes.
-   Thermal or sustained performance issues where testable.

Do not invent benchmark results.

------------------------------------------------------------------------

# 13. ACCESSIBILITY AND USER SETTINGS

Include or prepare settings for:

-   Graphics quality.
-   Resolution scaling where supported.
-   Shadow quality.
-   Effects quality.
-   Music volume.
-   Sound effects volume.
-   UI scale where appropriate.
-   Camera sensitivity.
-   Control sensitivity.
-   Button opacity.
-   Left-handed controls.
-   Reduced motion.
-   Screen shake intensity.

Persist appropriate user preferences without exposing sensitive data.

------------------------------------------------------------------------

# 14. VISUAL QA AND APPROVAL PROCESS

## 14.1 Baseline capture

Before changing visuals:

-   Capture current main menu.
-   Capture current garage.
-   Capture each available vehicle.
-   Capture the arena from multiple angles.
-   Capture gameplay HUD.
-   Capture active driving.
-   Record current performance where possible.

Keep these captures as before/after comparison references.

## 14.2 Incremental implementation

Do not replace every asset at once.

Implement and verify visual changes in controlled groups:

1.  Rendering baseline.
2.  One representative vehicle.
3.  Vehicle materials and animation.
4.  Garage presentation.
5.  Arena environment kit.
6.  Lighting and atmosphere.
7.  Gameplay camera.
8.  Combat effects.
9.  UI redesign.
10. Mobile quality and responsiveness.

This sequence is a visual work breakdown, not permission to reorder the
main 13-phase roadmap.

## 14.3 Screenshot comparison

For each major visual milestone, capture:

-   Same camera angle before and after.
-   Same vehicle.
-   Same environment.
-   Same approximate lighting conditions.
-   Desktop view.
-   Mobile view where relevant.

Record what changed and what remains incomplete.

## 14.4 Visual acceptance checklist

A major visual milestone cannot be marked complete until:

-   Correct assets load.
-   Materials render correctly.
-   Lighting is coherent.
-   Shadows behave correctly.
-   No obvious missing textures exist.
-   No major geometry intersections exist.
-   No visual placeholders remain in the approved final view.
-   Camera framing is correct.
-   UI remains readable.
-   Mobile fallback works.
-   Performance has been checked.
-   Existing gameplay remains functional.

## 14.5 Human approval

Visual quality is partly subjective. Antigravity must present actual
screenshots or a running build for user review before declaring major
visual redesign milestones approved.

Do not treat an agent's self-assessment as a substitute for user
approval.

------------------------------------------------------------------------

# 15. IMPLEMENTATION AND REPOSITORY SAFETY

Before modifying any file:

1.  Inspect the existing implementation.
2.  Identify the current asset and rendering pipeline.
3.  Identify all dependent components.
4.  Check existing Git modifications.
5.  Confirm the intended scope.
6.  Plan the smallest safe change.

When implementing:

-   Reuse existing architecture.
-   Preserve existing file naming where practical.
-   Preserve interfaces and contracts.
-   Avoid duplicate systems.
-   Keep gameplay logic separate from rendering.
-   Keep visual effects separate from authoritative simulation.
-   Update tests where relevant.
-   Update documentation.
-   Update PROJECT_STATUS.md only after verification.

Do not create new folders or parallel systems without checking whether
equivalent structures already exist.

------------------------------------------------------------------------

# 16. VISUAL WORK ACROSS THE EXISTING ROADMAP

This specification applies to relevant existing phases:

## Phase 0 --- Foundation and Architecture

Audit:

-   Current renderer.
-   PlayCanvas version.
-   Asset loading.
-   Material workflow.
-   Existing asset inventory.
-   Existing scene structure.
-   Graphics configuration.
-   Mobile rendering constraints.

Prepare the asset pipeline and visual QA process without replacing
working foundation code.

## Phase 1 --- Vehicle Physics and Driving

Upgrade vehicle presentation:

-   Approved detailed vehicle assets.
-   Wheel animation.
-   Steering animation.
-   Suspension visuals.
-   Body movement.
-   Camera presentation.
-   Drift and boost effects.

Preserve vehicle simulation and handling values.

## Phase 2 --- The Foundry Pit Arena

Upgrade the entire arena with detailed geometry, PBR materials,
environmental storytelling, lighting and optimized collision
representations.

Preserve gameplay-critical arena dimensions and mechanics.

## Phase 3 --- Combat and Weapon Systems

Upgrade visual effects for weapons, impacts, explosions, damage, repair
and elimination.

Preserve damage formulas, cooldowns, projectile authority and scoring.

## Phase 6 --- Desktop and Mobile Interface

Implement the redesigned HUD and responsive touch-control presentation.

Preserve the existing input semantics and gameplay bindings.

## Phase 8 --- Main Menu and Garage

Implement the premium menu, garage, 3D vehicle showcase and cosmetic
presentation.

Preserve real vehicle selection and persistence.

## Phase 11 --- Content Expansion

Use the established asset pipeline for all additional vehicles, arenas,
weapons and content.

## Phase 12 --- Production Hardening and Launch

Complete visual QA, asset optimization, mobile rendering checks and
production performance verification.

------------------------------------------------------------------------

# 17. REQUIRED DELIVERABLES

The visual transformation must eventually deliver:

1.  Approved detailed Viper model.
2.  Approved detailed Bruiser model.
3.  Approved detailed Titan model.
4.  Vehicle material and texture pipeline.
5.  Vehicle animation integration.
6.  Vehicle damage presentation.
7.  Detailed Foundry Pit environment.
8.  Detailed garage environment.
9.  Premium main menu presentation.
10. Improved gameplay camera.
11. Complete combat visual effects.
12. Redesigned gameplay HUD.
13. Redesigned matchmaking and results interfaces.
14. Responsive mobile UI.
15. Graphics quality presets.
16. Asset manifest and licensing records.
17. Visual QA screenshots.
18. Performance and optimization report.

Each deliverable must be verified in the actual running application.

------------------------------------------------------------------------

# 18. FINAL VISUAL ACCEPTANCE STANDARD

IRON DRIFT's visual transformation is accepted only when:

-   The vehicles no longer look like primitive blockout geometry.
-   All three launch vehicles have distinct, detailed designs.
-   Vehicle materials and lighting are convincing.
-   Wheels, tyres, glass, lights and interiors are properly represented.
-   The garage feels like a complete automotive environment.
-   The Foundry Pit feels like a detailed industrial location.
-   All menus and gameplay screens share one coherent visual identity.
-   The gameplay camera presents vehicles attractively without harming
    visibility.
-   Combat effects are satisfying and readable.
-   The UI is premium, balanced and responsive.
-   Desktop and mobile quality tiers function.
-   No critical visual or performance regressions remain.
-   The actual running game has been reviewed by the user.

The desired result is a cohesive, premium realistic automotive game
experience inspired by the supplied visual references.

**Quality must be demonstrated in the running game, not merely described
in documentation.**
