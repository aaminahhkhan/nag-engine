import { describe, expect, it } from 'vitest';
import { chairActorBox, chairFloor, rugFoot, standingActorBox } from '../src/game/roomActorGeometry';

describe('room actor scale', () => {
  for(const room of [{width:320,height:600},{width:390,height:800},{width:430,height:850}]) {
    it(`preserves the chair and anchors both walking directions at ${room.width}px`,()=>{
      const chair=chairActorBox(room);
      expect(chair.width).toBeCloseTo(room.width*.19);
      const rug=standingActorBox(room,rugFoot);
      const beside=standingActorBox(room,chairFloor);
      const returnPose=standingActorBox(room,chairFloor,-1);
      expect(rug.width/rug.height).toBeCloseTo(80/112);
      expect(rug.width).toBe(beside.width);
      expect(beside.width).toBe(returnPose.width);
      expect(rug.top+rug.height*108/112).toBeCloseTo(room.height*rugFoot.y);
      expect(returnPose.left+returnPose.width*31/80).toBeCloseTo(room.width*chairFloor.x);
    });
  }
});
