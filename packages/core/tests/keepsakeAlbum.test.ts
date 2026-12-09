import {describe,it,expect} from 'vitest';
import {addKeepsake,keepsakesByKind,keepsakeProgress} from '../src/game/keepsakeAlbum';
describe('keepsake album',()=>{
 const star={id:'star-1',kind:'paper-star' as const,title:'First star',note:'You did it',earnedAt:10};
 it('adds once, sorted, and never mutates original',()=>{
  const empty={items:[]};
  const a=addKeepsake(empty,star);
  expect(addKeepsake(a,star)).toEqual(a);
  expect(empty.items).toHaveLength(0);
  expect(keepsakesByKind(a,'paper-star')).toEqual([star]);
  expect(keepsakeProgress(a)).toEqual({total:1,uniqueKinds:1});
 });
 it('rejects invalid items',()=>expect(()=>addKeepsake({items:[]},{...star,id:''})).toThrow());
});
