/**
 * Deterministic JPEG Baseline 512x512 Validator & Stub Generator for Arma 3 RscPicture Compatibility.
 * Ensures portraits use non-progressive SOF0 (0xFFC0) encoding with exact 512x512 dimensions.
 */

import { createHash } from 'node:crypto';

export interface JpegValidationResult {
  valid: boolean;
  width: number | null;
  height: number | null;
  hasSof0: boolean;
  hasSof2: boolean;
  errors: string[];
}

const STANDALONE_MARKERS = new Set([0x00, 0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9]);

const STD_DC_LUM_BITS: readonly number[] = [0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0];
const STD_DC_LUM_VALS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const STD_DC_CHR_BITS: readonly number[] = [0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0];
const STD_DC_CHR_VALS: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const STD_AC_LUM_BITS: readonly number[] = [0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125];
const STD_AC_LUM_VALS: readonly number[] = [
  0x01, 0x02, 0x03, 0x00, 0x04, 0x11, 0x05, 0x12,
  0x21, 0x31, 0x41, 0x06, 0x13, 0x51, 0x61, 0x07,
  0x22, 0x71, 0x14, 0x32, 0x81, 0x91, 0xa1, 0x08,
  0x23, 0x42, 0xb1, 0xc1, 0x15, 0x52, 0xd1, 0xf0,
  0x24, 0x33, 0x62, 0x72, 0x82, 0x09, 0x0a, 0x16,
  0x17, 0x18, 0x19, 0x1a, 0x25, 0x26, 0x27, 0x28,
  0x29, 0x2a, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39,
  0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49,
  0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59,
  0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69,
  0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79,
  0x7a, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89,
  0x8a, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98,
  0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7,
  0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6,
  0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3, 0xc4, 0xc5,
  0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2, 0xd3, 0xd4,
  0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xe1, 0xe2,
  0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea,
  0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa,
];

const STD_AC_CHR_BITS: readonly number[] = [0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 119];
const STD_AC_CHR_VALS: readonly number[] = [
  0x00, 0x01, 0x02, 0x03, 0x11, 0x04, 0x05, 0x21,
  0x31, 0x06, 0x12, 0x41, 0x51, 0x07, 0x61, 0x71,
  0x13, 0x22, 0x32, 0x81, 0x08, 0x14, 0x42, 0x91,
  0xa1, 0xb1, 0xc1, 0x09, 0x23, 0x33, 0x52, 0xf0,
  0x15, 0x62, 0x72, 0xd1, 0x0a, 0x16, 0x24, 0x34,
  0xe1, 0x25, 0xf1, 0x17, 0x18, 0x19, 0x1a, 0x26,
  0x27, 0x28, 0x29, 0x2a, 0x35, 0x36, 0x37, 0x38,
  0x39, 0x3a, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48,
  0x49, 0x4a, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58,
  0x59, 0x5a, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68,
  0x69, 0x6a, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78,
  0x79, 0x7a, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87,
  0x88, 0x89, 0x8a, 0x92, 0x93, 0x94, 0x95, 0x96,
  0x97, 0x98, 0x99, 0x9a, 0xa2, 0xa3, 0xa4, 0xa5,
  0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xb2, 0xb3, 0xb4,
  0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xc2, 0xc3,
  0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xd2,
  0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda,
  0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9,
  0xea, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8,
  0xf9, 0xfa,
];

interface HuffmanCode {
  code: number;
  length: number;
}

function buildHuffmanEncodeTable(
  bits: readonly number[],
  vals: readonly number[],
): Map<number, HuffmanCode> {
  const table = new Map<number, HuffmanCode>();
  let code = 0;
  let valIdx = 0;

  for (let bitLen = 1; bitLen <= 16; bitLen += 1) {
    const count = bits[bitLen - 1];
    for (let i = 0; i < count; i += 1) {
      table.set(vals[valIdx], { code, length: bitLen });
      valIdx += 1;
      code += 1;
    }
    code <<= 1;
  }

  return table;
}

const DC_LUM_ENCODE = buildHuffmanEncodeTable(STD_DC_LUM_BITS, STD_DC_LUM_VALS);
const DC_CHR_ENCODE = buildHuffmanEncodeTable(STD_DC_CHR_BITS, STD_DC_CHR_VALS);
const AC_LUM_ENCODE = buildHuffmanEncodeTable(STD_AC_LUM_BITS, STD_AC_LUM_VALS);
const AC_CHR_ENCODE = buildHuffmanEncodeTable(STD_AC_CHR_BITS, STD_AC_CHR_VALS);

class JpegBitWriter {
  readonly bytes: number[] = [];
  private bitBuffer = 0;
  private bitCount = 0;

  writeBits(value: number, length: number): void {
    for (let i = length - 1; i >= 0; i -= 1) {
      this.bitBuffer = (this.bitBuffer << 1) | ((value >> i) & 1);
      this.bitCount += 1;
      if (this.bitCount === 8) {
        const byte = this.bitBuffer & 0xff;
        this.bytes.push(byte);
        if (byte === 0xff) {
          this.bytes.push(0x00);
        }
        this.bitBuffer = 0;
        this.bitCount = 0;
      }
    }
  }

