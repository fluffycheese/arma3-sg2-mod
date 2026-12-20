/**
 * Arma 3 Launcher HTML Preset Generator for Steam Workshop Playtest & Release Onboarding.
 * Emits Bohemia's standard data-type="ModContainer" preset markup so players can import
 * @SG2_Core and all verified Season Core Modpack dependencies cleanly in one click.
 */

export interface ArmaPresetModEntry {
  displayName: string;
  workshopId: string;
}

export interface ArmaLauncherPresetOptions {
  presetName: string;
  mods: ArmaPresetModEntry[];
}

const VALID_WORKSHOP_ID_RE = /^[1-9]\d*$/;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateArmaLauncherPresetHtml(options: ArmaLauncherPresetOptions): string {
  const presetName = options.presetName.trim();
  if (!presetName) {
    throw new Error('Arma Launcher presetName must be a non-empty string');
  }
  if (options.mods.length === 0) {
    throw new Error('Arma Launcher preset must include at least one mod entry');
  }

  const rows = options.mods.map((mod) => {
    const id = String(mod.workshopId).trim();
    if (!VALID_WORKSHOP_ID_RE.test(id)) {
      throw new Error(
        `Invalid Steam Workshop ID "${mod.workshopId}" for preset mod "${mod.displayName}" (expected positive numeric ID)`,
      );
    }
    const url = `https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`;
    return [
      '        <tr data-type="ModContainer">',
      `          <td data-type="DisplayName">${escapeHtml(mod.displayName)}</td>`,
      '          <td><span class="from-steam">Steam</span></td>',
      `          <td><a href="${url}" data-type="Link">${url}</a></td>`,
      '        </tr>',
    ].join('\n');
  });

  const escapedPresetName = escapeHtml(presetName);
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<html>',
    '  <head>',
    '    <meta name="arma:Type" content="preset" />',
    `    <meta name="arma:PresetName" content="${escapedPresetName}" />`,
    '    <meta name="generator" content="arma3-sg2-mod package:workshop" />',
    `    <title>Arma 3 Preset: ${escapedPresetName}</title>`,
    '    <style>',
    '      body { font-family: sans-serif; background: #14191f; color: #e6edf3; padding: 20px; }',
    '      h1 { font-size: 20px; margin-bottom: 12px; }',
    '      table { border-collapse: collapse; width: 100%; max-width: 960px; }',
    '      th, td { border: 1px solid #303a46; padding: 8px 10px; text-align: left; }',
    '      a { color: #58a6ff; }',
    '      .from-steam { color: #7ee787; font-weight: 600; }',
    '    </style>',
    '  </head>',
    '  <body>',
    `    <h1>Arma 3 Preset: <strong>${escapedPresetName}</strong></h1>`,
    '    <div class="mod-list">',
    '      <table>',
    '        <thead>',
    '          <tr><th>Display Name</th><th>Source</th><th>Steam Workshop Link</th></tr>',
    '        </thead>',
    '        <tbody>',
    ...rows,
    '        </tbody>',
    '      </table>',
    '    </div>',
    '  </body>',
    '</html>',
    '',
  ].join('\n');
}
