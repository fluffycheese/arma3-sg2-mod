/**
 * Declarative SGC Hub Living-Base Crew Roster & Validation (6 Story Crew + 40 Ambient Staff).
 * Coordinates use HHD_SGC_FULL local offsets [hhdX, hhdH, hhdZ] prior to the VR anchor shift
 * (dx = +1956.15, dy = 0, dz = +1911.91) so sga_sgc_base [43.85, 4.9978, 88.09] lands at [2000, 4.9978, 2000].
 */

export type Vec3 = readonly [number, number, number];

export type SgcRosterCategory =
  | 'story_crew'
  | 'military'
  | 'scientist_labcoat'
  | 'civilian_smartcasual';

export type SgcAmbientSubLayer =
  | 'SG2_Story_Crew'
  | 'Military_Station'
  | 'Military_Patrols'
  | 'Scientists_LabCoat'
  | 'Civilians_SmartCasual';

export interface SgcInventorySpec {
  readonly uniform: string;
  readonly vest?: string;
  readonly headgear?: string;
  readonly primaryWeapon?: {
    readonly name: string;
    readonly magazine: string;
    readonly ammoLeft: number;
    readonly magCount: number;
  };
  readonly handgun?: {
    readonly name: string;
    readonly magazine: string;
    readonly ammoLeft: number;
    readonly magCount: number;
  };
}

export interface SgcCrewMemberSpec {
  readonly id: string;
  readonly description: string;
  readonly role: string;
  readonly category: SgcRosterCategory;
  readonly subLayer: SgcAmbientSubLayer;
  readonly gender: 'male' | 'female';
  readonly side: 'West' | 'Civilian';
  readonly unitClass: string;
  readonly isPlayer?: boolean;
  readonly isPlayable?: boolean;
  readonly hhdPos: Vec3;
  readonly yawDeg: number;
  readonly taskAnim: string;
  readonly face?: string;
  readonly inventory: SgcInventorySpec;
  readonly waypoints?: readonly Vec3[];
}

export const VR_ANCHOR_SHIFT = {
  dx: 1956.15,
  dy: 0,
  dz: 1911.91,
} as const;

export const HHD_SGC_BASE_LOCAL: Vec3 = [43.85, 4.9978, 88.09];

export const AMBIENT_FEMALE_FACES: readonly string[] = [
  'MHF_Female_Carter_Bun',
  'MHF_Female_Medrano_Bun',
  'MHF_Female_Kovacs_Bun',
  'MHF_Female_Reyes_Bun',
  'MHF_Female_Okoye_Bun',
  'MHF_Female_Lindqvist_Bun',
  'MHF_Female_Novak_Bun',
  'MHF_Female_Kavanagh_Bun',
];

export const FRAISER_EXCLUSIVE_FACE = 'MHF_Female_Fraser_Bun';

export const BANNED_DLC_CLASSNAMES: readonly string[] = [
  'arifle_SPAR_01_blk_F',
  'G_Respirator_white_F',
  'arifle_MSBS65_F',
  'V_SmershVest_01_F',
  'U_B_ParadeUniform_01_US_decorated_F',
  'H_ParadeDressCap_01_US_F',
  'U_C_Uniform_Scientist_01_F',
  'U_C_Uniform_Scientist_01_formal_F',
  'U_Marshal',
  'G_Lowprofile',
  'H_Construction_headset_white_F',
  '30Rnd_556x45_Stanag',
  'hgun_Rook40_F',
  'G_Combat',
  'H_PASGT_basic_black_F',
];

export const BROKEN_UNIFORM_CLASSNAMES: readonly string[] = [
  'SGA_SGC_OLIVE',
];

const STANDARD_P90_LOADOUT = {
  name: 'SMG_03C_black',
  magazine: '50Rnd_570x28_SMG_03',
  ammoLeft: 50,
  magCount: 3,
} as const;

const STANDARD_P07_LOADOUT = {
  name: 'hgun_P07_F',
  magazine: '16Rnd_9x21_Mag',
  ammoLeft: 16,
  magCount: 2,
} as const;

