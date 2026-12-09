/** Future-self letters: private, local-first keepsakes that unlock on a chosen date. */
export type FutureLetter = Readonly<{
 id: string; writtenAt: string; openOn: string; message: string; openedAt?: string;
}>;
const day = /^\d{4}-\d{2}-\d{2}$/;
function validDay(value: string): boolean {
 if (!day.test(value)) return false;
 const date = new Date(value + 'T00:00:00.000Z');
 return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function createFutureLetter(
 input: Readonly<{ id: string; writtenAt: string; openOn: string; message: string }>,
): FutureLetter {
 const { id, writtenAt, openOn, message } = input;
 if (!id.trim() || !message.trim()) throw new Error('A letter needs an ID and message');
 if (!validDay(writtenAt) || !validDay(openOn)) throw new Error('Use valid YYYY-MM-DD dates');
 if (openOn <= writtenAt) throw new Error('The opening date must be after the writing date');
 if (message.length > 10000) throw new Error('Letter is too long');
 return { id, writtenAt, openOn, message };
}
export function canOpenFutureLetter(letter: FutureLetter, today: string): boolean {
 if (!validDay(today)) throw new Error('Use a valid YYYY-MM-DD date');
 return today >= letter.openOn;
}
export function openFutureLetter(letter: FutureLetter, today: string): FutureLetter {
 if (!canOpenFutureLetter(letter, today)) throw new Error('This letter is still sealed');
 return letter.openedAt ? letter : { ...letter, openedAt: today };
}
/** Returns only unlocked messages, so a UI cannot accidentally leak sealed text. */
export function visibleFutureLetters(letters: readonly FutureLetter[], today: string):
 readonly Readonly<{ id: string; openOn: string; opened: boolean; message?: string }>[] {
 return letters.map(letter => ({
  id: letter.id, openOn: letter.openOn,
  opened: canOpenFutureLetter(letter, today),
  ...(canOpenFutureLetter(letter, today) ? { message: letter.message } : {}),
 }));
}
