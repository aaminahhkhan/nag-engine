import {describe,expect,it} from 'vitest';
import {changeDeskFocus,deskRemaining,readDeskFocus} from '../src';

describe('quiet desk sessions',()=>{
  it('does not restart a running timer on double start, and reload uses its actual deadline',()=>{
    const initial=changeDeskFocus({kind:'idle'},{kind:'start',minutes:10},1000);
    expect(changeDeskFocus(initial,{kind:'start',minutes:25},1100)).toBe(initial);
    expect(deskRemaining(readDeskFocus(JSON.stringify(initial)),31_000)).toBe(570_000);
  });
  it('resumes exactly where it paused even after time away',()=>{
    const running=changeDeskFocus({kind:'idle'},{kind:'start',minutes:25},1000);
    const paused=changeDeskFocus(running,{kind:'pause'},31_000);
    const reloaded=readDeskFocus(JSON.stringify(paused));
    expect(deskRemaining(reloaded,900_000)).toBe(1_470_000);
    expect(deskRemaining(changeDeskFocus(reloaded,{kind:'resume'},900_000),901_000)).toBe(1_469_000);
  });
  it('distinguishes ending early from the countdown ending; never use timer as study-completion proof',()=>{
    const running=changeDeskFocus({kind:'idle'},{kind:'start',minutes:10},1000);
    expect(changeDeskFocus(running,{kind:'acknowledge'},2000)).toBe(running);
    expect(changeDeskFocus(running,{kind:'stop'},1200)).toEqual({kind:'bookmark',completed:false});
    expect(changeDeskFocus(running,{kind:'acknowledge'},601001)).toEqual({kind:'bookmark',completed:true});
  });
  it('rejects invalid saved state and challenge lengths',()=>{
    expect(readDeskFocus('{"kind":"paused","durationMs":30,"left":45}')).toEqual({kind:'idle'});
    expect(changeDeskFocus({kind:'idle'},{kind:'start',minutes:-1},1)).toEqual({kind:'idle'});
  });
});
