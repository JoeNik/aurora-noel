# CHANGES_MUSE

## Task 21. Premium photo frames and accurate opened artwork

- Ready for owner deployment as a buildable frame milestone. The default fine-gold frame now has a deep bevel, brighter moving metal highlights, and a generous warm mat. Floating, obsidian lacquer, Polaroid, and satin-silver styles have distinct profile widths, depth, and finishes.
- The owner confirmed the crop and clean white edges on the opened photo. The remaining grey centre came from the transparent radial shadow mesh, which Three.js draws after opaque artwork when the card is promoted with depth testing disabled. The shadow is hidden while a card is opened or used in film and returns on demotion. Opened artwork remains unlit, tone-mapping-free, fog-free, and sRGB.
- Added `tools/check-photo-crop.mjs` to compare the editor/album CSS crop against the vertically flipped WebGL source region across all shapes, common zooms and offsets, and oriented image ratios. The current crop path creates an identically cropped canvas texture from the decoded browser image.
- `npm run build` passes at this milestone. The updated frame appearance still needs owner review on the real GPU.
- MILESTONE 1 ready: five frame styles now use materially distinct bevelled profiles, clean mats, and fine metal inlays while preserving the owner-confirmed photo crop and exposure. Build and all four checkers pass.
- MILESTONE 2 ready: film cards now travel farther from the edge, animate position and scale with a softer underdamped spring, and fit their full styled border inside the live camera viewport. Film shadows are disabled so transparent sorting cannot cover any photo. Build and all four checkers pass.
- MILESTONE 3 ready: film lighting brings back colored light ribbons, a gathering comet head, lens flare, a timed spark burst, and a lingering helix trail around the forming tree. The blessing is revealed with a scripted handwriting mask. Build and all four checkers pass.
- MILESTONE 4 ready: film pose data now specifies distinct positions, movement, rotations, depth, and card count for the lantern memory, orbital trio, product pair, kinetic quartet, and constellation. Build and all four checkers pass.
- MILESTONE 5 ready: photo navigation controls remain visible for touch and coarse-pointer devices. Build and all four checkers pass.
- MILESTONE 6 ready: a pinch edge closes an already-open photo, and closing anchors the card at its displayed position instead of sending it back through the tree. Film shadows remain disabled. Build and all four checkers pass.
- MILESTONE 7 ready: video export retains 1920×1080 landscape defaults, named opening/closing cards, recorder capability checks, and user-visible capture/encoding/data failure notices. Build and all four checkers pass.

## Task 21. Film atmosphere and viewport-aware staging

- Reintroduced a traveling spring entrance for film photos with synchronized position and scale, a gentle overshoot, and an exit that recedes along a light trail. A three-ribbon gold, crimson, and silver opening now gathers into a brief lens flare and spark burst in the film timeline, including video export.
- Expanded the five staging ideas into a floating lantern-memory, orbiting trio, two-card product gallery, tilted kinetic quartet, and a deeper constellation. The film clock lets the opening gather resolve before the first photo entrance. Camera distance increases on narrow aspect ratios, and frame projection clamps the full border into the viewport.
- Touch/coarse-pointer devices keep previous/next photo controls visible. The transparent shadow plane is hidden for opened and film cards to prevent transparent sorting from painting its radial centre over the artwork.
- Fresh software-rendered wide and square captures are in `tools/shots/`. The wide opening and held shots remain visually underwhelming in some styles, and the sparse software-rendered timeline still reports edge/control intersections and intermittent missing photos. The custom spark/comet opening is difficult to judge from the normal 9/22/35-second captures. Capture 0.5s, 1.8s, 2.4s, and 4s after starting each style at both sizes to review the gathering, flare, and first photo entrance. The machine renderer stays below 1 fps, so spring quality and metal highlights need owner real-GPU review.
- `node tools/check-film-choreography.mjs`, `node tools/check-source-bindings.mjs`, `node tools/check-photo-crop.mjs`, and `npm run build` pass. The source-binding and crop checks also pass for the frame milestone.

## A. Photo exposure and bloom isolation

- Gallery cards render in layer 1 after the bloom composer output in both regular and `?lite` rendering. Scene depth is rendered first, then a camera-facing vignette and the gallery, so cards remain depth-tested against the tree while never entering bloom.
- Photo textures keep sRGB color space and use an unlit, tone-mapping-disabled material with no emissive or bloom contribution. Cream mats and physical frame materials render in the non-bloom pass.

## B. Stable card interaction

