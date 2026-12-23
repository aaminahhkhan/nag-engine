import {describe,it,expect} from 'vitest';
import {characterUnlocked,equippedPlayerCharacter,parseCharacterReceipt} from '../src/game/playerCharacter';
describe('earned player character',()=>{
 it('only opens after reaching the provisional level milestone',()=>{expect(characterUnlocked(4)).toBe(false);expect(characterUnlocked(5)).toBe(true);expect(characterUnlocked(undefined)).toBe(false);expect(characterUnlocked(Infinity)).toBe(false);expect(equippedPlayerCharacter('moon_traveler',4)).toBeNull();expect(equippedPlayerCharacter('moon_traveler',5)?.name).toBe('Moon traveler');});
 it('rejects malformed, unknown or other-account receipts',()=>{const r={owner_id:'a',outcome:'equipped',title_level_reached:5,equipped_character:'violet_traveler'};expect(parseCharacterReceipt(r,'a')?.character).toBe('violet_traveler');expect(parseCharacterReceipt(r,'b')).toBeNull();expect(parseCharacterReceipt({...r,equipped_character:'invented'},'a')).toBeNull();expect(parseCharacterReceipt({...r,title_level_reached:4},'a')).toBeNull();expect(parseCharacterReceipt({...r,outcome:'unknown'},'a')).toBeNull();expect(parseCharacterReceipt({...r,equipped_character:null},'a')?.character).toBeNull();});
});
