/** Deployment-configured recovery callback. Never accept a user-entered
 * redirect, credentials, fragments, or an insecure production route. */
export function recoveryRedirect(config:unknown,backend:unknown,anon:unknown):string|null{
 if(typeof config!=='string'||config.length>1024)return null;
 try{
  const url=new URL(config);
  if(url.username||url.password||url.hash||url.search!=='?recover=1')return null;
  if(url.protocol==='https:'&&url.hostname&&!['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&!url.hostname.endsWith('.invalid'))return url.toString();
  if(url.href==='http://127.0.0.1:8766/?recover=1'&&backend==='http://127.0.0.1:18765'&&anon==='local-signed-in-fixture-only')return url.href;
 }catch{}
 return null;
}
export type RecoveryLaunch={kind:'invalid'}|{kind:'link';accessToken:string;refreshToken:string};
export function readRecoveryLaunch(href:unknown,redirect:string|null):RecoveryLaunch|null{
 if(typeof href!=='string')return null;
 try{
  const url=new URL(href),hash=new URLSearchParams(url.hash.slice(1));
  // Even malformed recovery callbacks must not fall through to normal auth
  // URL detection or overwrite an existing signed-in session.
  const marked=url.searchParams.has('recover')||hash.getAll('type').includes('recovery')||url.searchParams.getAll('type').includes('recovery');
  if(!marked)return null;
  if(href.length>40000)return {kind:'invalid'};
  if(!redirect||url.origin+url.pathname+url.search!==redirect||hash.getAll('type').length!==1||hash.get('type')!=='recovery')return {kind:'invalid'};
  const access=hash.getAll('access_token'),refresh=hash.getAll('refresh_token');
  if(access.length!==1||refresh.length!==1||!access[0]||!refresh[0]||access[0].length>16000||refresh[0].length>16000||/\s/.test(access[0]+refresh[0]))return {kind:'invalid'};
  return {kind:'link',accessToken:access[0],refreshToken:refresh[0]};
 }catch{return null;}
}
export function validRecoveryPassword(password:string,confirmation:string):boolean{
 return typeof password==='string'&&password.length>=8&&password.length<=128&&password===confirmation&&password.trim().length>0;
}