- Automatic showcase changes selection without flipping the card. A user click or pinch plays one flip per card. Hover jitter is damped and selection has a stable anchor.
- Showcase pauses only for pointer drag, click, wheel, or a pinch gesture. Pointer movement alone no longer resets its timer. Paused photo rotation resumes after the interaction timeout.
- Frames, mats, and photo planes use stepped z offsets, polygon offsets, and separated geometry.

## C. Premium responsive frames

- Gallery frames now use a stepped metallic outer moulding, dark inner fillet, lit off-white mat, recessed aspect-matched photo, and a soft radial contact shadow. The photo’s original aspect ratio determines the full frame geometry.
- Added persisted 香槟金, 极简白, 黑金, and 玫瑰金 styles under 相框样式.
- Selected photos move in front of the tree, scale up while preserving aspect ratio, and face the camera.

## D. Unlimited albums

- Removed upload caps, truncation and cleanup of older IndexedDB photos, the album count limit, and gift-photo truncation. Existing per-photo deletion and empty-album behavior remain.
- Photos distribute around the tree with gently reducing home scale as the album grows.

## E. 氛围大片 director mode

- Added a prominent toolbar entry and on-screen pause, next, exit, scene duration, photo duration, preset selection, and music controls. UI panels fade during playback and controls auto-hide.
- Director mode moves the camera through eased wide, orbit-like, low, top, and pull-back shots, cross-fades preset sky and light colors, alternates tree and stardust modes, and presents photos in the central hero position with a WebGL vignette. Empty albums continue as scene-only films.
- Director preferences persist in local storage. Director playback is implemented in the same scene controller used by regular viewing and export.

## F. Video export

- Added a standalone 导出视频 toolbar entry and panel with duration, custom duration, landscape/portrait/square/window dimensions, 30/60 fps, current/preset/director/all-preset content, music, progress, cancellation, and descriptive filenames.
- Export temporarily resizes the renderer, composer, sky, and camera, then restores their prior dimensions and pixel ratio. Recording prefers MP4, then WebM VP9/VP8, and requests a 16 Mbps video bitrate. Music is mixed through Web Audio into a MediaStreamDestination.
- Capture API or codec failures display a browser support message.

## G. Preserved workflows

- `?lite`, hand pinch interaction, gift viewing, existing presets, and the floating-with-tree option remain connected to the updated gallery and renderer.

## Round 3. Per-photo position adjustment

- Added an album action to open a crop editor with pan by mouse or touch, slider and wheel zoom, touch pinch zoom, frame shape selection, reset, and completion controls.
- Per-photo offset, zoom, and shape are stored with the existing IndexedDB photo record. Older records default to the original aspect ratio with a centered 1× crop.
- The selected shape updates the 3D frame and album thumbnail. The image uses cover-fit texture coordinates with bounded offsets, preserving its proportions without exposing empty frame area.
- Gift sharing remains unchanged because the current share payload only carries photo names and image data. The backend contract has no per-photo metadata field.
- `npm run build` passes. `git diff --check` reports no whitespace errors. Interactive browser testing was unavailable.

## Verification

- `npm run build` passes and `git diff --check` reports no whitespace errors.
- No real browser was available. Bloom isolation, visual frame quality, large photo legibility, hand gestures, gift playback, director timing, MediaRecorder codecs/audio, and export resizing have not been interactively verified.
- The production build retains Vite's large scene chunk advisory.

## Round 4. Stable photo viewing and director film controls

- Replaced hover-driven selection and card flipping with in-place hover highlighting, clean same-card click/tap opening, persistent open state, empty-space/Esc close, keyboard and on-screen photo navigation, and hand-pinch open behavior. Open previews fit within 46% of the viewport bounds and director previews sit beside the tree.
- Rebuilt the frames around thin satin profiles, restrained materials, subtle shadows, five persisted styles, a frameless rounded-photo mask, and simpler gold-line album thumbnails.
- Director playback now starts from a setup panel with film style, pace, photo and scene timing, preset selection and shuffle, photo visibility, and music settings. Playback exposes pause, previous/next scene, pace, setup, and exit controls. Export uses director settings and exposes film style and pace.
- Added routed, curved golden-particle travel from the tree to alternating beside-tree photo positions, arrival sparkles, photo scale/opacity entrance, and a return-to-tree particle dissolve. Director photos remain bounded to 46% of the viewport and use a narrower width limit to preserve the tree composition.
- Film styles now use distinct camera movement, shot order, hero-photo frequency, and card-route motion. The gentle style adds a push toward the treetop with a warm flare. Garland lights carry an upward twinkle wave that follows the audio level, with a gentle autonomous wave while idle. Dense, slower snow and drifting foreground fireflies add depth.
- Film-only state is cleared on pause/exit, including card opacity, flare, garland, snow speed, bokeh visibility, and camera/light/preset state. Particle geometry and uniforms are reused, with reduced counts under `?lite`.
- `npm run build` passes. The runtime scene was traced for shader input bounds, allocations, and restoration paths. Browser visuals remain unverified in this environment.
- `npm run build` passes. Browser visuals and interactions remain unverified in this environment.

