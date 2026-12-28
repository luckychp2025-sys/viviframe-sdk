# ViviFrame SDK · v0.2 preview

ViviFrame lets you load a local 3D avatar, customize a companion profile and try a task review workflow in your browser. The SDK works independently of the Studio interface.

![ViviFrame Studio with the procedural test robot and the companion profile editor](docs/studio-preview.jpg)

[Mobile preview](docs/studio-mobile.jpg) · [Architecture and privacy](docs/ARCHITECTURE.md) · [Verification](docs/VERIFICATION.md) · [Roadmap](docs/ROADMAP.md)

## Getting started

Use Node.js 22+ and a WebGL-capable browser. This preview was tested with Node.js 24.

```sh
npm ci
npm test
npm run dev
```

Open the local address printed by Vite. The first session uses a procedural test robot, the default profile name **NERI**, Korean sample replies and voice off. The original [NERI character and rig](docs/NERI-MODEL-BRIEF.md) are planned for a later milestone.

1. **Profile** — Choose a name, reply language (Korean, Japanese or English), personality, expression strength and optional voice. Save applies the settings locally. Import JSON applies a valid profile immediately. Export JSON downloads the current form, including unsaved edits.
2. **Avatar** — Load a self-contained binary GLB or VRM up to 100 MB. Drag to orbit, scroll to zoom or select an expression. Unavailable channels are crossed out. Static meshes have no synthesized facial motion. You can select embedded animation clips when present.
3. **Conversation** — Say “hello” or “안녕” for a deterministic sample in your selected language. Personality guidance applies to Grok. Optional browser speech requires a matching installed local voice. Mouth timing is approximate.
4. **Tasks** — Queue a sample task, start the simulation and show the sample result. Review the outline, then choose **Accept result** or **Simulate failure**. The simulator never runs a tool or contacts an agent.

For an offline copy, run `npm run build` and open `dist/ViviFrame-Studio-v0.2.html`. It embeds all runtime code, styles and dependency notices. Some mobile file viewers block scripts or browser storage. Use a normal browser or run `npm run preview` locally.

## Optional Grok provider

1. Run `npm run build`. Set `XAI_API_KEY` in the server process environment. Never place credentials in the profile, browser, a Vite variable or source files.
2. Run `npm run server` and open [the loopback server](http://127.0.0.1:4173/).
3. Choose **Grok · local server** and press **Send**. Usage may incur charges. The server sends the message, up to eight recent Grok turns, the companion name, reply language and personality to the provider. Model data and simulated tasks stay in the browser.

Changing providers clears the conversation. Reloading returns to offline mode. Provider failures are displayed in chat. Keep the gateway local. See [data boundaries and limitations](docs/ARCHITECTURE.md) before integrating it.

## Use the SDK in a browser project

The private package retains the `sei-avatar-sdk` identifier and v0.1 exports for local linking. TypeScript consumers should install compatible Three.js types. The following example assumes a file from a user selection and an existing Three.js scene.

```js
import { AvatarRuntime, loadAvatarFile, askProvider, normalizeProfile } from 'sei-avatar-sdk';

const runtime = new AvatarRuntime();
const profile = normalizeProfile({ name: 'Mori', language: 'en', emotionScale: 0.8 });
const avatar = await loadAvatarFile(file);
scene.add(avatar.scene);
const reply = await askProvider('hello', { mode: 'mock', profile });
runtime.setEmotion(reply.emotion, reply.intensity * profile.emotionScale);

// Call on every frame, with times in seconds.
function update(delta, elapsed) {
  avatar.apply(runtime.update(delta), runtime.state, elapsed, delta);
}
// Call avatar.dispose() when unloading the model.
```

The task bridge can also run without a renderer.

```js
import { createDemoBridge, taskSignal } from 'sei-avatar-sdk';

const bridge = createDemoBridge();
const unsubscribe = bridge.subscribe(task => {
  const pose = taskSignal(task.state);
  runtime.setState(pose.state);
  runtime.setEmotion(pose.emotion, profile.emotionScale);
});
const task = bridge.submit({ requestId: 'demo-1', title: 'Draft a check-in' });
bridge.advance(task.id, 'start');
const review = bridge.advance(task.id, { type: 'report', summary: 'Sample outline ready.' });

// Attach this to the user's review button.
function onAccept() {
  bridge.advance(review.id, { type: 'accept', expectedRevision: review.revision });
}
// Call unsubscribe() when closing the panel.
```

## Distribution

This repository is a public source preview. No independent redistribution license has been selected. The package remains private. Third-party dependencies retain their own licenses. No production model, private character assets, voice samples, API credentials or real workspace connectors ship with this preview.
