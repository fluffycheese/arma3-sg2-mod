/**
 * Standalone Out-of-Game Browser Portrait Dialogue Simulator (IDD 5200 Dual-Pane QA).
 * Zero external npm dependencies; runs directly under Node.js v26 native TypeScript type-stripping.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_VAULT_DIR, syncEpisodeVaultAssets } from '../assets/vault.ts';
import { EPISODE_BUILD_TARGETS, buildEpisode } from '../compiler/build-episodes.ts';
import {
  DEFAULT_PROTAGONIST_ZONE_BACKDROPS,
  collectRequiredPortraitIds,
  resolvePortraitGaze,
  resolveProtagonistPortraitId,
} from '../compiler/gaze-layout.ts';
import {
  collectManifestLines,
  loadEpisodeManifest,
  validateSafeRelativeR2Key,
  type EpisodeManifest,
} from '../compiler/manifest-loader.ts';
import { probeOggDurationSec } from '../tts/audio-transcode.ts';

export interface PreviewServerOptions {
  episodeId?: string;
  rootDir?: string;
  storyRepoDir?: string;
}

const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ogg': 'audio/ogg',
  '.ogv': 'video/ogg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
};

function getMimeType(filePath: string): string {
  return MIME_BY_EXT[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res: http.ServerResponse, status: number, message: string): void {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}

function resolveSafeFileInsideDirs(
  rawSubpath: string,
  candidateDirs: string[],
): { status: 200; filePath: string } | { status: 403 | 404; message: string } {
  let decoded = '';
  try {
    decoded = decodeURIComponent(rawSubpath);
  } catch {
    return { status: 403, message: 'Forbidden: malformed path encoding' };
  }

  if (
    rawSubpath.includes('..') ||
    rawSubpath.includes('\\') ||
    rawSubpath.includes('\0')
  ) {
    return { status: 403, message: 'Forbidden: path traversal rejected' };
  }

  const keyErr = validateSafeRelativeR2Key(decoded);
  if (keyErr) {
    return { status: 403, message: `Forbidden: ${keyErr}` };
  }

  for (const baseDir of candidateDirs) {
    const absBase = path.resolve(baseDir);
    const absTarget = path.resolve(absBase, decoded);
    const rel = path.relative(absBase, absTarget);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      return { status: 403, message: 'Forbidden: resolved path escapes base directory' };
    }
    if (fs.existsSync(absTarget) && fs.statSync(absTarget).isFile()) {
      return { status: 200, filePath: absTarget };
    }
  }

  return { status: 404, message: 'Not Found' };
}

function serveFileWithRangeSupport(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  filePath: string,
): void {
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const contentType = getMimeType(filePath);
  const rangeHeader = req.headers.range;
  const isHead = req.method === 'HEAD';

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }

    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(Number.parseInt(match[2], 10), total - 1) : total - 1;

    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= total) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return;
    }

    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': String(chunkSize),
      'Content-Type': contentType,
    });
    if (isHead) {
      res.end();
      return;
    }
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': String(total),
    'Content-Type': contentType,
  });
  if (isHead) {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

function buildEpisodeBundle(
  manifest: EpisodeManifest,
  rootDir: string,
): {
  episodeId: string;
  manifest: EpisodeManifest;
  gazeMap: Record<string, 'left' | 'right'>;
  defaultListenerBackdrops: Record<string, { portraitId: string; backdropId: string; backdropFlip: boolean }>;
  soundFiles: Record<string, string | null>;
  vaultUrls: Record<string, string>;
} {
  const target = EPISODE_BUILD_TARGETS[manifest.episodeId] ?? { mapSuffix: 'sgc_hub' };
  const missionSoundDir = path.join(
    rootDir,
    'build',
    'missions',
    `${manifest.episodeId}.${target.mapSuffix}`,
    'sound',
  );
  const ttsCacheDir = path.join(rootDir, 'build', 'tts-cache');

  const gazeMap: Record<string, 'left' | 'right'> = {};
  for (const portraitId of collectRequiredPortraitIds(manifest)) {
    gazeMap[portraitId] = resolvePortraitGaze(portraitId);
  }

  const protagonistPortraitId = resolveProtagonistPortraitId(manifest);
  const defaultListenerBackdrops: Record<
    string,
    { portraitId: string; backdropId: string; backdropFlip: boolean }
  > = {};
  for (const zoneId of manifest.spatialEntities.zones) {
    const spec = DEFAULT_PROTAGONIST_ZONE_BACKDROPS[zoneId];
    defaultListenerBackdrops[zoneId] = {
      portraitId: protagonistPortraitId,
      backdropId: spec?.backdropId ?? '',
      backdropFlip: spec?.backdropFlip ?? false,
    };
  }

  const soundFiles: Record<string, string | null> = {};
  for (const { line } of collectManifestLines(manifest)) {
    const missionOgg = path.join(missionSoundDir, `${line.ttsCacheKey}.ogg`);
    const cacheOgg = path.join(ttsCacheDir, `${line.ttsCacheKey}.ogg`);
    const candidate = fs.existsSync(missionOgg) ? missionOgg : fs.existsSync(cacheOgg) ? cacheOgg : null;
    if (candidate) {
      const dur = probeOggDurationSec(fs.readFileSync(candidate));
      soundFiles[line.id] = dur > 0 ? `/sound/${line.ttsCacheKey}.ogg` : null;
    } else {
      soundFiles[line.id] = null;
    }
  }

  const vaultUrls: Record<string, string> = {};
  for (const [assetKey, entry] of Object.entries(manifest.assetLock ?? {})) {
    vaultUrls[assetKey] = `/vault/${entry.r2Key}`;
  }

  return {
    episodeId: manifest.episodeId,
    manifest,
    gazeMap,
    defaultListenerBackdrops,
    soundFiles,
    vaultUrls,
  };
}

function renderSimulatorHtml(episodeId: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SG-2 Portrait Dialogue Simulator (${episodeId})</title>
  <style>
    :root {
      --bg: #070d12;
      --panel: #0d171d;
      --panel-alt: #122129;
      --border: #254a40;
      --accent: #5ef2a5;
      --accent-cyan: #5ed8f2;
      --text: #e5f9ee;
      --muted: #93b3a3;
      --warn: #ffd27a;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: radial-gradient(circle at top, #0f1e26 0%, #060a0e 70%);
      color: var(--text);
      font-family: "Segoe UI", "Inter", system-ui, -apple-system, sans-serif;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 14px;
    }
    .app-shell {
      width: 100%;
      max-width: 1120px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .topbar {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px 14px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      justify-content: space-between;
    }
    .topbar-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .brand {
      font-weight: 700;
      letter-spacing: 0.04em;
      color: var(--accent);
      font-size: 14px;
    }
    select, button.ctrl-btn {
      background: var(--panel-alt);
      color: var(--text);
      border: 1px solid #2c5b4f;
      border-radius: 5px;
      padding: 6px 10px;
      font-size: 12px;
      cursor: pointer;
    }
    button.ctrl-btn:hover { border-color: var(--accent); }
    button.ctrl-btn.active {
      background: #173d31;
      border-color: var(--accent);
      color: var(--accent);
    }
    .pill {
      font-size: 11px;
      padding: 4px 8px;
      border-radius: 999px;
      background: #0a1419;
      border: 1px solid #284b44;
      color: var(--accent-cyan);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }
    .pill.warn { color: var(--warn); border-color: #6b5426; }
    .stage-wrapper {
      position: relative;
      width: 100%;
      aspect-ratio: 2 / 1;
      background: #04090d;
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.55);
    }
    .dual-stage {
      position: absolute;
      inset: 0;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px;
      padding: 6px;
      transition: opacity 0.35s ease;
    }
    .stage-wrapper.scene-mode .dual-stage,
    .stage-wrapper.video-mode .dual-stage,
    .stage-wrapper.walk-mode .dual-stage {
      opacity: 0;
      pointer-events: none;
    }
    .pane {
      position: relative;
      width: 100%;
      height: 100%;
      aspect-ratio: 1 / 1;
      overflow: hidden;
      border-radius: 6px;
      background: #0b141a;
      border: 2px solid #1e3531;
      transition: border-color 0.22s ease, filter 0.22s ease;
    }
    .pane.active-speaker {
      border-color: var(--accent);
      box-shadow: inset 0 0 18px rgba(94, 242, 165, 0.18);
    }
    .pane.empty { visibility: hidden; }
    .pane img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      user-select: none;
      pointer-events: none;
    }
    .pane img.backdrop-img.flipped {
      transform: scaleX(-1);
    }
    .pane-dimmer {
      position: absolute;
      inset: 0;
      background: rgba(3, 8, 12, 0.55);
      opacity: 0;
      transition: opacity 0.22s ease;
      pointer-events: none;
    }
    .pane.dimmed .pane-dimmer { opacity: 1; }
    .pane-tag {
      position: absolute;
      left: 10px;
      bottom: 10px;
      background: rgba(6, 12, 16, 0.84);
      border: 1px solid #2b5448;
      border-radius: 4px;
      padding: 3px 8px;
      font-size: 11px;
      color: var(--text);
      letter-spacing: 0.03em;
    }
    .scene-overlay, .walk-overlay, .video-overlay {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.35s ease;
      background: #04090d;
    }
    .stage-wrapper.scene-mode .scene-overlay {
      opacity: 1;
      pointer-events: auto;
    }
    .scene-overlay img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    .stage-wrapper.walk-mode .walk-overlay {
      opacity: 1;
      pointer-events: auto;
      background: radial-gradient(circle at center, rgba(16, 36, 42, 0.96), rgba(5, 10, 14, 0.98));
    }
    .walk-card {
      max-width: 560px;
      padding: 24px 28px;
      background: var(--panel);
      border: 1px solid var(--accent-cyan);
      border-radius: 10px;
      text-align: center;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
    }
    .walk-kicker {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: var(--accent-cyan);
    }
    .walk-title {
      font-size: 20px;
      font-weight: 700;
      margin: 0;
    }
    .walk-desc {
      margin: 0;
      color: var(--muted);
      font-size: 14px;
      line-height: 1.5;
    }
    .stage-wrapper.video-mode .video-overlay {
      opacity: 1;
      pointer-events: auto;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
    }
    .video-overlay video {
      width: 100%;
      height: 100%;
      max-height: calc(100% - 42px);
      background: #000;
      border-radius: 6px;
    }
    .video-controls {
      display: flex;
      gap: 10px;
    }
    .dialogue-panel {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .speaker-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      border-bottom: 1px solid #1c352f;
      padding-bottom: 8px;
    }
    .speaker-name {
      font-size: 16px;
      font-weight: 700;
      color: var(--accent);
    }
    .line-badges {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .line-text {
      font-size: 16px;
      line-height: 1.55;
      color: #f0fff6;
      min-height: 52px;
    }
    .tone-note {
      font-size: 12px;
      color: var(--muted);
      font-style: italic;
    }
    .choices-list {
      display: flex;
      flex-direction: column;
      gap: 7px;
      margin-top: 4px;
    }
    button.choice-btn {
      text-align: left;
      background: #10231e;
      color: var(--text);
      border: 1px solid #2b6150;
      border-radius: 6px;
      padding: 10px 14px;
      font-size: 14px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 8px;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    button.choice-btn:hover {
      background: #17362e;
      border-color: var(--accent);
    }
    .choice-tag {
      font-size: 11px;
      padding: 2px 6px;
      border-radius: 4px;
      background: #0a1916;
      border: 1px solid #356c5c;
      color: var(--accent-cyan);
      text-transform: uppercase;
      font-weight: 600;
      flex-shrink: 0;
    }
    .choice-tag.reviewed {
      color: var(--muted);
      border-color: #3a4f4a;
    }
    .primary-btn {
      align-self: center;
      background: #174636;
      color: #ecfff5;
      border: 1px solid var(--accent);
      border-radius: 6px;
      padding: 10px 18px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .primary-btn:hover { background: #1f5c47; }
  </style>
</head>
<body>
  <div class="app-shell">
    <div class="topbar">
      <div class="topbar-group">
        <span class="brand" id="ep-title">SG-2 SIMULATOR</span>
        <select id="beat-select" title="Jump to Beat / Node"></select>
        <button class="ctrl-btn" id="btn-replay">Replay Line</button>
        <button class="ctrl-btn active" id="btn-autoadvance">Auto-Advance: ON</button>
        <button class="ctrl-btn" id="btn-mute">Mute: OFF</button>
        <button class="ctrl-btn" id="btn-autoskip">Auto-Skip Walks: OFF</button>
        <button class="ctrl-btn" id="btn-restart">Restart</button>
      </div>
      <div class="topbar-group">
        <span class="pill" id="audio-status">AUDIO: READY</span>
        <span class="pill" id="node-inspector">zone / node</span>
      </div>
    </div>

    <div class="stage-wrapper" id="stage-wrapper">
      <div class="dual-stage">
        <div class="pane empty" id="pane-left">
          <img class="backdrop-img" id="left-backdrop" alt="" />
          <img class="portrait-img" id="left-portrait" alt="" />
          <div class="pane-dimmer"></div>
          <div class="pane-tag" id="left-tag"></div>
        </div>
        <div class="pane empty" id="pane-right">
          <img class="backdrop-img" id="right-backdrop" alt="" />
          <img class="portrait-img" id="right-portrait" alt="" />
          <div class="pane-dimmer"></div>
          <div class="pane-tag" id="right-tag"></div>
        </div>
      </div>

      <div class="scene-overlay">
        <img id="scene-plate-img" alt="Widescreen Scene Plate" />
      </div>

      <div class="walk-overlay">
        <div class="walk-card">
          <div class="walk-kicker" id="walk-kicker">3D SGC HUB TRAVERSAL</div>
          <h2 class="walk-title" id="walk-title">Proceed to Next Station</h2>
          <p class="walk-desc" id="walk-desc"></p>
          <button class="primary-btn" id="btn-arrive">Arrive at Destination -&gt;</button>
        </div>
      </div>

      <div class="video-overlay">
        <video id="cold-open-video" controls playsinline></video>
        <div class="video-controls">
          <button class="ctrl-btn" id="btn-replay-video">Replay Cold Open</button>
          <button class="ctrl-btn" id="btn-close-video">Close &amp; Restart</button>
        </div>
      </div>
    </div>

    <div class="dialogue-panel">
      <div class="speaker-row">
        <div class="speaker-name" id="speaker-name">Loading...</div>
        <div class="line-badges">
          <span class="pill" id="line-counter">Line 1/1</span>
          <span class="pill" id="pacing-badge">standard_banter</span>
          <span class="pill" id="effect-badge" style="display:none;"></span>
        </div>
      </div>
      <div class="line-text" id="line-text"></div>
      <div class="tone-note" id="tone-note"></div>
      <div class="choices-list" id="choices-list"></div>
    </div>
  </div>

  <audio id="voice-audio"></audio>

  <script>
    (function () {
      const stageWrapper = document.getElementById('stage-wrapper');
      const epTitleEl = document.getElementById('ep-title');
      const beatSelect = document.getElementById('beat-select');
      const btnReplay = document.getElementById('btn-replay');
      const btnAutoAdvance = document.getElementById('btn-autoadvance');
      const btnMute = document.getElementById('btn-mute');
      const btnAutoSkip = document.getElementById('btn-autoskip');
      const btnRestart = document.getElementById('btn-restart');
      const audioStatusEl = document.getElementById('audio-status');
      const nodeInspectorEl = document.getElementById('node-inspector');

      const paneLeft = document.getElementById('pane-left');
      const leftBackdrop = document.getElementById('left-backdrop');
      const leftPortrait = document.getElementById('left-portrait');
      const leftTag = document.getElementById('left-tag');

      const paneRight = document.getElementById('pane-right');
      const rightBackdrop = document.getElementById('right-backdrop');
      const rightPortrait = document.getElementById('right-portrait');
      const rightTag = document.getElementById('right-tag');

      const scenePlateImg = document.getElementById('scene-plate-img');
      const walkKicker = document.getElementById('walk-kicker');
      const walkTitle = document.getElementById('walk-title');
      const walkDesc = document.getElementById('walk-desc');
      const btnArrive = document.getElementById('btn-arrive');

      const coldOpenVideo = document.getElementById('cold-open-video');
      const btnReplayVideo = document.getElementById('btn-replay-video');
      const btnCloseVideo = document.getElementById('btn-close-video');

      const speakerNameEl = document.getElementById('speaker-name');
      const lineCounterEl = document.getElementById('line-counter');
      const pacingBadgeEl = document.getElementById('pacing-badge');
      const effectBadgeEl = document.getElementById('effect-badge');
      const lineTextEl = document.getElementById('line-text');
      const toneNoteEl = document.getElementById('tone-note');
      const choicesListEl = document.getElementById('choices-list');
      const audioEl = document.getElementById('voice-audio');

      let bundle = null;
      const state = {
        currentNodeId: null,
        lineIndex: 0,
        activeZoneId: null,
        leftSlot: null,
        rightSlot: null,
        autoAdvance: true,
        muted: false,
        autoSkipWalks: false,
        visitedHubs: new Set(),
        visitedChoices: new Set(),
        pendingWalkNodeId: null,
        advanceTimer: null,
        awaitingContinue: false,
      };

      const ZONE_LABELS = {
        zone_sgc_elevator: 'Level 28 Elevator Landing',
        zone_sgc_armory: 'SGC Armory (East Wing)',
        zone_sgc_controlroom: 'SGC Control Room',
        zone_sgc_malpbay: 'MALP Maintenance Bay',
        zone_sgc_infirmary: 'SGC Infirmary (West Wing)',
        zone_sgc_briefing: 'SGC Briefing Room',
      };

      function clearTimers() {
        if (state.advanceTimer !== null) {
          clearTimeout(state.advanceTimer);
          state.advanceTimer = null;
        }
      }

      function stopAudio() {
        clearTimers();
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
      }

      function isWidescreenBackdrop(bgId) {
        return Boolean(bgId && (bgId.startsWith('backdrop_scene_') || bgId.startsWith('backdrop_wide_')));
      }

      function resolveBackdropUrl(bgId) {
        if (!bgId || !bundle) return '';
        return bundle.vaultUrls[bgId] || '';
      }

      function resolvePortraitUrl(portraitId) {
        if (!portraitId || !bundle) return '';
        return bundle.vaultUrls[portraitId] || '';
      }

      function applyPane(paneEl, bgEl, portEl, tagEl, slot, isActiveSpeaker) {
        if (!slot) {
          paneEl.classList.add('empty');
          paneEl.classList.remove('active-speaker', 'dimmed');
          bgEl.removeAttribute('src');
          portEl.removeAttribute('src');
          tagEl.textContent = '';
          return;
        }
        paneEl.classList.remove('empty');
        paneEl.classList.toggle('active-speaker', isActiveSpeaker);
        paneEl.classList.toggle('dimmed', !isActiveSpeaker);

        const bgUrl = resolveBackdropUrl(slot.backdropId);
        if (bgUrl) {
          bgEl.src = bgUrl;
          bgEl.style.display = 'block';
        } else {
          bgEl.removeAttribute('src');
          bgEl.style.display = 'none';
        }
        bgEl.classList.toggle('flipped', Boolean(slot.backdropFlip));

        const portUrl = resolvePortraitUrl(slot.portraitId);
        if (portUrl) {
          portEl.src = portUrl;
          portEl.style.display = 'block';
        } else {
          portEl.removeAttribute('src');
          portEl.style.display = 'none';
        }
        tagEl.textContent = slot.label || slot.portraitId;
      }

      function updateStageForLine(node, line) {
        const effBg = line.backdropId || node.backdropId || '';
        const effFlip =
          line.backdropFlip !== undefined
            ? Boolean(line.backdropFlip)
            : line.backdropId && line.backdropId !== node.backdropId
              ? false
              : Boolean(node.backdropFlip);

        if (isWidescreenBackdrop(effBg)) {
          stageWrapper.classList.add('scene-mode');
          stageWrapper.classList.remove('walk-mode', 'video-mode');
          scenePlateImg.src = resolveBackdropUrl(effBg);
          return;
        }

        stageWrapper.classList.remove('scene-mode', 'walk-mode', 'video-mode');

        const gaze = bundle.gazeMap[node.portraitId] || 'left';
        const preferredSide = gaze === 'right' ? 'left' : 'right';
        let activeSide = preferredSide;

        if (state.leftSlot && state.leftSlot.portraitId === node.portraitId) {
          activeSide = 'left';
        } else if (state.rightSlot && state.rightSlot.portraitId === node.portraitId) {
          activeSide = 'right';
        } else if (preferredSide === 'left' && !state.leftSlot) {
          activeSide = 'left';
        } else if (preferredSide === 'right' && !state.rightSlot) {
          activeSide = 'right';
        } else if (preferredSide === 'right' && !state.leftSlot) {
          activeSide = 'left';
        } else if (preferredSide === 'left' && !state.rightSlot) {
          activeSide = 'right';
        }

        const vp = bundle.manifest.voiceProfiles[node.speaker];
        const shortLabel = (vp && vp.characterName) || line.speakerName || node.portraitId;
        const newSlot = {
          portraitId: node.portraitId,
          backdropId: effBg,
          backdropFlip: effFlip,
          label: shortLabel,
        };

        if (activeSide === 'left') {
          state.leftSlot = newSlot;
        } else {
          state.rightSlot = newSlot;
        }

        applyPane(paneLeft, leftBackdrop, leftPortrait, leftTag, state.leftSlot, activeSide === 'left');
        applyPane(paneRight, rightBackdrop, rightPortrait, rightTag, state.rightSlot, activeSide === 'right');
      }

      function renderChoices(node) {
        choicesListEl.innerHTML = '';
        const isLast = state.lineIndex >= node.lines.length - 1;
        state.awaitingContinue = !isLast;

        if (!isLast) {
          const btn = document.createElement('button');
          btn.className = 'choice-btn';
          btn.innerHTML = '<span class="choice-tag">SPACE</span><span>Continue</span>';
          btn.addEventListener('click', () => advanceLine());
          choicesListEl.appendChild(btn);
          return;
        }

        if (node.kind === 'terminal' || node.isTerminal) {
          const btn = document.createElement('button');
          btn.className = 'choice-btn';
          const isColdOpen = bundle.manifest.commitTrigger === 'prologue_cold_open';
          btn.innerHTML = isColdOpen
            ? '<span class="choice-tag">FINALE</span><span>Continue -&gt; Cold Open</span>'
            : '<span class="choice-tag">END</span><span>Close Dialogue</span>';
          btn.addEventListener('click', () => {
            stopAudio();
            if (isColdOpen) {
              launchColdOpenVideo();
            } else {
              openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
            }
          });
          choicesListEl.appendChild(btn);
          return;
        }

        for (const choice of node.choices || []) {
          const btn = document.createElement('button');
          btn.className = 'choice-btn';

          if (node.kind === 'inquiry_hub' && state.visitedChoices.has(choice.id)) {
            const revTag = document.createElement('span');
            revTag.className = 'choice-tag reviewed';
            revTag.textContent = 'Reviewed';
            btn.appendChild(revTag);
          }

          if (choice.lane) {
            const laneTag = document.createElement('span');
            laneTag.className = 'choice-tag';
            laneTag.textContent = choice.lane;
            btn.appendChild(laneTag);
          }

          const labelSpan = document.createElement('span');
          labelSpan.textContent = choice.label;
          btn.appendChild(labelSpan);

          btn.addEventListener('click', () => selectChoice(node, choice));
          choicesListEl.appendChild(btn);
        }
      }

      function renderCurrentLine(suppressAudio) {
        clearTimers();
        const node = bundle.manifest.dialogueGraph.nodes[state.currentNodeId];
        if (!node) return;

        const lines = node.lines || [];
        if (state.lineIndex < 0) state.lineIndex = 0;
        if (state.lineIndex >= lines.length) state.lineIndex = lines.length - 1;

        const line = lines[state.lineIndex];
        updateStageForLine(node, line);

        speakerNameEl.textContent = line.speakerName + ' [' + line.voiceProfile + ']';
        lineCounterEl.textContent = 'Line ' + (state.lineIndex + 1) + '/' + lines.length;
        pacingBadgeEl.textContent = line.pacingMode || 'standard_banter';
        if (line.audioEffect && line.audioEffect !== 'none') {
          effectBadgeEl.style.display = 'inline-block';
          effectBadgeEl.textContent = line.audioEffect;
        } else {
          effectBadgeEl.style.display = 'none';
        }

        lineTextEl.textContent = line.text;
        toneNoteEl.textContent = 'Tone: ' + line.toneInstruction;
        nodeInspectorEl.textContent = node.zoneId + ' · ' + node.id + ' (' + node.kind + ')';
        beatSelect.value = node.id;

        renderChoices(node);

        const soundUrl = bundle.soundFiles[line.id];
        const isLast = state.lineIndex >= lines.length - 1;
        stopAudio();

        if (suppressAudio) {
          audioStatusEl.textContent = 'AUDIO: QUIET HUB RETURN';
          audioStatusEl.className = 'pill';
          return;
        }

        if (!soundUrl) {
          audioStatusEl.textContent = 'AUDIO: TEXT-ONLY STUB';
          audioStatusEl.className = 'pill warn';
          return;
        }

        if (state.muted) {
          audioStatusEl.textContent = 'AUDIO: MUTED';
          audioStatusEl.className = 'pill warn';
          return;
        }

        audioStatusEl.textContent = 'AUDIO: PLAYING';
        audioStatusEl.className = 'pill';
        audioEl.src = soundUrl;
        audioEl.onended = () => {
          audioStatusEl.textContent = 'AUDIO: COMPLETE';
          if (!isLast && state.autoAdvance) {
            state.advanceTimer = setTimeout(() => {
              advanceLine();
            }, 300);
          }
        };
        audioEl.play().catch(() => {
          audioStatusEl.textContent = 'AUDIO: CLICK REPLAY';
          audioStatusEl.className = 'pill warn';
        });
      }

      function advanceLine() {
        const node = bundle.manifest.dialogueGraph.nodes[state.currentNodeId];
        if (!node) return;
        stopAudio();
        if (state.lineIndex < node.lines.length - 1) {
          state.lineIndex += 1;
          renderCurrentLine(false);
        } else {
          renderCurrentLine(true);
        }
      }

      function openNode(nodeId, opts = {}) {
        const node = bundle.manifest.dialogueGraph.nodes[nodeId];
        if (!node) return;

        stopAudio();
        coldOpenVideo.pause();
        stageWrapper.classList.remove('video-mode', 'walk-mode');

        if (opts.resetZone || node.zoneId !== state.activeZoneId) {
          state.activeZoneId = node.zoneId;
          state.leftSlot = null;
          state.rightSlot = null;
          const def = bundle.defaultListenerBackdrops[node.zoneId];
          if (def && def.portraitId && def.portraitId !== node.portraitId) {
            const defGaze = bundle.gazeMap[def.portraitId] || 'left';
            const defVp = Object.values(bundle.manifest.voiceProfiles).find(
              (v) => v.unitId === bundle.manifest.protagonistUnitId,
            );
            const defSlot = {
              portraitId: def.portraitId,
              backdropId: def.backdropId,
              backdropFlip: def.backdropFlip,
              label: (defVp && defVp.characterName) || 'Maj. Callum Mercer',
            };
            if (defGaze === 'right') {
              state.leftSlot = defSlot;
            } else {
              state.rightSlot = defSlot;
            }
          }
        }

        state.currentNodeId = nodeId;
        const isQuietHubReturn = node.kind === 'inquiry_hub' && state.visitedHubs.has(nodeId);
        if (node.kind === 'inquiry_hub') {
          state.visitedHubs.add(nodeId);
        }

        if (isQuietHubReturn) {
          state.lineIndex = Math.max(0, (node.lines || []).length - 1);
          renderCurrentLine(true);
        } else {
          state.lineIndex = 0;
          renderCurrentLine(false);
        }
      }

      function selectChoice(currentNode, choice) {
        if (currentNode.kind === 'inquiry_hub') {
          state.visitedChoices.add(choice.id);
        }
        const nextNode = bundle.manifest.dialogueGraph.nodes[choice.nextNodeId];
        if (!nextNode) return;

        if (nextNode.zoneId !== currentNode.zoneId && !state.autoSkipWalks) {
          stopAudio();
          state.pendingWalkNodeId = nextNode.id;
          const fromLabel = ZONE_LABELS[currentNode.zoneId] || currentNode.zoneId;
          const toLabel = ZONE_LABELS[nextNode.zoneId] || nextNode.zoneId;
          const isGateRoomWalk =
            currentNode.zoneId === 'zone_sgc_controlroom' && nextNode.zoneId === 'zone_sgc_malpbay';

          walkKicker.textContent = isGateRoomWalk
            ? '3D GATE ROOM FLOOR TRAVERSAL'
            : '3D SGC HUB TRAVERSAL';
          walkTitle.textContent = fromLabel + ' -> ' + toLabel;
          walkDesc.textContent = isGateRoomWalk
            ? 'Descend from the Control Room and cross the 3D Stargate Gate Room floor beneath the iris and embarkation ramp toward the MALP Maintenance Bay.'
            : 'Closing 2D Portrait Dialogue to walk through the 3D Cheyenne Mountain SGC corridor to ' + toLabel + '.';

          stageWrapper.classList.remove('scene-mode', 'video-mode');
          stageWrapper.classList.add('walk-mode');
          choicesListEl.innerHTML = '';
          return;
        }

        openNode(nextNode.id);
      }

      function launchColdOpenVideo() {
        stopAudio();
        stageWrapper.classList.remove('scene-mode', 'walk-mode');
        stageWrapper.classList.add('video-mode');
        const videoUrl = bundle.vaultUrls['intro_s01_sterling'] || '/vault/video/intro_s01_sterling.mp4';
        coldOpenVideo.src = videoUrl;
        coldOpenVideo.currentTime = 0;
        coldOpenVideo.play().catch(() => {});
      }

      btnArrive.addEventListener('click', () => {
        if (state.pendingWalkNodeId) {
          const targetId = state.pendingWalkNodeId;
          state.pendingWalkNodeId = null;
          openNode(targetId);
        }
      });

      btnReplay.addEventListener('click', () => renderCurrentLine(false));

      btnAutoAdvance.addEventListener('click', () => {
        state.autoAdvance = !state.autoAdvance;
        btnAutoAdvance.textContent = 'Auto-Advance: ' + (state.autoAdvance ? 'ON' : 'OFF');
        btnAutoAdvance.classList.toggle('active', state.autoAdvance);
      });

      btnMute.addEventListener('click', () => {
        state.muted = !state.muted;
        btnMute.textContent = 'Mute: ' + (state.muted ? 'ON' : 'OFF');
        btnMute.classList.toggle('active', state.muted);
        if (state.muted) {
          stopAudio();
          audioStatusEl.textContent = 'AUDIO: MUTED';
          audioStatusEl.className = 'pill warn';
        } else {
          renderCurrentLine(false);
        }
      });

      btnAutoSkip.addEventListener('click', () => {
        state.autoSkipWalks = !state.autoSkipWalks;
        btnAutoSkip.textContent = 'Auto-Skip Walks: ' + (state.autoSkipWalks ? 'ON' : 'OFF');
        btnAutoSkip.classList.toggle('active', state.autoSkipWalks);
      });

      btnRestart.addEventListener('click', () => {
        state.visitedHubs.clear();
        state.visitedChoices.clear();
        state.pendingWalkNodeId = null;
        openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
      });

      beatSelect.addEventListener('change', () => {
        state.pendingWalkNodeId = null;
        openNode(beatSelect.value, { resetZone: true });
      });

      btnReplayVideo.addEventListener('click', () => {
        coldOpenVideo.currentTime = 0;
        coldOpenVideo.play().catch(() => {});
      });

      btnCloseVideo.addEventListener('click', () => {
        coldOpenVideo.pause();
        coldOpenVideo.removeAttribute('src');
        stageWrapper.classList.remove('video-mode');
        state.visitedHubs.clear();
        state.visitedChoices.clear();
        openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
      });

      window.addEventListener('keydown', (e) => {
        if (e.code !== 'Space') return;
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'VIDEO') return;
        if (state.awaitingContinue) {
          e.preventDefault();
          advanceLine();
        }
      });

      fetch('/api/episode')
        .then((res) => res.json())
        .then((data) => {
          bundle = data;
          epTitleEl.textContent = bundle.episodeId.toUpperCase() + ': ' + bundle.manifest.title;
          beatSelect.innerHTML = '';
          for (const node of Object.values(bundle.manifest.dialogueGraph.nodes)) {
            const opt = document.createElement('option');
            opt.value = node.id;
            opt.textContent = node.zoneId.replace('zone_sgc_', '') + ' :: ' + node.id + ' (' + node.kind + ')';
            beatSelect.appendChild(opt);
          }
          openNode(bundle.manifest.dialogueGraph.entryNodeId, { resetZone: true });
        })
        .catch((err) => {
          speakerNameEl.textContent = 'Failed loading episode bundle';
          lineTextEl.textContent = String(err);
        });
    })();
  </script>
</body>
</html>
`;
}

/**
 * Creates a standalone HTTP server for out-of-game Dual-Pane Portrait Dialogue QA.
 */
