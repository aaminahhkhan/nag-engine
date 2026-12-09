import type { RainPoint } from './rainWindowDrawing';

const art = { width:390, height:700 };
export const roomWindowGlass = { x:44, y:111, width:73, height:98, ...{art} } as const;
type StrokePiece = readonly [RainPoint,RainPoint];
// Painted glass surfaces, clockwise in image coordinates. Leave the mullions,
// curtains and sill in front of the drawing, including when dragging across them.
const panes = [
  [[61,113],[77,117],[78,156],[57,151]],
  [[87,121],[112,130],[115,166],[87,158]],
  [[56,162],[77,167],[78,203],[49,198]],
  [[87,170],[113,177],[115,209],[87,205]],
].map(pane=>pane.map(([x,y])=>({
  x:(x-roomWindowGlass.x)/roomWindowGlass.width, y:(y-roomWindowGlass.y)/roomWindowGlass.height,
})));

export function clipRoomWindowStroke(a:RainPoint,b:RainPoint):StrokePiece[] {
  if (![a.x,a.y,b.x,b.y].every(Number.isFinite) || (a.x===b.x&&a.y===b.y)) return [];
  const dx=b.x-a.x,dy=b.y-a.y;
  return panes.flatMap((pane):StrokePiece[]=>{
    let begin=0,end=1;
    for(let i=0;i<pane.length;i++){
      const p=pane[i],q=pane[(i+1)%pane.length];
      const ex=q.x-p.x,ey=q.y-p.y;
      const start=ex*(a.y-p.y)-ey*(a.x-p.x);
      const v=ex*dy-ey*dx;
      if(Math.abs(v)<1e-8){if(start<0)return [];continue;}
      const t=-start/v;
      if(v>0)begin=Math.max(begin,t);else end=Math.min(end,t);
      if(begin>=end)return [];
    }
    return [[{x:a.x+begin*dx,y:a.y+begin*dy},{x:a.x+end*dx,y:a.y+end*dy}]];
  });
}
