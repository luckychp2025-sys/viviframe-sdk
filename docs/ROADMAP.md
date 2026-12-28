# ViviFrame — platform roadmap

**Repository:** ViviFrame SDK. The existing v0.1 package identifier remains unchanged for compatibility; npm publication and formal trademark clearance are not complete.

**Vision:** Bring your own avatar, AI, and tools. An independent, model-agnostic platform for customizable 3D AI companions which can also work with the user's own agent and task environment.

## Architecture
- **Avatar SDK / Studio:** VRM 1.0 or self-contained GLB import, expression and motion runtime, model capability detection; later modular head, hair, clothing, and wardrobe tools.
- **Companion Builder:** user-defined name, personality, language, voice, memory controls and pluggable LLM adapters. API credentials remain on a user-controlled local/server-side boundary.
- **Workspace Bridge:** provider-independent task request, state, review/approval, results and failures. Planned MCP and local agent adapters. Mock and real actions must be visibly distinguished.
- **NERI:** an original, optional demo character, not a dependency of the runtime. Users bring their own models.

Initially develop the modules in one repository and split only when independent releases make sense. This preserves the existing v0.1 runtime API.

## Release milestones
| Release | Planned outcome |
|---|---|
| v0.1 | **Available:** local model import, neutral test avatar, expressions, offline mock dialogue and opt-in Grok server adapter. |
| v0.2 | **Implemented in preview:** Companion profile, provider contract, simulated task bridge, explicit review/accept flow, offline demonstration. |
| v0.3 | Independently licensed NERI VRM model, rigged expressions and modular wardrobe, actual model QA. |
| v0.4 | Additional provider adapters, opt-in voice integration, user-controlled memory. |
| v0.5 | Workspace/MCP integrations, scoped permissions, verified task state and user approval. |
| v1.0 | Documented and independently usable platform, release and license review. |

## v0.2 acceptance criteria

See [verification results](VERIFICATION.md) and [architecture and privacy](ARCHITECTURE.md).

1. Existing v0.1 model import and APIs still work. User can customize a profile and export/import it without credentials.
2. Offline default makes no external calls. Any real provider is explicitly selected; keys never appear in the frontend or logs. Failed providers do not silently switch to mock responses.
3. A simulated task progresses through queued → running → awaiting review → completed, or fails. Completion requires explicit review acceptance. Duplicate requests and stale events cannot execute or reverse a terminal task.
4. Avatar state and emotion follow simulated task events. Static models and unsupported voice/expression capabilities are honestly labeled.
5. Tests, production build, desktop/mobile smoke checks, and source/asset provenance review pass.

Actual workspace execution, production NERI model, clothing editor, live API costs and public deployment are not v0.2 requirements. No customer data, credentials, private models or private connectors are distributed.
