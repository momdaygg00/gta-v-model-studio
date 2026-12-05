# GTA V Model Studio — v0.1 prototype

## What works now
- Responsive iPhone-first editor shell / PWA manifest
- Three.js viewport, orbit camera, grid and view presets
- Add/select/move/rotate/scale primitive meshes
- Object list and numeric transform inspector
- Import GLB, GLTF, OBJ and STL
- Export current scene to GLB
- Local file selection; files are not uploaded to a server

## Not implemented yet
- GTA V RPF archive extraction/repacking
- YFT/YDR/YDD/YTD decoding and writing
- GTA skeletons, shaders, collision, LODs and game-ready export
- FBX import (listed as a future format only)
- Native signed iOS IPA

The GTA-specific formats are deliberately marked as unsupported instead of pretending they work. A real parser/writer and test assets are required before those functions can be claimed.

## Run
Serve this folder over HTTPS or localhost (ES modules and service workers require a secure context). Example:
`python3 -m http.server 8000`

Open the URL in Safari. On iPhone, use Share → Add to Home Screen.

Three.js is loaded from jsDelivr CDN, so the first launch needs internet access. This is a prototype, not a production app or IPA.
