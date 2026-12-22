/** A room game, independent of scavenger-clue ownership and the coin ledger. */
export const HIDE_SEEK_SPOTS=['desk','chair','table-plant'] as const;
export const CUPBOARD_HIDE_SEEK_SPOTS=['wardrobe','blanket-stool','book-stack'] as const;
export type HideSeekSide='chair'|'cupboard';
export type HideSeekSpot=(typeof HIDE_SEEK_SPOTS)[number]|(typeof CUPBOARD_HIDE_SEEK_SPOTS)[number];
export type HideSeekRound=Readonly<{side:HideSeekSide;target:HideSeekSpot;checked:readonly HideSeekSpot[];found:boolean}>;
export function hidingSpots(side:HideSeekSide):readonly HideSeekSpot[]{
  return side==='chair'?HIDE_SEEK_SPOTS:CUPBOARD_HIDE_SEEK_SPOTS;
}

/** Draw from all spots except the preceding hiding place. An injected random
 * sample lets tests cover every location without a special runtime fixture. */
export function beginHideSeekRound(sample:number,previous?:HideSeekSpot,side:HideSeekSide='chair'):HideSeekRound {
  if(!Number.isFinite(sample)||sample<0||sample>=1)throw new Error('Invalid hiding-place sample');
  const choices=hidingSpots(side).filter(spot=>spot!==previous);
  return {side,target:choices[Math.floor(sample*choices.length)]!,checked:[],found:false};
}

export function searchHideSeekSpot(round:HideSeekRound,spot:HideSeekSpot):HideSeekRound {
  if(!hidingSpots(round.side).includes(spot))throw new Error('Invalid hiding place');
  if(round.found||round.checked.includes(spot))return round;
  return {...round,checked:[...round.checked,spot],found:spot===round.target};
}
