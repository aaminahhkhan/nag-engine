import { describe, expect, it } from 'vitest';
import {
  emptyPaperStarMemory as empty, keepPaperStar, markPaperStarTeaser, paperStarScene,
  paperStarStorageKey, readPaperStarMemory, readWritablePaperStarMemory,
} from '../src/game/paperStarJar';
const natural = { kind:'natural', id:'2027-01-07:9' } as const;
const playback = { kind:'replay' } as const;

describe('paper-star jar', () => {
  it('offers one optional teaser before purchase without suppressing an owned scene', () => {
    expect(paperStarScene(false, empty, natural)).toBe('teaser');
    const seen = markPaperStarTeaser(empty, natural);
    expect(paperStarScene(false, seen, natural)).toBe('skip');
    expect(paperStarScene(true, seen, natural)).toBe('fold');
    expect(seen.kept).toEqual([]);
    expect(markPaperStarTeaser(empty, playback)).toBe(empty);
  });
  it('reserves saves for deliberate natural encounters while owned', () => {
    expect(keepPaperStar(empty, false, natural)).toBe(empty);
    expect(keepPaperStar(empty, true, playback)).toBe(empty);
    expect(paperStarScene(true, empty, playback)).toBe('replay');
    const kept = keepPaperStar(empty, true, natural);
    expect(keepPaperStar(kept, true, natural)).toBe(kept);
    expect(keepPaperStar(kept, true, {kind:'natural',id:'2027-01-08:17'}).kept).toHaveLength(2);
  });
  it('distinguishes new jars, intact collections and unreadable saved bytes before a write', () => {
    expect(readWritablePaperStarMemory(null)).toBe(empty);
    expect(readWritablePaperStarMemory('null')).toBeNull();
    expect(readWritablePaperStarMemory('broken')).toBeNull();
    expect(readWritablePaperStarMemory(JSON.stringify({teaserSeen:true,kept:[natural.id,'unreadable']}))).toBeNull();
    expect(readWritablePaperStarMemory(JSON.stringify({teaserSeen:true,kept:[natural.id,natural.id]})))
      .toEqual({teaserSeen:true,kept:[natural.id]});
  });

  it('reloads valid entries only and uses an account-specific key', () => {
    expect(readPaperStarMemory(JSON.stringify({teaserSeen:true,kept:[natural.id,natural.id,null,'fake']})))
      .toEqual({teaserSeen:true,kept:[natural.id]});
    expect(readPaperStarMemory('broken')).toBe(empty);
    expect(paperStarStorageKey('')).toBeNull();
    expect(paperStarStorageKey('id/example')).not.toBe(paperStarStorageKey('id-example'));
  });
});

import { invitedPaperStar } from '../src/game/paperStarJar';
it('lets an owner start one collectable paper star per date without awarding a replay',()=>{
  const origin=invitedPaperStar('2026-12-09',empty)!;
  expect(paperStarScene(false,empty,origin)).toBe('skip');
  expect(paperStarScene(true,empty,origin)).toBe('fold');
  expect(keepPaperStar(empty,false,origin)).toBe(empty);
  const kept=keepPaperStar(empty,true,origin);
  expect(readPaperStarMemory(JSON.stringify(kept))).toEqual(kept);
  expect(invitedPaperStar('2026-12-09',kept)).toBeNull();
  expect(invitedPaperStar('2026-12-10',kept)).not.toBeNull();
  expect(invitedPaperStar('2026-02-30',kept)).toBeNull();
  expect(keepPaperStar(kept,true,{kind:'replay'})).toBe(kept);
});
