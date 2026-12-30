/** Both selected-text and portable folder-list readers use the same native
 * ACTION_OPEN_DOCUMENT contract. In-process sequence is shared so cancellation
 * or two opens in the same millisecond can't accidentally reuse a token. */
let sequence=0;
export function newTextPickerToken():string{
 return 'text-'+Date.now()+'-'+(++sequence);
}

export function newWordPickerToken():string{
 return 'word-'+Date.now()+'-'+(++sequence);
}
