export const xNameReplies=[{id:'fine_without',label:'I guess I could live without knowing.',reaction:'oh. wow. never mind then... actually, no. listen.'},{id:'please_tell',label:'No no, please tell me!',reaction:'okay, okay! stop asking for five seconds.'}] as const;
export type XNameReply=typeof xNameReplies[number]['id'];
export type XNameEncounter={status:'unconfigured'}|{status:'locked'|'ready';minimumLevel:number;minimumTrust:number}|{status:'revealed';name:string;choice:XNameReply};
export function xNameIntent(text:string){return /^(?:what(?:['’]s| is) your (?:real )?name|(?:tell|show) me your (?:real )?name|(?:open|revisit) (?:the )?name reveal)[.?!]?$/i.test(text.trim());}
export function parseXNameEncounter(value:unknown,owner:string):XNameEncounter|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==owner)return null;
 if(r.status==='unconfigured'&&r.name===undefined&&r.choice===undefined)return {status:'unconfigured'};
 if((r.status==='locked'||r.status==='ready')&&r.name===undefined&&r.choice===undefined&&typeof r.minimum_level==='number'&&Number.isSafeInteger(r.minimum_level)&&r.minimum_level>0&&typeof r.minimum_trust==='number'&&Number.isSafeInteger(r.minimum_trust)&&r.minimum_trust>=1&&r.minimum_trust<=100)return {status:r.status,minimumLevel:r.minimum_level,minimumTrust:r.minimum_trust};
 if(r.status==='revealed'&&typeof r.name==='string'&&r.name.length>=1&&r.name.length<=48&&r.name===r.name.trim()&&!/[\u0000-\u001f\u007f]/.test(r.name)&&xNameReplies.some(c=>c.id===r.choice))return {status:'revealed',name:r.name,choice:r.choice as XNameReply};
 return null;
}
