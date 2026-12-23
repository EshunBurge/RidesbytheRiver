# Vehicle QA (Blender pass)
`blender/scripts/process_vehicles.py` imports each shipped vehicle GLB (LOD1, decompressed copy) with Blender 5.3.1 (`bpy`), audits materials/meshes
(`blender/vehicles/report.json`: mesh count, material classes, size, ground offset) and renders 3/4, front, side, rear studio previews
(`blender/renders/vehicles/`, contact sheet `blender/renders/vehicles_contact_sheet.jpg`). Previews are EEVEE, no shadows (software GL), preview-only decimation.
58 of 60 cars were processed (Revuelto is quarantined; one more slot has no LOD1 file in the cloud copy).

Read off the contact sheet (visual review, not automated):
- **Untextured / plain white bodies** (tinted at runtime, look flat): Aston Martin DBS, Vantage (stray magenta mesh), Bentley Continental GT, BMW M5 CS, Corvette C2, Ferrari LaFerrari, SF90, Lamborghini Miura, McLaren 570S, MP4-12C, P1, Porsche Taycan.
- **Geometry damage / scrambled meshes**: Bugatti Chiron (missing body), Maserati MC20 (shredded), Aston Martin Valkyrie, One-77 and Audi TT RS (visible tears), Bugatti Divo (messy).
- **Wrong scale/origin**: Lamborghini Aventador SVJ renders as a huge off-centre object, so the pass cannot frame it.
- Fine: the rest, including DB11, DB5, R8, i8, Veyron, C8, 250 GTO, 458, Enzo, F40, Testarossa, Sian, Countach, Gallardo, Huracan STO, Senna, Speedtail, 300 SL, GT3 RS, RWB, 918, 959.
Not done: re-export with a standard hierarchy (Chassis/Body/Wheel_FL…), per-material rebuilds and pivot fixes for all 60. Wheel animation and a steering wheel are not available in the driven car.
