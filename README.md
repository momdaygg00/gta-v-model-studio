# v0.12.0 — GTA SA bike -> GTA V add-on (dlc.rpf)
- "🔄 แปลง SA" -> pick .dff (+ .txd), choose the donor vehicle from the opened pack and a new model name, press "แปลงเป็น dlc.rpf".
- `sa2yft.js` builds the GTA V .yft INSIDE the donor's .yft (skeleton, physics, shader group untouched): SA parts are merged per texture, welded when needed to fit (~330k vertices), written as new buffers in the graphics segment (own page flags + PagesInfo), one cloned `vehicle_mesh` shader per texture; bounds updated. `ytdwrite.js` + `sa2yft.buildSaYtd` build the .ytd (SA textures + solid-colour textures for untextured/missing materials). `addon.js` renames the donor pack everywhere (content.xml, setup2.xml, *.meta), removes the donor's mods rpf and clears its kit link.
- Verified on the real NRG-500 (594,881 used vertices -> 330,050, 27 geometries, 25 shaders; 14.3 MB .yft; 29.3 MB pack reopened: names, metas, textures 27/27). Every changed byte lies in the old geometry buffers or a known patched struct.
- NOT verified: loading in GTA V, and the UI in a real browser. Known limits: all parts are bound to the body bone (wheels do not spin/steer); handling/physics/collision come from the donor; the donor's own mod parts are removed; cars need a car donor; tinted SA materials are converted without the tint.
- Tests: `test/sa2yft.test.mjs`, `test/addon.test.mjs`, `test/ytdbuild.test.mjs`, `test/sa.test.mjs`

# v0.11.0 — GTA SA import (steps 1-2), merged with v0.10.3
- Menu "🔄 แปลง SA": step 1 pick .dff (+ .txd) and view the model with textures (`rw.js`, `sa-view.js`); step 2 "🎨 แปลงพื้นผิว": converts a .txd into a brand-new GTA V .ytd (`ytdwrite.js`) that can be saved or added to the opened RPF.
- Verified: real NRG-500 mod (104 parts, 736,140 vertices, 785,495 triangles, 17 textures; indices in range). The YTD builder rebuilt the real 51-texture wave125s_mds.ytd and every texture struct matches the real file field-for-field (except pointers), pixels equal, hashes sorted; the SA .txd (17 DXT1 textures) converts to 649 KB and decodes back pixel-identical.
- Textures named by materials but missing from the .txd are listed (they may live in another .txd).
- NOT done yet: converting the model to GTA V (.yft) and assembling the add-on dlc.rpf. The button is shown disabled on purpose. The .ytd was never loaded inside GTA V.
- Tests: `DFF=x.dff TXD=x.txd node test/sa.test.mjs`, `DLC=dlc.rpf TXD=x.txd node test/ytdbuild.test.mjs`

# v0.10.3 — อะไหล่ใหม่ลงทะเบียนเอง
- `modkit.js` (ใหม่) + `project.js` (findMeta / modkitInfo / applyModReg): ตอนกดบันทึก อะไหล่ .yft ใหม่ที่เพิ่มเข้าแพ็ก (ชื่อไฟล์อะไรก็ได้) จะถูกเพิ่มเป็นตัวเลือกเพิ่มใน modkit ของรถใน carcols.meta อัตโนมัติ โดยก๊อปจากอะไหล่เดิมที่ชนิดตรงกัน (เดาจากชื่อไฟล์ หรือเลือกเองในหน้าเพิ่มอะไหล่). หา modkit ของรถจาก carvariations.meta จึงใช้ได้กับมอดรถทุกคัน ไม่ผูกกับชื่อรถ. carcols.meta ถูกแก้แบบข้อความ ส่วนอื่นของไฟล์ไม่เปลี่ยนแม้แต่ไบต์.
- หน้าเพิ่มอะไหล่: เลือกปลายทางเป็นแพ็กอะไหล่ของรถให้อัตโนมัติ (แพ็กที่มีไฟล์ตรงกับชื่อใน modkit มากที่สุด); มีช่องติ๊กลงทะเบียน และช่องเลือกแบบอะไหล่.
- แก้: ตัวเลือก "ปลายทางในแพ็ก" ถูกรีเซ็ตเป็นรากตอนกดโหลดไฟล์; "เพิ่มเข้า RPF" จากหน้าส่งออกลงรากแทนที่จะลงแพ็กอะไหล่.
- Test: `DLC=dlc.rpf node test/modkit.test.mjs` (ผ่านกับ dlc.rpf ของ wave125s_mds). ยังไม่ทดสอบในเกมและในเบราว์เซอร์จริง.

