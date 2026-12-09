import { describe, expect, it } from 'vitest';
import { chairActorBox, chairSeat, chairFloor, cornerActorBox, cornerFloor, rugFoot, standingActorBox } from '../src/game/roomActorGeometry';

describe('room actor scale', () => {
  for(const room of [{width:320,height:600},{width:360,height:710},{width:390,height:800},
    {width:430,height:850},{width:390,height:360}]) {
    it(`keeps the original art square-pixel and planted at ${room.width}×${room.height}`,()=>{
      const chair=chairActorBox(room);
      const stand=standingActorBox(room,rugFoot);
      const warn=standingActorBox(room,rugFoot,1,true);
      const corner=cornerActorBox(room);
      const back=standingActorBox(room,chairFloor,-1);
      expect(chair.width/chair.height).toBeCloseTo(73/116);
      expect(stand.width/stand.height).toBeCloseTo(80/112);
      expect(warn.width/warn.height).toBeCloseTo(80/112);
      expect(corner.width/corner.height).toBeCloseTo(80/84);
      const chairHead=chair.width*46/73;
      expect(stand.width*40/80).toBeCloseTo(chairHead);
      expect(warn.width*44/80).toBeCloseTo(chairHead);
      expect(corner.width*33/80).toBeCloseTo(chairHead);
      expect(chair.left+chair.width*49/73).toBeCloseTo(chairSeat.x*room.width);
      expect(chair.top+chair.height*76/116).toBeCloseTo(chairSeat.y*room.height);
      expect(stand.top+stand.height*108/112).toBeCloseTo(rugFoot.y*room.height);
      expect(warn.top+warn.height*111/112).toBeCloseTo(rugFoot.y*room.height);
      expect(corner.top+corner.height*76/84).toBeCloseTo(cornerFloor.y*room.height);
      expect(back.left+back.width*31/80).toBeCloseTo(chairFloor.x*room.width);
    });
  }
});
