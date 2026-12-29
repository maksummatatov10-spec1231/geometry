# GD Forge example files

## Night Drive // AUTO — music-synchronized cinematic candidate

- `night-drive-auto.gdlvl` — experimental native container for **Geometry Dash 2.209+**. Seed `42`, length `18000`, 349 editable objects, one Start Position (`ID 31`) and one End Trigger (`ID 3600`): **351 raw records**, exactly 3 user coins.
- `night-drive-auto.gmd` — the same level in the community GMD wrapper; import compatibility is not confirmed.
- `night-drive-auto.json` — editable GD Forge source, including the Night Driving music metadata and cinematic route.
- The bundled MP3 is in `../assets/music/night-driving.mp3`; it is **not embedded** in any level artifact. Native custom-song import and audio synchronization in GD still need a real-game test.

## Neon Circuit 3D — large auto candidate

- `neon-circuit-3d.gdlvl` — target native container for **Geometry Dash 2.209+**. Seed `42`, length `6000`, 160 editable objects, one Start Position (`ID 31`) and one End Trigger (`ID 3600`): **162 raw records**, exactly 3 user coins.
- `neon-circuit-3d.gmd` — the same level in the community GMD wrapper for an experimental Geode/GDShare import path. Compatibility with a particular game version is not confirmed.
- `neon-circuit-3d.json` — editable GD Forge source for the auto level.

## Neon Rush — starter candidate

- `neon-rush.gdlvl` — target native container for **Geometry Dash 2.209+**. It contains 14 editable objects plus Start Position and End Trigger (**16 raw records**).
- `neon-rush.gmd` — the same XML level in the community GMD wrapper; import compatibility is not confirmed.
- `neon-rush.json` — editable GD Forge source for the starter example.

## Checks performed

- `npm test` (**19 tests**), including native wrapper round-trip, Start Position emission, object IDs, preview start-state preservation, camera framing math, the complete auto scene graph, bundled MP3 metadata and cinematic route/camera checks.
- Compared serializer conventions with local game-exported samples for ground-pad rows (`y=2, 32, 62, …`) and end-trigger flags; this is format evidence, not importer acceptance.
- `npm run validate:example` independently decodes each native outer gzip + URL-safe Base64 file and each community XML file (including both Night Drive artifacts), then checks XML metadata, inner `k4` gzip + URL-safe Base64 payload, object count and start/end records, comparing the raw payload with the source generator.
- `gmdkit` load/round-trip of the earlier Neon Rush and Neon Circuit `.gmd`/`.gdlvl` files: 16 starter records and 162 auto records, with exactly one start and one end record in each. The new Night Drive artifacts are covered by the independent validator; `gmdkit` parsing was not rerun for that candidate.

## Not performed

The files have **not** been opened or playtested in Geometry Dash or on Android. Browser preview, simplified physics, serialization round-trips and `gmdkit` parsing are not proof of RobTop importer acceptance or beatability. Advanced portal physics and exact GD hitboxes are not implemented in the preview. Make a backup before experimenting with a local save.

Rebuild and validate with:

```bash
npm run build:example
npm run validate:example
```
