import {describe,expect,it} from 'vitest';
import {chairActorBox,roomHandRevealBox,rugFoot,standingActorBox} from '../src/game/roomActorGeometry';

describe('X’s rock-paper-scissors hand',()=>{
  it.each([320,360,390,430])('follows the standing sprite at %d pixels',width=>{
    const room={width,height:680}, chair=roomHandRevealBox(room,'chair'), rug=roomHandRevealBox(room,'rug');
    const actor=standingActorBox(room,rugFoot);
    expect(rug.left).toBeLessThan(chair.left-width*.14);
    expect(rug.top).toBeGreaterThan(chair.top);
    expect(rug.left+rug.size/2).toBeCloseTo(actor.left+actor.width*.85);
    expect(rug.top+rug.size*.65).toBeCloseTo(actor.top+actor.height*.65);
  });
  it('uses the seated sprite rather than a fixed point on tall or short screens',()=>{
    for(const height of [420,830]){
      const room={width:390,height}, actor=chairActorBox(room), hand=roomHandRevealBox(room,'chair');
      expect(hand.left+hand.size/2).toBeCloseTo(actor.left+actor.width*.38);
      expect(hand.top+hand.size*.65).toBeCloseTo(actor.top+actor.height*.57);
    }
  });
});
