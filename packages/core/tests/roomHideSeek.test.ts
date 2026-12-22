import {describe,it,expect} from 'vitest';
import {beginHideSeekRound,searchHideSeekSpot,HIDE_SEEK_SPOTS,CUPBOARD_HIDE_SEEK_SPOTS} from '../src/game/roomHideSeek';

describe('X hiding places',()=>{
  it('can choose each actual location and does not repeat the preceding one',()=>{
    expect([0,.4,.9].map(n=>beginHideSeekRound(n).target)).toEqual(HIDE_SEEK_SPOTS);
    for(const previous of HIDE_SEEK_SPOTS)for(const sample of [0,.49,.999])
      expect(beginHideSeekRound(sample,previous).target).not.toBe(previous);
  });
  it('counts only distinct inspections and finds X only at the chosen location',()=>{
    const start=beginHideSeekRound(.99);
    const miss=searchHideSeekSpot(start,'desk');
    expect(miss.found).toBe(false);
    expect(searchHideSeekSpot(miss,'desk')).toBe(miss);
    const win=searchHideSeekSpot(miss,'table-plant');
    expect(win).toEqual({side:'chair',target:'table-plant',checked:['desk','table-plant'],found:true});
    expect(searchHideSeekSpot(win,'chair')).toBe(win);
    expect(start.checked).toEqual([]);
  });
  it('rejects invalid random samples',()=>{
    for(const invalid of [-1,1,Infinity,NaN])expect(()=>beginHideSeekRound(invalid)).toThrow();
  });
  it('chooses and searches only physical furniture on the current room side',()=>{
    expect([0,.4,.9].map(n=>beginHideSeekRound(n,undefined,'cupboard').target)).toEqual(CUPBOARD_HIDE_SEEK_SPOTS);
    const round=beginHideSeekRound(0,undefined,'cupboard');
    expect(()=>searchHideSeekSpot(round,'desk')).toThrow('Invalid hiding place');
    expect(searchHideSeekSpot(round,'wardrobe').found).toBe(true);
    expect(beginHideSeekRound(0,'wardrobe','cupboard').target).toBe('blanket-stool');
  });
});
