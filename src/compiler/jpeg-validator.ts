/**
 * Deterministic JPEG Baseline 512x512 Validator for Arma 3 RscPicture Compatibility.
 * Ensures portraits use non-progressive SOF0 (0xFFC0) encoding with exact 512x512 dimensions.
 */

export interface JpegValidationResult {
  valid: boolean;
  width: number | null;
  height: number | null;
  hasSof0: boolean;
  hasSof2: boolean;
  errors: string[];
}

const STANDALONE_MARKERS = new Set([0x00, 0x01, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9]);

/**
 * Inspects JPEG marker segments to verify SOI (0xFFD8FF), SOF0 baseline (0xFFC0) at 512x512,
 * and absence of progressive SOF2 (0xFFC2).
 */
export function inspectJpegMarkers(buffer: Buffer, fileLabel = 'portrait.jpg'): JpegValidationResult {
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
  if (width !== 512 || height !== 512) {
    errors.push(`${fileLabel}: expected 512x512 dimensions, got ${String(width)}x${String(height)}`);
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
 * Returns validation error strings if buffer is not a 512x512 baseline (SOF0) JPEG.
 */
export function validateBaselineJpeg512(buffer: Buffer, fileLabel = 'portrait.jpg'): string[] {
  return inspectJpegMarkers(buffer, fileLabel).errors;
}
