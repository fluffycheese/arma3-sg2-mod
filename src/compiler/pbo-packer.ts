/**
 * Pure TypeScript Bohemia Interactive .pbo Archive Packer & Unpacker.
 * Emits standard uncompressed Arma 3 PBO archives with Vers prefix header and SHA-1 trailer.
 */

import crypto from 'node:crypto';

export interface PboInputFile {
  relativePath: string;
  content: Buffer | string;
}

export interface PackPboOptions {
  prefix: string;
  files: PboInputFile[];
  properties?: Record<string, string>;
}

export interface UnpackedPbo {
  prefix: string;
  properties: Record<string, string>;
  files: Map<string, Buffer>;
}

const VERS_MIME = 0x56657273; // 'sreV' little-endian -> 'Vers' tag

function normalizePboRelativePath(rawPath: string): string {
  const converted = rawPath.replace(/\//g, '\\').replace(/^\\+/, '').replace(/\\+$/, '');
  if (!converted) {
    throw new Error('PBO entry relativePath cannot be empty');
  }
  const segments = converted.split('\\');
  if (segments.some((seg) => seg === '' || seg === '.' || seg === '..')) {
    throw new Error(`Invalid PBO relativePath: "${rawPath}"`);
  }
  return converted;
}

function writeCString(text: string): Buffer {
  return Buffer.concat([Buffer.from(text, 'utf8'), Buffer.from([0x00])]);
}

function readCString(buf: Buffer, offset: number): { value: string; nextOffset: number } {
  const zeroIdx = buf.indexOf(0x00, offset);
  if (zeroIdx === -1) {
    throw new Error(`Unterminated C-string at PBO offset ${offset}`);
  }
  return {
    value: buf.toString('utf8', offset, zeroIdx),
    nextOffset: zeroIdx + 1,
  };
}

/**
 * Packs files into a deterministic Bohemia Interactive .pbo archive with Vers properties and SHA-1 checksum.
 */
export function packPbo(options: PackPboOptions): Buffer {
  const normalizedPrefix = options.prefix.replace(/\//g, '\\').replace(/^\\+|\\+$/g, '');
  if (!normalizedPrefix) {
    throw new Error('PBO prefix must be a non-empty addon path');
  }

  const seenLower = new Set<string>();
  const normalizedEntries = options.files.map((entry) => {
    const relativePath = normalizePboRelativePath(entry.relativePath);
    const lower = relativePath.toLowerCase();
    if (seenLower.has(lower)) {
      throw new Error(`Duplicate case-insensitive PBO entry: "${relativePath}"`);
    }
    seenLower.add(lower);
    const data = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, 'utf8');
    return { relativePath, lower, data };
  });

  normalizedEntries.sort((a, b) => a.lower.localeCompare(b.lower));

  const chunks: Buffer[] = [];

  // 1. Vers extended header entry
  const versHdr = Buffer.alloc(21); // "" + 0x00 + 5 uint32LE
  versHdr[0] = 0x00;
  versHdr.writeUInt32LE(VERS_MIME, 1);
  chunks.push(versHdr);

  const props: Record<string, string> = {
    prefix: normalizedPrefix,
    product: 'Arma 3',
    ...(options.properties ?? {}),
  };
  for (const [k, v] of Object.entries(props)) {
    chunks.push(writeCString(k));
    chunks.push(writeCString(v));
  }
  chunks.push(Buffer.from([0x00]));

  // 2. Directory table entries
  for (const entry of normalizedEntries) {
    chunks.push(writeCString(entry.relativePath));
    const meta = Buffer.alloc(20);
    // packingMethod = 0 (uncompressed), originalSize = 0, reserved = 0, timestamp = 0
    meta.writeUInt32LE(entry.data.length, 16);
    chunks.push(meta);
  }

  // 3. Directory end marker (empty string + 20 zero bytes)
  chunks.push(Buffer.alloc(21, 0));

  // 4. Concatenated file payloads
  for (const entry of normalizedEntries) {
    chunks.push(entry.data);
  }

  // 5. Trailer: 0x00 separator + 20-byte SHA-1 digest of preceding bytes
  const body = Buffer.concat(chunks);
  const sha1 = crypto.createHash('sha1').update(body).digest();
  return Buffer.concat([body, Buffer.from([0x00]), sha1]);
}

/**
 * Unpacks an Arma 3 .pbo archive and validates its trailing SHA-1 integrity checksum.
 */
export function unpackPbo(pboBuf: Buffer): UnpackedPbo {
  if (pboBuf.length < 43) {
    throw new Error(`PBO buffer too small (${pboBuf.length} bytes)`);
  }

  let offset = 0;
  let prefix = '';
  const properties: Record<string, string> = {};
  const entries: Array<{ relativePath: string; mime: number; origSize: number; dataSize: number }> = [];

  while (offset < pboBuf.length) {
    const { value: name, nextOffset } = readCString(pboBuf, offset);
    offset = nextOffset;
    if (offset + 20 > pboBuf.length) {
      throw new Error('Truncated PBO directory entry');
    }
    const mime = pboBuf.readUInt32LE(offset);
    const origSize = pboBuf.readUInt32LE(offset + 4);
    const dataSize = pboBuf.readUInt32LE(offset + 16);
    offset += 20;

    if (name === '' && mime === VERS_MIME) {
      while (offset < pboBuf.length) {
        const keyRes = readCString(pboBuf, offset);
        offset = keyRes.nextOffset;
        if (keyRes.value === '') break;
        const valRes = readCString(pboBuf, offset);
        offset = valRes.nextOffset;
        properties[keyRes.value] = valRes.value;
        if (keyRes.value === 'prefix') {
          prefix = valRes.value;
        }
      }
      continue;
    }

    if (name === '' && mime === 0 && dataSize === 0) {
      break;
    }

    entries.push({ relativePath: name, mime, origSize, dataSize });
  }

  const files = new Map<string, Buffer>();
  for (const entry of entries) {
    if (entry.mime !== 0 && entry.mime !== VERS_MIME) {
      throw new Error(`Unsupported compressed PBO entry mime 0x${entry.mime.toString(16)} (${entry.relativePath})`);
    }
    if (offset + entry.dataSize > pboBuf.length) {
      throw new Error(`PBO entry "${entry.relativePath}" extends past EOF`);
    }
    const content = Buffer.from(pboBuf.subarray(offset, offset + entry.dataSize));
    files.set(entry.relativePath, content);
    offset += entry.dataSize;
  }

  // Verify trailing 0x00 + 20-byte SHA-1 checksum
  if (offset + 21 !== pboBuf.length || pboBuf[offset] !== 0x00) {
    throw new Error('Missing or malformed PBO SHA-1 trailer');
  }
  const expectedDigest = pboBuf.subarray(offset + 1, offset + 21);
  const actualDigest = crypto.createHash('sha1').update(pboBuf.subarray(0, offset)).digest();
  if (!expectedDigest.equals(actualDigest)) {
    throw new Error('PBO SHA-1 checksum verification failed');
  }

  return { prefix, properties, files };
}
