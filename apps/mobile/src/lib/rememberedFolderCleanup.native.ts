import {folderPeerNative} from '../../modules/folder-evidence';
// Native has no remembered directory grant, but an installed receiver may
// hold Keystore entries. Retirement is retried by canonical account cleanup.
export async function cleanupRememberedFolder(owner:string):Promise<void>{
 if(folderPeerNative)await folderPeerNative.retire(owner);
}
