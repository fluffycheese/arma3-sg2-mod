/**
 * Coordinate transformation helpers between HHD_SGC_FULL local offsets, VR world positions,
 * and Eden composition-relative coordinates.
 */

import type { Vec3 } from './types.ts';
import { VR_ANCHOR_SHIFT } from './constants.ts';

export function roundCoord(val: number): number {
  return Math.round(val * 1e6) / 1e6;
}

export function toVrPosition(hhdPos: Vec3): [number, number, number] {
  return [
    roundCoord(hhdPos[0] + VR_ANCHOR_SHIFT.dx),
    roundCoord(hhdPos[1] + VR_ANCHOR_SHIFT.dy),
    roundCoord(hhdPos[2] + VR_ANCHOR_SHIFT.dz),
  ];
}

export function toRelativeCompositionPosition(
  vrPos: Vec3,
  anchor: Vec3 = [2000, 5, 2000],
): [number, number, number] {
  return [
    roundCoord(vrPos[0] - anchor[0]),
    roundCoord(vrPos[1] - anchor[1]),
    roundCoord(vrPos[2] - anchor[2]),
  ];
}
