# Field Banter and 1.5-Hour Episodic POI Pacing

Extending [`ADR-0001`](0001-arma-3-engine-with-2d-portrait-dialogue.md), [`ADR-0003`](0003-staged-episode-state-and-debrief-commit.md), and [`ADR-0007`](0007-provider-agnostic-voice-design-and-alternate-pov-manifest.md), **Stargate SG-2** formalizes two complementary voiced dialogue modes and a repeatable anti-formula pacing framework for Season 1 and beyond:

1. **Dual Dialogue Modes & Zero Passive Cutscenes:**
   - **Portrait Dialogue (Strictly Interactive):** Retains 2D **Portrait Dialogue** ([`ADR-0001`](0001-arma-3-engine-with-2d-portrait-dialogue.md)) exclusively for agency-preserving interactions with zero passive cutscenes, including brief waypoint-triggered alternate-speaker vignettes strictly for local on-site POV moments (such as `ep01`'s Abydos DHD departure as captive Sterling, with zero off-planet mid-Season cutaways afterward, before returning control to **SG-2**).
   - **Exploratory Lore Inquiry Hubs & Consequence-Free Story Beats:** Not every interactive **Portrait Dialogue** requires a **World State Flag** or mechanical penalty. Conversations support looping RPG topic hubs (`inquiry_hub`, letting franchise newcomers explore deep Stargate lore while returning *SG-1* fans skip ahead penalty-free) and in-scene 3-lane roleplay reactivity (`sardonic`, `diplomatic`, `pragmatic`), reserving **Specialist Interjections** / **Brute-Force Fallbacks** and **World State Flags** for genuine off-world bottlenecks and story turning points (`ep01`-`ep10`).
   - **Field Banter (Non-Blocking Overland & Combat Reactivity):** Introduces **Field Banter** as trigger- or condition-driven voiced squad exchanges during real-time movement or combat without halting player control or opening a choice menu. Schema support (`fieldBanter` entries and node-level speaker POV in `EpisodeManifest`) is queued for `src/schema/manifest.ts` before `ep01` compilation (`B-011` in [`docs/BACKLOG.md`](../BACKLOG.md)).
2. **1.5-Hour Episodic RPG Structure:**
   - **Standard Off-World Episodes (~75 to 90 Minutes):** Structured around **3 Compulsory Major POIs + up to 3 Optional Tactical Side POIs**, where every optional POI tangibly modifies main-mission intel, infiltration routes, lore understanding, or enemy patrol strength (zero filler fetch chores).
   - **Tighter-Scope Compound Episodes (~45 to 60 Minutes):** Focused compound or split-front episodes (`ep07`, `ep09`) scale POI count while keeping high tactical density and player agency.
   - **SGC Hub Prologue (~15 to 20 Minutes):** `ep00` operates strictly as a non-combat **SGC Hub** exposition and character-introduction slice culminating in a non-interactive 2D Observation Window cold-open transition (`prologue_cold_open`).
3. **Five Tactical Pillars:** Each standard off-world **Episode** integrates all five pillars:
   1. **RPG Dialogue** (**Portrait Dialogue**, **Specialist Interjections**, **Yielded State** interrogations, and **Brute-Force Fallbacks**)
   2. **Stealth / Recon** (`Covert` **Engagement Posture** scouting, patrol tracking, and route selection)
   3. **Medium-Range Maneuver** (squad fire-and-movement across open off-world terrain)
   4. **Interior / Compound CQB** (tight mines, ruins, compounds, and ship interiors)
   5. **Planet-Specific Environmental / ROE Modifier** (distinct environmental hazards or rules of engagement such as sandstorm low-visibility, medical quarantine, extreme cold, or civilian-protection ROE)
4. **Five Rotating Structural Archetypes & Adjacent-Episode Anti-Clone Rule:**
   - Off-world Episodes rotate across five macro structures documented in [`docs/SEASON-1-BIBLE.md`](../SEASON-1-BIBLE.md): `Expedition Trail`, `Hub-and-Spoke Powderkeg`, `Hot Drop / Inverted Posture`, `Forensic / Strict-ROE Thriller`, and `Coordinated Multi-Front Raid`.
   - Under the **Adjacent-Episode Anti-Clone Rule**, back-to-back Episodes MUST NOT repeat the same **Structural Archetype**, the same opening Gate arrival state, or the same ending beat.
5. **Anti-Menu-Bloat, Single-Owner Exposition & Choice Reactivity Guardrail:**
   - **Mandatory Voiced Reactivity or State Divergence:** Every `player_lanes` node MUST trigger distinct voiced NPC reactivity or distinct flag/branch divergence (silent convergence of all choices onto an identical `nextNodeId` with identical state is forbidden).
   - **No Solo Menus, Duplicate Hubs, or Stacked Choice Menus:** Never pop solo self-talk `player_lanes` menus during empty-corridor traversal, never duplicate lore exposition across multiple `inquiry_hub`s in the same **Episode** (each lore topic has one primary hub owner), and never stack back-to-back `player_lanes` menus with the same speaker in one scene. Keep simple acknowledgments and traversal handoffs as 1-click transitions or non-blocking **Field Banter**.
6. **Multi-Line Node Playback & Cross-Zone Walk Boundary Contract:**
   - **Sequential Multi-Line Stepping:** Multi-line `DialogueNodeSpec.lines[0..n-1]` play/step sequentially in order (honoring per-line `ttsCacheKey`, `audioEffect`, `pacingMode`, and optional `backdropId`/`backdropFlip`) before `choices[]` activate.
   - **Zone-Boundary Handoff:** Any choice edge where `nextNode.zoneId !== currentNode.zoneId` closes 2D **Portrait Dialogue** and sets the 3D HUD objective waypoint to `nextNode.zoneId`, whereas same-`zoneId` edges continue seamlessly in 2D.
