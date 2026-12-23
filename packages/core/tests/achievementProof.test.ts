import {describe,it,expect} from 'vitest';
import {achievementPhoto,buildAchievementCard,readAchievementCard,validateAchievementDraft,ACHIEVEMENT_PHOTO_MAX_CHARS} from '../src/game/achievementProof';
const image='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWDUAAAAASUVORK5CYII=';
const photo=achievementPhoto(image)!;
const draft={title:'  Finished my demo  ',note:'  I tested all three screens. ',photo};
describe('private achievement proof',()=>{
  it('requires title, explanation and supported photo; does not evaluate truth',()=>{
    expect(validateAchievementDraft(draft)).toBeNull();
    expect(validateAchievementDraft({...draft,title:''})).toMatch(/title/);
    expect(validateAchievementDraft({...draft,note:''})).toMatch(/explanation/);
    expect(validateAchievementDraft({...draft,photo:null})).toMatch(/photo/);
    expect(validateAchievementDraft({...draft,title:'A'.repeat(81)})).toBeTruthy();
  });
  it('rejects malformed, oversized and non-image payloads',()=>{
    expect(achievementPhoto('data:image/svg+xml;base64,AAAA')).toBeNull();
    expect(achievementPhoto(image+'%%%')).toBeNull();
    expect(achievementPhoto('iVBORw0KGgoA'+'A'.repeat(ACHIEVEMENT_PHOTO_MAX_CHARS))).toBeNull();
    expect(achievementPhoto(image)).toEqual({mime:'image/png',base64:image});
    expect(achievementPhoto('/9j/AAAAAAAAAAAA')).toEqual({mime:'image/jpeg',base64:'/9j/AAAAAAAAAAAA'});
  });
  it('creates a durable personal record only, with no rewards or trust claims',()=>{
    const result=buildAchievementCard('card-1',draft,'2026-12-23T04:00:00Z');
    expect(result).toEqual({card:{id:'card-1',title:'Finished my demo',note:'I tested all three screens.',createdAt:'2026-12-23T04:00:00.000Z',photo}});
    if('card' in result){
      expect(readAchievementCard(JSON.parse(JSON.stringify(result.card)))).toEqual(result.card);
      expect(readAchievementCard({...result.card,photo:{...photo,mime:'image/jpeg'}})).toBeNull();
      expect(readAchievementCard({...result.card,createdAt:'invalid'})).toBeNull();
    }
    expect(buildAchievementCard('../other',draft,'2026-12-23T04:00:00Z')).toHaveProperty('error');
  });
});
