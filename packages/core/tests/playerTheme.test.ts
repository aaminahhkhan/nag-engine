import {describe,expect,it} from 'vitest';
import {equippedPlayerTheme,parsePlayerThemeReceipt} from '../src';
describe('earned player themes',()=>{
 it('uses durable reached level and refuses unknown ids',()=>{
  expect(equippedPlayerTheme('plum_glow',2)).toBeNull();
  expect(equippedPlayerTheme('plum_glow',3)?.id).toBe('plum_glow');
  expect(equippedPlayerTheme('indigo_moon',14)).toBeNull();
  expect(equippedPlayerTheme('indigo_moon',15)?.id).toBe('indigo_moon');
  expect(equippedPlayerTheme('unsupported',100)).toBeNull();
  expect(equippedPlayerTheme('plum_glow','3')).toBeNull();
 });
 it('requires a matching owner, earned selection and exact success receipt',()=>{
  const r={owner_id:'a',title_level_reached:15,equipped_theme:'plum_glow',outcome:'equipped'};
  expect(parsePlayerThemeReceipt(r,'a','plum_glow')?.theme).toBe('plum_glow');
  expect(parsePlayerThemeReceipt(r,'b','plum_glow')).toBeNull();
  expect(parsePlayerThemeReceipt(r,'a','indigo_moon')).toBeNull();
  expect(parsePlayerThemeReceipt({...r,title_level_reached:2},'a','plum_glow')).toBeNull();
  expect(parsePlayerThemeReceipt({...r,outcome:'changed'},'a','indigo_moon')?.theme).toBe('plum_glow');
  expect(parsePlayerThemeReceipt({...r,equipped_theme:null},'a',null)?.theme).toBeNull();
 });
});
