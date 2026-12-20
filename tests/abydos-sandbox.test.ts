import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAbydosSandboxDescriptionExt,
  buildAbydosSandboxMissionSqm,
} from '../scripts/build-abydos-sandbox.mjs';
import {
  loadWrpHeightmapFromPbo,
  resolveGreatDunesPboPath,
} from '../scripts/wrp-heightmap.mjs';

function extractBlocksByDataType(sqm: string, dataType: string): string[] {
  const lines = sqm.split(/\r?\n/);
  const blocks: string[] = [];
  let depth = 0;
  let captureDepth = -1;
  let buf: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed === '{') {
      depth += 1;
    }
    if (captureDepth === -1 && trimmed === `dataType="${dataType}";`) {
      captureDepth = depth;
      const prev = i > 0 ? lines[i - 1] : '';
      const prevPrev = i > 1 ? lines[i - 2] : '';
      buf = [prevPrev, prev, lines[i]];
      continue;
    }
    if (captureDepth !== -1) {
      buf.push(lines[i]);
    }
    if (trimmed === '};' || trimmed === '}') {
      if (captureDepth !== -1 && depth === captureDepth) {
        blocks.push(buf.join('\n'));
        captureDepth = -1;
        buf = [];
      }
      depth -= 1;
    }
  }
  return blocks;
}

test('abydos sandbox triggers use root position[] and never PositionInfo', () => {
  const sqm = buildAbydosSandboxMissionSqm();
  const triggers = extractBlocksByDataType(sqm, 'Trigger');
  assert.ok(triggers.length >= 4, `expected >= 4 triggers, got ${triggers.length}`);

  for (const trig of triggers) {
    assert.match(trig, /^\t+position\[\]=\{[^}]+\};$/m);
    assert.doesNotMatch(trig, /class PositionInfo/);
  }
});

test('abydos sandbox markers follow Eden SQM v54 area vs icon rules', () => {
  const sqm = buildAbydosSandboxMissionSqm();
  assert.doesNotMatch(sqm, /markerType="ICON"/);

  const markers = extractBlocksByDataType(sqm, 'Marker');
  assert.equal(markers.length, 7);

  const expectedAreaNames = [
    'zone_sgc_hub',
    'zone_abydos_gate',
    'zone_abydos_camp',
    'zone_abydos_nagada',
    'zone_abydos_quarry',
  ];
  for (const name of expectedAreaNames) {
    const marker = markers.find((m) => m.includes(`name="${name}";`));
    assert.ok(marker, `missing area marker ${name}`);
    assert.match(marker, /markerType="ELLIPSE";/);
    assert.match(marker, /type="ellipse";/);
  }

  const expectedAnchorNames = ['sg2_sterling_dhd_anchor', 'sg2_talia_swap_anchor'];
  for (const name of expectedAnchorNames) {
    const marker = markers.find((m) => m.includes(`name="${name}";`));
    assert.ok(marker, `missing anchor marker ${name}`);
    assert.match(marker, /type="Empty";/);
    assert.doesNotMatch(marker, /markerType=/);
  }
});

test('abydos sandbox places sg2_talia on Civilian side and sg2_mercer with flags=7', () => {
  const sqm = buildAbydosSandboxMissionSqm();

  const taliaIdx = sqm.indexOf('name="sg2_talia";');
  assert.ok(taliaIdx !== -1, 'missing sg2_talia');
  const taliaWindow = sqm.slice(Math.max(0, taliaIdx - 320), taliaIdx + 1200);
  assert.match(taliaWindow, /side="Civilian";/);
  assert.match(taliaWindow, /type="xs_female";/);

  const mercerIdx = sqm.indexOf('name="sg2_mercer";');
  assert.ok(mercerIdx !== -1, 'missing sg2_mercer');
  const mercerWindow = sqm.slice(Math.max(0, mercerIdx - 320), mercerIdx + 200);
  assert.match(mercerWindow, /flags=7;/);
  assert.match(mercerWindow, /isPlayer=1;/);
});