export function createDialoguePreviewServer(options: PreviewServerOptions = {}): http.Server {
  const episodeId = options.episodeId ?? 'ep00';
  const rootDir = options.rootDir ?? process.cwd();
  const storyRepoDir = options.storyRepoDir ?? path.resolve(rootDir, '../arma3-sg2-story');

  const manifest = loadEpisodeManifest(episodeId, storyRepoDir);
  const localVaultDir = path.join(rootDir, DEFAULT_VAULT_DIR);
  const storyVaultDir = path.join(storyRepoDir, DEFAULT_VAULT_DIR);
  const target = EPISODE_BUILD_TARGETS[manifest.episodeId] ?? { mapSuffix: 'sgc_hub' };
  const missionSoundDir = path.join(
    rootDir,
    'build',
    'missions',
    `${manifest.episodeId}.${target.mapSuffix}`,
    'sound',
  );
  const ttsCacheDir = path.join(rootDir, 'build', 'tts-cache');

  return http.createServer((req, res) => {
    const method = req.method ?? 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      sendError(res, 405, 'Method Not Allowed');
      return;
    }

    const rawUrl = req.url ?? '/';
    const queryIdx = rawUrl.indexOf('?');
    const rawPath = queryIdx >= 0 ? rawUrl.slice(0, queryIdx) : rawUrl;

    if (rawPath === '/' || rawPath === '/index.html') {
      const html = renderSimulatorHtml(manifest.episodeId);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      if (method === 'HEAD') {
        res.end();
        return;
      }
      res.end(html);
      return;
    }

    if (rawPath === '/api/episode') {
      const bundle = buildEpisodeBundle(manifest, rootDir);
      if (method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end();
        return;
      }
      sendJson(res, 200, bundle);
      return;
    }

    if (rawPath.startsWith('/vault/')) {
      const subPath = rawPath.slice('/vault/'.length);
      const resolved = resolveSafeFileInsideDirs(subPath, [localVaultDir, storyVaultDir]);
      if (resolved.status !== 200) {
        sendError(res, resolved.status, resolved.message);
        return;
      }
      serveFileWithRangeSupport(req, res, resolved.filePath);
      return;
    }

    if (rawPath.startsWith('/sound/')) {
      const subPath = rawPath.slice('/sound/'.length);
      const resolved = resolveSafeFileInsideDirs(subPath, [missionSoundDir, ttsCacheDir]);
      if (resolved.status !== 200) {
        sendError(res, resolved.status, resolved.message);
        return;
      }
      serveFileWithRangeSupport(req, res, resolved.filePath);
      return;
    }

    sendError(res, 404, 'Not Found');
  });
}

