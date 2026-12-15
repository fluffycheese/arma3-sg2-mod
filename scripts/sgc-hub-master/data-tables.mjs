/**
 * Constants, layer translation tables, and clearance audit rules for SGC Hub Master generation.
 */

export const DEFAULT_HHD_MOD_DIR = '/mnt/data/games/steamapps/workshop/content/107410/2978295647';
export const DEFAULT_ARMA_DOCS_DIR =
  '/mnt/data/games/steamapps/compatdata/107410/pfx/drive_c/users/steamuser/Documents/Arma 3';

export const EXTRA_REQUIRED_ADDONS = [
  'rds_a2port_cman',
  'mhfh_heads',
  'TRYK_Uniform',
  'TRYK_Shemaghs',
  'maa_Uniform',
];

export const FRENCH_TO_ENGLISH_LAYERS = {
  ARMURERIE: 'Armory',
  "SALLE D'EMBARQUEMENT": 'Gate Room',
  'BUREAU DU GENERAL': 'General Hammond Office',
  'SALLE DE BRIEFING': 'Briefing Room',
  'LABO SCIENTIFIQUE': 'Science Lab',
  INFIRMERIE: 'Infirmary',
  'BUREAU ARCHEOLOGIQUE': 'Archeology Office',
  'SGC BASE': 'SGC Base',
  "SALLE D'OBSERVATION": 'Observation Room',
  'SALLE DE CONTROLE': 'Control Room',
  'COULOIRS INFERIEUR': 'Level 28 Lower Corridors',
  'COULOIRS SUPERIEUR': 'Level 27 Upper Corridors',
  "SALLE D'INTERROGATOIRE": 'Interrogation Room',
  MESS: 'Mess Hall',
  'SALLE DE MAINTENANCE': 'MALP Maintenance',
  CHAMBRES: 'Quarters',
  'SALLE DE SPORT': 'Gym',
  'ZONE DE FRET': 'Cargo Area',
  BUNKER: 'Security Bunker',
  ASSENCEURS: 'Elevators',
};

export const ENTITY_DATA_TYPES = new Set([
  'Layer',
  'Object',
  'Group',
  'Waypoint',
  'Comment',
  'Logic',
  'Marker',
  'Trigger',
]);

export const EM_DASH_ENTITY_RE = new RegExp(`&${'mdash'};`, 'gi');

export function sanitizeNoEmDash(text) {
  return String(text).replace(/\u2014/g, ' - ').replace(EM_DASH_ENTITY_RE, ' - ');
}

export const AUDIT_BLOCKING_PROP_RE =
  /(?:table|desk|crate|cabinet|server|rack|console|computer|box|workbench)/i;
export const AUDIT_CHAIR_PROP_RE = /chair/i;
export const AUDIT_IGNORED_SURFACE_RE = /(?:tableware|waterpurificationtablets|tablet_02)/i;
export const SUPPORTED_SEAT_CHAIRS = new Set([
  'Land_CampingChair_V2_F',
  'Land_ChairPlastic_F',
  'Land_ChairWood_F',
]);
