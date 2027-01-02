import {cleanupRememberedFolder} from './rememberedFolderCleanup';
import RawStorage from '@react-native-async-storage/async-storage';
import {AccountLocalStorage} from '@foundation/core/src/planner/accountLocalStorage';

/** All account-owned app writers go through a shared queue so remote account
 * deletion cannot race an older local write. Auth and global storage stay
 * separate; only an exact server-confirmed owner can be retired. */
const storage=new AccountLocalStorage(RawStorage,cleanupRememberedFolder);
export default storage;
export const accountIsDeleted=(owner:string)=>storage.isDeleted(owner);
export const accountStorageUnavailable=(owner:string)=>storage.isUnavailable(owner);
export const confirmLocalAccountDeletion=(owner:string)=>storage.confirmRemoteDeletion(owner);
export const restoreDeletedAccountCleanup=()=>storage.restoreConfirmedDeletions();
