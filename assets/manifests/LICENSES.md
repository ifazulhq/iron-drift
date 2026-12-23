# IRON DRIFT — Asset Licensing & Provenance Ledger

**Asset Strategy:** Hybrid (Licensed commercial GLB models + original Blender assets + CC0 PBR textures/HDRIs).

No paid or external 3D asset may be downloaded, purchased, or integrated without explicit project-owner approval.

## Integrated Assets (Present in Repo)

| Asset ID | Name | Category | Source | License | Commercial Use | Attribution | Status |
|---|---|---|---|---|---|---|---|
| `font-barlow-condensed` | Barlow Condensed (700, 800) | Typography | `@fontsource/barlow-condensed` | SIL OFL 1.1 | Yes | Not required (license bundled in package) | Approved & Integrated (Step 1) |
| `font-inter` | Inter (400, 600, 700) | Typography | `@fontsource/inter` | SIL OFL 1.1 | Yes | Not required (license bundled in package) | Approved & Integrated (Step 1) |
| `vehicle-bruiser-glb` | Supercharged Street Machine (Bruiser Pilot) | Vehicle (GLB) | [vinish.dev Free 3D Models](https://vinish.dev/models/muscle-cars#supercharged-street-machine) | **CC BY 4.0** | Yes | **Required:** `"Supercharged Street Machine" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0` (modified at runtime: rotated 180°, clearcoat PBR, paint tinting, brake-light emission) | Approved & Integrated (Step 2 Pilot) |
| `hdri-garage-studio` | Auto Service 1K HDRI (`envAtlas`) | Lighting / HDRI | [Poly Haven — Auto Service](https://polyhaven.com/a/auto_service) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 2) |

### CC BY 4.0 Attribution Notice

> `"Supercharged Street Machine" by vinish.dev (https://vinish.dev/free-3d-models/), CC BY 4.0` — adapted in IRON DRIFT (runtime orientation alignment, PlayCanvas clearcoat PBR enhancement, selectable paint tinting, brake-light emissive response, wheel/steering rigging). Embedded `asset.copyright` preserved inside the GLB binary.

## Notes on Pilot `BRUISER` Mesh

- File: `apps/web/public/models/vehicles/bruiser.glb` (source copy in `assets/vehicles/bruiser/source/supercharged-street-machine.glb`)
- Size: `3,763,180` bytes (`3.59 MB`)
- Triangles: `125,119` (single `LOD0` mesh — future decimation to `LOD1`/`LOD2` recommended once Blender or `@gltf-transform/cli` is installed)
- Materials: `54` | Embedded Textures: `20` | Dimensions: `2.036 × 1.732 × 4.968 m` (body height ~`1.38 m` above wheels at `y = 0`)
- Known minor cosmetic seam: slight pinch on front fender outer lip visible in close-up wireframe; acceptable for \$0 pipeline validation pilot, swappable later if upgraded to a commercial hero model.

## Planned / Pending Acquisition (NOT YET PRESENT)

| Planned ID | Target Scope | Recommended Source Type | Status |
|---|---|---|---|
| `vehicle-viper-glb` | Launch interceptor GT | CC-BY-4.0 / Licensed GLB or Blender | **PENDING ACQUISITION** (Step 4) |
| `vehicle-titan-glb` | Launch heavy armored rig | CC-BY-4.0 / Licensed GLB or Blender | **PENDING ACQUISITION** (Step 4) |
| `env-garage-workshop` | Enclosed automotive workshop + exterior vista | Modular Blender/licensed GLB + CC0 PBR | **PENDING ACQUISITION** (Step 3) |
| `env-foundry-pit` | Modular industrial arena kit + furnace housing | Modular Blender/licensed GLB + CC0 PBR/HDRI | **PENDING ACQUISITION** (Step 5) |
| `hdri-foundry-industrial` | Dedicated Foundry Pit IBL `envAtlas` | Poly Haven (CC0) | **PENDING ACQUISITION** (Step 5) |
| `pbr-shared-materials` | Asphalt, concrete, brick, steel, rubber, grates | AmbientCG / Poly Haven (CC0) | **PENDING ACQUISITION** (Steps 3–5) |
| `vehicles-expansion-4` | `raptor`, `phantom`, `havoc`, `warden` GLBs | Licensed GLB or Blender | **PENDING ACQUISITION** (Phase 11 Visual) |
| `arenas-expansion-3` | `neon_district`, `dust_devil`, `frostbite` kits | Modular GLB + CC0 PBR/HDRI | **PENDING ACQUISITION** (Phase 11 Visual) |
