/**
 * Combined SGC Hub Ambient Staff and Full Crew collections.
 */

import type { SgcCrewMemberSpec } from './types.ts';
import { SGC_AMBIENT_MILITARY_PATROLS } from './ambient-military-patrols.ts';
import { SGC_AMBIENT_MILITARY_STATION } from './ambient-military-station.ts';
import { SGC_AMBIENT_CIVILIANS, SGC_AMBIENT_SCIENTISTS } from './ambient-specialists.ts';
import { SGC_STORY_CREW } from './story-crew.ts';

export const SGC_AMBIENT_STAFF: readonly SgcCrewMemberSpec[] = [
  ...SGC_AMBIENT_MILITARY_STATION,
  ...SGC_AMBIENT_MILITARY_PATROLS,
  ...SGC_AMBIENT_SCIENTISTS,
  ...SGC_AMBIENT_CIVILIANS,
];

export const SGC_ALL_CREW: readonly SgcCrewMemberSpec[] = [
  ...SGC_STORY_CREW,
  ...SGC_AMBIENT_STAFF,
];