  flush(): Buffer {
    if (this.bitCount > 0) {
      const padLen = 8 - this.bitCount;
      this.writeBits((1 << padLen) - 1, padLen);
    }
    return Buffer.from(this.bytes);
  }
}

function encodeMcuBlock(
  writer: JpegBitWriter,
  dcDiff: number,
  dcTable: Map<number, HuffmanCode>,
  acTable: Map<number, HuffmanCode>,
): void {
  if (dcDiff === 0) {
    const zeroSym = dcTable.get(0);
    if (!zeroSym) throw new Error('Missing DC Huffman symbol 0');
    writer.writeBits(zeroSym.code, zeroSym.length);
  } else {
    const absDiff = Math.abs(dcDiff);
    const category = Math.floor(Math.log2(absDiff)) + 1;
    const catSym = dcTable.get(category);
    if (!catSym) throw new Error(`Missing DC Huffman category ${category}`);
    writer.writeBits(catSym.code, catSym.length);
    const extraBits = dcDiff > 0 ? dcDiff : (1 << category) - 1 + dcDiff;
    writer.writeBits(extraBits, category);
  }

  const eobSym = acTable.get(0x00);
  if (!eobSym) throw new Error('Missing AC Huffman EOB symbol');
  writer.writeBits(eobSym.code, eobSym.length);
}

function buildDhtSegment(
  tableClassAndId: number,
  bits: readonly number[],
  vals: readonly number[],
): Buffer {
  const length = 2 + 1 + 16 + vals.length;
  return Buffer.from([
    0xff,
    0xc4,
    (length >> 8) & 0xff,
    length & 0xff,
    tableClassAndId,
    ...bits,
    ...vals,
  ]);
}

/**
 * Generates a deterministic, spec-compliant, decodable baseline (SOF0 0xFFC0, 8-bit YCbCr 4:4:4)
 * JPEG stub with dimensions divisible by 8 and muted tactical color derived from seed.
 */
export function createBaselineStubJpeg(seed: string, width: number, height: number): Buffer {
  if (width <= 0 || height <= 0 || width % 8 !== 0 || height % 8 !== 0) {
    throw new Error(`JPEG stub dimensions must be positive multiples of 8 (got ${width}x${height})`);
  }

  const digest = createHash('sha256').update(seed, 'utf8').digest();
  // Muted tactical YCbCr color (even steps align directly with uniform Q=16 DC quantization)
  const y = 64 + (digest[0] % 40) * 2;
  const cb = 112 + (digest[1] % 17) * 2;
  const cr = 112 + (digest[2] % 17) * 2;

  const dcY = (y - 128) / 2;
  const dcCb = (cb - 128) / 2;
  const dcCr = (cr - 128) / 2;

  const soi = Buffer.from([0xff, 0xd8]);
  const app0 = Buffer.from([
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00, // "JFIF\0"
    0x01, 0x01, // JFIF 1.01
    0x00, // aspect ratio units
    0x00, 0x01, 0x00, 0x01, // 1:1 pixel density
    0x00, 0x00, // no thumbnail
  ]);

  const uniformQ16 = new Array<number>(64).fill(16);
  const dqtLength = 2 + (1 + 64) + (1 + 64);
  const dqt = Buffer.from([
    0xff,
    0xdb,
    (dqtLength >> 8) & 0xff,
    dqtLength & 0xff,
    0x00,
    ...uniformQ16,
    0x01,
    ...uniformQ16,
  ]);

  const sof0 = Buffer.from([
    0xff, 0xc0, 0x00, 0x11,
    0x08, // 8-bit sample precision
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, // 3 components (Y, Cb, Cr)
    0x01, 0x11, 0x00, // Y: 1x1 sampling, quant table 0
    0x02, 0x11, 0x01, // Cb: 1x1 sampling, quant table 1
    0x03, 0x11, 0x01, // Cr: 1x1 sampling, quant table 1
  ]);

  const dhtDcLum = buildDhtSegment(0x00, STD_DC_LUM_BITS, STD_DC_LUM_VALS);
  const dhtDcChr = buildDhtSegment(0x01, STD_DC_CHR_BITS, STD_DC_CHR_VALS);
  const dhtAcLum = buildDhtSegment(0x10, STD_AC_LUM_BITS, STD_AC_LUM_VALS);
  const dhtAcChr = buildDhtSegment(0x11, STD_AC_CHR_BITS, STD_AC_CHR_VALS);

  const sos = Buffer.from([
    0xff, 0xda, 0x00, 0x0c,
    0x03, // 3 components in scan
    0x01, 0x00, // Y: DC 0, AC 0
    0x02, 0x11, // Cb: DC 1, AC 1
    0x03, 0x11, // Cr: DC 1, AC 1
    0x00, 0x3f, 0x00, // Ss=0, Se=63, Ah|Al=0
  ]);

  const totalMcus = (width / 8) * (height / 8);
  const writer = new JpegBitWriter();
  encodeMcuBlock(writer, dcY, DC_LUM_ENCODE, AC_LUM_ENCODE);
  encodeMcuBlock(writer, dcCb, DC_CHR_ENCODE, AC_CHR_ENCODE);
  encodeMcuBlock(writer, dcCr, DC_CHR_ENCODE, AC_CHR_ENCODE);

  for (let mcu = 1; mcu < totalMcus; mcu += 1) {
    encodeMcuBlock(writer, 0, DC_LUM_ENCODE, AC_LUM_ENCODE);
    encodeMcuBlock(writer, 0, DC_CHR_ENCODE, AC_CHR_ENCODE);
    encodeMcuBlock(writer, 0, DC_CHR_ENCODE, AC_CHR_ENCODE);
  }

  const scanData = writer.flush();
  const eoi = Buffer.from([0xff, 0xd9]);

  return Buffer.concat([
    soi,
    app0,
    dqt,
    sof0,
    dhtDcLum,
    dhtDcChr,
    dhtAcLum,
    dhtAcChr,
    sos,
    scanData,
    eoi,
  ]);
}

