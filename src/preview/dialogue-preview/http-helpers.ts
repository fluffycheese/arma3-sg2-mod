/**
 * Shared HTTP response, path traversal guard, and Range-capable static file helpers
 * for the Portrait Dialogue Simulator server.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { validateSafeRelativeR2Key } from '../../compiler/manifest-loader.ts';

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

export function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

export function sendError(res: http.ServerResponse, status: number, message: string): void {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(message);
}

export function resolveSafeFileInsideDirs(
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

export function serveFileWithRangeSupport(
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