# v0.10.2
- แก้ระบบอะไหล่: ปุ่ม "เพิ่ม" อะไหล่จาก RPF และ "จากไฟล์ในเครื่อง" เดิมเป็นการพรีวิวใน 3D เท่านั้น ไม่เคยถูกเขียนลง dlc.rpf. ตอนนี้ไฟล์ .yft/.ydr/.ydd จากเครื่องจะถูกเพิ่มเข้าแพ็กอัตโนมัติ (โฟลเดอร์เดียวกับรถหลัก) และเขียนตอนกดบันทึก; แท็บบันทึกแสดงรายการและคำเตือนสำหรับอะไหล่ที่ไม่ถูกบันทึก (.glb/.obj/.stl, พรีวิวจาก RPF, การย้าย/หมุน).
- ยังไม่ทดสอบในเกม: เกมโหลดอะไหล่ผ่าน modkit (carcols.meta / vehicles.meta) ไม่ใช่แค่มีไฟล์ในแพ็ก.

# v0.10.0
- Tolerant loading: models are recognised by structure, not by the vtable tag, so YFT files written by other tools load. Also reads .ydr / .ydd (drawable finder) and embedded textures. Parts without a diffuse texture fall back to the first usable texture. Errors now show file type + first bytes.
- Export any single part (or all visible parts of a file) as its own .yft/.ydr/.ydd (other parts are emptied), add it to the pack or save it. Add new files into any folder of the pack; remove or replace files; load a .yft into the pack.
- "Free move" (✋): drag the part with the finger in every view; the old Move/Rotate/Scale gizmo stays.
- Colours and stickers are baked into the part's own UV area of the game texture and written back to the .ytd on save (same size/format/mips). Texture import: "โหลดพื้นผิวเสริม (.ytd)".
- Tests: export / delete / paint / ytd / write / mods (see test/).
- Not verified: the UI in a real browser; .ydr/.ydd/other-tool YFT files from real mods (only the sample bike was available); loading the saved files inside GTA V. NG-encrypted RPF and Enhanced/Gen9 files are not supported.
- Credits: © 2026 Momday, developed with Claude (Anthropic). See LICENSE. Source code on a public site can always be viewed by visitors; the notice is legal, not technical protection.

# v0.9.0 — game textures
- `ytd.js`: reads .ytd texture dictionaries (A8R8G8B8, A8, DXT1/3/5; level 0). `yft.js` now resolves shader -> DiffuseSampler texture name per part; `project.textureProvider` finds the texture in the .ytd files of the opened RPF. Verified on the sample dlc.rpf: 95/95 parts of the bike resolve to a decodable texture, decoded images checked by eye.
- Parts are labelled with their texture name, e.g. "wave125s_mds · part_12 [hh]". Painting a part replaces its game texture; "↺ คืนพื้นผิวจากเกม" restores it.
- Tests: `DLC=dlc.rpf node test/ytd.test.mjs`
- Not done: normal/spec/dirt maps, transparency, NG/BC7/ATI formats, writing textures back, mipmaps from file (GPU mipmaps used). UI still not run in a real browser by the author.

# v0.8.0 — deletions are saved into dlc.rpf
- 🗑 delete on a part is written into the .yft when you press Save: every index of that geometry becomes 0 (degenerate, invisible triangles); sizes/pointers/flags untouched. The paired `_hi.yft` is edited too when it has the same part count. Undo before saving restores the original (file stays byte-identical to the source when nothing is deleted).
- `edit.js` (deleteGeoms), `project.js` (applyDeletions, derived files), `rpf.js` (deflateRaw: native CompressionStream or pure-JS LZ77+dynamic Huffman; 25 MB YFT -> 13.4 MB).
- Tests: `DLC=dlc.rpf node test/delete.test.mjs`, `YFT=file.yft node test/deflate.test.mjs`
- Verified only by re-reading the saved dlc.rpf with this project's own reader. NOT tested inside GTA V. Keep a backup of the original dlc.rpf.
- Only the high LOD is edited (the sample files only have high). Move/rotate/scale/colour/decal are still view-only.