## Round 5. Film routes, rotated photo placement, and atmosphere

- Film preview placement is converted from camera world space into the gallery parent's local space, and its particle trail endpoints now follow the same local-to-world transform. This keeps the photo and trail aligned while the tree rotates.
- Added separate orbiting, spiraling, quick-sweep, and restrained product-window card routes, with style-specific hero placement, motion, and sizing. Fixed the director loop's style initialization order, which previously accessed the style before declaration.
- Increased warm key and green rim lighting, softened and broadened bloom, and introduced cool-to-warm variation in drifting magic particles for a richer everyday scene.
- `npm run build` passes. Screenshot verification and the requested interaction checks could not be completed because the supplied headless Chromium exits during startup with `sandbox_host_linux.cc:41 ... Operation not permitted`. No screenshot-based visual review was possible.

## Round 6. Focused photo viewing and cinematic staging

- Reviewed the owner-supplied `sheet5.jpg`, everyday scene, rotated photo opens, and film frames. Opened photos are now centered in screen space, the greeting and dock recede while a photo is open, and navigation controls gain contrast.
- Film hero cards are aspect-aware and clamped inside the camera frustum through entry, hold, and exit. Every film style now has its own gentle orbit, shop-window drift, rhythmic sweep, or spiral movement while the tree remains in frame. The camera is kept at a wide composition distance.
- Reduced the broad garland and topper glare, shifted foreground magic dust into depth so it does not obscure the tree, and increased the film control bar's resting contrast.
- Updated `tools/shot.mjs` to capture the everyday scene, three rotated opens in sequence, all five film styles, and the post-exit scene. It retains the `?debug` hook and reports open-card screen positions.
- `npm run build` and `git diff --check` pass. The updated screenshots have not yet been rendered. Please capture `01-scene`, `10-open`, `11-open`, `12-open`, `20-gentle`, `21-orbit`, `22-product`, `23-fast`, `24-dream`, and `30-after-exit` to review the changes.

## Round 7. Tree-first film staging and controlled highlights

- Reviewed the supplied `sheet7.jpg` and film frames. Kept hero cards clearly beside the tree through the held portion of each transition, with the screen-space clamp now using projected coordinates. Product-window and dream styles stage a secondary small photo opposite the main hero, while gentle, orbit, and fast-cut styles use distinct side positions, tilt, and pacing motion.
- Reduced particle burst brightness and point growth in the tree shader. Director scene changes now trigger a brief, shallow particle expansion, and film bloom is capped to preserve warm detail in the tree and garland.
- Restored and verified the `pitch` quaternion declaration alongside the other reusable transform vectors. The `?debug` hook, `tools/shot.mjs`, and `tools/film.mjs` remain available.
- `npm run build` and `git diff --check` pass. Next screenshots should include `01-scene.png`, `20-gentle.png`, `21-orbit.png`, `22-product.png`, `23-fast.png`, and `24-dream.png`, with `tools/film.mjs` capturing the particle-burst scene around 15 seconds.

## Round 8. Film scope, dream playback, and controls

- Moved the active side value to the film frame scope and reviewed the hold, facing, trail, and companion branches for block-local value leaks. The `pitch` and depth-axis quaternions are declared with the shared frame transforms.
- Dream style now reaches a photo slot earlier. Film preset transitions no longer regenerate the tree particle cloud every scene, avoiding a large CPU allocation during playback. Preset sky, light, camera, and bloom transitions remain active.
- Added a per-film option for the blessing/name title and an animated, scene-timed film title card. Added direct 导出视频 access to the playback controls and made the dock entry select film export when playback is active. Exported links are attached briefly to the document before download activation.
- Hand pinch confirmation and hysteresis are more forgiving. Gallery opening now responds once per pinch edge. Each new open-palm or pinch bloom selects one of four particle-flow patterns.
- `npm run build` passes. Browser verification of dream smoothness, gesture reliability, export codecs/download, and title timing remains outstanding.

## Round 9. Clearer video exports and tree photo ornaments

