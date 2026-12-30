export const MARKET_TYPES=Object.freeze({barberia:'barber_shop',unas:'nail_salon',salon:'beauty_salon',spa:'spa'});
export const MARKET_DAILY_LIMIT=10;
export function buildMarketGrid(lat,lng,kind){
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>75||Math.abs(lng)>179||!Object.hasOwn(MARKET_TYPES,kind))throw Error('Zona o giro inválido');
 const dy=1000/111320,dx=1000/(111320*Math.cos(lat*Math.PI/180));
 const cells=[];
 for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){const south=lat+(y-.5)*dy,north=south+dy,west=lng+(x-.5)*dx,east=west+dx;
 const coordinates=[[south,west],[south,east],[north,east],[north,west],[south,west]].map(([latitude,longitude])=>({latitude,longitude}));
 cells.push({bounds:{south,north,west,east},request:{insights:['INSIGHT_COUNT'],filter:{locationFilter:{customArea:{polygon:{coordinates}}},typeFilter:{includedPrimaryTypes:[MARKET_TYPES[kind]]},operatingStatus:['OPERATING_STATUS_OPERATIONAL']}}});
 }
 return cells;
}
export function parseCount(value){const n=(typeof value==='number'||typeof value==='string'&&/^\d+$/.test(value))?Number(value):NaN;return Number.isSafeInteger(n)&&n>=0?n:null;}
