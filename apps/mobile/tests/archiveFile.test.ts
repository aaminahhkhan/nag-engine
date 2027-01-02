import {beforeEach,describe,expect,it,vi} from 'vitest';
import {canSaveArchive,saveArchiveFile,saveReviewedLocalFile} from '../src/lib/archiveFile';
const phone=vi.hoisted(()=>({pick:vi.fn(),create:vi.fn(),write:vi.fn(),remove:vi.fn()}));
vi.mock('react-native',()=>({Platform:{OS:'android'}}));
vi.mock('expo-file-system/legacy',()=>({
  StorageAccessFramework:{requestDirectoryPermissionsAsync:phone.pick,createFileAsync:phone.create,
    writeAsStringAsync:phone.write,deleteAsync:phone.remove},
  EncodingType:{UTF8:'utf8'},
}));
beforeEach(()=>{
 phone.pick.mockReset().mockResolvedValue({granted:true,directoryUri:'content://test/folder'});
 phone.create.mockReset().mockResolvedValue('content://test/file');
 phone.write.mockReset().mockResolvedValue(undefined);
 phone.remove.mockReset().mockResolvedValue(undefined);
});
describe('Android user-chosen account archive file',()=>{
 it('asks for a destination only on explicit save and writes exactly the reviewed bytes',async()=>{
  expect(canSaveArchive).toBe(true);
  const verify=vi.fn().mockResolvedValue(undefined);
  expect(await saveArchiveFile('{"fictional":true}',verify)).toBe('saved');
  expect(verify).toHaveBeenCalledTimes(3);
  expect(phone.create).toHaveBeenCalledWith('content://test/folder',expect.stringMatching(/^lifequest-data-.*\.json$/),'application/json');
  expect(phone.write).toHaveBeenCalledWith('content://test/file','{"fictional":true}',{encoding:'utf8'});
 });
 it('uses a separately reviewed plain-text filename, never a user-authored path',async()=>{
  const verify=vi.fn().mockResolvedValue(undefined);
  expect(await saveReviewedLocalFile('a saved plan','lifequest-plan-2026-12-23.txt','text/plain',verify)).toBe('saved');
  expect(phone.create).toHaveBeenCalledWith('content://test/folder','lifequest-plan-2026-12-23.txt','text/plain');
  expect(phone.write).toHaveBeenCalledWith('content://test/file','a saved plan',{encoding:'utf8'});
  await expect(saveReviewedLocalFile('private','../personal.txt','text/plain',verify)).rejects.toThrow('Invalid export filename');
  expect(phone.pick).toHaveBeenCalledTimes(1);
 });
 it('does not write if folder access is cancelled or the account changes during selection',async()=>{
  const verify=vi.fn().mockResolvedValue(undefined);
  phone.pick.mockResolvedValueOnce({granted:false});
  expect(await saveArchiveFile('fictional',verify)).toBe('cancelled');
  expect(phone.create).not.toHaveBeenCalled();
  verify.mockReset().mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('Account changed'));
  await expect(saveArchiveFile('fictional',verify)).rejects.toThrow('Account changed');
  expect(phone.create).not.toHaveBeenCalled();
 });
 it('removes an empty or incomplete file if authorization changes before writing or saving fails',async()=>{
  const verify=vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('Account changed'));
  await expect(saveArchiveFile('fictional',verify)).rejects.toThrow('Could not save');
  expect(phone.write).not.toHaveBeenCalled();
  expect(phone.remove).toHaveBeenCalledWith('content://test/file',{idempotent:true});
  verify.mockResolvedValue(undefined);phone.write.mockRejectedValueOnce(Error('disk full'));
  await expect(saveArchiveFile('fictional',verify)).rejects.toThrow('Could not save');
  expect(phone.remove).toHaveBeenCalledTimes(2);
 });
});
