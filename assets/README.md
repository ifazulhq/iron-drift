# IRON DRIFT — Asset Pipeline Directory

Follows `docs/VISUAL_TRANSFORMATION_SPEC.md` §5 and the approved **Hybrid Asset Strategy**:

- **Commercial GLB models:** Only properly licensed, non-editorial, royalty-free / commercial-use assets approved by the project owner before acquisition.
- **Original Blender assets:** Used for custom silhouettes, weapon hardpoints, arena modules, and proprietary branding.
- **CC0 PBR textures & HDRIs:** Poly Haven, AmbientCG, and equivalent verified CC0 libraries.

## Export Standards (3D Models)

- Format: `.glb` (glTF 2.0 binary).
- Scale: `1 unit = 1 meter`.
- Orientation: `-Z` forward, `+Y` up (matches `VEHICLE_CONFIGS` and `FOUNDRY_PIT_LAYOUT`).
- Wheel pivots: Bottom of tire contacts `y = 0` at neutral suspension.
- Required vehicle node hierarchy & hardpoints match `packages/shared/src/vehicles/index.ts` (`muzzleLeft`, `muzzleRight`, `rocketHardpoint`, `exhaustLeft`, `exhaustRight`, `mineDrop`, `cameraAnchor`).
- LOD tiers: `LOD0` (garage / <18m), `LOD1` (18–45m), `LOD2` (>45m / mobile low).

## Directory Layout

- `vehicles/{viper,bruiser,titan}/{source,runtime,textures,previews,metadata}/`
- `environments/{foundry-pit,garage,shared}/`
- `materials/`, `textures/`, `lighting/`, `audio/`, `ui/`, `vfx/`
- `manifests/asset-manifest.json` & `manifests/LICENSES.md`

## Rules

- **Never** commit ripped or unlicensed assets.
- **Never** list planned or placeholder assets as `approved` or `implemented`.
- Every external asset must have a verified entry in `manifests/LICENSES.md` and `manifests/asset-manifest.json` before runtime integration.
