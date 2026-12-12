# TypeScript Dialogue Graph compiler and content-addressed OpenAI TTS pipeline

All Episode Dialogue Graphs, World State Flag schemas, Recap Selector definitions, and character Voice Profiles are authored in TypeScript and compiled into disposable Arma 3 `.sqf`, `.hpp`, and `description.ext` mission scripts. Voice acting is synthesized via OpenAI audio models using per-character Voice Profiles and cached by a SHA-256 hash of `(voiceProfile + lineText + toneInstruction)` into `.ogg` files (with a zero-token text-only build mode for rapid iteration). This prevents runtime SQF typos and missing Brute-Force Fallbacks at compile time while eliminating repetitive TTS token burn.

> **Note:** Superseded on voice-provider coupling by [`ADR-0007`](0007-provider-agnostic-voice-design-and-alternate-pov-manifest.md), which replaces OpenAI-only voice assumptions with provider-agnostic structured Voice Design prompts and optional `audioEffect` tags while keeping SHA-256 caching intact.
