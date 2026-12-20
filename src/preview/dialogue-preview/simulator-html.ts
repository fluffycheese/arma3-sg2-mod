/**
 * HTML document assembly for the Dual-Pane Portrait Dialogue Simulator UI.
 */

import { SIMULATOR_SCRIPT_EVENTS_JS } from './simulator-script-events.ts';
import { SIMULATOR_SCRIPT_PLAYBACK_JS } from './simulator-script-playback.ts';
import { SIMULATOR_SCRIPT_STAGE_JS } from './simulator-script-stage.ts';
import { SIMULATOR_STYLES_CSS } from './simulator-styles.ts';

export function renderSimulatorHtml(episodeId: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SG-2 Portrait Dialogue Simulator (${episodeId})</title>
  <style>
${SIMULATOR_STYLES_CSS}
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
        <label class="volume-control" for="volume-slider">
          <span>Vol</span>
          <input type="range" id="volume-slider" min="0" max="100" value="100" />
          <span id="volume-label">100%</span>
        </label>
        <button class="ctrl-btn" id="btn-test-audio">Test Audio</button>
        <button class="ctrl-btn" id="btn-autoskip">Auto-Skip Walks: OFF</button>
        <button class="ctrl-btn" id="btn-restart">Restart</button>
      </div>
      <div class="topbar-group">
        <span class="pill" id="audio-status">AUDIO: READY</span>
        <span class="pill" id="banter-badge" style="display:none;"></span>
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
        <div class="event-horizon-flash" id="event-horizon-flash"></div>
      </div>

      <div class="walk-overlay">
        <div class="walk-card">
          <div class="walk-kicker" id="walk-kicker">3D SGC HUB TRAVERSAL</div>
          <h2 class="walk-title" id="walk-title">Proceed to Next Station</h2>
          <p class="walk-desc" id="walk-desc"></p>
          <button class="primary-btn" id="btn-arrive">Arrive at Destination -&gt;</button>
        </div>
      </div>
    </div>

    <div class="dialogue-panel" id="dialogue-panel">
      <button class="unlock-banner" id="btn-unlock-audio" type="button" style="display:none;">
        Click to Enable Voice Audio
      </button>
      <div class="speaker-row">
        <div class="speaker-name" id="speaker-name">Loading...</div>
        <div class="line-badges">
          <span class="pill" id="line-counter">Line 1/1</span>
          <span class="pill" id="pacing-badge">standard_banter</span>
          <span class="pill" id="pov-badge" style="display:none;"></span>
          <span class="pill" id="effect-badge" style="display:none;"></span>
        </div>
      </div>
      <div class="line-text" id="line-text"></div>
      <div class="tone-note" id="tone-note"></div>
      <div class="choices-list" id="choices-list"></div>
    </div>
  </div>

  <div class="cinema-overlay" id="cinema-overlay" aria-hidden="true">
    <video id="cold-open-video" controls playsinline></video>
    <div class="cinema-flash" id="cinema-flash"></div>
    <div class="cinema-controls" id="cinema-controls">
      <button class="ctrl-btn" id="btn-replay-video">Replay Intro</button>
      <button class="ctrl-btn" id="btn-close-video">Exit Fullscreen &amp; Restart [Esc]</button>
    </div>
  </div>

  <audio id="voice-audio"></audio>

  <script>
    (function () {
${SIMULATOR_SCRIPT_STAGE_JS}

${SIMULATOR_SCRIPT_PLAYBACK_JS}

${SIMULATOR_SCRIPT_EVENTS_JS}
    })();
  </script>
</body>
</html>
`;
}
