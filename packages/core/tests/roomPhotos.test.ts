import {describe,it,expect} from 'vitest';
import {emptyRoomPhotoAlbum,earnRoomPhotos,decodeRoomPhotoAlbum,viewRoomPhoto,mergeRoomPhotoAlbums,parseRoomPhotoProgress} from '../src/game/roomPhotos';
describe('earned private X photos',()=>{
  it('needs both level and trust; unknown values cannot grant content',()=>{
    const a=emptyRoomPhotoAlbum();
    for(const [level,trust] of [[4,100],[20,24],[null,75],[20,null],[NaN,100]] as const)
      expect(earnRoomPhotos(a,level,trust)).toBe(a);
    expect(earnRoomPhotos(a,5,25).earned).toEqual(['nap']);
    expect(earnRoomPhotos(a,15,50).earned).toEqual(['nap','mic']);
    expect(earnRoomPhotos(a,20,75).earned).toEqual(['nap','mic','caught']);
  });
  it('never revokes an earned photo and records each view exactly once after reload',()=>{
    const a=earnRoomPhotos(emptyRoomPhotoAlbum(),20,75);
    const b=viewRoomPhoto(a,'mic');expect(viewRoomPhoto(b,'mic')).toBe(b);
    const loaded=decodeRoomPhotoAlbum(JSON.stringify(b));
    expect(earnRoomPhotos(loaded,1,0)).toBe(loaded);
    expect(loaded.viewed).toEqual(['mic']);expect(loaded.earned).toHaveLength(3);
  });
  it('merges account progress without revoking legacy local art or accepting another account',()=>{const local={earned:['mic'] as const,viewed:['mic'] as const};const receipt={owner_id:'a',outcome:'view',first_view:false,earned:['nap'],viewed:['nap']};const remote=parseRoomPhotoProgress(receipt,'a');expect(remote).not.toBeNull();expect(mergeRoomPhotoAlbums(local,remote!.album)).toEqual({earned:['mic','nap'],viewed:['mic','nap']});expect(parseRoomPhotoProgress(receipt,'b')).toBeNull();expect(parseRoomPhotoProgress({...receipt,viewed:['caught']},'a')).toBeNull();expect(parseRoomPhotoProgress({...receipt,first_view:true},'a')).toBeNull();});
  it('rejects unearned views and does not treat damaged saves as new albums',()=>{
    expect(()=>viewRoomPhoto(emptyRoomPhotoAlbum(),'nap')).toThrow('not earned');
    for(const raw of ['','not json','{"earned":[],"viewed":["nap"]}','{"earned":["unknown"],"viewed":[]}'])
      expect(()=>decodeRoomPhotoAlbum(raw)).toThrow('No photos were reset');
  });
});
