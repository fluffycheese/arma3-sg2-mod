/**
 * SteamCMD Workshop VDF Manifest Generator for Native Linux Uploads (`+workshop_build_item`).
 * Uses KeyValues escaping and guards visibility on updates so web-configured visibility
 * (for example Unlisted) is never clobbered unintentionally.
 */

export type SteamCmdVisibility = '0' | '1' | '2' | '3';

export interface SteamCmdVdfOptions {
  appId: string;
  publishedFileId: string;
  contentFolder: string;
  previewFile: string;
  title: string;
  description: string;
  changenote: string;
  tags?: string[];
  visibility?: SteamCmdVisibility;
}

function escapeVdfString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

export function generateSteamCmdVdf(options: SteamCmdVdfOptions): string {
  const appId = options.appId.trim();
  const publishedFileId = options.publishedFileId.trim();

  if (!/^\d+$/.test(appId)) {
    throw new Error(`Invalid Steam App ID "${options.appId}" (expected digits only)`);
  }
  if (!/^\d+$/.test(publishedFileId)) {
    throw new Error(
      `Invalid Steam PublishedFileId "${options.publishedFileId}" (expected "0" or digits only)`,
    );
  }
  if (
    options.visibility !== undefined &&
    !['0', '1', '2', '3'].includes(options.visibility)
  ) {
    throw new Error(
      `Invalid SteamCMD visibility "${options.visibility}" (expected "0", "1", "2", or "3")`,
    );
  }

  const isFirstUpload = publishedFileId === '0';
  const lines: string[] = [
    '"workshopitem"',
    '{',
    `    "appid"           "${escapeVdfString(appId)}"`,
    `    "publishedfileid" "${escapeVdfString(publishedFileId)}"`,
    `    "contentfolder"   "${escapeVdfString(options.contentFolder)}"`,
    `    "previewfile"     "${escapeVdfString(options.previewFile)}"`,
  ];

  // On first upload, default to "2" (Hidden) so Required Items can be wired in Steam Web UI
  // before switching visibility to Unlisted or Public. On updates, omit visibility unless
  // explicitly requested so existing Steam Web UI visibility stays intact.
  if (isFirstUpload) {
    lines.push(`    "visibility"      "${options.visibility ?? '2'}"`);
  } else if (options.visibility !== undefined) {
    lines.push(`    "visibility"      "${options.visibility}"`);
  }

  lines.push(
    `    "title"           "${escapeVdfString(options.title)}"`,
    `    "description"     "${escapeVdfString(options.description)}"`,
    `    "changenote"      "${escapeVdfString(options.changenote)}"`,
  );

  const tags = (options.tags ?? []).map((t) => t.trim()).filter(Boolean);
  if (isFirstUpload && tags.length > 0) {
    lines.push('    "tags"');
    lines.push('    {');
    tags.forEach((tag, idx) => {
      lines.push(`        "${idx}"           "${escapeVdfString(tag)}"`);
    });
    lines.push('    }');
  }

  lines.push('}', '');
  return lines.join('\n');
}
