/** A room game, independent of scavenger-clue ownership and the coin ledger. */
export const HIDE_SEEK_SPOTS=['desk','chair','table-plant'] as const;
export type HideSeekSpot=typeof HIDE_SEEK_SPOTS[number];
export type HideSeekRound=Readonly<{target:HideSeekSpot;checked:readonly HideSeekSpot[];found:boolean}>;

/** Draw from all spots except the preceding hiding place. An injected random
 * sample lets tests cover every location without a special runtime fixture. */
export function beginHideSeekRound(sample:number,previous?:HideSeekSpot):HideSeekRound {
  if(!Number.isFinite(sample)||sample<0||sample>=1)throw new Error('Invalid hiding-place sample');
  const choices=HIDE_SEEK_SPOTS.filter(spot=>spot!==previous);
  return {target:choices[Math.floor(sample*choices.length)]!,checked:[],found:false};
}

export function searchHideSeekSpot(round:HideSeekRound,spot:HideSeekSpot):HideSeekRound {
  if(!HIDE_SEEK_SPOTS.includes(spot))throw new Error('Invalid hiding place');
  if(round.found||round.checked.includes(spot))return round;
  return {...round,checked:[...round.checked,spot],found:spot===round.target};
}
