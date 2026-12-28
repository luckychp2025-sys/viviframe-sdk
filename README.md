# ViviFrame SDK — v0.1
An independent, model-agnostic web runtime for expressive 3D companions, personal assistants, and future interactive games.

**Product direction: ViviFrame** — bring your own avatar, AI, and tools. The current v0.1 runtime is the foundation of a customizable companion and workspace integration platform. See the [platform roadmap](docs/ROADMAP.md) and [NERI original demo avatar brief](docs/NERI-MODEL-BRIEF.md), plus the [v0.2 implementation checklist](docs/V0.2-IMPLEMENTATION.md). These describe planned features, not implemented v0.1 capabilities.

**Early public source preview (v0.1), not a production release.** The included procedural test avatar is a placeholder, not the planned NERI character. The v0.1 package identifier remains `sei-avatar-sdk` for compatibility. No production model, hair, wardrobe, voice sample, personal data, or credentials are shipped. Load your own self-contained VRM or binary GLB locally.

![Studio](docs/studio-preview.jpg)

## Quick start
Node.js 22+ (tested on 24). Run:
```sh
npm ci
npm test
npm run dev
```
Open the address printed by Vite. Select any self-contained `.vrm` or `.glb` (max 100 MB). The model file remains in your page, including its textures. Unsupported expressions remain untouched. A compatible VRM supports semantic face expressions and small idle head motion; a static GLB is displayed without pretending it can speak.

`npm run build` outputs normal web assets and a self-contained `dist/Sei-Avatar-SDK-v0.1.html` for offline viewing on a WebGL-capable browser. Some mobile file viewers disallow script execution: use a normal browser or the local server.

Offline conversation uses deterministic sample replies, explicitly labeled. Browser TTS depends on installed system voices and may be unavailable; mouth animation is **approximate timing**, not audio-driven phoneme alignment. It works without paid API access. Select emotion/intensity or send a test greeting. You can turn voice off.
 
## Optional Grok integration (server-side; opt in)
1. Run `npm run build` and set `XAI_API_KEY` in your local environment (never put it in the frontend or repository).
2. Run `npm run server`, and open http://127.0.0.1:4173/.
3. Select **Grok · local server**, then send a message. Only message text and up to eight recent conversation turns are sent; files remain local. The Responses API asks for a structured `{text, emotion, intensity}` response with `store:false` and a bounded output. This does not represent a guarantee about provider logging or data retention. Live API usage may incur costs. The server binds to loopback and throttles requests. Do not expose it to the internet without authentication, CSRF protection and a server-side quota policy.

The live paid API is NOT exercised in CI or in this prototype review; request and response contracts are unit-tested against fixtures. See [Grok structured outputs](https://docs.grok.com/developers/model-capabilities/text/structured-outputs). Default offline mode makes no requests.

## Runtime structure
- `src/core.js`: emotion/state contract, deterministic blink, mouth channel, container validation, semantic aliases.
- `src/avatar.js`: local GLB/VRM parser, VRM semantic and GLB mesh morph driver, animation clip selection, neutral test avatar. Models are not resculpted.
- `src/conversation.js`: offline and optional live provider adapters with validated reply schema.
- `src/studio.js`: interactive reference UI, orbit camera, speech timing.
- `scripts/server.mjs`: loopback-only optional API gateway, no credentials in bundle.
- `test/`: unit tests for core, adapter and provider. Run `npm test`.

## Next milestones
1. Integrate a fully licensed rigged character model (head, hair, outfit, validated skeleton/morphs). Preserve the original source. Check real eye blink, vowels, expression and hair motion on mobile and desktop.
2. Add wardrobe slot manifests and skinned garment swapping, preserve neutral rig and limits; test clothing penetration/performance.
3. Real-time audio input/output and true audio-driven visemes via authorized Grok Voice adapter; user-controlled memory and app integrations.
4. Prepare a versioned release and an optional independently redistributable demo model after license and security reviews.

## Reuse the SDK in another browser app
```js
import { AvatarRuntime, loadAvatarFile, askProvider } from "sei-avatar-sdk";
const runtime = new AvatarRuntime();
const avatar = await loadAvatarFile(file); // local File from user selection
scene.add(avatar.scene); // your Three.js scene
const reply = await askProvider("hello", { mode: "mock" });
runtime.setEmotion(reply.emotion, reply.intensity);
// In your render loop:
avatar.apply(runtime.update(deltaSeconds), runtime.state, elapsedSeconds, deltaSeconds);
// Do not forget avatar.dispose() on unload.
```
The package entry point and types are available for private local linking. It is marked private to prevent accidental npm publishing. This is an SDK preview, not yet a supported npm package.

## License
Source is publicly viewable. No independent redistribution license has been chosen for this project yet. Third-party dependencies retain their respective licenses; the build includes notices. Model and voice assets are not distributed.
