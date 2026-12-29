import {retireRememberedFolder} from './rememberedFolder';
import {retirePeerCredential} from './folderPeerStore';

/** Even if the browser picker is unavailable now, an existing IndexedDB
 * grant may still exist. Failure is reported to canonical deletion cleanup
 * and its durable owner tombstone retries on the next launch. */
export async function cleanupRememberedFolder(owner:string):Promise<void>{
 const results=await Promise.allSettled([retireRememberedFolder(owner),retirePeerCredential(owner)]);
 if(results.some(r=>r.status==='rejected'))throw Error('Browser connection cleanup is pending.');
}
