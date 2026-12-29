# Neon Rush example files

- `neon-rush.gdlvl` — primary native file for **Geometry Dash 2.209+**. It contains the 14 starter objects plus an end trigger at X=2400 (15 object records).
- `neon-rush.gmd` — the same XML level in the community GMD wrapper, for an experimental Geode/GDShare import path. Compatibility with a particular game version is not confirmed.
- `neon-rush.json` — editable GD Forge source for the example.

## Checks performed

- `npm test` (10 tests), including native wrapper round-trip.
- Independent standard-library decode of the outer gzip + URL-safe Base64 file, XML metadata, inner `k4` gzip + URL-safe Base64 payload, object count, coordinates, and end trigger.
- `gmdkit` load/round-trip of both `.gmd` and `.gdlvl`: 15 objects in each.

## Not performed

The files have **not** been opened or playtested in Geometry Dash or on Android. Browser preview and simplified physics are not a substitute for an in-game import test. Make a backup before experimenting with a local save.

Rebuild with:

```bash
npm run build:example
```
