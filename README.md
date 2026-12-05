# GTA V Model Studio — v0.2 prototype

## Added in v0.2
- RPF file selection now runs a local header inspection: file size, first four-byte magic, and first 32 bytes as hex.
- RPF7 signature is identified as a preliminary check only.
- Updated UI copy and service-worker cache version.

## Working features
- iPhone-first responsive Three.js editor / PWA shell
- Add/select/move/rotate/scale primitive meshes
- Import GLB, GLTF, OBJ and STL; export GLB
- Local file selection; selected files are not uploaded to a server
- Preliminary RPF header inspector (does NOT unpack the archive)

## Not implemented — important
- RPF directory-table parsing, archive extraction/repacking, decompression/decryption
- YFT/YDR/YDD/YTD decoding or writing; GTA skeletons, shaders, collision, LODs
- Converting GTA V vehicle assets into editable Three.js meshes
- Native signed iOS IPA or a server-side processing backend

A real RPF/YFT pipeline needs a format-specific parser/writer and legally obtained test assets. This build does not claim that selecting an RPF means its contents have been extracted.

## Run
Serve over HTTPS or localhost. Three.js is loaded from jsDelivr, so first launch needs internet access. On iPhone Safari use Share → Add to Home Screen.