function milInv(
  uniform: 'SGA_SGC_BLUE' | 'SGA_SG1_Uniform',
  opts: { vest?: boolean; headgear?: 'sga_H_Cap_blue' | 'sga_sgc_hat_blue'; armed?: boolean } = {},
): SgcInventorySpec {
  const armed = opts.armed ?? true;
  const vest = opts.vest ?? true;
  return {
    uniform,
    ...(vest ? { vest: 'SGA_sgc_vest' } : {}),
    ...(opts.headgear ? { headgear: opts.headgear } : {}),
    ...(armed ? { primaryWeapon: STANDARD_P90_LOADOUT } : {}),
    handgun: STANDARD_P07_LOADOUT,
  };
}

function sciInv(uniform: 'rds_uniform_doctor' | 'rds_uniform_assistant'): SgcInventorySpec {
  return { uniform };
}

function civInv(
  uniform:
    | 'TRYK_SUITS_BLK_F'
    | 'rds_uniform_Functionary1'
    | 'rds_uniform_Functionary2'
    | 'rds_uniform_schoolteacher',
): SgcInventorySpec {
  return { uniform };
}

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

export const SGC_STORY_CREW: readonly SgcCrewMemberSpec[] = [
  {
    id: 'sg2_mercer',
    description: 'Major Callum Mercer (SG-2 Leader)',
    role: 'SG-2 Team Leader',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_TL_F',
    isPlayer: true,
    hhdPos: [29.2, 11.68, 102.4],
    yawDeg: 135,
    taskAnim: 'STAND',
    inventory: {
      uniform: 'SGA_SGC_BLUE',
      handgun: STANDARD_P07_LOADOUT,
    },
  },
  {
    id: 'npc_hammond',
    description: 'Major General George S. Hammond (SGC Commander)',
    role: 'SGC Commander',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_officer_F',
    hhdPos: [31.92, 11.68, 102.2],
    yawDeg: 180,
    taskAnim: 'BRIEFING',
    inventory: {
      uniform: 'SGA_SGC_BLUE',
      handgun: STANDARD_P07_LOADOUT,
    },
  },
  {
    id: 'npc_fraiser',
    description: 'Dr. Janet Fraiser (SGC Chief Medical Officer)',
    role: 'Chief Medical Officer',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'female',
    side: 'West',
    unitClass: 'B_medic_F',
    hhdPos: [59.0, 5.01, 90.0],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    face: FRAISER_EXCLUSIVE_FACE,
    inventory: sciInv('rds_uniform_doctor'),
  },
  {
    id: 'sg2_sterling',
    description: 'Dr. Julian Sterling (SG-2 Slot 4 Linguist)',
    role: 'SG-2 Linguist',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    isPlayable: true,
    hhdPos: [57.5, 11.68, 94.2],
    yawDeg: 180,
    taskAnim: 'STAND_U2',
    inventory: civInv('rds_uniform_schoolteacher'),
  },
  {
    id: 'sg2_hale',
    description: 'Captain Simon Hale (SG-2 Combat Engineer)',
    role: 'SG-2 Combat Engineer',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_engineer_F',
    isPlayable: true,
    hhdPos: [41.8, 5.01, 96.5],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    inventory: milInv('SGA_SGC_BLUE', { vest: true, headgear: 'sga_sgc_hat_blue', armed: false }),
  },
  {
    id: 'sg2_boone',
    description: 'Master Chief Marcus Boone (SG-2 Heavy Recon)',
    role: 'SG-2 Heavy Recon',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_soldier_AR_F',
    isPlayable: true,
    hhdPos: [43.2, 5.01, 96.5],
    yawDeg: 0,
    taskAnim: 'STAND_U2',
    inventory: milInv('SGA_SG1_Uniform', { vest: true, headgear: 'sga_H_Cap_blue', armed: false }),
  },
];

