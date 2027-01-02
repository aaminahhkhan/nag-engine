import {pickFreshReply} from '../voice/pickFreshReply';
import type {RoomLivingAction,RoomLivingResult} from './roomLiving';

const lines={
 lampOn:['Ah, much better.','There we go.','Nice, I can see again.','That’s brighter.','Thanks.'],
 lampOff:['That’s a little cosier.','Okay, lights down.','A bit dark now.','Mm. Leave it like that for a minute.','Nice and quiet in here.'],
 candleOn:['There it is.','That’s nice.','Little bit of light.','Oh, cosy.','The candle looks good from here.'],
 candleOff:['Alright, out it goes.','Okay, no candle then.','We can light it later.','There.','Fine by me.'],
 curtainsOpen:['Let a bit of light in.','There’s the window.','Oh, much better.','Nice.','I like seeing outside.'],
 curtainsShut:['There. A little privacy.','Okay, curtains shut.','Cosy now.','Mm. Leave them closed if you like.','Alright.'],
 water:['There you go, little plant.','There we go.','A little drink for the plant.','Good, the soil needed it.','Nice. We’ll leave it alone now.'],
 watered:['It has had enough water today.','Hey, it’s already watered.','No more water today, okay?','It’s fine for today.','Let the soil be for a while.'],
 book:['What part are you at?','Found anything interesting?','Oh, that one.','Careful with the pages.','We can read for a bit.','Hang on, let me see.','Go on.'],
 bedMade:['Oh, that looks neat.','You folded the blanket!','Nice.','That’s much tidier.','Thanks for that.'],
 bedMessy:['And there goes the blanket.','Comfy again.','Back to the usual heap.','Pfft. Not for long, then.','Fine. It’s a bed, after all.'],
 deskTidy:['Hey, that looks good.','There, a bit of space.','Much neater.','Nice!','Thanks.'],
 deskMessy:['Back to the usual mess, then.','Well, that lasted.','Ah, business as usual.','It happens.','We can tidy it later.'],
 mirror:['Hm?','Checking the mirror?','There it is.','What are we looking at?','No surprises in that one.','Oh, hi again.','It’s just a mirror, you know.'],
 visit:['Hey.','Oh, hi again.','Come on in.','Hi.','There you are.','Make yourself comfortable.'],
} as const;

/** Only describe the visible action and resulting state, never the user's
 * appearance, mood or unobserved activity. Leave wardrobe gates alone. */
export function roomFurnitureReply(action:RoomLivingAction,result:RoomLivingResult,recent:readonly string[]):string{
 const s=result.state;
 const key=action==='lamp'?s.lampOn?'lampOn':'lampOff':
  action==='candle'?s.candleOn?'candleOn':'candleOff':
  action==='curtains'?s.curtainsOpen?'curtainsOpen':'curtainsShut':
  action==='water-plant'?result.changed?'water':'watered':
  action==='read-book'?'book':
  action==='make-bed'?s.bedMade?'bedMade':'bedMessy':
  action==='tidy-desk'?s.tidyDesk?'deskTidy':'deskMessy':
  action==='mirror'?'mirror':
  action==='visit'?'visit':null;
 if(!key)return result.line;
 const spoken=pickFreshReply(lines[key],recent);
 return spoken;
}

/** A piece of furniture still works when X walked into another room or
 * is taking a break. Provide factual UI feedback instead of phantom speech. */
export function roomFurnitureStatus(action:RoomLivingAction,result:RoomLivingResult):string{
 const s=result.state;
 switch(action){
  case 'lamp':return s.lampOn?'Wall lamp lit.':'Wall lamp off.';
  case 'candle':return s.candleOn?'Candle lit.':'Candle out.';
  case 'view-window':case 'open-curtains':return '';
  case 'curtains':return s.curtainsOpen?'Curtains open.':'Curtains closed.';
  case 'water-plant':return result.changed?'Plant watered.':'Already watered today.';
  case 'read-book':return 'Page turned.';
  case 'make-bed':return s.bedMade?'Bed made.':'Blanket unfolded.';
  case 'tidy-desk':return s.tidyDesk?'Desk tidied.':'Desk arranged.';
  case 'mirror':return 'Mirror.';
  case 'arrive-cupboard':return s.cupboardUnlocked?'Cupboard available.':'Cupboard locked.';
  case 'wardrobe':return !s.cupboardUnlocked?'Walk over with X to open the cupboard.':s.wardrobeOpened?'Cupboard open.':'Cupboard closed.';
  case 'visit':return 'Room open.';
 }
}
