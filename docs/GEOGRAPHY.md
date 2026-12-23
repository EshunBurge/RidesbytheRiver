> **Update:** the world is now Düsseldorf (see STATUS.md). The text below describes the earlier Tampa prototype.

# Geography

Map data: OpenStreetMap contributors (ODbL), fetched through Overpass and projected to local metres by `data-src/build_tampa.py` into `public/data/tampa.json` (water, parks, roads, buildings, ±1500 m around Curtis Hixon). The map origin is the nearest water vertex to the park (27.9433112, -82.4594465).

The 3D exhibition is a **fictional overlay** along the west bank of the Hillsborough River with a procedural promenade. Map and 3D share coordinates through `toMap` / `fromMap` in `src/data/geo.ts`, so markers and routes line up with the exhibit, but the 3D foreground is not a survey-accurate replica.

No Google imagery or Google 3D Tiles are used (no key, no scraping). A Cesium / Google Photorealistic 3D Tiles layer could be added behind an environment variable; it is not implemented.
