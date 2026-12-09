import type {RainPoint} from '@foundation/core';

// Coordinates on the original attic illustration at half resolution.
const art={width:405,height:540};
const glass={left:45,top:83,width:91,height:111};
export const atticGlass = {
  left:glass.left/art.width, top:glass.top/art.height,
  width:glass.width/art.width, height:glass.height/art.height,
};
const pixel=(x:number,y:number):RainPoint=>({x:(x-glass.left)/glass.width,y:(y-glass.top)/glass.height});
const panes=[
  [[63,86],[82,91],[82,122],[58,120]],
  [[90,94],[117,99],[120,128],[90,124]],
  [[55,128],[82,132],[82,160],[49,157]],
  [[90,135],[120,138],[124,163],[90,161]],
  [[48,165],[65,167],[46,192]],
  [[91,170],[127,172],[132,192],[107,192]],
].map(pane=>pane.map(([x,y])=>pixel(x,y)));
export const guideBeads = [pixel(70,99),pixel(108,151)];

type Segment={a:RainPoint;b:RainPoint};
const cross=(ax:number,ay:number,bx:number,by:number)=>ax*by-ay*bx;

// Trim to the real panes, so chalk follows the glass without painting
// over wooden dividers, curtains or the potted plant.
function clip(a:RainPoint,b:RainPoint,pane:RainPoint[]):Segment|null{
  const dx=b.x-a.x,dy=b.y-a.y;
  let lo=0,hi=1;
  for(let i=0;i<pane.length;i++){
    const p=pane[i],q=pane[(i+1)%pane.length];
    const ex=q.x-p.x,ey=q.y-p.y;
    const base=cross(ex,ey,a.x-p.x,a.y-p.y);
    const slope=cross(ex,ey,dx,dy);
    if(Math.abs(slope)<1e-10){if(base<0)return null;continue;}
    const t=-base/slope;
    if(slope>0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
    if(lo>hi)return null;
  }
  return {a:{x:a.x+lo*dx,y:a.y+lo*dy},b:{x:a.x+hi*dx,y:a.y+hi*dy}};
}

export function visibleRainSegments(points:readonly RainPoint[]):Segment[]{
  const segments:Segment[]=[];
  for(let i=1;i<points.length;i++){
    for(const pane of panes){
      const piece=clip(points[i-1],points[i],pane);
      if(piece)segments.push(piece);
    }
  }
  return segments;
}

export function tracePoint(start:RainPoint,dx:number,dy:number,width:number,height:number):RainPoint{
  const clamp=(n:number)=>Math.max(0,Math.min(1,n));
  return {x:clamp(start.x+dx/Math.max(width,1)),y:clamp(start.y+dy/Math.max(height,1))};
}
