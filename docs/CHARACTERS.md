# Characters

The eight visitors (Adrian, Elena, Marcus, Sofia, Theo, Naomi, Luca, Camille) are **personas that share one body**. They differ by name, role label and default clothing colour; clothing colour and display name are user-editable and saved locally (`rbr.char`).

Body: `public/models/characters/michelle.glb`, the "Michelle" Mixamo-rigged model from the three.js examples repository (mrdoob/three.js, examples/models/gltf). It is stylised, not photoreal, and female-presenting, so the male personas do not match it. Check the licence terms for your use before shipping.

Animation: the Idle / Walk / Run clips come from the Soldier model in `src/assets/person.glb` and are retargeted at load to the shared Mixamo skeleton (rest-pose-corrected quaternions; translation dropped). Arms use a fixed relaxed pose because the donor's arm axes did not retarget cleanly.

Clothing recolour is a shader hue-mask on the yellow clothing regions of the texture.

To upgrade: put a rigged GLB with Mixamo bone names at `public/models/characters/` and update `src/systems/Avatar.tsx`. Ready Player Me animations were not used (licence).
