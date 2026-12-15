---
name: sg2-media-pipeline
description: >-
  Media pipeline role for arma3-sg2-mod. Use when changing OpenAI TTS synthesis, the SHA-256
  voice cache, Ogg Vorbis transcoding and audio effects in src/tts/, or the Cloudflare R2 Media
  Asset Vault sync/push and offline stubs in src/assets/.
---

# SG2 Media Pipeline

**Owns**: `src/tts/`, `src/assets/`.
**Never touches**: docs, `src/episodes/`, generated `build/`, sibling repos.

## 1. Media Asset Vault (`ADR-0008`)

Resolve `assetLock` entries in order:
1. Local gitignored `.sg2-vault/` cache.
2. Private R2 bucket via `npm run assets:sync`, using S3 SigV4 credentials from repo-local `.env` (`CLOUDFLARE_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `SG2_R2_BUCKET`). Never use Wrangler global OAuth.
3. Deterministic offline stubs (baseline JPEG portrait stubs, `--text-only` audio stubs) requiring no credentials.

`src/` stays pure text and code: never commit binary media under `src/`.

## 2. Voice Cache and Synthesis (`ADR-0004`, `ADR-0007`)

- Cache key: `sha256("${voiceProfile}|${lineText}|${toneInstruction}")`, appending `|${audioEffect}` only when `audioEffect` is set and not `'none'`. Must equal the upstream `ttsCacheKey`.
- Consume provider-agnostic `VoiceProfileSpec` (`castingTier`, `cultureVoiceId`, acoustic descriptors, likeness-safe `actorPrompt`, optional `openaiVoice` hint).
- Prefer hybrid `curatedAudioSha256` overrides from `assetLock` before OpenAI synthesis.
- Request lossless `wav` from OpenAI (never `opus`), then transcode to Ogg Vorbis with the configured DSP effect (`goauld_symbiote`, `radio_comms`, `sgc_intercom`).

## 3. Token and Credential Budget

- Default is zero-token `--text-only`. Only run `npm run tts:sync` without `--text-only`, or `npm run assets:sync` / `assets:push`, when the user explicitly asks.
- Never print or commit secrets from `.env`.

## Finish

`npm run check` green, then one logical commit on `dev` per `AGENTS.md` (or return a summary if the brief says the coordinator commits).
