/** Original keepsake album model: deterministic offline collectibles. */
export type KeepsakeKind='paper-star'|'letter'|'gift'|'discovery'|'milestone';
export type Keepsake=Readonly<{id:string;kind:KeepsakeKind;title:string;note:string;earnedAt:number}>;
export type KeepsakeAlbum=Readonly<{items:readonly Keepsake[]}>;
export function addKeepsake(album:KeepsakeAlbum,item:Keepsake):KeepsakeAlbum{
 if(!item.id.trim()||!item.title.trim()||!Number.isFinite(item.earnedAt)||item.earnedAt<0)throw new Error('Invalid keepsake');
 if(album.items.some(x=>x.id===item.id))return album;
 return {items:[...album.items,item].sort((a,b)=>a.earnedAt-b.earnedAt||a.id.localeCompare(b.id))};
}
export function keepsakesByKind(album:KeepsakeAlbum,kind:KeepsakeKind):readonly Keepsake[]{
 return album.items.filter(x=>x.kind===kind);
}
export function keepsakeProgress(album:KeepsakeAlbum):Readonly<{total:number;uniqueKinds:number}>{
 return {total:album.items.length,uniqueKinds:new Set(album.items.map(x=>x.kind)).size};
}
