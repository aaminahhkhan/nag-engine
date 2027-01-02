/** One understated habit per uninterrupted resting interval, never a second
 * actor, a rare reward, or a speech/nag. These finish before the existing
 * chair/rug walking deadlines (38s and 29s). */
export type RoomQuietBeat='reading'|'page-lift'|'page-settle'|'window';
export type RoomQuietStep={afterMs:number;beat:RoomQuietBeat|null};
export function roomQuietHabit(spot:'chair'|'rug',reduceMotion:boolean):readonly RoomQuietStep[]{
  if(spot==='rug')return [{afterMs:10_000,beat:'window'},{afterMs:15_500,beat:null}];
  return reduceMotion
    ? [{afterMs:12_000,beat:'reading'},{afterMs:23_500,beat:null}]
    : [{afterMs:12_000,beat:'reading'},{afterMs:17_000,beat:'page-lift'},
      {afterMs:17_240,beat:'page-settle'},{afterMs:17_500,beat:'reading'},
      {afterMs:23_500,beat:null}];
}
export function roomQuietActivity(beat:RoomQuietBeat|null):'reading'|'window'|undefined{
  return beat==='window'?'window':beat?'reading':undefined;
}
