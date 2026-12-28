# Architecture and privacy

## Modules

| Module | Responsibility |
| --- | --- |
| `src/index.js`, `src/index.d.ts` | Public browser entry point and TypeScript declarations |
| `src/core.js`, `src/avatar.js` | State, emotion smoothing, sample dialogue, GLB validation and VRM or morph controls |
| `src/profile.js` | Pure profile normalization and strict JSON import |
| `src/conversation.js` | Provider registry, request projection, reply validation and local voice selection |
| `src/workspace.js` | In-memory task state, revision checks, notifications and avatar signals |
| `src/studio.js`, `src/studio-panels.js` | Viewport, model selection, chat, profile storage, responsive panels and simulated review |
| `scripts/server.mjs` | Optional loopback gateway for explicit Grok requests |

## Profile v1

`normalizeProfile` accepts partial settings, supplies defaults and returns only the fields below. `serializeProfile` applies the same allowlist. `parseProfile` expects a complete JSON file up to 16 KiB. Unknown fields, missing fields and unsupported versions reject the whole import so the current profile remains intact.

| Key | Default | Accepted values |
| --- | --- | --- |
| version | 1 | 1 |
| name | NERI | Nonblank single line, up to 40 UTF-16 code units |
| language | ko | ko, ja, en |
| personality | friendly | String up to 500 UTF-16 code units |
| voiceEnabled | false | Boolean |
| emotionScale | 1 | Finite number from 0 to 1 inclusive |

Studio stores one JSON value under `viviframe.profile.v1` in browser local storage. With storage blocked, settings remain usable in the tab. Export a copy for later use. Profile text is plain text, including anything typed into the personality field. Never enter keys, private work or other sensitive data there. Clear site storage to remove the saved profile. Changing the companion name, language or personality clears the chat.

## Conversation and models

`listProviders()` describes the built-in choices. `askProvider` defaults to mock replies and rejects unknown providers. Offline chat can use the selected language locally. Model imports accept embedded resources and reject external file references. Only use trusted models. File size checks cannot bound decoded GPU or memory usage.

Studio selects Grok only on explicit choice. The browser sends a same-origin JSON POST to `/api/reply` with redirects disabled. Each side selects only name, language and personality from the profile and up to eight recent user or assistant turns of at most 1,000 characters each. The client removes oldest turns as needed to fit the 16,000-byte gateway limit. Preferences are supplied as user data, with no ability to authorize real actions.

The gateway checks the local host, origin, method and media type, permits one active request and up to six attempts per minute, and sets a 30-second upstream timeout. It reads the API key from the process environment. Requests use the existing structured Responses contract with `store: false`. Provider logging and retention may still apply. Stop cancels the browser request or speech. A request already forwarded may still be billed. The loopback service has no user authentication. Do not expose it publicly.

Imported files, chat history, tasks and provider choice are excluded from saved profiles. Conversation history resets when changing provider. Speech uses only voices marked local by the browser. Without a matching voice, the demo continues with text and available facial motion.

## Simulated workspace

Each bridge owns its own task and request maps. IDs and deduplication last for the lifetime of that bridge. `submit` takes a title of 1–200 characters and a request ID of 1–128 characters. Repeating a request returns its latest immutable snapshot. Reusing the ID for a different title throws. `get` throws for unknown IDs.

| State | Allowed event and destination | Avatar state | Emotion |
| --- | --- | --- | --- |
| queued | start → running, fail → failed | idle | neutral |
| running | report → awaiting_review, fail → failed | thinking | neutral |
| awaiting_review | accept → completed, fail → failed | listening | relaxed |
| completed | none | idle | happy |
| failed | none | idle | sad |

`advance` accepts an event name or an object with `type`, optional `summary` for report or fail (1–1,000 characters) and optional `expectedRevision`. Use the revision from the displayed snapshot when processing asynchronous events, including failures. An obsolete revision throws before any change. Plain event names only check the current state. Completion preserves the reviewed summary. A timestamp comes from the injected `now` function or `Date.now`. The default ID factory uses `crypto.randomUUID()`.

`subscribe` returns an unsubscribe function. Subscribers observe each accepted change in order, including when another subscriber starts a task immediately. Studio gives active chat and speech temporary priority and restores the latest task signal afterward. The simulator has no network, filesystem, shell or MCP adapter.
