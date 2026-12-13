# v0.20.2 — 🧍 ท่านั่ง panel no longer covers the model
- The panel is now small (max 360 px wide, left side, semi-transparent), X / Y / Z are on ONE row, and it has **▾ ย่อ** (collapses to a one-line strip so the bike is fully visible; ▴ expands) and a **draggable header** (drag the title bar to move it anywhere). The long hint / note text was shortened. Dragging the coloured points on the bike still works while it is collapsed.

# v0.20.1 — wheelie fix: the head of the bike now stays with the rider
- Cause: SA keeps the whole front end under one frame (`forks_front`), and every vertex of it was skinned to the donor's `forks_l`. `forks_l` is the bone that slides down with the front suspension, so in a wheelie (suspension fully extended) the handlebars / headlight / cowl were pulled down with the wheel, away from the rider's hands (the grips are on `handlebars`).
- Now (`sa2yft.splitFrontEnd`, run after the wheel fit): triangles of the front-end groups above the wheel (cut = min(wheel centre + 1.25 × wheel radius, 60 % of the way to the handlebar bone)) get the new tag `H` -> donor bone `handlebars` (steers, does not follow the suspension). Lower fork + fender stay on `forks_l`. Only when the donor has `wheel_lf`, `forks_l` and `handlebars` (both bundled donors do). The result list says how many triangles went up / down.
- Costs at most one extra slot per front-end material (the app already welds harder when slots run short).
- NOT verified in the game (no SA sample / runner here): please test a wheelie. If the cut is too low / high tell me where the head is cut.

# v0.20.0 — 🧍 ท่านั่ง (riding pose)
- New header button **🧍 ท่านั่ง** opens a floating panel (the 3D view stays usable; ✕ ปิด hides it and you can go on editing — the values you set are kept). It shows coloured points on the car: seat (orange), handlebar grips (blue), foot pegs (green, only if the car has them) and a simple rider figure drawn from them (arm reach hint). Drag a point, or pick it in the panel and nudge X/Y/Z with − / + (0.5 / 1 / 5 cm) or type cm. ↺ คืนค่า, ✓ ใช้กับรถ (writes the main .yft and its `_hi.yft`, then it is listed in the save tab), 💾 บันทึก (apply + save dlc.rpf).
- How it works (`pose.js`): the seat / grip positions are bones of the .yft skeleton (`seat_f`, `seat_r`, `hbgrip_l`, `hbgrip_r`; cars: `seat_dside_f` …). A bone's translation lives in 3 places — BoneData (+0x10), the local-matrix array (skeleton +0x30, translation row +0x30) and the inverse object-matrix array (skeleton +0x28, translation row = −T·Rᵀ) — all three are patched, only leaf bones are accepted, nothing changes size (the file is just re-compressed). `test/pose.test.mjs` on the real car: the matrices of all 79 bones agree with the file (worst error 4e-4), an edit changes 55 bytes in exactly those places, every other bone and the materials are identical, a bone with children is refused.
- NOT verified in the game: the game's rider animation decides legs/feet and how far the hands reach; the panel only moves the seat / grip / peg bones. The rider figure is a guide, not the game's ped.

# v0.19.0 — pictures instead of a .txd now colour the car, edit a picture right on the part's texture sheet, pattern ("ลาย") removed
- **Pictures instead of a .txd (the car stayed white in the game):** `prepareSa` decided which materials have a texture from the .txd only, so with no .txd every textured material became a solid colour and the pictures were never looked at. Now the pictures are turned into texture-dictionary entries of the same shape `parseTxd` gives (`sa2yft.imagesToTxd / mergeTxd`) *before* conversion: the same path as a real .txd.
- **Automatic picture ↔ texture-name matching** (`sa2yft.autoMatchImages`): same name (case / extension / punctuation ignored) → similar name (contains / ≤2 typos) → the only picture and the only texture left. Used by the preview, the converter and the SA dialog (which lists what was matched and lets you pair the rest by hand). `test/automatch.test.mjs`.
- **Sheet 🎨 พื้นผิว is now the editor:** ➕ เพิ่มรูป keeps the sheet open; the preview shows the part's UV area (dashed box) and the picture's frame (blue); drag the preview to move; buttons ▣ ยืดเต็มพื้นที่ / ▤ เต็ม (ไม่ยืด) / ▢ พอดี, sliders size / rotate / stretch width / stretch height. `paint.stamp` got `sx/sy` (stretch) and averages n×n taps when a big picture is shrunk (no jagged edges). `test/stamp.test.mjs`.
- **Removed:** the app-only pattern system (🖼 ลาย, ลบลาย, ซ้ำลาย): less detailed than the baked stickers and not saved to the game.
- **Resolution in the game:** the conversion result now lists, per car, how many textures are at full source size / stored uncompressed / reduced because the donor's slots are small (with name and sizes), and warns when the mesh had to be welded so hard that the UV grid dropped below 1/128 (that smears decals). Donor slot sizes and the vertex budget are the real limits: a 3264×1632 picture still becomes 1632×816 in a donor whose biggest slot is ~2.5 MB.
- Not verified: in a browser (only fake DOM + Node tests) and in the game; no sample SA .dff/.txd was available, so `prepareSa` with pictures was not run end to end.

