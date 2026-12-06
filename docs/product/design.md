# Rema’s interface

## Reference

The [opening screen](setup.webp) adapts [Askane Agency](https://www.askane.agency/), listed on [Awwwards](https://www.awwwards.com/sites/askane-agency-1). The black dot field, left-aligned question, italic last line, portrait lens and lower-left film link follow Askane’s composition. Rema uses its own implementation, wording and navigation. Figtree and Instrument Serif are served locally.

## How the portrait works

The source is [Statens Museum for Kunst’s scan of a plaster cast of David](https://commons.wikimedia.org/wiki/File:Michelangelo_Buonarroti,_Hoved_fra_statuen_af_David,_,_KAS2232,_Statens_Museum_for_Kunst,_3D_model.stl), accession KAS2232, released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The [notices](../../public/third-party-notices.txt) include the model, fonts and libraries.

The original STL contains 1,083,370 triangles. The [browser mesh](../../public/david.glb) has 90,000 triangles, 16-bit positions and ambient shading stored in vertex colours. It weighs about 1 MB. The scene mirrors the cast so it looks towards the question.

The [Three.js scene](../../src/portrait/scene.ts) lights the mesh into a texture. A [second pass](../../src/portrait/shaders.ts) prints that texture as dots, except inside the lens where it bends and magnifies the smooth surface. GSAP eases the entrance, model rotation and lens movement. Scrolling changes the view. Rendering stops when movement settles or the cover leaves the viewport.

The [portrait component](../../src/portrait/Portrait.tsx) shows a still frame first. It loads the renderer and mesh only when motion is allowed and WebGL 2 is available. The renderer adds roughly 153 kB of compressed JavaScript on those visits. The two WebP frames also cover a failed model request or lost graphics context. On phones and tall tablets the portrait sits below the buttons so the question remains readable.

## Using the planner

The home page shows the cover. New visitors can review a balance and end date before saving. Reloading discards an unsaved draft. People with a plan see links to their existing sections. Bookmark `/#/today` to skip the cover. The walkthrough plays a local recording made in a separate workspace. Watching it creates no financial records.

The [daybook](daybook.webp) shows flexible money, a daily allowance and a link to check an outing. Each budget segment has a text label and rupee amount. A shortfall is labelled as a gap to cover. Long balances scale with the available width so the paise stay on the same line.

## Checking changes

Run `npm run check` with `REMA_REQUIRE_WEBGL=1` on a WebGL 2 machine. The [browser tests](../../test/browser/journey.test.mjs) compare frames before and after a pointer move, change the motion preference while the page is open, exercise the still without WebGL simulate a shader failure and check video byte ranges. Browsers with H.264 support also seek through the recording.

When changing the camera or lighting, capture the settled cover without the header, copy or film button at 1440 × 900 and 390 × 844. Keep the full desktop frame. Crop the phone frame from the bottom edge of the buttons down. Save the two WebP files under [public/images](../../public/images) and compare with reduced motion enabled.
