# Optional local AI: actual-model QA

LifeQuest's rule-based planner does not need AI or API keys. The optional adapter sends only the current explicitly approved message to a trusted local Ollama server. It cannot automatically add tasks, change rewards or access stored memories. A valid answer can still be factually wrong; explanations and practice questions are shown as unverified.

## Local setup for a synthetic test

Use a current [Ollama installation](https://docs.ollama.com/linux) and a downloaded model, not a cloud model. On the computer hosting the model:

```sh
OLLAMA_NO_CLOUD=1 OLLAMA_HOST=127.0.0.1:11500 OLLAMA_ORIGINS=http://127.0.0.1:8798 ollama serve
```

In a second terminal with the same host:

```sh
OLLAMA_HOST=127.0.0.1:11500 ollama pull qwen2.5:1.5b
```

The server must stay bound to loopback for this test. Do not expose it publicly or use a production account. See the [Ollama local FAQ](https://docs.ollama.com/faq) for cloud-off settings. The model is about 986 MB according to the [public model library](https://ollama.com/library/qwen2.5). On a phone, localhost means the phone and not the laptop; using a trusted private LAN server is a separate user/device setup and is not verified by this test.

Build the current app for the existing synthetic test backend (see the web integration workflow), serve it at loopback port 8798, and run the optional test with a working local Playwright/Chromium installation:

```sh
LIFEQUEST_QA_URL=http://127.0.0.1:8798/ LIFEQUEST_OLLAMA_ORIGIN=http://127.0.0.1:11500 LIFEQUEST_OLLAMA_MODEL=qwen2.5:1.5b node apps/mobile/tests/localAIModelLiveSmoke.cjs
```

This test uses fictional account and message data. It mocks the unrelated Supabase account API, but all model GET/POST requests really reach Ollama. It checks metadata-only setup, per-message consent, a reviewed draft, an unverified explanation and practice quiz, and no account/task/reward writes. It is not in default CI because that CI does not have a model installed. The separate deterministic mock test remains in CI.

## Why the adapter uses structured JSON and metadata preflight

The [Ollama API](https://docs.ollama.com/api/chat) supports a JSON schema. The model's task title must be grounded in the user's actual words and duration must match the explicit input. The study adapter rejects malformed or placeholder/obviously near-duplicate answers. These are conservative checks, not a factual oracle. Unknown, invalid or unavailable answers are refused. A configured private address alone does not prove the server is running locally: Ollama can proxy a cloud model. LifeQuest refuses cloud-named models, remote/zero-size metadata and rechecks model metadata after approval but before sending the message. A malicious or misconfigured server can lie about its metadata, so use your own trusted cloud-disabled server.
