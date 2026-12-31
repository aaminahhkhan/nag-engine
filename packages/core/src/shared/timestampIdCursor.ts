/** Canonical descending PostgreSQL timestamptz + UUID keyset. The exact
 * source timestamp is kept for the query, with microsecond order preserved. */
export type TimestampIdCursor={createdAt:string;id:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clock=/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
export function parseTimestampIdCursor(id:string,createdAt:string):TimestampIdCursor|null{
 const m=clock.exec(createdAt);
 if(!uuid.test(id)||!m||!Number.isFinite(Date.parse(createdAt))||Number(m[2])>23||Number(m[3])>59||Number(m[4])>59)return null;
 const date=new Date(m[1]+'T00:00:00Z');
 if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==m[1])return null;
 return {createdAt,id};
}
function fraction(value:string):number{return Number((value.match(/\.(\d{1,6})/)?.[1]??'').padEnd(6,'0'));}
export function compareTimestampIdCursor(a:TimestampIdCursor,b:TimestampIdCursor):number{
 const time=Math.floor(Date.parse(a.createdAt)/1000)-Math.floor(Date.parse(b.createdAt)/1000)||fraction(a.createdAt)-fraction(b.createdAt);
 if(time)return time;
 const left=a.id.toLowerCase(),right=b.id.toLowerCase();return left===right?0:left<right?-1:1;
}
export function timestampIdBeforeFilter(cursor:TimestampIdCursor,inclusive=false):string|null{
 if(!parseTimestampIdCursor(cursor.id,cursor.createdAt))return null;
 return 'created_at.lt.'+cursor.createdAt+',and(created_at.eq.'+cursor.createdAt+',id.'+(inclusive?'lte.':'lt.')+cursor.id+')';
}
