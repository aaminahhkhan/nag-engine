import {describe,expect,it} from 'vitest';
import {atticGlass,tracePoint,visibleRainSegments} from '../src/components/rainWindowGeometry';

const sample=(x:number,y:number)=>({x:(x-45)/91,y:(y-83)/111});
describe('attic window drawing',()=>{
  it('clips a crossing into both panes, keeping the divider untouched',()=>{
    const spans=visibleRainSegments([sample(52,110),sample(124,110)]);
    expect(spans).toHaveLength(2);
    expect(spans[0].b.x).toBeCloseTo(sample(82,110).x);
    expect(spans[1].a.x).toBeCloseTo(sample(90,110).x);
  });
  it('does not draw on a divider or curtain and keeps a tap on glass',()=>{
    const centre=sample(85,105);
    expect(visibleRainSegments([centre,centre])).toHaveLength(0);
    const glass=sample(72,105);
    expect(visibleRainSegments([glass,glass])).toEqual([{a:glass,b:glass}]);
  });
  it('uses the same normalized geometry at normal size and in a close-up',()=>{
    const start={x:.2,y:.4};
    expect(tracePoint(start,10,15,100,150)).toEqual(tracePoint(start,20,30,200,300));
    expect(tracePoint(start,-40,200,100,150)).toEqual({x:0,y:1});
    expect(atticGlass.top+atticGlass.height).toBeLessThan(.37);
  });
});
