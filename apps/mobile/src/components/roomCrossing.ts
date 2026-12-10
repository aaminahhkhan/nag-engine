// The cupboard illustration repeats the chair and plant at its left edge.
// Align the shared furniture, then show only the non-overlapping new art.
export const cupboardOrigin = .8;
export type CrossingPoint = { at: number; x: number; y: number; camera: number };
const rug = {x:.5375,y:.76,camera:0};
const chairFloor = {x:.825,y:.688,camera:0};
const cupboard = {x:cupboardOrigin+.61,y:.77,camera:cupboardOrigin};
const seam = {x:1,y:.737,camera:.45};

export function roomCrossingRoute(from:'chair'|'rug'|'cupboard', follow=true): CrossingPoint[] {
  if (from === 'cupboard') return [
    {at:0,...cupboard},
    {at:.20,x:1.26,y:.765,camera:follow?.77:cupboardOrigin},
    {at:.48,...seam,camera:follow?seam.camera:cupboardOrigin},
    {at:.72,x:.79,y:.753,camera:follow?.08:cupboardOrigin},
    {at:1,...rug,camera:follow?0:cupboardOrigin},
  ];
  return [
    {at:0,...(from==='chair'?chairFloor:rug)},
    {at:from==='chair'?.22:.34,x:.91,y:.732,camera:.11},
    {at:from==='chair'?.37:.49,...seam},
    {at:.73,x:1.24,y:.764,camera:.75},
    {at:1,...cupboard},
  ];
}
