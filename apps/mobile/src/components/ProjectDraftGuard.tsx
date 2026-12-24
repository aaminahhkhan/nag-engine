import {createContext,useContext,useLayoutEffect,useRef} from 'react';

/** Child editors register only unsaved/review state with their containing
 * Project Cards screen. Outside that screen the hook is a harmless no-op. */
export const ProjectDraftContext=createContext<((id:symbol,active:boolean)=>void)|null>(null);
export function useProjectDraftGuard(active:boolean){
 const register=useContext(ProjectDraftContext);
 const id=useRef(Symbol('card-draft'));
 useLayoutEffect(()=>{
  if(!register||!active)return;
  register(id.current,true);
  return ()=>register(id.current,false);
 },[register,active]);
}
