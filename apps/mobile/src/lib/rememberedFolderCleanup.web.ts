import {retireRememberedFolder} from './rememberedFolder';

/** Even if the browser picker is unavailable now, an existing IndexedDB
 * grant may still exist. Failure is reported to canonical deletion cleanup
 * and its durable owner tombstone retries on the next launch. */
export async function cleanupRememberedFolder(owner:string):Promise<void>{
 await retireRememberedFolder(owner);
}