test('abydos sandbox SQM and description.ext have clean hygiene, balanced braces, and unique IDs', () => {
  const sqm = buildAbydosSandboxMissionSqm();
  const desc = buildAbydosSandboxDescriptionExt();

  for (const [label, text] of [
    ['mission.sqm', sqm],
    ['description.ext', desc],
  ] as const) {
    assert.equal(text.includes('\u2014'), false, `em-dash found in ${label}`);
    assert.equal(text.includes('SGA_SGC_OLIVE'), false, `forbidden uniform in ${label}`);
  }

  let depth = 0;
  for (const raw of sqm.split(/\r?\n/)) {
    const trimmed = raw.trim();
    if (trimmed === '{') depth += 1;
    if (trimmed === '};' || trimmed === '}') depth -= 1;
    assert.ok(depth >= 0, 'brace underflow in mission.sqm');
  }
  assert.equal(depth, 0, 'unbalanced braces in mission.sqm');

  const ids = [...sqm.matchAll(/\bid=(\d+);/g)].map((m) => Number(m[1]));
  assert.equal(new Set(ids).size, ids.length, 'duplicate entity IDs in mission.sqm');
});

test('abydos sandbox uses sga_dhd_simple, drops Single_block_nq_wl, clears Pyramid hull, and stamps ASL elevations', () => {
  const sqm = buildAbydosSandboxMissionSqm();

  assert.match(sqm, /type="sga_dhd_simple";/);
  assert.doesNotMatch(sqm, /type="sga_dhd_static";/);
  assert.doesNotMatch(sqm, /type="Single_block_nq_wl";/);

  const positions = [...sqm.matchAll(/position\[\]=\{([^,]+),([^,]+),([^}]+)\};/g)];
  assert.ok(positions.length >= 100, `expected >= 100 position[] entries, got ${positions.length}`);
  for (const [, xRaw, yRaw, zRaw] of positions) {
    const y = Number(yRaw);
    assert.ok(y >= 60, `entity buried below Great Dunes terrain: [${xRaw}, ${yRaw}, ${zRaw}]`);
  }

  const getNamedPos = (name: string): [number, number, number] => {
    const idx = sqm.indexOf(`name="${name}";`);
    assert.ok(idx !== -1, `missing ${name}`);
    const before = sqm.slice(Math.max(0, idx - 360), idx);
    const matches = [...before.matchAll(/position\[\]=\{([^,]+),([^,]+),([^}]+)\};/g)];
    const last = matches.at(-1);
    assert.ok(last, `missing position[] before ${name}`);
    return [Number(last[1]), Number(last[2]), Number(last[3])];
  };
  const pyr = getNamedPos('sg2_abydos_pyramid');
  const gate = getNamedPos('sg2_gate_offworld');
  const dist = Math.hypot(gate[0] - pyr[0], gate[2] - pyr[2]);
  assert.ok(dist >= 120, `offworld gate (${dist.toFixed(1)}m) must sit outside 160x237m Pyramid hull`);

  const camMatch = sqm.match(/class Camera[\s\S]*?pos\[\]=\{[^,]+,([^,]+),[^}]+\};/);
  assert.ok(camMatch, 'missing EditorData Camera pos[]');
  assert.ok(Number(camMatch[1]) >= 100, `camera too low: Y=${camMatch[1]}`);
});

test('wrp heightmap decoder matches Great Dunes peaks when Workshop PBO is present', () => {
  const pboPath = resolveGreatDunesPboPath();
  if (!pboPath) {
    return;
  }
  const hm = loadWrpHeightmapFromPbo(pboPath);
  assert.ok(hm.minElev >= 60, `unexpected minElev ${hm.minElev}`);
  assert.ok(hm.maxElev <= 420, `unexpected maxElev ${hm.maxElev}`);
  const peak0 = hm.getHeight(6210, 7623.75);
  assert.ok(Math.abs(peak0 - 410.68) <= 0.1, `expected peak0 ~410.68m, got ${peak0}`);
});
