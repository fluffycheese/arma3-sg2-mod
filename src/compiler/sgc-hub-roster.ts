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
  readonly goggles?: string;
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
  readonly displayName?: string;
  readonly firstName?: string;
  readonly lastName?: string;
  readonly rank?:
    | 'PRIVATE'
    | 'CORPORAL'
    | 'SERGEANT'
    | 'LIEUTENANT'
    | 'CAPTAIN'
    | 'MAJOR'
    | 'COLONEL';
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

export const BANNED_COMBAT_STATION_ANIMS: readonly string[] = [
  'WATCH',
  'WATCH1',
  'WATCH2',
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

export interface SgcTaliaAppearanceSpec {
  readonly id: 'sg2_talia';
  readonly unitClass: 'xs_female';
  readonly face: string;
  readonly altFace: string;
  readonly goggles: string;
  readonly uniform: string;
}

export const SGC_TALIA_APPEARANCE: SgcTaliaAppearanceSpec = {
  id: 'sg2_talia',
  unitClass: 'xs_female',
  face: 'MHF_Female_Medrano_Bun',
  altFace: 'xs_f_face_Nidia',
  goggles: 'TRYK_Shemagh',
  uniform: 'TRYK_U_B_PCUODs',
} as const;

export const SGC_STORY_CREW: readonly SgcCrewMemberSpec[] = [
  {
    id: 'sg2_mercer',
    description: 'Major Callum Mercer (SG-2 Leader)',
    role: 'SG-2 Team Leader',
    displayName: 'Maj. Callum Mercer',
    firstName: 'Callum',
    lastName: 'Mercer',
    rank: 'MAJOR',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_TL_F',
    isPlayer: true,
    hhdPos: [29.2, 11.68, 102.4],
    yawDeg: 135,
    taskAnim: 'STAND',
    face: 'Miller',
    inventory: {
      uniform: 'SGA_SGC_BLUE',
      goggles: 'TRYK_headset_glasses',
      handgun: STANDARD_P07_LOADOUT,
    },
  },
  {
    id: 'npc_hammond',
    description: 'Major General George S. Hammond (SGC Commander)',
    role: 'SGC Commander',
    displayName: 'Maj. Gen. George Hammond',
    firstName: 'George',
    lastName: 'Hammond',
    rank: 'COLONEL',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_officer_F',
    hhdPos: [31.92, 11.68, 102.2],
    yawDeg: 180,
    taskAnim: 'BRIEFING',
    face: 'WhiteHead_19',
    inventory: {
      uniform: 'SGA_SGC_BLUE',
      handgun: STANDARD_P07_LOADOUT,
    },
  },
  {
    id: 'npc_fraiser',
    description: 'Dr. Janet Fraiser (SGC Chief Medical Officer)',
    role: 'Chief Medical Officer',
    displayName: 'Dr. Janet Fraiser',
    firstName: 'Janet',
    lastName: 'Fraiser',
    rank: 'MAJOR',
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
    displayName: 'Dr. Julian Sterling',
    firstName: 'Julian',
    lastName: 'Sterling',
    rank: 'PRIVATE',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    isPlayable: true,
    hhdPos: [59.7, 11.68, 93.8],
    yawDeg: 280,
    taskAnim: 'STAND_U2',
    face: 'WhiteHead_09',
    inventory: {
      uniform: 'rds_uniform_schoolteacher',
      goggles: 'G_Spectacles',
    },
  },
  {
    id: 'sg2_hale',
    description: 'Captain Simon Hale (SG-2 Combat Engineer)',
    role: 'SG-2 Combat Engineer',
    displayName: 'Capt. Simon Hale',
    firstName: 'Simon',
    lastName: 'Hale',
    rank: 'CAPTAIN',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_engineer_F',
    isPlayable: true,
    hhdPos: [41.8, 5.01, 96.5],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    face: 'Kerry_A_F',
    inventory: milInv('SGA_SGC_BLUE', { vest: true, armed: false }),
  },
  {
    id: 'sg2_boone',
    description: 'Master Chief Marcus Boone (SG-2 Heavy Recon)',
    role: 'SG-2 Heavy Recon',
    displayName: 'MCPO Marcus Boone',
    firstName: 'Marcus',
    lastName: 'Boone',
    rank: 'SERGEANT',
    category: 'story_crew',
    subLayer: 'SG2_Story_Crew',
    gender: 'male',
    side: 'West',
    unitClass: 'B_soldier_AR_F',
    isPlayable: true,
    hhdPos: [43.2, 5.01, 96.5],
    yawDeg: 0,
    taskAnim: 'STAND_U2',
    face: 'WhiteHead_17',
    inventory: {
      ...milInv('SGA_SG1_Uniform', { vest: true, armed: false }),
      goggles: 'TRYK_Beard_Gr2',
    },
  },
];

export const SGC_AMBIENT_STAFF: readonly SgcCrewMemberSpec[] = [
  // --------------------------------------------------------------------------
  // 18 Stationary Military (16 Male + 2 Female)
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
    taskAnim: 'STAND_IA',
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
    taskAnim: 'STAND_IA',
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
    taskAnim: 'STAND_IA',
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
    hhdPos: [30.78, 5.01, 95.35],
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
    hhdPos: [31.2, 6.2, 100.5],
    yawDeg: 180,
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
    hhdPos: [45.15, 5.01, 97.0],
    yawDeg: 90,
    taskAnim: 'STAND_U2',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_H_Cap_blue', armed: false }),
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
    id: 'sgc_mil_maint_tech_1',
    description: 'MALP Maintenance Lead Technician',
    role: 'MALP Technician',
    category: 'military',
    subLayer: 'Military_Station',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [41.0, 5.01, 86.35],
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
    hhdPos: [40.3, 5.01, 88.0],
    yawDeg: 250,
    taskAnim: 'GUARD',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue', armed: false }),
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
    taskAnim: 'GUARD',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_sgc_hat_blue', armed: false }),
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
    hhdPos: [48.8, 11.68, 78.2],
    yawDeg: 90,
    taskAnim: 'SIT_LOW',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
  },

  // --------------------------------------------------------------------------
  // 10 Military Roaming Indoor Patrols (6 Male + 4 Female)
  // --------------------------------------------------------------------------
  {
    id: 'sgc_mil_patrol_l28_gateroom',
    description: 'Level 28 Gate Room West-to-East Perimeter Patrol',
    role: 'Gate Room Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [29.2, 5.01, 88.2],
    yawDeg: 90,
    taskAnim: 'STAND_IA',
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
    id: 'sgc_mil_patrol_l28_gateroom_2',
    description: 'Level 28 Gate Room North and Ramp Apron Patrol',
    role: 'Gate Ramp Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [29.8, 5.01, 86.6],
    yawDeg: 90,
    taskAnim: 'STAND_IA',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_sgc_hat_blue' }),
    waypoints: [
      [29.8, 5.01, 86.6],
      [34.0, 5.01, 86.6],
      [34.0, 5.01, 93.2],
      [29.8, 5.01, 93.2],
    ],
  },
  {
    id: 'sgc_mil_patrol_l28_corridor',
    description: 'Level 28 Lower Corridor West-to-East Security Patrol',
    role: 'L28 Corridor Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [43.8, 5.01, 103.5],
    yawDeg: 90,
    taskAnim: 'STAND_IA',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
    waypoints: [
      [43.8, 5.01, 103.5],
      [48.5, 5.01, 103.5],
      [53.2, 5.01, 103.5],
      [48.5, 5.01, 103.5],
    ],
  },
  {
    id: 'sgc_mil_patrol_l28_corridor_2',
    description: 'Level 28 Lower Corridor East-to-West Security Patrol',
    role: 'L28 East Corridor Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [52.8, 5.01, 102.4],
    yawDeg: 270,
    taskAnim: 'STAND_IA',
    face: 'MHF_Female_Okoye_Bun',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
    waypoints: [
      [52.8, 5.01, 102.4],
      [47.5, 5.01, 102.4],
      [43.8, 5.01, 102.4],
      [47.5, 5.01, 102.4],
    ],
  },
  {
    id: 'sgc_mil_patrol_l28_armory',
    description: 'Level 28 Armory Gunrack and Bench Inspection Patrol',
    role: 'Armory Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [39.0, 5.01, 96.5],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_sgc_hat_blue', armed: false }),
    waypoints: [
      [39.0, 5.01, 96.5],
      [39.0, 5.01, 99.6],
      [44.6, 5.01, 99.6],
      [39.0, 5.01, 99.6],
    ],
  },
  {
    id: 'sgc_mil_patrol_l28_maint',
    description: 'Level 28 MALP Maintenance Bay Patrol',
    role: 'L28 Maintenance Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [39.5, 5.01, 93.2],
    yawDeg: 180,
    taskAnim: 'STAND_U1',
    inventory: milInv('SGA_SG1_Uniform', { headgear: 'sga_sgc_hat_blue', armed: false }),
    waypoints: [
      [39.5, 5.01, 93.2],
      [39.5, 5.01, 90.0],
      [43.5, 5.01, 90.0],
      [39.5, 5.01, 90.0],
    ],
  },
  {
    id: 'sgc_mil_patrol_l28_mess',
    description: 'Level 28 Mess Hall Aisle and Entrance Stroll',
    role: 'Off-Duty Mess Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [43.8, 5.01, 81.8],
    yawDeg: 180,
    taskAnim: 'STAND_U1',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
    waypoints: [
      [43.8, 5.01, 81.8],
      [43.8, 5.01, 74.0],
      [49.8, 5.01, 74.0],
      [43.8, 5.01, 74.0],
    ],
  },
  {
    id: 'sgc_mil_patrol_l27_corridor',
    description: 'Level 27 Upper Briefing Corridor Security Patrol',
    role: 'L27 Corridor Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'male',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [27.5, 11.68, 93.2],
    yawDeg: 90,
    taskAnim: 'STAND_IA',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_H_Cap_blue' }),
    waypoints: [
      [27.5, 11.68, 93.2],
      [33.5, 11.68, 93.2],
      [38.5, 11.68, 93.2],
      [33.5, 11.68, 93.2],
    ],
  },
  {
    id: 'sgc_mil_patrol_l27_east',
    description: 'Level 27 Cargo Area and Gym Corridor Patrol',
    role: 'L27 East Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [42.5, 11.68, 90.2],
    yawDeg: 180,
    taskAnim: 'STAND_U1',
    face: 'MHF_Female_Kovacs_Bun',
    inventory: milInv('SGA_SGC_BLUE', { headgear: 'sga_sgc_hat_blue', armed: false }),
    waypoints: [
      [42.5, 11.68, 90.2],
      [42.5, 11.68, 83.5],
      [47.2, 11.68, 83.5],
      [47.2, 11.68, 76.5],
      [47.2, 11.68, 83.5],
      [42.5, 11.68, 83.5],
    ],
  },
  {
    id: 'sgc_mil_patrol_l27_briefing',
    description: 'Level 27 Briefing Room Perimeter and Doorway Aide',
    role: 'Briefing Room Patrol',
    category: 'military',
    subLayer: 'Military_Patrols',
    gender: 'female',
    side: 'West',
    unitClass: 'B_Soldier_F',
    hhdPos: [27.2, 11.68, 97.1],
    yawDeg: 90,
    taskAnim: 'STAND_U1',
    face: 'MHF_Female_Lindqvist_Bun',
    inventory: milInv('SGA_SGC_BLUE', { vest: false, armed: false }),
    waypoints: [
      [27.2, 11.68, 97.1],
      [33.5, 11.68, 97.1],
      [27.2, 11.68, 97.1],
      [27.2, 11.68, 100.8],
    ],
  },

  // --------------------------------------------------------------------------
  // 8 Lab-Coat Scientists / Medics (4 Stationary Male + 4 Patrol [3M, 1F])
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
    hhdPos: [60.5, 5.01, 85.4],
    yawDeg: 180,
    taskAnim: 'STAND_U1',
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
    hhdPos: [30.6, 6.2, 101.45],
    yawDeg: 270,
    taskAnim: 'STAND_U2',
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
    yawDeg: 0,
    taskAnim: 'SIT_AT_TABLE',
    inventory: sciInv('rds_uniform_assistant'),
  },
  {
    id: 'sgc_sci_patrol_l28_infirmary',
    description: 'Level 28 Infirmary Ward Physician Patrol',
    role: 'Infirmary Rounds',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [57.9, 5.01, 91.5],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    inventory: sciInv('rds_uniform_doctor'),
    waypoints: [
      [57.9, 5.01, 91.5],
      [57.9, 5.01, 98.5],
      [59.2, 5.01, 98.5],
      [59.2, 5.01, 91.5],
    ],
  },
  {
    id: 'sgc_sci_patrol_l28_med_corridor',
    description: 'Level 28 Infirmary South Triage Physician Patrol',
    role: 'Infirmary Triage Rounds',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'female',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [57.9, 5.01, 85.4],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    face: 'MHF_Female_Novak_Bun',
    inventory: sciInv('rds_uniform_doctor'),
    waypoints: [
      [57.9, 5.01, 85.4],
      [57.9, 5.01, 89.8],
      [59.5, 5.01, 89.8],
      [59.5, 5.01, 85.4],
    ],
  },
  {
    id: 'sgc_sci_patrol_l27_sciencelab',
    description: 'Level 27 Science Lab Physicist Patrol',
    role: 'Science Lab Patrol',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [51.8, 11.68, 94.7],
    yawDeg: 0,
    taskAnim: 'STAND_U2',
    inventory: sciInv('rds_uniform_doctor'),
    waypoints: [
      [51.8, 11.68, 94.7],
      [51.8, 11.68, 96.1],
      [53.8, 11.68, 96.1],
      [51.8, 11.68, 96.1],
    ],
  },
  {
    id: 'sgc_sci_patrol_l27_interrog',
    description: 'Level 28 Observation Room Lab Researcher Patrol',
    role: 'Observation Lab Rounds',
    category: 'scientist_labcoat',
    subLayer: 'Scientists_LabCoat',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [55.2, 5.01, 77.2],
    yawDeg: 0,
    taskAnim: 'STAND_U1',
    inventory: sciInv('rds_uniform_assistant'),
    waypoints: [
      [55.2, 5.01, 77.2],
      [55.2, 5.01, 81.2],
      [59.8, 5.01, 81.2],
      [59.8, 5.01, 77.2],
    ],
  },

  // --------------------------------------------------------------------------
  // 4 Smart/Casual Civilian Specialists (2 Stationary [1M, 1F] + 2 Patrol [2M])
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
    hhdPos: [29.0, 11.68, 98.5],
    yawDeg: 45,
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
    hhdPos: [39.1, 11.68, 100.5],
    yawDeg: 180,
    taskAnim: 'BRIEFING',
    face: 'MHF_Female_Kavanagh_Bun',
    inventory: civInv('rds_uniform_Functionary1'),
  },
  {
    id: 'sgc_civ_patrol_l28_control',
    description: 'Level 28 Control Room Mezzanine Analyst Patrol',
    role: 'Control Mezzanine Patrol',
    category: 'civilian_smartcasual',
    subLayer: 'Civilians_SmartCasual',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [31.5, 6.2, 103.0],
    yawDeg: 90,
    taskAnim: 'STAND_U1',
    inventory: civInv('rds_uniform_schoolteacher'),
    waypoints: [
      [31.5, 6.2, 103.0],
      [35.0, 6.2, 103.0],
      [35.0, 6.2, 105.2],
      [31.5, 6.2, 105.2],
    ],
  },
  {
    id: 'sgc_civ_patrol_l27_research',
    description: 'Level 27 Archeology Office Artifact Analyst Patrol',
    role: 'Archeology Wing Assistant',
    category: 'civilian_smartcasual',
    subLayer: 'Civilians_SmartCasual',
    gender: 'male',
    side: 'Civilian',
    unitClass: 'C_man_1',
    hhdPos: [56.2, 11.68, 94.7],
    yawDeg: 90,
    taskAnim: 'STAND_U1',
    inventory: civInv('rds_uniform_Functionary2'),
    waypoints: [
      [56.2, 11.68, 94.7],
      [58.2, 11.68, 94.7],
      [59.5, 11.68, 94.7],
      [58.2, 11.68, 94.7],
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
  'sgc_mil_patrol_l28_gateroom',
  'sgc_mil_patrol_l28_gateroom_2',
  'sgc_mil_patrol_l28_corridor',
  'sgc_mil_patrol_l28_corridor_2',
  'sgc_mil_patrol_l28_armory',
  'sgc_mil_patrol_l28_maint',
  'sgc_mil_patrol_l28_mess',
  'sgc_sci_patrol_l28_infirmary',
  'sgc_sci_patrol_l28_med_corridor',
  'sgc_civ_patrol_l28_control',
  'sgc_mil_patrol_l27_corridor',
  'sgc_mil_patrol_l27_east',
  'sgc_mil_patrol_l27_briefing',
  'sgc_sci_patrol_l27_sciencelab',
  'sgc_sci_patrol_l27_interrog',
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
  if (patrols.length !== 16) {
    errors.push(`Expected 16 roaming patrol loops, found ${patrols.length}`);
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
