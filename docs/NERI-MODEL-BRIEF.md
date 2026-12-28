# NERI — original demo avatar production brief

**Status:** concept design only. No 3D model has been produced or licensed for redistribution yet.

## Identity
NERI is an original adult AI operator, approximately 25 in appearance: composed, friendly, curious and practical. The mascot is replaceable; the platform is independent of any particular character.

## Visual reference
High-quality stylized 3D anime game character. Deep petroleum-teal jaw-length bob, wispy side-swept bangs, a small asymmetric lime clip, amber eyes, warm pale complexion, adult seven-head proportions. Ivory cropped utility jacket with charcoal accents, charcoal high-neck top and tapered trousers, ivory/charcoal ankle boots, restrained citrus-lime highlights. No glasses. Preserve the approved concept art, especially eye shape, chin, cheeks and hairstyle silhouette; avoid face projection, warped fringe and inconsistent directional details.

## Modeling workflow
1. Separate high-resolution, consistent front/profile/rear head and full-body reference sheets, plus expression studies.
2. Build clean base head/body geometry with separate eyes, hair shell and fringe, modular jacket, top, trousers, boots and accessory. Preserve editable sources and parts; no fused clothing or baked shadows.
3. Rig for VRM 1.0 humanoid compatibility with normalized rest pose; separate skinned meshes, proper weights, functional eye gaze and jaw/facial morphs, blink, happy/sad/angry/surprised/relaxed and vowel expressions; hair spring bones and collision.
4. Export self-contained .vrm and .glb, plus editable source with packed textures and a model manifest. Use efficient texture sizes and mesh complexity for desktop/mobile WebGL; document actual triangle count and file size.
5. QA front/three-quarter/profile/back, idle/blink/speech/eye gaze/head turn, walk/sitting and clothing penetrations. Verify loaded model in SDK, VRM expressions and skeleton, hair dynamics and performance. Correct reference drift before release.

## Acceptance gates (SDK v0.1 compatibility vs. complete model rig)
Do not polish the entire outfit before a draft rig has passed the first gate.

- **Gate A — SDK smoke test:** deliver a self-contained draft VRM 1.0 and editable source. Load it in ViviFrame Studio. Check the five emotion expressions, blink, `aa` mouth opening, and normalized head movement. Capture the front, three-quarter and profile views, with file size and device/browser. The current SDK drives these channels only; its speech timing is approximate and it does not explicitly drive eye gaze.
- **Gate B — full rig acceptance:** in a named VRM-compatible viewer or dedicated rig test harness, independently test all five vowel presets (`aa`, `ih`, `ou`, `ee`, `oh`), gaze, hair spring bones/colliders and jacket weights during seating, turns and arm motion. Record pass/fail and the application used for each check. A missing SDK control is not a model defect. Require both gates before final model acceptance.

The public SDK demo and v0.2 simulated workspace flow can proceed with a neutral placeholder while the original model is being produced. Do not include restricted or personal assets. Keep the code and character asset license decisions separate.
 
## Asset rights
Use original or verified redistributable geometry, textures, rigs and dependencies. Record file/source/author/license and modifications for each asset. Do not redistribute commercial or third-party restricted assets, private character models, or AI-generated content without verifying applicable terms. License choice requires explicit owner approval. The concept sheet is a reference, not a ready-to-use model.
