import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromMillimes, toMillimes } from '../src/entities/base';
import { Fulfillment as F, OrderStatus as S } from '../src/entities/enums';
import { toCsv } from '../src/modules/export';
import { earnedPoints } from '../src/modules/loyalty';
import { canTransition } from '../src/modules/orders.service';
import { checkOptions, distanceKm, inPolygon, matchZone } from '../src/modules/pricing';

test('montants exacts en millimes', () => { for (const v of [0, 5, 12500, 999999999, -3250]) assert.equal(toMillimes(fromMillimes(v)), v); assert.equal(fromMillimes(12005), '12.005'); assert.equal(toMillimes('7.5'), 7500); });
test('transitions selon le mode de réception', () => {
  assert.ok(canTransition(S.PREPARING, S.READY_FOR_PICKUP, F.PICKUP)); assert.ok(!canTransition(S.PREPARING, S.READY_FOR_PICKUP, F.DELIVERY)); assert.ok(!canTransition(S.PREPARING, S.OUT_FOR_DELIVERY, F.PICKUP));
  for (const s of [S.COMPLETED, S.REJECTED, S.CANCELLED]) for (const to of Object.values(S)) assert.ok(!canTransition(s, to, F.PICKUP));
});
test('points : arrondi et seuil', () => { const p = { earnPoints: 1, earnPer: 1000, rounding: 'FLOOR' as const, minEligible: 10000 }; assert.equal(earnedPoints(p, 9999), 0); assert.equal(earnedPoints(p, 12999), 12); assert.equal(earnedPoints({ ...p, rounding: 'ROUND' }, 12500), 13); });
test('options : min, max et dépendances', () => {
  const g: any = [{ id: 'g1', name: { fr: 'Taille' }, min: 1, max: 1, dependsOnOptionId: null, options: [{ id: 'a', active: true }, { id: 'b', active: true }] }, { id: 'g2', name: { fr: 'Bord' }, min: 1, max: 1, dependsOnOptionId: 'b', options: [{ id: 'c', active: true }, { id: 'x', active: false }] }];
  assert.equal(checkOptions(g, ['a']), null); assert.equal(checkOptions(g, ['b', 'c']), null); for (const bad of [[], ['a', 'b'], ['b'], ['a', 'c'], ['b', 'x'], ['zz'], ['a', 'a']]) assert.ok(checkOptions(g, bad), bad.join());
});
test('zones : secteur, rayon, polygone', () => {
  const r = { lat: 36.8, lng: 10.18 }, z = (o: any) => ({ active: true, fee: 1, sectors: [], ...o }); assert.ok(distanceKm(r, { lat: 36.88, lng: 10.32 }) < 16);
  assert.ok(matchZone(r, [z({ type: 'SECTORS', sectors: ['El Menzah'] })], { sector: 'el menzàh ' })); assert.equal(matchZone(r, [z({ type: 'RADIUS', radiusKm: 5 })], { sector: 'x' }), null); assert.ok(matchZone(r, [z({ type: 'RADIUS', radiusKm: 5 })], { sector: 'x', lat: 36.81, lng: 10.18 }));
  const sq: [number, number][] = [[0, 0], [0, 2], [2, 2], [2, 0]]; assert.ok(inPolygon({ lat: 1, lng: 1 }, sq)); assert.ok(!inPolygon({ lat: 3, lng: 1 }, sq));
});
test('CSV : formules neutralisées', () => { assert.match(toCsv(['a'], [['=1+1'], ['x;"y"']]), /'=1\+1\r\n"x;""y"""/); });
