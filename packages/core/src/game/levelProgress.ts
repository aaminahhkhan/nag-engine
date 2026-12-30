/** The server's current quadratic threshold is configurable. Do not estimate
 * a milestone from a missing rule or an inconsistent saved level. */
export function parseLevelXPBase(rows:unknown):number|null{
 if(!Array.isArray(rows))return null;
 const matches=rows.filter(row=>row&&typeof row==='object'&&row.key==='level_xp_base');
 const value=matches.length===1?matches[0].value:null;
 return typeof value==='number'&&Number.isSafeInteger(value)&&value>0?value:null;
}
export type LevelProgress={level:number;startXP:number;nextXP:number;earnedInLevel:number;remainingXP:number;percent:number};
export function levelProgress(totalXP:unknown,level:unknown,base:unknown):LevelProgress|null{
 if(typeof totalXP!=='number'||!Number.isSafeInteger(totalXP)||totalXP<0||typeof level!=='number'||!Number.isSafeInteger(level)||level<1||typeof base!=='number'||!Number.isSafeInteger(base)||base<=0)return null;
 const startXP=base*(level-1)**2,nextXP=base*level**2;
 if(!Number.isSafeInteger(startXP)||!Number.isSafeInteger(nextXP)||totalXP<startXP||totalXP>=nextXP||nextXP<=startXP)return null;
 const earnedInLevel=totalXP-startXP,remainingXP=nextXP-totalXP;
 return {level,startXP,nextXP,earnedInLevel,remainingXP,percent:earnedInLevel/(nextXP-startXP)*100};
}

export type ProgressionRules={base:number|null;earningModel:'focus'|'legacy_capped'|null;focusEnabled:boolean|null};
export function parseProgressionRules(rows:unknown):ProgressionRules{
 const one=(key:string)=>{const matches=Array.isArray(rows)?rows.filter(row=>row&&typeof row==='object'&&row.key===key):[];return matches.length===1?matches[0].value:null;};
 const mode=one('task_earning_model'),enabled=one('focus_rewards_enabled');
 return {base:parseLevelXPBase(rows),earningModel:mode==='focus'||mode==='legacy_capped'?mode:null,focusEnabled:typeof enabled==='boolean'?enabled:null};
}

export function validPlayerProgressState(value:unknown):boolean{
 if(!value||typeof value!=='object')return false;
 const r=value as Record<string,unknown>,safe=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
 return [r.xp_total,r.coins,r.trust,r.streak_current,r.streak_best].every(safe)&&typeof r.level==='number'&&Number.isSafeInteger(r.level)&&r.level>=1&&typeof r.trust==='number'&&r.trust<=100;
}