export const SGC_AMBIENT_STAFF: readonly SgcCrewMemberSpec[] = [
  // --------------------------------------------------------------------------
  // 23 Stationary Military (19 Male + 4 Female)
  // --------------------------------------------------------------------------
  {
    id: 'sgc_mil_gate_east',
    description: 'SGC Gate Room East Guard',
    role: 'Gate Security',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [36.0, 5.01, 87.5],
    yawDeg: 255,
    taskAnim: 'STAND',
    face: 'MHF_Female_Carter_Bun',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
  },
  {
    id: 'sgc_mil_gate_west',
    description: 'SGC Gate Room West Guard',
    role: 'Gate Security',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [27.65, 5.01, 87.96],
    yawDeg: 77,
    taskAnim: 'STAND',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
  },
  {
    id: 'sgc_mil_gate_ramp_e',
    description: 'SGC Gate Room Ramp Overwatch',
    role: 'Gate Security',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [35.89, 5.01, 83.34],
    yawDeg: 177,
    taskAnim: 'WATCH1',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_sgc_hat_blue' }),
  },
  {
    id: 'sgc_mil_gate_desk',
    description: 'SGC Gate Room Check-In NCO',
    role: 'Gate Duty NCO',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [30.78, 5.01, 95.81],
    yawDeg: 348,
    taskAnim: 'STAND_U1',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_sgc_hat_blue', armed: false }),
  },
  {
    id: 'sgc_mil_ctrl_watch_e',
    description: 'SGC Control Room East Duty Officer',
    role: 'Control Duty Officer',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [35.28, 6.2, 100.58],
    yawDeg: 97,
    taskAnim: 'STAND_U2',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_ctrl_watch_w',
    description: 'SGC Control Room West Telemetry Operator',
    role: 'Control Duty Officer',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [27.15, 6.2, 102.09],
    yawDeg: 270,
    taskAnim: 'STAND_U1',
    face: 'MHF_Female_Reyes_Bun',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_ctrl_dialer',
    description: 'SGC Control Room Master Dialer',
    role: 'Chevron Technician',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [29.26, 6.2, 103.77],
    yawDeg: 348,
    taskAnim: 'BRIEFING',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_armory_quartermaster',
    description: 'SGC Armory Quartermaster',
    role: 'Armory Quartermaster',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [40.2, 5.01, 98.2],
    yawDeg: 90,
    taskAnim: 'STAND_U1',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_sgc_hat_blue', armed: false }),
  },
  {
    id: 'sgc_mil_armory_rack',
    description: 'SGC Armory Weapons Inspector',
    role: 'Armorer',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [45.6, 5.01, 97.5],
    yawDeg: 270,
    taskAnim: 'WATCH2',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_H_Cap_blue' }),
  },
  {
    id: 'sgc_mil_armory_bench',
    description: 'SGC Armory Perimeter Guard',
    role: 'Armory Security',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [38.7, 5.01, 98.0],
    yawDeg: 180,
    taskAnim: 'WATCH',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
  },
  {
    id: 'sgc_mil_infirmary_patient_1',
    description: 'Infirmary Recovering SG Marine 1',
    role: 'Recovering Patient',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [60.59, 5.9, 95.13],
    yawDeg: 270,
    taskAnim: 'PRONE_INJURED',
    inventory: milInv('SGA_SG1_Uniform', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_infirmary_patient_2',
    description: 'Infirmary Recovering SG Marine 2',
    role: 'Recovering Patient',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [60.63, 5.89, 98.02],
    yawDeg: 269,
    taskAnim: 'PRONE_INJURED',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_mess_table_1',
    description: 'Mess Hall Off-Duty Airman 1',
    role: 'Mess Hall Crew',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [40.45, 5.01, 72.97],
    yawDeg: 0,
    taskAnim: 'SIT_AT_TABLE',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_mess_table_2',
    description: 'Mess Hall Off-Duty Airman 2',
    role: 'Mess Hall Crew',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [41.32, 5.01, 74.53],
    yawDeg: 180,
    taskAnim: 'SIT',
    face: 'MHF_Female_Okoye_Bun',
    inventory: milInv('SGA_SG1_Uniform', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_mess_table_3',
    description: 'Mess Hall Off-Duty Airman 3',
    role: 'Mess Hall Crew',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [40.44, 5.01, 75.65],
    yawDeg: 0,
    taskAnim: 'SIT_AT_TABLE',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_mess_table_4',
    description: 'Mess Hall Off-Duty Airman 4',
    role: 'Mess Hall Crew',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [46.24, 5.01, 75.57],
    yawDeg: 0,
    taskAnim: 'SIT_AT_TABLE',
    inventory: milInv('SGA_SG1_Uniform', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_mess_table_5',
    description: 'Mess Hall Off-Duty Airman 5',
    role: 'Mess Hall Crew',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [50.45, 5.01, 80.89],
    yawDeg: 0,
    taskAnim: 'SIT',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
  },
  {
    id: 'sgc_mil_maint_tech_1',
    description: 'MALP Maintenance Lead Technician',
    role: 'MALP Technician',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [41.2, 5.01, 85.74],
    yawDeg: 175,
    taskAnim: 'STAND_U1',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_sgc_hat_blue', armed: false }),
  },
  {
    id: 'sgc_mil_maint_tech_2',
    description: 'MALP Maintenance Bay Guard',
    role: 'Maintenance Security',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [40.1, 5.01, 87.63],
    yawDeg: 260,
    taskAnim: 'WATCH1',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
  },
  {
    id: 'sgc_mil_l28_corridor_guard',
    description: 'Level 28 Lower Corridor Break Guard',
    role: 'Corridor Guard',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [44.03, 5.01, 107.01],
    yawDeg: 26,
    taskAnim: 'SIT',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_H_Cap_blue' }),
  },
  {
    id: 'sgc_mil_l27_gallery_guard',
    description: 'Level 27 Upper Gallery Watch',
    role: 'Upper Gallery Security',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [25.53, 11.68, 91.08],
    yawDeg: 326,
    taskAnim: 'SIT',
    face: 'MHF_Female_Lindqvist_Bun',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
  },
  {
    id: 'sgc_mil_cargo_watch',
    description: 'Level 27 Cargo Area Quartermaster',
    role: 'Cargo Watch',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [41.65, 11.65, 92.04],
    yawDeg: 44,
    taskAnim: 'STAND',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_sgc_hat_blue' }),
  },
  {
    id: 'sgc_mil_gym_spotter',
    description: 'Level 27 Gym Off-Duty Specialist',
    role: 'Off-Duty Gym',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [48.2, 11.68, 79.2],
    yawDeg: 90,
    taskAnim: 'SIT_LOW',
    inventory: milInv('SGA_SGC_BLUE', { vest: false }),
  },

  // --------------------------------------------------------------------------
  // 7 Roaming Indoor Patrol Loops (5 Military + 1 Lab-Coat + 1 Smart-Casual)
  // --------------------------------------------------------------------------
  {
    id: 'sgc_mil_patrol_l28_corridor',
    description: 'Level 28 North Corridor Security Patrol',
    role: 'L28 Corridor Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [44.5, 5.01, 103.5],
    yawDeg: 90,
    taskAnim: 'STAND',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
    waypoints: [
      [44.5, 5.01, 103.5],
      [48.0, 5.01, 103.5],
      [52.5, 5.01, 103.5],
      [48.0, 5.01, 103.5],
    ],
  },
  {
    id: 'sgc_mil_patrol_l28_gateroom',
    description: 'Level 28 Gate Room Perimeter Patrol',
    role: 'Gate Room Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [29.2, 5.01, 88.2],
    yawDeg: 90,
    taskAnim: 'STAND',
    face: 'MHF_Female_Medrano_Bun',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
    waypoints: [
      [29.2, 5.01, 88.2],
      [34.6, 5.01, 88.2],
      [34.6, 5.01, 94.2],
      [29.2, 5.01, 94.2],
    ],
  },
  {
    id: 'sgc_mil_patrol_l28_maint',
    description: 'Level 28 Maintenance & East Wing Patrol',
    role: 'L28 East Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [41.0, 5.01, 86.2],
    yawDeg: 0,
    taskAnim: 'STAND',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_sgc_hat_blue' }),
    waypoints: [
      [41.0, 5.01, 86.2],
      [41.0, 5.01, 91.8],
      [43.5, 5.01, 91.8],
      [43.5, 5.01, 86.2],
    ],
  },
  {
    id: 'sgc_mil_patrol_l27_corridor',
    description: 'Level 27 Upper Briefing Corridor Patrol',
    role: 'L27 Corridor Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [27.5, 11.68, 93.2],
    yawDeg: 90,
    taskAnim: 'STAND',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
    waypoints: [
      [27.5, 11.68, 93.2],
      [35.0, 11.68, 93.2],
      [43.0, 11.68, 93.2],
      [35.0, 11.68, 93.2],
    ],
  },
  {
    id: 'sgc_mil_patrol_l27_east',
    description: 'Level 27 East Science & Gym Patrol',
    role: 'L27 East Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [41.6, 11.68, 87.0],
    yawDeg: 0,
    taskAnim: 'STAND',
    face: 'MHF_Female_Kovacs_Bun',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_sgc_hat_blue' }),
    waypoints: [
      [41.6, 11.68, 87.0],
      [41.6, 11.68, 92.2],
      [43.5, 11.68, 92.2],
      [43.5, 11.68, 87.0],
    ],
  },

  // --------------------------------------------------------------------------
  // 8 Lab-Coat Scientists / Medics (7 Stationary Male + 1 Patrol Female)
  // --------------------------------------------------------------------------
  {
    id: 'sgc_sci_infirmary_med_1',
    description: 'Infirmary Triage Medic',
    role: 'Medical Staff',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [57.57, 5.01, 84.55],
    yawDeg: 243,
    taskAnim: 'STAND_U1',
    inventory: sciInv('rds_uniform_assistant'),
  },
  {
    id: 'sgc_sci_infirmary_med_2',
    description: 'Infirmary Pharmacy Specialist',
    role: 'Medical Staff',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [60.49, 5.01, 84.47],
    yawDeg: 183,
    taskAnim: 'STAND_U2',
    inventory: sciInv('rds_uniform_doctor'),
  },
  {
    id: 'sgc_sci_infirmary_med_3',
    description: 'Infirmary North Ward Doctor',
    role: 'Medical Staff',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [61.2, 5.01, 99.43],
    yawDeg: 183,
    taskAnim: 'BRIEFING',
    inventory: sciInv('rds_uniform_assistant'),
  },
  {
    id: 'sgc_sci_ctrl_systems',
    description: 'Control Room Telemetry Scientist',
    role: 'Astrophysics Tech',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [35.52, 6.2, 98.45],
    yawDeg: 90,
    taskAnim: 'STAND_U1',
    inventory: sciInv('rds_uniform_assistant'),
  },
  {
    id: 'sgc_sci_ctrl_diags',
    description: 'Control Room Gate Diagnostics Lead',
    role: 'Gate Diagnostics',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [30.16, 6.2, 101.44],
    yawDeg: 275,
    taskAnim: 'STAND_U2',
    inventory: sciInv('rds_uniform_doctor'),
  },
  {
    id: 'sgc_sci_lab_lead',
    description: 'Science Lab Chief Researcher',
    role: 'Lab Researcher',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [47.5, 11.68, 93.8],
    yawDeg: 180,
    taskAnim: 'BRIEFING',
    inventory: sciInv('rds_uniform_doctor'),
  },
  {
    id: 'sgc_sci_obs_analyst',
    description: 'Observation Room Bio-Analyst',
    role: 'Specimen Analyst',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [57.25, 5.68, 73.88],
    yawDeg: 181,
    taskAnim: 'SIT_AT_TABLE',
    inventory: sciInv('rds_uniform_assistant'),
  },
  {
    id: 'sgc_sci_patrol_l28_med',
    description: 'Level 28 Infirmary Rounds Physician',
    role: 'Medical Rounds Patrol',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'female',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [58.5, 5.01, 86.0],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    face: 'MHF_Female_Novak_Bun',
    inventory: sciInv('rds_uniform_doctor'),
    waypoints: [
      [58.5, 5.01, 86.0],
      [58.5, 5.01, 93.0],
      [58.5, 5.01, 97.5],
      [58.5, 5.01, 91.0],
    ],
  },

  // --------------------------------------------------------------------------
  // 4 Smart/Casual Civilian Specialists (3 Stationary [2M, 1F] + 1 Patrol [1M])
  // --------------------------------------------------------------------------
  {
    id: 'sgc_civ_briefing_aide',
    description: 'Briefing Room Pentagon Policy Liaison',
    role: 'Briefing Liaison',
    category: 'civilian_smartcasual',
    subLayer: 'Civilians_SmartCasual',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [30.61, 11.68, 98.33],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    inventory: civInv('TRYK_SUITS_BLK_F'),
  },
  {
    id: 'sgc_civ_general_aide',
    description: 'General Hammond Executive Specialist',
    role: 'Command Aide',
    category: 'civilian_smartcasual',
    subLayer: 'Civilians_SmartCasual',
    gender: 'female',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [39.2, 11.68, 99.4],
    yawDeg: 180,
    taskAnim: 'BRIEFING',
    face: 'MHF_Female_Kavanagh_Bun',
    inventory: civInv('rds_uniform_Functionary1'),
  },
  {
    id: 'sgc_civ_arch_researcher',
    description: 'Archeology Office Epigrapher',
    role: 'Archeology Specialist',
    category: 'civilian_smartcasual',
    subLayer: 'Civilians_SmartCasual',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [56.2, 11.68, 94.0],
    yawDeg: 90,
    taskAnim: 'STAND_U2',
    inventory: civInv('rds_uniform_schoolteacher'),
  },
  {
    id: 'sgc_civ_patrol_l27_research',
    description: 'Level 27 Science & Archeology Wing Courier',
    role: 'Research Wing Patrol',
    category: 'civilian_smartcasual',
    subLayer: 'Civilians_SmartCasual',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [50.5, 11.68, 93.5],
    yawDeg: 90,
    taskAnim: 'STAND_U1',
    inventory: civInv('rds_uniform_Functionary2'),
    waypoints: [
      [50.5, 11.68, 93.5],
      [56.0, 11.68, 93.5],
      [58.5, 11.68, 94.5],
      [53.5, 11.68, 94.5],
    ],
  },
];

export const SGC_ALL_CREW: readonly SgcCrewMemberSpec[] = [
  ...SGC_STORY_CREW,
  ...SGC_AMBIENT_STAFF,
];

const EXPECTED_STORY_IDS = new Set([
  'sg2_mercer',
  'npc_hammond',
  'npc_fraiser',
  'sg2_sterling',
  'sg2_hale',
  'sg2_boone',
]);

const EXPECTED_PATROL_IDS = new Set([
  'sgc_mil_patrol_l28_corridor',
  'sgc_mil_patrol_l28_gateroom',
  'sgc_mil_patrol_l28_maint',
  'sgc_mil_patrol_l27_corridor',
  'sgc_mil_patrol_l27_east',
  'sgc_sci_patrol_l28_med',
  'sgc_civ_patrol_l27_research',
]);

export interface ValidateSgcRosterOptions {
  readonly storyCrew?: readonly SgcCrewMemberSpec[];
  readonly ambientStaff?: readonly SgcCrewMemberSpec[];
}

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
  if (patrols.length !== 7) {
    errors.push(`Expected 7 roaming patrol loops, found ${patrols.length}`);
  }
  for (const patrolId of EXPECTED_PATROL_IDS) {
    const match = patrols.find((p) => p.id === patrolId);
    if (!match) {
      errors.push(`Missing required patrol loop "${patrolId}"`);
    } else if ((match.waypoints?.length ?? 0) < 2) {
      errors.push(`Patrol loop "${patrolId}" must declare >= 2 waypoints`);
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
        if (Math.abs(wh - h) > 0.5) {
          errors.push(
            `Patrol "${member.id}" waypoint[${idx}] height ${wh} diverges > 0.5m from floor ${h}`,
          );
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
