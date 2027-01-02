import {describe,expect,it} from 'vitest';
import {equippedPlayerTheme,equippedPlayerIconSkin,parseOwnedPlayerStyles,parsePlayerThemeReceipt,parsePlayerIconReceipt,parsePlayerStylePurchase} from '../src';
describe('bought cosmetic styles',()=>{
 it('requires independent ownership plus the reached gate; refuses malformed ownership',()=>{
  expect(equippedPlayerTheme('rainy_teal',20)).toBeNull();
  expect(equippedPlayerTheme('rainy_teal',5,['rainy_teal'])?.id).toBe('rainy_teal');
  expect(equippedPlayerTheme('rainy_teal',4,['rainy_teal'])).toBeNull();
  expect(equippedPlayerIconSkin('starlight_icons',5,['rainy_teal'])).toBeNull();
  expect(equippedPlayerIconSkin('starlight_icons',5,['starlight_icons'])?.id).toBe('starlight_icons');
  expect(parseOwnedPlayerStyles(['rainy_teal','rainy_teal'])).toBeNull();
  expect(parseOwnedPlayerStyles(['plum_glow'])).toBeNull();
 });
 it('validates exact cosmetic purchase responses',()=>{
  const receipt={owner_id:'a',item:'rainy_teal',outcome:'purchased',price:55,coins:15,owned_styles:['rainy_teal']};
  expect(parsePlayerStylePurchase(receipt,'a','rainy_teal')?.coins).toBe(15);
  expect(parsePlayerStylePurchase(receipt,'b','rainy_teal')).toBeNull();
  expect(parsePlayerStylePurchase(receipt,'a','starlight_icons')).toBeNull();
  expect(parsePlayerStylePurchase({...receipt,owned_styles:[]},'a','rainy_teal')).toBeNull();
  expect(parsePlayerStylePurchase({...receipt,outcome:'wallet_changed'},'a','rainy_teal')).toBeNull();
 });
 it('requires exact independent equip receipts',()=>{
  const theme={owner_id:'a',outcome:'equipped',title_level_reached:5,equipped_theme:'rainy_teal',owned_styles:['rainy_teal']};
  expect(parsePlayerThemeReceipt(theme,'a','rainy_teal')?.theme).toBe('rainy_teal');
  expect(parsePlayerThemeReceipt({...theme,owned_styles:[]},'a','rainy_teal')).toBeNull();
  const icon={owner_id:'a',outcome:'equipped',title_level_reached:5,equipped_icon_skin:'starlight_icons',owned_styles:['starlight_icons']};
  expect(parsePlayerIconReceipt(icon,'a','starlight_icons')?.skin).toBe('starlight_icons');
  expect(parsePlayerIconReceipt(icon,'b','starlight_icons')).toBeNull();
  expect(parsePlayerIconReceipt(icon,'a',null)).toBeNull();
  expect(parsePlayerIconReceipt({...icon,owned_styles:[]},'a','starlight_icons')).toBeNull();
 });
});