- Reviewed export capture settings. Video capture already resized the canvas and composer to the requested output dimensions, but used pixel ratio 1, retained broad bloom, and encoded at 16 Mbps. Kept native output dimensions, tightened bloom during capture, and raised the recording bitrate to 32 Mbps at 30 fps or 48 Mbps at 60 fps for clearer detail and framed photos.
- Added a scene-rendered opening and closing title treatment with the saved name and blessing. The opening fades into the film and the closing darkens the scene and fades out over the final seconds.
- Hung up to three of the first album photos as small gold-hung ornaments on the tree. They remain part of the normal clickable gallery and keep their normal open-photo behavior.
- `npm run build` passes. Actual recorded sharpness, title timing in exported files, and the tree ornaments' rendered balance could not be verified in this environment.

## Round 10. Gallery visibility, opening depth, and film coverage

- Declared the gallery's `TAU` constant locally. Raised ordinary floating-card scale to at least 0.82 and preserved ornament scale while recomputing album scales. The first two photos hang on the tree, with the rest returning to the floating ring.
- Kept each tree ornament's radial home orientation during idle motion. When any photo opens, its full frame renders above the tree with depth testing disabled, preventing the tree from cutting away the opened frame. The cards remain large enough for repeated pointer hits at the 800×450 review size.
- Film now selects a photo in every photo-enabled slot for all five styles. Existing style-specific camera, selection order, route, and motion continue to differentiate the scenes.
- Audited the affected transform identifiers in `gallery.js` and `scene.js`, including `TAU`, `side`, `pitch`, `filmFacing`, and `depthAxis`. `npm run build` passes. Browser screenshots remain unverified.

## Round 11. Depth layers and film title placement

- Confirmed the export-title plane shared the gallery layer used by the depth prepass. The prepass now uses only layer 0 occluders. Gallery photos render in layer 1 and the vignette/export title render in layer 2, outside the occluder prepass.
- Removed the post-composer redraw of the main scene. The final passes now composite only the gallery and layer-2 overlays over the already rendered scene.
- Increased film hero-photo sizing for the typical 40-degree camera view while retaining the side placement and screen bounds. The film title uses the projected tree-top position to choose the opposite side and fades out over each scene interval.
- Empty-space clicks while a photo is open now retry the stable home-card hit test, preserving repeated selection after camera rotation.
- `npm run build` and `git diff --check` pass. Visual validation of the depth pass, title spacing, film photo size, and repeated rotated clicks still requires fresh browser screenshots.

## Round 12. Photo clarity, gesture closing, and export finish

- Moved an opened photo above the vignette overlay and disable depth testing only while it is open, restoring its original depth behavior on close. The everyday image pass keeps the scene composer output and draws only gallery and overlay layers afterward.
- Extracted film poses into pure camera-space choreography functions and added a Node checker covering five styles, portrait through ultrawide camera aspects, multiple photo aspect ratios, frame bounds, readable size, continuity, and style distinction. Film hero size, position, rotation, and opacity now derive from those poses. Companion photos are also clamped against the current camera frame.
- Replaced the 250 ms React title-position interval with per-frame DOM positioning, avoiding React rerenders during playback. Hand pinch edges now open a hit card or close the active photo on empty space. Mouse clicks elsewhere continue to close.
- Set landscape 1920×1080 as the default export, scale window exports by the device pixel ratio, draw title art at 1920×1080, prefer WebM encoders, and report recordings with empty or implausibly short output. The export title fades in, fades away into the scene, and fades to a held final title card.
- `node tools/check-film-choreography.mjs`, `node tools/check-source-bindings.mjs`, `npm run build`, and `git diff --check` pass. Browser rendering, real hand gestures, photo texture sharpness on a laptop, and actual MediaRecorder output were not available to verify here. The build retains Vite's existing large scene-chunk advisory.

## Round 13. Five distinct film staging concepts

- Reworked film choreography as five separate visual concepts: a single low, warm drifting memory; a three-photo orbital procession; a two-photo product gallery with independent side positions; a four-photo diagonal kinetic sequence; and a five-photo constellation at greater depth. Styles now have distinct entrances, motion paths, rotations, scales, depth, and simultaneous photo counts.
- The film checker now tests the actual role poses and conservative outer-frame extents across all five concepts, four camera aspects, and four photo aspects. It asserts each style differs in concept, entrance, number of photos, scale, depth, and sampled path, and checks bounds, readable scale, and motion continuity.
- Corrected the runtime screen clamp to project the card's conservative rotated frame bounds through the camera projection matrix. Each hero and companion uses its own role pose and aspect-aware bounds. Camera film targets now keep a wider minimum distance so the tree top remains in frame during close compositions.
- Removed blur filters from the film title animation. The title now fades and translates gently while staying crisp through most of its scene interval.
- `node tools/check-film-choreography.mjs`, `node tools/check-source-bindings.mjs`, `npm run build`, and `git diff --check` pass. I could not render or inspect new browser screenshots in this environment, so the visual title/tree separation, actual frame margins, and style character still need review at 16:9 and near-square sizes. Vite reports its large scene-chunk advisory.

