# IRON DRIFT — Asset Licensing & Provenance Ledger

**Asset Strategy:** Hybrid (Licensed commercial GLB models + original Blender assets + CC0 PBR textures/HDRIs).

No paid or external 3D asset may be downloaded, purchased, or integrated without explicit project-owner approval.

## Integrated Assets (Present in Repo)

| Asset ID | Name | Category | Source | License | Commercial Use | Attribution | Status |
|---|---|---|---|---|---|---|---|
| `font-barlow-condensed` | Barlow Condensed (700, 800) | Typography | `@fontsource/barlow-condensed` | SIL OFL 1.1 | Yes | Not required | Approved & Integrated (Step 1) |
| `font-inter` | Inter (400, 600, 700) | Typography | `@fontsource/inter` | SIL OFL 1.1 | Yes | Not required | Approved & Integrated (Step 1) |
| `vehicle-viper-glb` | GT Race Supercar (`viper.glb`, 3.79 MB, 108,003 tris) | Vehicle (GLB) | [vinish.dev Supercars](https://vinish.dev/models/supercars/) | **CC BY 4.0** | Yes | **Required:** `"GT Race Supercar" by vinish.dev, CC BY 4.0` | Approved & Integrated |
| `vehicle-bruiser-glb` | Supercharged Street Machine (`bruiser.glb`, 3.59 MB, 125,119 tris) | Vehicle (GLB) | [vinish.dev Muscle Cars](https://vinish.dev/models/muscle-cars/) | **CC BY 4.0** | Yes | **Required:** `"Supercharged Street Machine" by vinish.dev, CC BY 4.0` | Approved & Integrated (Step 2) |
| `vehicle-titan-glb` | Tractor Unit (`titan.glb`, 4.29 MB, 109,172 tris) | Vehicle (GLB) | [vinish.dev Trucks](https://vinish.dev/models/trucks/) | **CC BY 4.0** | Yes | **Required:** `"Tractor Unit" by vinish.dev, CC BY 4.0` | Approved & Integrated |
| `vehicle-raptor-glb` | Widebody Drift Coupe (`raptor.glb`, 3.69 MB, 109,504 tris) | Vehicle (GLB) | [vinish.dev Sports Cars](https://vinish.dev/models/sports-cars/) | **CC BY 4.0** | Yes | **Required:** `"Widebody Drift Coupe" by vinish.dev, CC BY 4.0` | Approved & Integrated |
| `vehicle-phantom-glb` | Electric Hypercar (`phantom.glb`, 3.79 MB, 108,820 tris) | Vehicle (GLB) | [vinish.dev Supercars](https://vinish.dev/models/supercars/) | **CC BY 4.0** | Yes | **Required:** `"Electric Hypercar" by vinish.dev, CC BY 4.0` | Approved & Integrated |
| `vehicle-havoc-glb` | Trail Pickup (`havoc.glb`, 4.59 MB, 133,955 tris) | Vehicle (GLB) | [vinish.dev Pickups](https://vinish.dev/models/pickups/) | **CC BY 4.0** | Yes | **Required:** `"Trail Pickup" by vinish.dev, CC BY 4.0` | Approved & Integrated |
| `vehicle-warden-glb` | Rugged SUV (`warden.glb`, 4.41 MB, 132,094 tris) | Vehicle (GLB) | [vinish.dev Pickups](https://vinish.dev/models/pickups/) | **CC BY 4.0** | Yes | **Required:** `"Rugged SUV" by vinish.dev, CC BY 4.0` | Approved & Integrated |
| `hdri-garage-studio` | Auto Service 1K HDRI (`envAtlas`) | Lighting / HDRI | [Poly Haven — Auto Service](https://polyhaven.com/a/auto_service) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 2) |
| `tex-garage-brushed_concrete-*` | Brushed Concrete 1K (`Diffuse`, `nor_gl`, `Rough`) | Texture | [Poly Haven](https://polyhaven.com/a/brushed_concrete) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 3) |
| `tex-garage-corrugated_iron-*` | Corrugated Iron 1K (`Diffuse`, `nor_gl`, `Rough`) | Texture | [Poly Haven](https://polyhaven.com/a/corrugated_iron) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 3) |
| `tex-garage-brick_4-*` | Brick Wall 1K (`Diffuse`, `nor_gl`, `Rough`) | Texture | [Poly Haven](https://polyhaven.com/a/brick_4) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 3) |
| `tex-garage-metal_plate_02-*` | Metal Plate 1K (`Diffuse`, `nor_gl`, `Rough`) | Texture | [Poly Haven](https://polyhaven.com/a/metal_plate_02) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 3) |
| `hdri-foundry-sunset` | Industrial Sunset Pure Sky 1K HDRI | Lighting / HDRI | [Poly Haven](https://polyhaven.com/a/industrial_sunset_puresky) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 4) |
| `hdri-hangar` | Small Hangar 01 1K HDRI | Lighting / HDRI | [Poly Haven](https://polyhaven.com/a/small_hangar_01) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 4) |
| `hdri-desert-road` | Nowhere Road 1K HDRI | Lighting / HDRI | [Poly Haven](https://polyhaven.com/a/nowhere_road) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 4) |
| `tex-arena-asphalt_floor-*` | Asphalt Floor 1K (`Diffuse`, `nor_gl`, `Rough`) | Texture | [Poly Haven](https://polyhaven.com/a/asphalt_floor) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 4) |
| `tex-arena-factory_wall-*` | Factory Wall 1K (`Diffuse`, `nor_gl`, `Rough`) | Texture | [Poly Haven](https://polyhaven.com/a/factory_wall) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 4) |
| `tex-arena-metal_grate_rusty-*` | Metal Grate Rusty 1K (`Diffuse`, `nor_gl`, `Rough`) | Texture | [Poly Haven](https://polyhaven.com/a/metal_grate_rusty) | **CC0 1.0** | Yes | Not required | Approved & Integrated (Step 4) |

### CC BY 4.0 Attribution Notice

All seven vehicle GLB base models are by **vinish.dev** (`https://vinish.dev/free-3d-models/`), licensed under **CC BY 4.0** — adapted in IRON DRIFT (runtime 180° Y alignment, `titan` scale fit `0.84`, wheel/steering rig wrappers, PlayCanvas clearcoat PBR enhancement, selectable paint/rim/decal tinting, headlight/brake-light emission). Embedded `asset.copyright` headers are preserved inside every GLB binary.

## Optimization Note

All 7 vehicle GLBs are currently single `LOD0` meshes (`~108k–134k` tris each, `3.6–4.6 MB`). Generating `LOD1`/`LOD2` meshes + Draco/KTX2 compression is recommended in Step 8 (Phase 12 optimization pass) once Blender or `@gltf-transform/cli` is installed.

## Planned / Pending Acquisition (NOT YET PRESENT)

| Planned ID | Target Scope | Recommended Source Type | Status |
|---|---|---|---|
| `arenas-expansion-3` | Distinct modular biome kits for `neon_district`, `dust_devil`, `frostbite` | Modular GLB + CC0 PBR/HDRI | **PENDING ACQUISITION** (Phase 11 Visual) |
