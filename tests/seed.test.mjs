import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeFixtures, checkArtifacts, donorId } from '../scripts/generate-seed.mjs';

const fixtures = makeFixtures();
const expected = JSON.parse(await readFile(new URL('../scripts/demo-expected.json', import.meta.url)));
// Independent verification formula only; the production SQL matcher belongs to M4.
const distance = (a, b) => {
  if (b.lat === null || b.lon === null) return null;
  const r = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return Math.floor(6371000 * 2 * Math.atan2(Math.sqrt(Math.max(0, Math.min(1, h))), Math.sqrt(1 - Math.max(0, Math.min(1, h)))) + 0.5);
};
const matches = (radius, donors = fixtures.donors) => donors
  .map((d) => ({ ...d, distance: distance(fixtures.facilities[0], d) }))
  .filter((d) => d.blood_group === 'O-' && d.opted_in && d.available && !d.restricted && d.distance !== null && d.distance <= radius)
  .sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id)).map((d) => d.id);

test('committed generated artifacts are byte-reproducible', checkArtifacts);
test('500 unique fictional donors, all eight groups and three valid fictional anchors', () => {
  assert.equal(fixtures.donors.length, 500);
  assert.equal(new Set(fixtures.donors.map((d) => d.id)).size, 500);
  assert.equal(new Set(fixtures.donors.map((d) => d.alias)).size, 500);
  assert.deepEqual([...new Set(fixtures.donors.map((d) => d.blood_group))].sort(), [...expected.groups].sort());
  assert.equal(fixtures.facilities.length, 3);
  for (const f of fixtures.facilities) assert.equal(f.source, 'fictional');
  for (const d of fixtures.donors) {
    assert.equal(d.synthetic, true);
    assert.match(d.alias, /^Demo Donor \d{3}$/);
    assert.ok(d.lat === null || (d.lat >= -90 && d.lat <= 90));
    assert.ok(d.lon === null || (d.lon >= -180 && d.lon <= 180));
    assert.deepEqual(Object.keys(d).sort(), ['id','alias','blood_group','lat','lon','opted_in','available','restricted','synthetic'].sort());
  }
});
test('default F1 O-negative sets are zero / A+B / A+B+C under ordinary predicates', () => {
  for (const radius of [3000, 5000, 10000]) assert.deepEqual(matches(radius), expected.expectedByRadius[radius]);
  for (const d of expected.demoDonors) assert.equal(distance(fixtures.facilities[0], fixtures.donors.find((row) => row.id === d.id)), d.distance_m);
});
test('boundary distances and inclusive threshold in isolated eligibility scenario', () => {
  for (const b of expected.boundaries) {
    const d = { ...fixtures.donors.find((row) => row.id === b.id), blood_group: 'O-' };
    assert.equal(distance(fixtures.facilities[0], d), b.distance_m);
    assert.deepEqual(matches(b.distance_m - 1, [d]), []);
    assert.deepEqual(matches(b.distance_m, [d]), [d.id]);
  }
});
test('equal distances resolve by stable ID, independent of input order', () => {
  const tied = expected.ties.map((id) => ({ ...fixtures.donors.find((d) => d.id === id), blood_group: 'O-' }));
  assert.equal(distance(fixtures.facilities[0], tied[0]), distance(fixtures.facilities[0], tied[1]));
  assert.deepEqual(matches(5000, tied.reverse()), expected.ties);
});
test('each exclusion fixture independently fails the ordinary predicate', () => {
  for (const id of Object.values(expected.exclusions)) assert.deepEqual(matches(10000, fixtures.donors.filter((d) => d.id === id)), []);
  // A/B/C are data, not privileged matcher IDs: removing any qualifying flag excludes A.
  const a = fixtures.donors.find((d) => d.id === donorId(1));
  for (const changes of [{ available: false }, { opted_in: false }, { restricted: true }, { blood_group: 'A+' }, { lat: null }, { lon: null }]) assert.deepEqual(matches(10000, [{ ...a, ...changes }]), []);
});
test('ten regenerations preserve the complete fixture payload', () => {
  for (let i = 0; i < 10; i++) assert.deepEqual(makeFixtures(), fixtures);
});
