/**
 * Core type contracts for the SGC Hub Living-Base Crew Roster & Validation.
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

export interface SgcTaliaAppearanceSpec {
  readonly id: 'sg2_talia';
  readonly unitClass: 'xs_female';
  readonly face: string;
  readonly altFace: string;
  readonly goggles: string;
  readonly uniform: string;
}

export interface ValidateSgcRosterOptions {
  readonly storyCrew?: readonly SgcCrewMemberSpec[];
  readonly ambientStaff?: readonly SgcCrewMemberSpec[];
}
