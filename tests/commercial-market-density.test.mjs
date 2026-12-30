import test from 'node:test';
import assert from 'node:assert/strict';
import {buildMarketGrid,parseCount} from '../supabase/functions/commercial-market-density/model.mjs';
test('nine non-overlapping closed counterclockwise 1km cells and count-only request',()=>{
 const g=buildMarketGrid(19.0414,-98.2063,'unas');assert.equal(g.length,9);
 for(const c of g){const p=c.request.filter.locationFilter.customArea.polygon.coordinates;assert.equal(p.length,5);assert.deepEqual(p[0],p[4]);assert.equal(c.request.filter.typeFilter.includedPrimaryTypes[0],'nail_salon');assert.deepEqual(c.request.insights,['INSIGHT_COUNT']);assert.ok(c.bounds.north>c.bounds.south);assert.ok(c.bounds.east>c.bounds.west);}
 assert.ok(Math.abs(g[0].bounds.east-g[1].bounds.west)<1e-9);
 assert.throws(()=>buildMarketGrid(100,-98,'unas'));assert.throws(()=>buildMarketGrid(19,-98,'__proto__'));
});
test('no data never becomes a fictitious zero',()=>{assert.equal(parseCount('0'),0);assert.equal(parseCount('18'),18);assert.equal(parseCount(null),null);assert.equal(parseCount(undefined),null);assert.equal(parseCount(-2),null);assert.equal(parseCount('error'),null);});