function parsePreviewCliArgs(argv: string[]): { episodeId: string; port: number } {
  let episodeId = 'ep00';
  let port = 4173;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port' && i + 1 < argv.length) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
        port = parsed;
      }
      i += 1;
    } else if (arg === '--episode' && i + 1 < argv.length) {
      episodeId = argv[i + 1];
      i += 1;
    } else if (!arg.startsWith('-')) {
      episodeId = arg;
    }
  }

  return { episodeId, port };
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isMainEntry) {
  (async () => {
    const { episodeId, port } = parsePreviewCliArgs(process.argv.slice(2));
    const rootDir = process.cwd();
    const manifest = loadEpisodeManifest(episodeId);

    const vaultSummary = await syncEpisodeVaultAssets(manifest);
    console.log(
      `[preview] Vault sync (${manifest.episodeId}): ${vaultSummary.localHits}/${vaultSummary.totalAssets} local`,
    );

    const target = EPISODE_BUILD_TARGETS[manifest.episodeId] ?? { mapSuffix: 'sgc_hub' };
    const missionBuildDir = path.join(
      rootDir,
      'build',
      'missions',
      `${manifest.episodeId}.${target.mapSuffix}`,
    );
    const soundDir = path.join(missionBuildDir, 'sound');
    const expectedLineCount = collectManifestLines(manifest).length;
    const existingOggs = fs.existsSync(soundDir)
      ? fs.readdirSync(soundDir).filter((f) => f.endsWith('.ogg')).length
      : 0;

    if (!fs.existsSync(missionBuildDir) || existingOggs < expectedLineCount) {
      console.log(`[preview] Building ${manifest.episodeId} sound & portrait assets...`);
      await buildEpisode(manifest.episodeId, { textOnly: true });
    }

    const server = createDialoguePreviewServer({ episodeId: manifest.episodeId, rootDir });
    server.listen(port, '127.0.0.1', () => {
      console.log(
        `[preview] Dual-Pane Portrait Dialogue Simulator listening at http://127.0.0.1:${port} (${manifest.episodeId})`,
      );
    });
  })().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[preview] ERROR: ${message}`);
    process.exit(1);
  });
}
