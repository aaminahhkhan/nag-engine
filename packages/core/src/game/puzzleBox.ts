/** Original puzzle box: rotate three dials using room clues, fully offline. */
export type PuzzleDial = 0 | 1 | 2 | 3;
export type PuzzleBoxState = Readonly<{ dials: readonly [PuzzleDial,PuzzleDial,PuzzleDial]; opened: boolean; attempts: number }>;
export const PUZZLE_BOX_SOLUTION: readonly [PuzzleDial,PuzzleDial,PuzzleDial] = [2,0,3];
export function initialPuzzleBox(): PuzzleBoxState { return {dials:[0,0,0],opened:false,attempts:0}; }
export function rotatePuzzleDial(state: PuzzleBoxState,index: 0|1|2): PuzzleBoxState {
 if(state.opened) return state;
 if(!Number.isInteger(index)||index<0||index>2) throw new Error('Invalid dial index');
 const dials=[...state.dials] as [PuzzleDial,PuzzleDial,PuzzleDial];
 dials[index]=((dials[index]+1)%4) as PuzzleDial;
 return {...state,dials};
}
export function tryOpenPuzzleBox(state: PuzzleBoxState): PuzzleBoxState {
 if(state.opened) return state;
 const opened=state.dials.every((dial,i)=>dial===PUZZLE_BOX_SOLUTION[i]);
 return {...state,opened,attempts:state.attempts+1};
}
export const PUZZLE_BOX_HINTS = [
 'The moon is halfway through its cycle.',
 'The beginning of the page is still blank.',
 'Look for the small bright star with four points.',
] as const;
