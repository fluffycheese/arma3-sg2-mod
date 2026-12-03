# Three-repository architecture: story (upstream), mod (compiler), and portal (Cloudflare Pages showcase)

The project is split across three specialized repositories with a strict one-way upstream data flow:
1. `/home/stevej/git/arma3-sg2-story` is the authoritative upstream Writers' Room for the Season arc, Canon Timeline Ledger, Character Bibles, and Dialogue Graphs, exporting schema-validated Episode Manifests (`dist/episodes/epXX-manifest.json`).
2. `/home/stevej/git/arma3-sg2-mod` consumes `../arma3-sg2-story` read-only, compiling Episode Manifests into Arma 3 `.sqf`, `.hpp`, and SHA-256 cached OpenAI TTS `.ogg` files while enforcing entity ID parity against Eden Editor's Thin Spatial Map (`mission.sqm`).
3. `/home/stevej/git/arma3-sg2-portal` is an Astro static showcase portal (modeled on `hc-dr` and deployed to Cloudflare Pages) that mirrors `CONTEXT.md`, `docs/adr/`, Character Bibles, and Episode pitches in dual-mode views (`Story & Player Pitch` vs. `Technical & Mod Architecture`) so friends and prospective contributors can review the design and give early feedback.
