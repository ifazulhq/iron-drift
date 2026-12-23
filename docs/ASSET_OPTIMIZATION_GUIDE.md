# IRON DRIFT — Step 6 Asset Audit & Offline Optimization Guide

All numbers below were measured directly from the binary `.glb` headers and filesystem on **2026-12-24** (no estimates).

## 1. Verified Vehicle GLB Audit (`apps/web/public/models/vehicles/`)

| File | Size (MB) | Meshes | Primitives | Materials (glass/lamp, interior) | Vertices | Triangles |
|---|---:|---:|---:|---|---:|---:|
| `bruiser.glb` | 3.59 | 4 | 68 | 54 (9, 5) | 92,830 | 109,173 |
| `havoc.glb` | 4.60 | 3 | 69 | 65 (10, 7) | 120,189 | 133,955 |
| `phantom.glb` | 3.79 | 4 | 72 | 59 (9, 6) | 97,229 | 108,820 |
| `raptor.glb` | 3.69 | 4 | 77 | 61 (10, 6) | 97,194 | 109,504 |
| `titan.glb` | 4.29 | 6 | 88 | 63 (11, 6) | 113,632 | 109,172 |
| `viper.glb` | 3.79 | 4 | 74 | 59 (9, 6) | 96,918 | 108,003 |
| `warden.glb` | 4.41 | 3 | 67 | 63 (10, 6) | 113,556 | 132,094 |
| **Total** | **28.16** | **28** | **515** | — | **731,548** | **810,721** |

## 2. Public Runtime Media Footprint (`apps/web/public/`)

| Directory | Files | Size (MB) |
|---|---:|---:|
| `models/vehicles` | 7 | 28.16 |
| `textures/arena` | 30 | 19.56 |
| `models/props/*/textures` | 16 | 9.39 |
| `hdri` | 6 | 8.25 |
| `textures/garage` | 12 | 6.73 |
| `models/props` (`.gltf`/`.bin`) | 8 | 6.92 |

## 3. Runtime Optimizations Implemented in Step 6 (Active Now)

1. **Selective per-`MeshInstance` shadow casting (`VehicleVisual.ts`):** Skips shadow casting on transparent glass, lamp lenses, reflectors, mirrors, plates, bolts, caps, brake hardware, suspension springs/dampers, and interior materials (`Seat`, `Carpet`, `Headliner`, `Screens`, `Speaker`, `Belt`, `Pedal`, etc.) while keeping crisp shadows on exterior body panels, chassis, wheels, tires, and rims.
2. **Shadow cascade tuning (`RenderPipeline.ts`):** `high` uses `3` cascades (25% fewer shadow-pass draws than `4`) while `ultra` retains `4`, `medium` uses `2`, Garage uses `1`, and `low` disables shadows.
3. **Adaptive DPR quality scaler (`AdaptiveQuality.ts`):** Hysteresis-stabilized frame-time controller wired into both `FoundryCombatScene` and `MultiplayerArenaScene` that steps `maxPixelRatio` down under sustained `<40 FPS` and recovers toward the preset ceiling above `56 FPS` without altering physics or user preferences.
4. **Device-clamped anisotropic filtering (`FoundryPitBuilder.ts`):** Clamps terrain/wall PBR anisotropy to `Math.min(8, maxAnisotropy)`.
5. **Raster PWA icons + SW v4 (`apps/web/public/icons/`, `manifest.webmanifest`, `sw.js`):** Generated crisp anti-aliased `192×192`, `512×512`, `512×512` maskable, and `180×180` Apple touch PNG icons matching `icon.svg`.

## 4. Offline Pipeline Remaining (Requires External Binaries)

`blender`, `gltfpack`, and `@gltf-transform/cli` are **not installed** on this workstation, so offline mesh decimation and Draco/KTX2 compression have **not** been run yet. When installed on a workstation or CI runner:

```bash
# Example: generate LOD1 (~45% tris) and Draco-compressed LOD0 using @gltf-transform/cli
npm install -g @gltf-transform/cli

for f in apps/web/public/models/vehicles/*.glb; do
  name=$(basename "$f" .glb)
  gltf-transform draco "$f" "apps/web/public/models/vehicles/${name}.draco.glb"
  gltf-transform simplify "$f" "apps/web/public/models/vehicles/${name}.lod1.glb" --ratio 0.45 --error 0.002
done
```

For KTX2 BasisU texture transcoding on `textures/arena/*.jpg` and `textures/garage/*.jpg`, install `ktx` (`toktx` from KTX-Software) and update `AssetLoader.ts` / PlayCanvas `basisInitialize()` accordingly.