# v0.7.0 — Momday
- Renamed to Momday, blue theme, new layout (floating tool dock, 4 viewports, side panel).
- Tap a part: popup with editable name, colour palette, move/rotate/scale, image decal, hide, delete (delete is undoable).
- "➕ อะไหล่": add/remove extra .yft from the RPF (mods such as engine_1, frame_1, forksl_1, swingarm_1 are separate files and are NOT auto-loaded) or from local files (.yft/.glb/.obj/.stl). Parts are grouped per file in the Scene tab.
- Colour tab: palette + custom colour, apply to part / group / whole vehicle, roughness/metalness, image decal using the part's UVs.
- Tests: `DLC=dlc.rpf node test/mods.test.mjs` (all 7 YFTs in the sample dlc.rpf parse; vertices match their bounds).
- Not done: real game colours/textures (.ytd + shader mapping), real part names, writing edits back into YFT. UI not run in a real browser by the author.

# v0.6.0 — landscape Dex-style UI
- Landscape layout: left tool bar (Select/Move/Rotate/Scale/Hide/Material), 4 viewports (Perspective + Top/Front/Left) on one canvas, right panel (Scene/Transform/Material/Files/Save). ⤢ maximises a viewport; "มุมมอง" toggles 4 views / 1 view.
- Fixed: the start overlay used display:flex and ignored the `hidden` attribute, so it covered the model (bug in v0.5.0). `[hidden]{display:none!important}` added.
- Added pure-JS inflate fallback (browsers without DecompressionStream('deflate-raw')). Errors are now shown permanently in the status bar and the Files tab.
- Move in Top/Front/Left: 1 finger drag on the selected part. Transform tab: numeric position/rotation/scale. Not saved into YFT yet.
- Tests: `YFT=file.yft node test/inflate.test.mjs`
- Not verified: the UI has never been run in a real browser by the author (no browser/three.js available in the build sandbox).

# v0.5.0 — new mobile UI
- Whole UI rewritten: full-screen viewport + bottom sheet with 4 tabs (ไฟล์ / ชิ้นส่วน / แก้ไข / ส่งออก). Opening a .rpf scans nested RPFs, lists every .yft and opens the first car automatically.
- Save as dlc.rpf (`rpf.js` buildRpf/exportArchive, `project.js`): unedited archive is written back byte-identical to the original (verified on a real 38 MB dlc.rpf). Files you "replace" in the Files tab (also inside nested RPFs) are written into the new dlc.rpf. Output is unencrypted (NONE/OPEN).
- Tests: `DLC=dlc.rpf node test/write.test.mjs`, `YFT=file.yft node test/yft.test.mjs`, `node test/rpf.test.mjs`
- NOT done: writing part moves/rotations/colours back into the YFT, textures (.ytd), skeleton/child parts. The UI itself has not been run in a real browser by the author — only the logic modules were tested in Node.

# GTA V Model Studio — v0.4 prototype

## Added in v0.4
- `yft.js`: reads geometry from a GTA V (legacy, RSC7 v162) fragment: position / normal / uv0, all 4 LODs. Verified on a real YFT (wave125s_mds.yft, 95 parts, 363,852 vertices): every vertex lies inside the bounds stored in the file and no index is out of range.
- RPF tab: "ดู 3D" button on .yft entries; .yft files can also be opened directly with "เปิดโมเดล".
- RPF7 magic byte order fixed (v0.3.4), verified on a real dlc.rpf incl. nested RPFs.
- Test: `YFT=file.yft node test/yft.test.mjs`

## Still NOT done
- Textures (.ytd decode + shader -> texture mapping), skeleton/bones, fragment child parts (wheels, doors), .ydr/.ydd
- Writing YFT/RPF back for use in GTA V

## Added in v0.3
- `rpf.js`: RPF7 reader — TOC/directory tree, extract binary + resource entries, deflate, AES-256 (16 rounds, user-supplied key), nested RPF, RSC7 header/flags/decompress
- RPF tab: browse/filter files, open nested RPF, save any file out, show RSC7 info. AES key is imported by you (32-byte file or 64 hex chars), stored only in this browser's localStorage. No keys are bundled.
- Tests: `node test/rpf.test.mjs` (Node 18+). AES is checked against OpenSSL. RPF layout is checked against a synthetic archive built from the same spec, NOT yet against a real GTA V .rpf.

## Still NOT done
- NG-encrypted RPF (throws a clear error), writing/repacking RPF
- YDR/YFT/YDD/YTD geometry & texture decoding (needs a real sample to verify offsets)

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
