/**
 * Roster parity, proportion, animation, bound, face, and classname validation logic
 * for the SGC Hub Living-Base Crew Roster.
 */

import type { ValidateSgcRosterOptions } from './types.ts';
import {
  AMBIENT_FEMALE_FACES,
  BANNED_COMBAT_STATION_ANIMS,
  BANNED_DLC_CLASSNAMES,
  BROKEN_UNIFORM_CLASSNAMES,
  FRAISER_EXCLUSIVE_FACE,
} from './constants.ts';
import { SGC_AMBIENT_STAFF } from './roster.ts';
import { SGC_STORY_CREW } from './story-crew.ts';

const EXPECTED_STORY_IDS = new Set([
  'sg2_mercer',
  'npc_hammond',
  'npc_fraiser',
  'sg2_sterling',
  'sg2_hale',
  'sg2_boone',
]);

export interface SgcVoidExclusionBox {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minH: number;
  readonly maxH: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export const SGC_VOID_EXCLUSION_BOXES: readonly SgcVoidExclusionBox[] = [
  {
    id: 'l27_gateroom_atrium_shaft',
    minX: 26.2,
    maxX: 37.6,
    minH: 8.5,
    maxH: 14.0,
    minZ: 74.0,
    maxZ: 97.6,
  },
  {
    id: 'l28_gateroom_decon_and_ramp',
    minX: 29.5,
    maxX: 34.5,
    minH: 4.5,
    maxH: 6.0,
    minZ: 76.0,
    maxZ: 85.0,
  },
];

function findVoidExclusionBox(x: number, h: number, z: number): SgcVoidExclusionBox | undefined {
  return SGC_VOID_EXCLUSION_BOXES.find(
    (box) =>
      x >= box.minX &&
      x <= box.maxX &&
      h >= box.minH &&
      h <= box.maxH &&
      z >= box.minZ &&
      z <= box.maxZ,
  );
}

const EXPECTED_PATROL_IDS = new Set([
  'sgc_mil_patrol_l28_gateroom',
  'sgc_mil_patrol_l28_gateroom_2',
  'sgc_mil_patrol_l28_corridor',
  'sgc_mil_patrol_l28_corridor_2',
  'sgc_mil_patrol_l28_armory',
  'sgc_mil_patrol_l28_maint',
  'sgc_mil_patrol_l28_mess',
  'sgc_sci_patrol_l28_infirmary',
  'sgc_sci_patrol_l28_med_corridor',
  'sgc_sci_patrol_l27_interrog',
]);

export function validateSgcAmbientRoster(options: ValidateSgcRosterOptions = {}): string[] {
  const storyCrew = options.storyCrew ?? SGC_STORY_CREW;
  const ambientStaff = options.ambientStaff ?? SGC_AMBIENT_STAFF;
  const allCrew = [...storyCrew, ...ambientStaff];
  const errors: string[] = [];

  if (storyCrew.length !== 6) {
    errors.push(`Expected 6 named story crew members, found ${storyCrew.length}`);
  }
  for (const expectedId of EXPECTED_STORY_IDS) {
    if (!storyCrew.some((m) => m.id === expectedId)) {
      errors.push(`Missing story crew member "${expectedId}"`);
    }
  }

  if (ambientStaff.length !== 40) {
    errors.push(`Expected 40 ambient SGC NPCs, found ${ambientStaff.length}`);
  }

  const military = ambientStaff.filter((m) => m.category === 'military');
  const labcoat = ambientStaff.filter((m) => m.category === 'scientist_labcoat');
  const smartcasual = ambientStaff.filter((m) => m.category === 'civilian_smartcasual');
  const sciCiv = [...labcoat, ...smartcasual];

  if (military.length !== 28) {
    errors.push(`Expected 28 military ambient NPCs (70.0%), found ${military.length}`);
  }
  if (sciCiv.length !== 12) {
    errors.push(`Expected 12 scientist/civilian ambient NPCs (30.0%), found ${sciCiv.length}`);
  }
  if (labcoat.length !== 8) {
    errors.push(`Expected 8 lab-coat scientists/medics, found ${labcoat.length}`);
  }
  if (smartcasual.length !== 4) {
    errors.push(`Expected 4 smart/casual civilian specialists, found ${smartcasual.length}`);
  }

  const males = ambientStaff.filter((m) => m.gender === 'male');
  const females = ambientStaff.filter((m) => m.gender === 'female');
  const femaleMil = military.filter((m) => m.gender === 'female');
  const femaleSciCiv = sciCiv.filter((m) => m.gender === 'female');

  if (males.length !== 32) {
    errors.push(`Expected 32 male ambient NPCs (80.0%), found ${males.length}`);
  }
  if (females.length !== 8) {
    errors.push(`Expected 8 female ambient NPCs (20.0%), found ${females.length}`);
  }
  if (femaleMil.length !== 6) {
    errors.push(`Expected 6 female military ambient NPCs, found ${femaleMil.length}`);
  }
  if (femaleSciCiv.length !== 2) {
    errors.push(`Expected 2 female scientist/civilian ambient NPCs, found ${femaleSciCiv.length}`);
  }

  const patrols = ambientStaff.filter((m) => (m.waypoints?.length ?? 0) > 0);
  if (patrols.length !== 10) {
    errors.push(`Expected 10 ground-floor roaming patrol loops, found ${patrols.length}`);
  }
  for (const patrolId of EXPECTED_PATROL_IDS) {
    const match = patrols.find((p) => p.id === patrolId);
    if (!match) {
      errors.push(`Missing required patrol loop "${patrolId}"`);
    } else if ((match.waypoints?.length ?? 0) < 2) {
      errors.push(`Patrol loop "${patrolId}" must declare >= 2 waypoints`);
    }
  }

  for (const storyMember of storyCrew) {
    for (const field of ['face', 'displayName', 'firstName', 'lastName', 'rank'] as const) {
      const value = storyMember[field];
      if (!value || value.trim().length === 0) {
        errors.push(`Story crew member "${storyMember.id}" must declare a non-empty ${field}`);
      }
    }
  }

  const bannedStationAnimSet = new Set(
    BANNED_COMBAT_STATION_ANIMS.map((anim) => anim.toUpperCase()),
  );
  for (const ambientMember of ambientStaff) {
    const animUpper = ambientMember.taskAnim.toUpperCase();
    if (bannedStationAnimSet.has(animUpper)) {
      errors.push(
        `Ambient crew "${ambientMember.id}" uses banned combat station animation "${ambientMember.taskAnim}"`,
      );
    }
    if (
      !ambientMember.waypoints &&
      Boolean(ambientMember.inventory.primaryWeapon) &&
      animUpper === 'STAND'
    ) {
      errors.push(
        `Stationary armed ambient crew "${ambientMember.id}" must use "STAND_IA" instead of "STAND"`,
      );
    }
  }

  const seenIds = new Set<string>();
  const seenAmbientFemaleFaces = new Set<string>();
  const bannedSet = new Set(BANNED_DLC_CLASSNAMES);
  const brokenUniformSet = new Set(BROKEN_UNIFORM_CLASSNAMES);

  for (const member of allCrew) {
    if (seenIds.has(member.id)) {
      errors.push(`Duplicate crew ID "${member.id}"`);
    }
    seenIds.add(member.id);

    if (!/^(sg2_|npc_|sgc_)[a-z0-9_]+$/.test(member.id)) {
      errors.push(`Crew ID "${member.id}" must start with sg2_, npc_, or sgc_`);
    }

    const [x, h, z] = member.hhdPos;
    if (![x, h, z].every(Number.isFinite)) {
      errors.push(`Crew "${member.id}" has non-finite HHD coordinate`);
    } else if (x < 24 || x > 64 || h < 4.5 || h > 13.5 || z < 70 || z > 110) {
      errors.push(`Crew "${member.id}" HHD coordinate [${x}, ${h}, ${z}] is outside SGC Hub bounds`);
    } else {
      const voidHit = findVoidExclusionBox(x, h, z);
      if (voidHit) {
        errors.push(
          `Crew "${member.id}" HHD coordinate [${x}, ${h}, ${z}] is inside void exclusion "${voidHit.id}"`,
        );
      }
    }

    if (member.waypoints) {
      for (let idx = 0; idx < member.waypoints.length; idx += 1) {
        const [wx, wh, wz] = member.waypoints[idx];
        if (![wx, wh, wz].every(Number.isFinite)) {
          errors.push(`Patrol "${member.id}" waypoint[${idx}] is non-finite`);
        } else if (wx < 24 || wx > 64 || wh < 4.5 || wh > 13.5 || wz < 70 || wz > 110) {
          errors.push(
            `Patrol "${member.id}" waypoint[${idx}] [${wx}, ${wh}, ${wz}] is outside SGC Hub bounds`,
          );
        }
        if (wh > 5.5) {
          errors.push(
            `Patrol "${member.id}" waypoint[${idx}] height ${wh} violates Option A: Elevated indoor patrols (H > 5.5m) are forbidden inside custom House buildings`,
          );
        }
        if (idx === 0 && (wx !== x || wh !== h || wz !== z)) {
          errors.push(
            `Patrol "${member.id}" hhdPos [${x}, ${h}, ${z}] must match waypoint[0] [${wx}, ${wh}, ${wz}]`,
          );
        }
        if (Math.abs(wh - h) > 0.5) {
          errors.push(
            `Patrol "${member.id}" waypoint[${idx}] height ${wh} diverges > 0.5m from floor ${h}`,
          );
        }
      }

      if (member.waypoints.length >= 2) {
        for (let idx = 0; idx < member.waypoints.length; idx += 1) {
          const [ax, ah, az] = member.waypoints[idx];
          const [bx, bh, bz] = member.waypoints[(idx + 1) % member.waypoints.length];
          const segDist = Math.hypot(bx - ax, bz - az);
          const steps = Math.max(1, Math.ceil(segDist / 0.5));
          for (let s = 0; s <= steps; s += 1) {
            const t = s / steps;
            const sx = ax + (bx - ax) * t;
            const sh = ah + (bh - ah) * t;
            const sz = az + (bz - az) * t;
            if (sx < 24 || sx > 64 || sh < 4.5 || sh > 13.5 || sz < 70 || sz > 110) {
              errors.push(
                `Patrol "${member.id}" leg ${idx} leaves SGC Hub bounds at [${sx.toFixed(2)}, ${sh.toFixed(2)}, ${sz.toFixed(2)}]`,
              );
              break;
            }
            const voidHit = findVoidExclusionBox(sx, sh, sz);
            if (voidHit) {
              errors.push(
                `Patrol "${member.id}" leg ${idx} crosses void exclusion "${voidHit.id}" at [${sx.toFixed(2)}, ${sh.toFixed(2)}, ${sz.toFixed(2)}]`,
              );
              break;
            }
          }
        }
      }
    }

    if (member.id === 'npc_fraiser') {
      if (member.face !== FRAISER_EXCLUSIVE_FACE) {
        errors.push(`npc_fraiser must use face "${FRAISER_EXCLUSIVE_FACE}"`);
      }
    } else {
      if (member.face === FRAISER_EXCLUSIVE_FACE) {
        errors.push(`"${FRAISER_EXCLUSIVE_FACE}" is exclusive to npc_fraiser (found on ${member.id})`);
      }
      if (member.category !== 'story_crew') {
        if (member.gender === 'female') {
          if (!member.face || !AMBIENT_FEMALE_FACES.includes(member.face)) {
            errors.push(`Female ambient NPC "${member.id}" has invalid face "${String(member.face)}"`);
          } else if (seenAmbientFemaleFaces.has(member.face)) {
            errors.push(`Duplicate ambient female face "${member.face}" on "${member.id}"`);
          } else {
            seenAmbientFemaleFaces.add(member.face);
          }
        } else if (member.face) {
          errors.push(`Male ambient NPC "${member.id}" should not use female face "${member.face}"`);
        }
      }
    }

    const invTokens = [
      member.unitClass,
      member.inventory.uniform,
      member.inventory.vest,
      member.inventory.headgear,
      member.inventory.goggles,
      member.inventory.primaryWeapon?.name,
      member.inventory.primaryWeapon?.magazine,
      member.inventory.handgun?.name,
      member.inventory.handgun?.magazine,
    ].filter((t): t is string => Boolean(t));

    for (const token of invTokens) {
      if (bannedSet.has(token)) {
        errors.push(`Crew "${member.id}" uses banned DLC/non-core classname "${token}"`);
      }
      if (brokenUniformSet.has(token)) {
        errors.push(`Crew "${member.id}" uses broken uniform classname "${token}"`);
      }
    }
  }

  return errors;
}
