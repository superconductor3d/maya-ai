# Hyper3D code files — recreated

Every Hyper3D code file we have, recreated clean and runnable.
Run and view each one live in Tor Studio, 3D Model tab:
https://superconductor3d.github.io/maya-ai/tor-codepen.html

| Recreated file | Original source | What it does |
|---|---|---|
| hyper3d-immersed.js | merge/hyper3d-immersed.js + index.html immersed v2 | Animation video projected into the GLB model; shader warps jaw/lips/cheeks/brows/lids/gaze; calm closed mouth when silent |
| hyper3d-model-layer.js | index.html mayaHyper3D layer | GLB bust turning/tilting/breathing around tracker + animations |
| maya-hyper-layers.js | merge/maya-hyper-layers.js | 10 layers: breathing, blink, gaze, brow, cheek, jaw, head-sway, smile, idle, talking |
| maya-voice-hyper.js | merge/maya-voice-hyper.js | Every voice route drives jaw/viseme at 90ms sync |
| maya-visual-fill.js | merge/maya-visual-fill.js | AI frames guided by jaw/viseme/gaze/blink fill gaps while speaking |
| maya-lipsync.js | merge/maya-lipsync.js | Viseme timeline gated by real audio amplitude |
| face-features.js | merge/face-features.js | Landmark feature points + per-vertex weights |
| realistic-animation.js | merge/realistic-animation.js | Blinks, gaze saccades, spring head, syllable jaw |
| game-animation.js | merge/game-animation.js | Game states + FACS action-unit clips |
| video-anim-layer.js | merge/video-anim-layer.js | Animation clips crossfaded like game states |
| face-tracker.js | index.html MediaPipe tracker | Camera landmarks + blendshapes into the bridge |
| face-bridge.js | index.html mayaFaceBridge | Shared clip/head/gaze/blink/jaw/AU/tracker bridge |

Assets they run on:
- model/maya-hyper3d.glb — Hyper3D Rodin head/bust, ~1.1MB phone build
- avatar.webp — source portrait texture
- anim/*.mp4 — idle, greeting, listening, talking, speaking,
  speaking-soft, speaking-explain, angle, shake, turn-left, turn-right

Plain limit: Hyper3D's own cloud code is proprietary. These are our
recreated files that run the model in the browser; generating a new
model on Hyper3D's cloud still happens in the Hyper3D account.
