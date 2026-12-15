/**
 * Shared constants, classname guardlists, appearance overrides, and inventory builders
 * for the SGC Hub Living-Base Crew Roster.
 */

import type { SgcInventorySpec, SgcTaliaAppearanceSpec, Vec3 } from './types.ts';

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

export const STANDARD_P90_LOADOUT = {
  name: 'SMG_03C_black',
  magazine: '50Rnd_570x28_SMG_03',
  ammoLeft: 50,
  magCount: 3,
} as const;

export const STANDARD_P07_LOADOUT = {
  name: 'hgun_P07_F',
  magazine: '16Rnd_9x21_Mag',
  ammoLeft: 16,
  magCount: 2,
} as const;

export function milInv(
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

export function sciInv(uniform: 'rds_uniform_doctor' | 'rds_uniform_assistant'): SgcInventorySpec {
  return { uniform };
}

export function civInv(
  uniform:
    | 'TRYK_SUITS_BLK_F'
    | 'rds_uniform_Functionary1'
    | 'rds_uniform_Functionary2'
    | 'rds_uniform_schoolteacher',
): SgcInventorySpec {
  return { uniform };
}

export const SGC_TALIA_APPEARANCE: SgcTaliaAppearanceSpec = {
  id: 'sg2_talia',
  unitClass: 'xs_female',
  face: 'xs_f_face_Nidia',
  altFace: 'xs_f_face_Nidia_y',
  goggles: 'TRYK_Shemagh',
  uniform: 'TRYK_U_B_PCUODs',
} as const;
