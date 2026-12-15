/**
 * Inline CSS stylesheet for the Dual-Pane Portrait Dialogue Simulator HTML UI.
 */

export const SIMULATOR_STYLES_CSS = `    :root {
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
    .volume-control {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--panel-alt);
      border: 1px solid #2c5b4f;
      border-radius: 5px;
      padding: 4px 8px;
      font-size: 12px;
      color: var(--text);
    }
    .volume-control input[type="range"] {
      width: 78px;
      accent-color: var(--accent);
      cursor: pointer;
    }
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
    .stage-wrapper.scene-mode {
      aspect-ratio: 16 / 9;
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
    .scene-overlay, .walk-overlay {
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
      transform-origin: 50.65% 37.56%;
      transform: scale(1);
    }
    .scene-overlay img.event-horizon-zoom {
      transform: scale(7.5);
      transition: transform 1.75s cubic-bezier(0.35, 0.0, 0.85, 1.0);
    }
    .event-horizon-flash {
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0;
      background: radial-gradient(circle at 50.65% 37.56%, #ffffff 0%, #8be9ff 34%, #0ea5e9 68%, #020813 100%);
    }
    .event-horizon-flash.swelling {
      opacity: 1;
      transition: opacity 0.65s ease-in;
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
    .cinema-overlay {
      position: fixed;
      inset: 0;
      width: 100vw;
      height: 100vh;
      z-index: 9999;
      background: #000;
      display: none;
      align-items: center;
      justify-content: center;
    }
    .cinema-overlay.active {
      display: flex;
    }
    .cinema-overlay video {
      width: 100%;
      height: 100%;
      object-fit: contain;
      background: #000;
    }
    .cinema-flash {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(circle at 50.65% 37.56%, #ffffff 0%, #8be9ff 34%, #0ea5e9 68%, #020813 100%);
      opacity: 1;
      transition: opacity 0.45s ease-out;
    }
    .cinema-flash.dissolved {
      opacity: 0;
    }
    .cinema-controls {
      position: absolute;
      top: 16px;
      right: 16px;
      display: flex;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      background: rgba(6, 12, 16, 0.72);
      border: 1px solid rgba(94, 242, 165, 0.3);
      opacity: 0;
      transition: opacity 0.25s ease;
      z-index: 2;
    }
    .cinema-overlay.controls-visible .cinema-controls,
    .cinema-controls:hover,
    .cinema-controls:focus-within {
      opacity: 1;
    }
    .dialogue-panel {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      transition: opacity 0.35s ease;
    }
    .dialogue-panel.fading-out {
      opacity: 0;
      pointer-events: none;
    }
    .unlock-banner {
      width: 100%;
      background: linear-gradient(90deg, #133b38 0%, #174939 100%);
      color: #eafff5;
      border: 1px solid var(--accent-cyan);
      border-radius: 6px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.03em;
      cursor: pointer;
      text-align: center;
    }
    .unlock-banner:hover {
      border-color: var(--accent);
      background: linear-gradient(90deg, #184d49 0%, #1d5d48 100%);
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
    .primary-btn:hover { background: #1f5c47; }`;
