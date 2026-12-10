// Same shared art coordinates as scripts/compose-crossing-art.py.
export const foregroundArtCrop={x:294,y:318,width:167,height:202} as const;
export const cupboardOrigin = 342 / 390;
export const crossingArtWidth = `${(1+cupboardOrigin)*100}%` as const;
export type CrossingPoint = { at: number; x: number; y: number; camera: number };
const rug = {x:.5375,y:.76,camera:0};
const chairFloor = {x:.825,y:.688,camera:0};
const cupboard = {x:cupboardOrigin+.61,y:.77,camera:cupboardOrigin};
// Floor anchors in the painted passage behind the planter and table.
// The tabletop crosses y=.725 at this depth; feet must use the farther
// floor line, then come toward us only after clearing the table's edge.
const behindTable = {x:.89,y:.684,camera:.10};
const clearTable = {x:1.08,y:.688,camera:.57};
const aisle = {x:1.27,y:.752,camera:.81};

export function roomCrossingRoute(from:'chair'|'rug'|'cupboard', follow=true): CrossingPoint[] {
  if (from === 'cupboard') return [
    {at:0,...cupboard},
    {at:.23,...aisle,camera:follow?aisle.camera:cupboardOrigin},
    {at:.44,...clearTable,camera:follow?clearTable.camera:cupboardOrigin},
    {at:.65,...behindTable,camera:follow?behindTable.camera:cupboardOrigin},
    {at:1,...rug,camera:follow?0:cupboardOrigin},
  ];
  return [
    {at:0,...(from==='chair'?chairFloor:rug)},
    {at:from==='chair'?.19:.34,...behindTable},
    {at:from==='chair'?.41:.54,...clearTable},
    {at:from==='chair'?.69:.78,...aisle},
    {at:1,...cupboard},
  ];
}