## Round 14. Spring-like photo motion

- Added an analytical damped-spring integrator for interactive card position and scale. Opening, changing the selected card, and closing all spring toward their current target with small overshoot and settle, independent of frame rate. Cards retain their own home target, including the floating and ornament positions.
- Film entry and exit choreography now use an underdamped spring curve for camera-space motion and coordinated scale follow-through, with opacity clamped to a clean fade.
- Extended `tools/check-film-choreography.mjs` to verify smooth spring velocity, restrained overshoot, settling, and matching spring position and velocity when stepped at 30 and 60 fps. Both source and choreography checks pass.
- `npm run build` and `git diff --check` pass. I could not inspect the motion in a browser, so the perceived softness and bounce still need visual review. Vite retains its large scene-chunk advisory.

## Round 15. Collision-free title and composed photo layouts

- Reserved a fixed upper title band across film shots and moved the title to the corner opposite the projected tree top. Film choreography now keeps all photo rectangles below that reserved band.
- Added explicit portrait, near-square, and landscape layouts per film style. Companions use spaced columns and rows, with aspect-aware sizing so the orbit, product, kinetic, and constellation arrangements remain composed across viewport shapes.
- Extended the choreography checker to test title-box collision and pairwise card separation through held shots at portrait, near-square, 4:3, 16:9, and 21:9 aspects, across multiple photo aspect ratios.
- Reduced ordinary opened-photo sizing to a 40% viewport-height ceiling before spring follow-through. Film hero/companion sizing respects readable shot bounds. Increased the film camera minimum distance to preserve the tree star in wide framings.
- `node tools/check-film-choreography.mjs`, `node tools/check-source-bindings.mjs`, `npm run build`, and `git diff --check` pass. I could not inspect browser output, so actual title/card spacing, pair compositions, opened-photo size, and tree-star framing still need visual confirmation. Vite reports its large scene-chunk advisory.

## Round 16. Measured card projection and film layout

- Added `window.__aurora.layout()` to the `?debug` hook. It projects the visible frame, mat, artwork, and hanger meshes through their current world matrices into CSS-pixel rectangles, and reports the live title/control DOM rectangles and projected tree star. Invalid or behind-camera mesh corners are excluded.
- Corrected the real-browser measurement helper to choose the largest fully visible card for its open-photo check. A build was rendered at 800×450 and 640×560. Both runs reported no page errors, and every style had zero samples without a visible film photo.
- Latest measured maximum hero heights at 800×450 were 0.33 for 温柔慢镜, 0.23 for 经典环绕, 0.31 for 产品橱窗, 0.15 for 动感快切, and 0.18 for 星河梦境. At 640×560 they were 0.33, 0.23, 0.31, 0.15, and 0.18 respectively. No photo rectangles extended outside the viewport or overlapped the title in these runs.
- The remaining measured collisions are significant. In the latest 800×450 run, pair overlap was 0.21 for 经典环绕, 0.59 for 产品橱窗, and 0.01 for 星河梦境. Control overlap was 0.69 for 星河梦境. Star visibility shares were 0.50, 0.38, 0.53, 0.42, and 0.83 in style order. At 640×560, pair overlap was 0.09 for 经典环绕 and zero for the other styles. Control overlap was zero across styles. The checker still passes its simplified camera-space bounds and spring tests, so the 16:9 collisions show that its runtime model needs further calibration.
- Open-photo measurements were 0.14 viewport height at 800×450 and 0.10 at 640×560, below the intended comfortable presentation size. The measurement timeline is sparse on the software-rendered machine and does not adequately resolve the entrance overshoot. The spring checker confirms the analytic motion, but the real on-screen spring feel remains unverified.
- `node tools/check-film-choreography.mjs`, `node tools/check-source-bindings.mjs`, `git diff --check`, and `npm run build` pass. The build retains Vite's large scene-chunk advisory. A final visual screenshot review, actual hand-gesture testing, and a reliable real-browser judgment of card spring timing remain outstanding.