/**
 * Generates a deterministic, spec-compliant, decodable 512x512 baseline (SOF0 0xFFC0,
 * 8-bit YCbCr 4:4:4) JPEG stub with a muted tactical color derived from portraitId.
 */
export function createPortraitStubJpeg512(portraitId: string): Buffer {
  return createBaselineStubJpeg(portraitId, 512, 512);
}

/**
 * Generates a deterministic 1024x576 baseline (SOF0) JPEG stub for widescreen scene plates.
 */
export function createSceneStubJpeg1024x576(backdropId: string): Buffer {
  return createBaselineStubJpeg(backdropId, 1024, 576);
}

/**
 * Inspects JPEG marker segments to verify SOI (0xFFD8FF), SOF0 baseline (0xFFC0) at expected
 * dimensions (default 512x512), and absence of progressive SOF2 (0xFFC2).
 */
export function inspectJpegMarkers(
  buffer: Buffer,
  fileLabel = 'portrait.jpg',
  expectedWidth = 512,
  expectedHeight = 512,
): JpegValidationResult {
  const errors: string[] = [];
  let width: number | null = null;
  let height: number | null = null;
  let hasSof0 = false;
  let hasSof2 = false;

  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
    errors.push(`${fileLabel}: missing JPEG SOI header (expected 0xFFD8FF)`);
    return { valid: false, width, height, hasSof0, hasSof2, errors };
  }

  let offset = 2;
  while (offset + 1 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      errors.push(`${fileLabel}: unexpected non-marker byte at offset ${offset}`);
      break;
    }

    while (offset < buffer.length && buffer[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buffer.length) break;

    const marker = buffer[offset];
    offset += 1;

    if (marker === 0xd9) {
      break;
    }
    if (STANDALONE_MARKERS.has(marker)) {
      continue;
    }
    if (offset + 2 > buffer.length) {
      errors.push(`${fileLabel}: truncated marker segment length at offset ${offset}`);
      break;
    }

    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buffer.length) {
      errors.push(`${fileLabel}: invalid marker segment length (${segmentLength}) at offset ${offset}`);
      break;
    }

    if (marker === 0xc0) {
      hasSof0 = true;
      if (segmentLength < 7) {
        errors.push(`${fileLabel}: truncated SOF0 segment`);
      } else {
        height = buffer.readUInt16BE(offset + 3);
        width = buffer.readUInt16BE(offset + 5);
      }
    } else if (marker === 0xc2) {
      hasSof2 = true;
    } else if (marker === 0xda) {
      // Stop marker parsing at Start of Scan (entropy-coded data follows until EOI).
      break;
    }

    offset += segmentLength;
  }

  if (!hasSof0) {
    errors.push(`${fileLabel}: missing SOF0 baseline marker (0xFFC0)`);
  }
  if (hasSof2) {
    errors.push(`${fileLabel}: progressive SOF2 marker (0xFFC2) is unsupported by Arma 3 RscPicture`);
  }
  if (width !== expectedWidth || height !== expectedHeight) {
    errors.push(
      `${fileLabel}: expected ${expectedWidth}x${expectedHeight} dimensions, got ${String(width)}x${String(height)}`,
    );
  }

  return {
    valid: errors.length === 0,
    width,
    height,
    hasSof0,
    hasSof2,
    errors,
  };
}

/**
 * Returns validation error strings if buffer is not a baseline (SOF0) JPEG with expected dimensions.
 */
export function validateBaselineJpegDimensions(
  buffer: Buffer,
  expectedWidth: number,
  expectedHeight: number,
  fileLabel = 'image.jpg',
): string[] {
  return inspectJpegMarkers(buffer, fileLabel, expectedWidth, expectedHeight).errors;
}

/**
 * Returns validation error strings if buffer is not a 512x512 baseline (SOF0) JPEG.
 */
export function validateBaselineJpeg512(buffer: Buffer, fileLabel = 'portrait.jpg'): string[] {
  return inspectJpegMarkers(buffer, fileLabel, 512, 512).errors;
}
