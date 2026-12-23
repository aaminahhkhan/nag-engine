/** Earned room content, not purchases. Level milestones follow the catalog's
 * examples; trust requirements use its existing tier boundaries, provisionally
 * pending the owner's final progression balance. */
export const roomPhotoDefs=[
  {id:'nap',title:'Caught napping',level:5,trust:25},
  {id:'mic',title:'Private rehearsal',level:15,trust:50},
  {id:'caught',title:'Definitely not embarrassed',level:20,trust:75},
] as const;
export type RoomPhotoId=typeof roomPhotoDefs[number]['id'];
export type RoomPhotoAlbum=Readonly<{earned:readonly RoomPhotoId[];viewed:readonly RoomPhotoId[]}>;
export function emptyRoomPhotoAlbum():RoomPhotoAlbum{return {earned:[],viewed:[]};}
const valid=(id:unknown):id is RoomPhotoId=>roomPhotoDefs.some(photo=>photo.id===id);
export function decodeRoomPhotoAlbum(raw:string|null):RoomPhotoAlbum{
  if(raw===null)return emptyRoomPhotoAlbum();
  try{
    const parsed=JSON.parse(raw) as Partial<RoomPhotoAlbum>;
    if(!Array.isArray(parsed.earned)||!Array.isArray(parsed.viewed)||!parsed.earned.every(valid)||!parsed.viewed.every(valid)||
      parsed.viewed.some(id=>!parsed.earned!.includes(id)))throw new Error('Invalid album');
    return {earned:[...new Set(parsed.earned)],viewed:[...new Set(parsed.viewed)]};
  }catch{throw new Error('Saved photo album could not be read safely. No photos were reset.');}
}
/** Once earned, photos remain in the room even if level/trust later decreases.
 * Null/unknown server progression must never unlock anything. */
export function earnRoomPhotos(album:RoomPhotoAlbum,level:number|null,trust:number|null):RoomPhotoAlbum{
  if(level===null||trust===null||!Number.isFinite(level)||!Number.isFinite(trust))return album;
  const additions=roomPhotoDefs.filter(photo=>level>=photo.level&&trust>=photo.trust&&!album.earned.includes(photo.id));
  return additions.length?{...album,earned:[...album.earned,...additions.map(photo=>photo.id)]}:album;
}
export function viewRoomPhoto(album:RoomPhotoAlbum,id:RoomPhotoId):RoomPhotoAlbum{
  if(!album.earned.includes(id))throw new Error('This photo is not earned yet');
  return album.viewed.includes(id)?album:{...album,viewed:[...album.viewed,id]};
}

/** Union only known art identifiers. Older local earns stay intact; a cloud
 * receipt never overwrites historical local views or personal photo bytes. */
export function mergeRoomPhotoAlbums(local:RoomPhotoAlbum,remote:RoomPhotoAlbum):RoomPhotoAlbum{
 const earned=[...new Set([...local.earned,...remote.earned])],viewed=[...new Set([...local.viewed,...remote.viewed])].filter(id=>earned.includes(id));
 return earned.length===local.earned.length&&viewed.length===local.viewed.length?local:{earned,viewed};
}
export function parseRoomPhotoProgress(value:unknown,owner:string):{album:RoomPhotoAlbum;firstView:boolean;outcome:'view'|'viewed'|'locked'}|null{
 if(!value||typeof value!=='object')return null;const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||!['view','viewed','locked'].includes(String(r.outcome))||typeof r.first_view!=='boolean'||(r.first_view&&r.outcome!=='viewed'))return null;
 try{return {album:decodeRoomPhotoAlbum(JSON.stringify({earned:r.earned,viewed:r.viewed})),firstView:r.first_view,outcome:r.outcome as 'view'|'viewed'|'locked'};}catch{return null;}
}