# v0.18.0 — page no longer reloads on 🖼 พื้นผิว, sharper converted textures, tap a part → 🎨 พื้นผิว, SA pictures can be tied to any texture name, materials list
- **Crash fix (🖼 พื้นผิว reloaded the page on a phone):** the dialog re-read and re-inflated the whole .ytd once per texture, all at the same time (51 textures: ~2.4 GB peak, 12.8 s in Node). Now one read (`texman.thumbnails`), thumbnails decoded one after another, and only the .ytd that is shown is scanned (no more reading every model of the pack): +93 MB, 0.8 s. `test/texui.test.mjs` runs the dialog on a fake DOM against a real pack.
- **Sharper textures in the game:** (1) DXT block encoder rewritten (principal-axis endpoints + 3 rounds of least-squares refinement; the old min/max box smeared gradients and thin lines): real textures equal or +2…5 dB, a detailed synthetic texture 31.8 → 42.4 dB. (2) Converted pictures / BGRA textures are no longer encoded before they know their slot: each takes the sharpest version its donor slot allows — highest resolution first, and **uncompressed BGRA** when a free slot is big enough (pass 2 moves it there). `texconv.bestFitTexture / lazyTex`, `sa2yft.fillDonorYtd`; `test/bestfit.test.mjs`. Limit that remains: slot sizes of the donor — a 3264×1632 picture still ends up 1632×816.
- **Tap a part → 🎨 พื้นผิว:** a sheet with the part's own texture area (preview) and ➕ เพิ่มรูป / ✏️ แก้ไข / ⬜ ลบ (paint over) / ↺ คืนพื้นผิวเดิม / ⬇ ถอดเป็นรูป / 💾 บันทึกลง dlc.rpf. ➕ puts the picture in the middle of the part's UV area at once; a bar on the 3D view gives size / rotate / remove / done; drag on the part to move. Same sticker entries as before, so Save bakes them into the car's own .ytd (`test/bakedxt.test.mjs` bakes colour + picture into real DXT1/DXT5 textures and reads them back).
- The old **🖼 ลาย** (pattern) only exists in the app: it is now labelled so, warns when used and is listed as "not saved" in the save tab.
- **SA converter:** (1) "ดูโมเดล" ignored the added pictures (that is why the car stayed grey) — fixed (`buildSa(…, images)`). (2) New list "พื้นผิวที่ .dff ต้องการแต่ .txd ไม่มี": tie any added picture (or a picture from the device) to each texture name — file names no longer have to match.
- **🧩 วัสดุ (shader) list** in the 🖼 พื้นผิว dialog: every shader of the model with its name (`vehicle_paint2`, `vehicle_tire`, `vehicle_lightsemissive` …), its kind and the textures it uses (tap a name to jump to that texture's card). Read-only: changing a shader, emissive, adding a material or the body-paint colour are NOT implemented (they need yft shader rewriting that could not be verified in the game).
- Not verified: in a browser (only a fake DOM) and in the game.

# v0.17.0 — texture manager (🖼 พื้นผิว): take textures out, put new pictures in, add the ones a part asks for
- New top-bar button "🖼 พื้นผิว": pick a .ytd of the opened pack, see every texture (thumbnail, size, format, used by a model or not) and: ⬇ export as PNG • 🖼 replace with a picture (resized to the old size, same mip count, so it always fits the slot and the UVs keep working) • 🎨 make it a plain colour (this is "removing" a texture: the name stays valid for the shaders) • ➕ add a picture under a name a model asks for but no .ytd has (it takes a slot nobody uses).
- Edits go through `project.replace`, so 💾 บันทึก writes them into the .rpf; sticker / paint baking is applied on top of them.
- Core: `texman.js` (listTextures, textureRgba, replaceTexture, solidTexture, addTexture, yftTextureNames), UI `texui.js`; tests `test/texman.test.mjs` + a fake-DOM smoke test of the dialog.
- Names that live in the game's shared textures (vehicle_generic_*) are listed as "not needed".

# v0.16.0 — more donors, in-game names, textures that always fit, pictures as textures, cleaner SA parts
- Why some converted cars would not spawn (found in the pack you sent): its .ytd had been built from scratch because the textures (3264x3264 / 1280x1280 photos) did not fit the donor's texture slots, and the runner rejects from-scratch dictionaries. Now textures are capped at 1024 and, if no free donor slot is big enough, the next smaller mip is used (exact: the mip is already in the chain). There is no silent fallback to the from-scratch builder any more.
- Pictures as textures: "เพิ่มรูปเป็นพื้นผิว" (png/jpg, several at once). The file name is the texture name used in the .dff; a picture overrides the same-named texture of the .txd. Pictures become DXT1 (DXT5 with transparency) with mips (`texconv.js`, `paint.encodeLevels`).
- Uncompressed textures of a .txd are compressed to DXT the same way (they used to become huge BGRA textures).
- Too many textures for the donor's slots (Giorno has 25): similar solid colours are merged, then the least used textures become their average colour (`limitTextures`).
- Unnecessary SA parts are dropped: *_vlo / *_lo / *_dam / *_lodN / extraN frames and exact duplicate meshes; the result lists what was removed.
- Names in game: every language's global.gxt2 gets a label for the new model name with the name you typed (`gxt2.js`; Latin text only, Thai is not in the game font). The Giorno donor carries the language tables copied from the Wave donor.
- Donors: + Honda Giorno 125 (automatic scooter, `donor/scooter_giorno.rpf`, 2.2 MB). "อัตโนมัติ" picks, among donors of the right kind, the one whose wheelbase needs the least scaling.
- txd that cannot be read: the message now says to convert it or add its pictures with the new button (the format in your screenshot, rf=0x58440000, is not D3D8/D3D9 — send the file to add it).
- Tests: test/gxt2.test.mjs; ytdfill / inline / paintbake still pass with the slim donor.

# v0.15.0 — slim bundled donor (fits GitHub's 25 MB upload limit), donor registry, car parts, sticker drag
- The bundled donor is now `donor/bike_wave.rpf` (2.9 MB instead of 38 MB): the Wave pack with the old high-LOD geometry buffers zeroed (`stripDonorYft`, slot 0 is kept because its triangle winding decides whether SA faces are flipped) and every texture the donor's shaders do not reference by name zeroed (`stripDonorYtd`). Converting from it gives byte-identical .yft output to converting from the full donor (checked). Delete the old `donor/wave125s_mds.rpf` from the repo.
- Donor registry (`donors.js`): built-in bike donor + any dlc.rpf the user adds once with "เพิ่มรถฐานของฉัน" (kept in IndexedDB). "อัตโนมัติ" picks the donor by vehicle kind (SA wheel frames: 2 = bike, 4 = car; donor wheel bones decide the donor's kind). A car needs a car donor (none bundled yet).
- Cars: SA door_lf/rf/lr/rr, bonnet, boot, bump_front/rear dummies are skinned to the donor bones door_dside_f / door_pside_f / door_dside_r / door_pside_r / bonnet / boot / bumper_f / bumper_r when the donor has them (untested: no car donor yet).
- Editor: a placed sticker can be dragged; painting a part that has no game texture now says it is preview-only. `test/paintbake.test.mjs`: paint + sticker baked into the converted car's own texture keep the .ytd structure.

# v0.14.0 — SA conversion: spinning wheels, fitted to the donor, sharper stickers
- Runner results: v0.13.2 spawns (full model); stickers were soft.
- Wheels: SA frames named wheel_front / wheel_rear (or wheel_lf/rf/lb/rb/lr/rr, also *_dummy) and everything below them are tagged; their vertices are skinned (blend index, byte 2) to the donor's wheel bones `wheel_lf` / `wheel_lr` (...`rf`/`rr`), so the game spins them. Parts under `forks_front` follow the donor's `forks_l` bone (steering/suspension). Everything else stays on the chassis bone.
- Fit: the SA model is scaled / pitched / shifted (y-z plane) so its wheel centres land exactly on the donor's wheel bones (NRG-500: scale 1.029, 2.3 deg) -> rider seat and ground contact line up with the donor's skeleton. Read from the donor skeleton by bone name (`readSkeleton`).
- Stickers: vertices are only welded when their uv lies in the same 1/128 cell (was 1/32). If the target cannot be reached the grid is coarsened step by step (128 -> 48 -> 16 -> 4).
- `test/inline.test.mjs` also checks the blend indices (wheel bones receive vertices).

# v0.13.2 — SA conversion: the .ytd is the donor's own dictionary with the new textures dropped into its slots
- Runner results: v4 yft + a freshly built .ytd failed; the same yft with the donor's .ytd spawned (T1/T2); even the donor yft with our built .ytd hung (P1) -> the from-scratch .ytd builder is not accepted by the runner, whatever the content (solid colours: error, DXT: hang).
- `fillDonorYtd` (sa2yft.js): keeps the donor .ytd byte-for-byte (flags, page layout, structure, other textures) and puts each new texture into a donor slot big enough for it (data, size, format, mips, name), then re-sorts the hash / pointer arrays. `buildSaYtd(txd, names, donorYtd)` falls back to the old builder only if it does not fit.
- Test: `DLC=... DFF=... TXD=... node test/ytdfill.test.mjs`.

# v0.13.0 — SA conversion: shader blocks keep their full size, built-in donor car, one-tap convert
- Test results from the runner: geometry-only pack spawned the bike; shaders-only pack gave "Invalid fixup ... 0x7015560005". So the cloned shaders were the problem.
- Cause: a shader's parameter block is `ParameterDataSize` bytes (u16 at shader+0x16: 592 for 17 params) — more than params + hashes (548). Clones only reserved 548, so the next object (e.g. the next clone's texture stub) sat inside the range the game writes runtime pointers into -> heap address in a stub name pointer -> fatal fixup. Now the full size is reserved and zero-filled.
- `test/inline.test.mjs` checks that no shader object, parameter block (full size), texture stub or buffer overlaps another.
- App: the SA dialog now needs only a .dff and a .txd. The donor car (Honda Wave 125S pack, `donor/wave125s_mds.rpf`) is bundled and loaded on demand; opening another dlc.rpf as donor is still possible from the drop-down.

# v0.12.4 — diagnostics
- `convertToYft(..., {mode})`: 'full' (default), 'shadersOnly' (donor geometry untouched, clones placed in zero gaps outside the geometry buffers) and 'geomOnly' (new geometry, donor shaders / textures untouched). Used to find which part of a converted .yft makes the game hang.

# v0.12.3 — SA conversion: every slot keeps its own vertex declaration (fix: "Invalid fixup, address 0x128b20007 is neither virtual nor physical")
- Cause: the donor has one 16-byte vertex declaration per geometry slot (95 distinct pointers). The converter pointed all slots at ONE declaration, the same "object referenced several times" mistake as the texture stubs in v0.12.2.
- Now each slot keeps its own declaration and gets the donor layout copied into it in place.
- `test/inline.test.mjs` also checks that no pointer in the geometry / vertex-buffer / index-buffer structs is shared and that the counts and pointers stored in those structs agree.

# v0.12.2 — SA conversion: every cloned shader now owns ALL its texture stubs (fix: "Fatal Error: Resource 'nrg500': Invalid fixup, address 0x7014d29b40 is neither virtual nor physical")
- Cause (from the runner's error message): the donor's vehicle_mesh shader has 4 texture slots (diffuse/normal/spec/...), each with its OWN 0x80-byte stub. The converter cloned only the diffuse stub; the other slots of every clone kept pointing at the donor's stubs, so one stub was referenced by dozens of shaders and the game fixed its name pointer up many times -> an already fixed (host) address -> fatal error. (Also affected v0.12.0.)
- Now each clone copies every texture stub (and its name string) for all texture slots.
- Test: `test/inline.test.mjs` now asserts that no shader / parameter block / texture stub / name is referenced twice (verified: fails on v0.12.1 code, passes now).
- `convertToYft(..., {maxVertices})` caps the vertex count (for testing / memory).

# v0.12.1 — SA conversion: keep everything in the system segment (fix: game freezes when the converted car is spawned)
- Finding: the working donor (wave125s_mds) keeps ALL geometry in the system segment (graphics segment = 0, pages 256 KB-1 MB). v0.12.0 wrote the new buffers into a new graphics (physical) segment with 8 MB pages: 67 MB uncompressed, a layout no working mod of this runner has. That is the most likely cause of the freeze on spawn (this runner also rejected pointer layouts it did not expect, e.g. the pcx160 fixup error).
- Now, when the donor has no graphics segment, `sa2yft.writeYft` writes the new vertex/index buffers into the space of the donor's old buffers (same file size, same RSC flags, same PagesInfo, nothing in 0x6xxxxxxx). Every buffer stays inside one 256 KB page like the donor's own buffers. Chunks are sized to the donor's vertex stride (68 B -> ~3.3k vertices) and the weld target is derived from the donor's free space and slot count instead of a fixed 330,000 (NRG-500: 594,881 -> 251,974 vertices, 90 of 95 slots).
- Spare slots no longer point at old space that has been reused: each gets a one-triangle degenerate buffer.
- Donors that DO have a graphics segment still use the old path (unchanged).
- `probeBase()` reads slots / stride / free space; the retry loop in `convertToYft` also handles: too many chunks for the donor's slots, no room for the buffers, 16 MB limit.
- Test: `DLC=dlc.rpf DFF=x.dff TXD=x.txd node test/inline.test.mjs` (flags identical to donor, graphics 0, every buffer inside a 256 KB page, no overlaps, indices in range). `test/sa2yft.test.mjs` checks the old physical layout and now exits early for inline donors.
- NOT verified: loading in GTA V / the runner (no game in the build sandbox). The structure now matches what the working donor does; if it still freezes, send the new dlc.rpf result + what happens.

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
