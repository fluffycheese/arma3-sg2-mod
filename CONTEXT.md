# Stargate SG-2 Episodic Mod

An episodic tactical RPG campaign mod set in the Stargate SG-1 universe, combining squad-based off-world combat with branching conversations and persistent cross-episode choices.

## Language

**Season**:
An overarching narrative arc spanning a sequence of individually released Episodes and culminating in a Season Finale.
_Avoid_: Campaign, expansion, mod pack

**Episode**:
A self-contained, releasable unit of story and tactical gameplay (including the SGC Hub Prologue and each off-world mission) that resolves a local plot while feeding choices into the Season arc.
_Avoid_: Level, map, chapter, scenario

**Canon Timeline Ledger**:
The chronological reference mapping each SG-2 Episode against concurrent Stargate SG-1 television events to ensure factions, technologies, and lore remain timeline-accurate.
_Avoid_: Timeline notes, wiki dump, episode list

**SG-2**:
The player-led four-person multidisciplinary Stargate Command team operating parallel to SG-1's canon timeline, consisting of the Team Leader, an Abydonian Linguist, a Combat Engineer, and a Heavy Tactical Specialist.
_Avoid_: Party, fireteam, SG-1

**Character Bible**:
The authoritative specification of a recurring character's personality, cultural worldview, speech idioms, and Voice Profile rules used to keep dialogue and Specialist Interjections consistent across a Season.
_Avoid_: Bio page, character sheet, prompt note

**SGC Hub**:
The walkable Stargate Command facility containing the Briefing Room, Armory, Infirmary, Gate Room, Commissary, and specialist labs where SG-2 holds pre-briefing squad conversations, converses with base personnel via Portrait Dialogue, receives mission orders, selects equipment, and debriefs after off-world deployment.
_Avoid_: Main menu, overworld, lobby

**Gate Transit**:
The physical journey through an active Stargate event horizon between the SGC Gate Room and an off-world Stargate, requiring DHD dialing and GDO Iris authentication when returning to Earth.
_Avoid_: Fast travel, level load, map switch

**Engagement Posture**:
The active state of an off-world encounter zone (`First Contact`, `Covert`, or `Hostile`) governing whether local forces hold fire for Portrait Dialogue, patrol unalerted, or engage SG-2 in open combat.
_Avoid_: AI combat mode, aggro state, trigger state

**Garrison Alert**:
The escalation event triggered when SG-2 breaks stealth or initiates open gunfire inside a Goa'uld-controlled zone, switching the Engagement Posture to `Hostile` and deploying Jaffa reinforcements.
_Avoid_: Alarm trigger, wave spawn

**Yielded State**:
The post-combat condition of a defeated or critically wounded named NPC or overwhelmed enemy squad that halts gunfire and allows SG-2 to initiate a Portrait Dialogue to interrogate, spare, or execute them.
_Avoid_: Ragdoll, dead state, prisoner script

**Portrait Dialogue**:
A conversation interaction presenting a static 2D character portrait alongside branching player dialogue options and NPC responses.
_Avoid_: Cutscene, talking head, radio chat

**Field Banter**:
A non-blocking, trigger- or condition-driven voiced squad exchange that plays during real-time movement or combat without halting player control or opening a choice menu.
_Avoid_: Walk-and-talk script, ambient bark, radio cutscene

**Dialogue Graph**:
The declarative, statically validated tree of Portrait Dialogue nodes, player choices, optional lore inquiry hubs, Specialist Interjections, Brute-Force Fallbacks, and World State Flag mutations authored for an Episode.
_Avoid_: Raw SQF script, conversation file, stringtable

**Voice Profile**:
The persistent, provider-agnostic vocal identity, accent, cadence, likeness-safe actor design prompt, and optional audio effect tags assigned to a character for automated voice line synthesis across Portrait Dialogues and Field Banter.
_Avoid_: Audio preset, TTS prompt, sound config

**Specialist Interjection**:
A conditional branch in a Portrait Dialogue that unlocks when a specific SG-2 or Guest Detachment squadmate is conscious and nearby, bringing their portrait into the conversation to apply their domain expertise.
_Avoid_: Skill check, stat roll, companion perk

**Incapacitated**:
The combat-downed or critically wounded state of an SG-2 squadmate who has exhausted field medical recovery during an Episode; an Incapacitated squadmate survives for treatment at the SGC between Episodes but cannot perform Specialist Interjections for the rest of the current Episode.
_Avoid_: Dead, killed, KIA, permadeath

**Brute-Force Fallback**:
The mandatory alternative resolution path at a story bottleneck when a Specialist Interjection is unavailable, allowing the Episode to proceed at higher tactical or narrative cost and recording a distinct World State Flag.
_Avoid_: Soft-lock, fail state, default branch

**Alien Artifact**:
A recoverable off-world technology sample, energy source, or relic that SG-2 can either bring back through the Stargate to the SGC Hub for research or leave with an off-world faction during an Episode.
_Avoid_: Loot, XP item, upgrade token

**SGC Research Unlock**:
A persistent equipment option in the SGC Hub Armory or a new Specialist Interjection capability earned by delivering an Alien Artifact to Stargate Command.
_Avoid_: Level-up, perk, skill point

