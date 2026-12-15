/**
 * Episode 0 (Prologue: The Second Chance) SGC Hub Placement Overrides, Briefing Staging,
 * Elevator Intercom Prop, and Beat 3 Podium Relocation Targets.
 */

import type { SgcCrewMemberSpec, Vec3 } from './types.ts';
import { SGC_ALL_CREW, SGC_AMBIENT_STAFF } from './roster.ts';
import { SGC_STORY_CREW } from './story-crew.ts';

export interface Ep00PropPlacementSpec {
  readonly id?: string;
  readonly type: string;
  readonly hhdPos: Vec3;
  readonly yawDeg: number;
}

export const EP00_ELEVATOR_INTERCOM_SPEC: Ep00PropPlacementSpec = {
  id: 'sg2_obj_elevator_intercom',
  type: 'Land_IPPhone_01_black_F',
  hhdPos: [47.75, 5.83, 104.95],
  yawDeg: 180,
};

/**
 * 9 Land_CampingChair_V2_F conference chairs around sgc_Table_wl [31.92, 11.99, 99.57].
 * Bohemia chair forward is -Z: yaw 90 faces West, yaw 180 faces North, yaw 0 faces South.
 * South-West slot [30.15, 12.19, 98.30] stays open for Major Mercer.
 */
export const EP00_BRIEFING_CHAIRS: readonly Ep00PropPlacementSpec[] = [
  { type: 'Land_CampingChair_V2_F', hhdPos: [34.77, 12.19, 99.65], yawDeg: 90 },
  { type: 'Land_CampingChair_V2_F', hhdPos: [33.45, 12.19, 98.30], yawDeg: 180 },
  { type: 'Land_CampingChair_V2_F', hhdPos: [32.35, 12.19, 98.30], yawDeg: 180 },
  { type: 'Land_CampingChair_V2_F', hhdPos: [31.25, 12.19, 98.30], yawDeg: 180 },
  { type: 'Land_CampingChair_V2_F', hhdPos: [30.15, 12.19, 98.30], yawDeg: 180 },
  { type: 'Land_CampingChair_V2_F', hhdPos: [33.45, 12.19, 101.00], yawDeg: 0 },
  { type: 'Land_CampingChair_V2_F', hhdPos: [32.35, 12.19, 101.00], yawDeg: 0 },
  { type: 'Land_CampingChair_V2_F', hhdPos: [31.25, 12.19, 101.00], yawDeg: 0 },
  { type: 'Land_CampingChair_V2_F', hhdPos: [30.15, 12.19, 101.00], yawDeg: 0 },
];

const EP00_STORY_OVERRIDES: Record<
  string,
  Pick<SgcCrewMemberSpec, 'hhdPos' | 'yawDeg' | 'taskAnim'>
> = {
  sg2_mercer: { hhdPos: [46.8, 5.01, 104.2], yawDeg: 180, taskAnim: 'STAND' },
  sg2_boone: { hhdPos: [43.2, 5.01, 96.5], yawDeg: 0, taskAnim: 'STAND_IA' },
  sg2_sterling: { hhdPos: [32.5, 6.2, 98.0], yawDeg: 180, taskAnim: 'STAND_U2' },
  sg2_hale: { hhdPos: [41.5, 5.01, 89.5], yawDeg: 330, taskAnim: 'STAND_U1' },
  npc_fraiser: { hhdPos: [59.0, 5.01, 90.0], yawDeg: 0, taskAnim: 'STAND_U1' },
  npc_hammond: { hhdPos: [34.77, 11.68, 99.65], yawDeg: 270, taskAnim: 'SIT_AT_TABLE' },
};

export const EP00_STORY_CREW: readonly SgcCrewMemberSpec[] = SGC_STORY_CREW.map((member) => {
  const override = EP00_STORY_OVERRIDES[member.id];
  return override
    ? {
        ...member,
        hhdPos: override.hhdPos,
        yawDeg: override.yawDeg,
        taskAnim: override.taskAnim,
      }
    : member;
});

export const EP00_BRIEFING_SG_LEADERS: readonly SgcCrewMemberSpec[] = [
  { id: 'sgc_ep00_leader_1', hhdPos: [33.45, 11.68, 98.30], yawDeg: 0 },
  { id: 'sgc_ep00_leader_2', hhdPos: [32.35, 11.68, 98.30], yawDeg: 0 },
  { id: 'sgc_ep00_leader_3', hhdPos: [31.25, 11.68, 98.30], yawDeg: 0 },
  { id: 'sgc_ep00_leader_4', hhdPos: [33.45, 11.68, 101.00], yawDeg: 180 },
  { id: 'sgc_ep00_leader_5', hhdPos: [32.35, 11.68, 101.00], yawDeg: 180 },
  { id: 'sgc_ep00_leader_6', hhdPos: [31.25, 11.68, 101.00], yawDeg: 180 },
  { id: 'sgc_ep00_leader_7', hhdPos: [30.15, 11.68, 101.00], yawDeg: 180 },
].map((seat, idx) => ({
  id: seat.id,
  description: `SGC Briefing SG-${idx + 3} Team Leader`,
  role: 'SG Team Leader',
  rank: 'MAJOR',
  category: 'military',
  subLayer: 'Military_Station',
  gender: 'male',
  side: 'West',
  unitClass: 'B_officer_F',
  hhdPos: seat.hhdPos,
  yawDeg: seat.yawDeg,
  taskAnim: 'SIT_AT_TABLE',
  inventory: {
    uniform: 'SGA_SGC_BLUE',
  },
}));

export const EP00_BRIEFING_PODIUM_POSITIONS: Readonly<
  Record<'sg2_boone' | 'sg2_sterling' | 'sg2_hale', { readonly hhdPos: Vec3; readonly yawDeg: number }>
> = {
  sg2_boone: { hhdPos: [28.0, 11.68, 99.1], yawDeg: 90 },
  sg2_sterling: { hhdPos: [28.0, 11.68, 99.85], yawDeg: 90 },
  sg2_hale: { hhdPos: [28.0, 11.68, 100.6], yawDeg: 90 },
};

export function resolveEpisodeSgcCrew(episodeId: string): readonly SgcCrewMemberSpec[] {
  if (episodeId === 'ep00') {
    return [...EP00_STORY_CREW, ...SGC_AMBIENT_STAFF, ...EP00_BRIEFING_SG_LEADERS];
  }
  return SGC_ALL_CREW;
}
