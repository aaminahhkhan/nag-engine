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

## Actual CPU-only verification — 24 December 2026

The exact review candidate `b3d6d7a6649e43d84081730f49a665c0db04c12c` was built and exercised against a **real** local model, not a mocked generation endpoint. The disposable cloud QA host used the official Ollama v0.40.25 Linux amd64 distribution (verified published SHA-256 `48dae470e2cf4a5d42d36dcf8a9364facef4bd277bf2a7a5e7518a9991d4ef99`) and its CPU libraries only. The downloaded model was `qwen2.5:1.5b`, 986,061,892 bytes, manifest digest `65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b`. The model download completed its own digest verification; inference server ran with cloud disabled, no proxy configuration, no key, no GPU and a loopback-only bind. The synthetic Supabase fixture was unchanged; all Ollama requests really reached the local process.

| View width | Consented exact task draft | Declined explanation sent no text | Real explanation | Real practice quiz | Account writes |
| --- | --- | --- | --- | --- | --- |
| 320px | PASS: prepare slides | PASS | PASS | PASS | 0 |
| 390px | PASS: prepare slides | PASS | PASS | PASS | 0 |
| 430px (reduced motion) | PASS: prepare slides | PASS | PASS | PASS | 0 |

All nine actual generation requests returned HTTP 200. Recorded server-side elapsed times were approximately 0.96–4.69 seconds on this host (cold request 4.69 seconds); these are one small synthetic workload, not performance guarantees. The quiz screenshot showed a concrete database multiple-choice question and its clearly labelled unverified model answer; its answer in this example was reasonable, not an accuracy benchmark. The draft preserved the explicit 20-minute input, was offered for user review, and was discarded without writing to the calendar. Metadata-only probe, per-message approval, absence of authorization headers, and no task/reward/account mutations were all checked by the existing `localAIModelLiveSmoke.cjs`.

The local process was stopped after testing. The runner, weights, test account data and raw logs are **not** in the repository or the private preview. A physical phone cannot use this host's loopback address; a user-controlled local installation or deliberately selected private LAN Ollama address is still required. This verifies the local adapter on a CPU-only host, not arbitrary topics, offline model installation on Android, general factual correctness, or owner acceptance. AI remains optional and rule-based planning works without it.

### Follow-up single-draft review verification (same day)

The later reviewed build made single chat task estimates editable and routed single-task confirmation through the existing durable exact batch receipt. Its live model test repeated all three screen widths with the same verified CPU-only model. It additionally tested a real missing-model metadata response (no generation), preserved and edited the exact 20-minute task estimate to 25 before discarding, generated a second real task without a duration and kept its estimate blank, and explicitly switched AI off after the quiz before reloading and asking for another practice question (no model call; rule-based fallback shown). All twelve actual generation responses returned 200, server-side times approximately 1.07–8.73 seconds. No account writes, paid API or GPU. The separate synthetic single-draft browser test verifies that actual save/retry uses one canonical request id and one task; live model QA intentionally discards instead of saving.

### Optional local conversation (28 December 2026)

Choose **Talk with local AI** under X & me, or enter `Talk with local AI: your message`. The app treats this as a separate casual conversational mode, not a planner instruction. The consent card shows the exact outgoing message and selected server/model; cancellation sends no text. The same private-address, metadata/cloud refusal, bounded JSON and abort guard apply. A conversational reply is plain text only and unmistakably marked unverified. Generated words cannot enter task/reward/memory parsers; a new question does not send the previous exchange. The exact outgoing draft and reply are excluded from LifeQuest's saved chat and memory (an optional chat archive may retain generic request/status labels). The trusted local server can keep its own logs. Recognized private care/memory requests and safety-critical chat prompts remain on the existing non-model routes. The response checks are conservative, not a guarantee of factual accuracy or appropriate advice.

The new actual sign-in browser QA uses a **fictional model-shaped loopback response**, not real inference. It verifies 320/390/430 consent preview, exact two-message body without history/account credentials, private draft and reply absence from enabled chat history, invalid/remote/off/provider rejection, no action execution, abort late-result refusal, cold reload, separate owner, and review-preserving cancellation. The native signed-in QA fixture accepts only one exact fictional prompt at a credential-free loopback endpoint and counts approved requests; native verification is pending. The existing real-CPU optional live harness now includes a conversation example, but the updated real model test has **not** been run on an installed user model. Real-device LAN/firewall, model performance and arbitrary content correctness are still separate acceptance gates. No paid service or user data is involved.