**Off-World Alliance**:
A persistent diplomatic alignment with an off-world faction earned through narrative choices or by gifting them an Alien Artifact, altering tactical support and outcomes later in the Season.
_Avoid_: Reputation score, karma bar, faction meter

**World State Flag**:
A persistent record of a narrative choice, faction outcome, or discovery made during an Episode that carries across the Season to gate or alter events and Portrait Dialogue branches in later Episodes.
_Avoid_: Global variable, quest var, save flag

**Season Dossier**:
The persistent cross-episode record storing all committed World State Flags, SGC Research Unlocks, and Off-World Alliances across a Season.
_Avoid_: Save file, profile state, global DB

**Episode Debrief**:
The concluding interaction in the SGC Hub after SG-2 completes return Gate Transit from an off-world mission, where mission outcomes are reviewed and staged Episode choices are permanently committed to the Season Dossier (whereas the SGC-only Prologue serves as a consequence-free character and lore introduction prior to Episode 1 deployment).
_Avoid_: Level end screen, mission summary, victory trigger

**Recap Selector**:
The pre-briefing interface in the SGC Hub that summarizes previous Episodes and allows a player or playtester without prior Season Dossier state (or wishing to explore an alternate timeline) to configure prior decisions before starting an Episode.
_Avoid_: Debug menu, save editor, level skip

**Episode Manifest**:
The validated, read-only narrative contract exported for a completed Episode containing its Dialogue Graph, Voice Profile cues, required spatial entity identifiers, World State Flag mutations, and Recap Selector metadata.
_Avoid_: Story export, JSON dump, script bundle

**Thin Spatial Map**:
The 3D mission placement layout defining terrain coordinates, markers, and named entity identifiers for an Episode without embedded multi-line game logic.
_Avoid_: Fat mission file, inline editor scripts

**Approved Mod Catalog**:
The `arma3-sg2-mod`-owned registry of Steam Workshop mods verified against tiered stability and compatibility guardrails, tracking candidates from `Scouted` (paper-checked in `arma3-sg2-story` for rough pitches) to `Verified` (tested in-game in `arma3-sg2-mod`, required before locking storyboards or Dialogue Graphs).
_Avoid_: Mod list, workshop sheet, asset dump

**Season Core Modpack**:
The shared baseline of core SG-2 runtime and Armory content plus Steam Workshop mods (such as `CBA_A3`, Stargate assets, and core terrains and factions) subscribed for the duration of a Season.
_Avoid_: Base pack, master modlist

**Episode Add-On Modpack**:
The disposable per-Episode Steam Workshop mod preset subscribed for a single Episode and safely unsubscribed afterward to reclaim disk space.
_Avoid_: Optional mods, temp pack

**Culture Voice Guide**:
A reusable specification in `docs/VOICE-BIBLE.md` defining regional dialect roots, cadence, formality, and phonetic pronunciation rules for a canon or newly invented off-world culture so recurring and one-off NPCs sound consistent across Seasons.
_Avoid_: Race prompt, accent note

**Guest Detachment**:
A temporary mission squad led by an alternate playable protagonist (capped at one Alternate-POV Episode per Season, such as Talia leading an all-female SGC squad in the Hathor pursuit) that uses the same Specialist Interjection and Brute-Force Fallback mechanics as SG-2.
_Avoid_: B-team, cameo squad, temp party

**Media Asset Vault**:
The external shared store holding approved character design references, portraits, Episode backdrops, pre-recorded voice acting, musical score tracks, and compiled title or cinematic video sequences addressed by content hash so repositories remain pure text and code.
_Avoid_: Repo binaries, asset folder, media dump

**Visual Profile**:
The persistent, likeness-safe physical appearance, signature silhouette, and composable wardrobe-kit specification assigned to a character for consistent 2D portraits, Episode backdrops, and motion keyframes.
_Avoid_: Art prompt, character sheet, image preset

**Culture Visual Guide**:
A reusable visual specification in `docs/ART-BIBLE.md` defining uniform cuts, faction armor, textiles, weapons, insignia, and lighting palettes for a canon or original off-world culture so worlds and recurring characters remain visually cohesive across Seasons.
_Avoid_: Mood board, faction style note, camo list

**Score Cue**:
A provider-agnostic musical specification in `docs/MUSIC-BIBLE.md` defining orchestration, leitmotif mix, tempo, key, pacing timeline, and loopability (`one_shot` or `loopable`) for a Season theme, Episode underscore, or Arma 3 Engagement Posture music track.
_Avoid_: BGM, song prompt, MP3 loop

**Culture Music Guide**:
A reusable musical specification in `docs/MUSIC-BIBLE.md` defining acoustic instrumentation, harmonic modes, rhythmic pulse, and mix guardrails for a canon or original faction or world so themes and Episode scores remain sonically cohesive across Seasons.
_Avoid_: Genre tag, soundtrack note, vibe prompt

**Opening Credits**:
The 60-second episodic title sequence (played immediately after an Episode loads in-game or previewed on the portal), overlaying dynamic Cast, Season Core Modpack, Guest Cast, Episode Add-On Modpack, and Episode Title billing across a clean textless intro video master.
_Avoid_: Loading video, intro splash, title card clip
