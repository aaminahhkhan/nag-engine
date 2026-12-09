import {beforeEach,describe,expect,it,vi} from 'vitest';
import {loadTeaMemory,saveTeaMoment} from '../src/lib/teaMemory';

const disk=vi.hoisted(()=>({read:vi.fn(),write:vi.fn(),data:new Map<string,string>()}));
vi.mock('@react-native-async-storage/async-storage',()=>({default:{getItem:disk.read,setItem:disk.write}}));

beforeEach(()=>{
  disk.data.clear();
  disk.read.mockReset().mockImplementation(async key=>disk.data.get(key)??null);
  disk.write.mockReset().mockImplementation(async (key,value)=>{disk.data.set(key,value);});
});

describe('tea memory across both sides of the room',()=>{
  it('preserves the existing save and serializes two moments while keeping accounts separate',async()=>{
    disk.data.set('@lifequest/tea-with-x/v1/one', JSON.stringify({sessions:4,lastServed:'tea'}));
    const one=saveTeaMoment('one','tea');
    const two=saveTeaMoment('one','snack');
    await expect(loadTeaMemory('one')).resolves.toEqual({sessions:6,lastServed:'snack'});
    await expect(one).resolves.toEqual({sessions:5,lastServed:'tea'});
    await expect(two).resolves.toEqual({sessions:6,lastServed:'snack'});
    await expect(loadTeaMemory('two')).resolves.toEqual({sessions:0,lastServed:null});
  });

  it('does not count a failed write and can retry once',async()=>{
    disk.write.mockRejectedValueOnce(new Error('Full disk'));
    await expect(saveTeaMoment('one','tea')).rejects.toThrow('Full disk');
    await expect(saveTeaMoment('one','tea')).resolves.toEqual({sessions:1,lastServed:'tea'});
  });
});
