/**
 * Declarative SGC Hub Living-Base Crew Roster & Validation (6 Story Crew + 40 Ambient Staff).
 * Coordinates use HHD_SGC_FULL local offsets [hhdX, hhdH, hhdZ] prior to the VR anchor shift
 * (dx = +1956.15, dy = 0, dz = +1911.91) so sga_sgc_base [43.85, 4.9978, 88.09] lands at [2000, 4.9978, 2000].
 */

export type {
  SgcAmbientSubLayer,
  SgcCrewMemberSpec,
  SgcInventorySpec,
  SgcRosterCategory,
  SgcTaliaAppearanceSpec,
  ValidateSgcRosterOptions,
  Vec3,
} from './sgc-hub-roster/types.ts';

export {
  AMBIENT_FEMALE_FACES,
  BANNED_COMBAT_STATION_ANIMS,
  BANNED_DLC_CLASSNAMES,
  BROKEN_UNIFORM_CLASSNAMES,
  FRAISER_EXCLUSIVE_FACE,
  HHD_SGC_BASE_LOCAL,
  SGC_TALIA_APPEARANCE,
  VR_ANCHOR_SHIFT,
} from './sgc-hub-roster/constants.ts';

export {
  roundCoord,
  toRelativeCompositionPosition,
  toVrPosition,
} from './sgc-hub-roster/coords.ts';

export { SGC_STORY_CREW } from './sgc-hub-roster/story-crew.ts';
export { SGC_ALL_CREW, SGC_AMBIENT_STAFF } from './sgc-hub-roster/roster.ts';
export type { SgcVoidExclusionBox } from './sgc-hub-roster/validate.ts';
export {
  SGC_VOID_EXCLUSION_BOXES,
  validateSgcAmbientRoster,
} from './sgc-hub-roster/validate.ts';
export type { Ep00PropPlacementSpec } from './sgc-hub-roster/ep00-prologue.ts';
export {
  EP00_BRIEFING_CHAIRS,
  EP00_BRIEFING_PODIUM_POSITIONS,
  EP00_BRIEFING_SG_LEADERS,
  EP00_ELEVATOR_INTERCOM_SPEC,
  EP00_STORY_CREW,
  resolveEpisodeSgcCrew,
} from './sgc-hub-roster/ep00-prologue.ts';
