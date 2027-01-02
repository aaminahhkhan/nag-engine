const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const site=process.env.LIFEQUEST_QA_URL||'http://127.0.0.1:8766/',out=process.env.LIFEQUEST_QA_SHOTS||'/tmp/lq-x-name-shots';fs.mkdirSync(out,{recursive:true});
const owner='00000000-0000-4000-8000-000000000491';
const user={id:owner,aud:'authenticated',role:'authenticated',email:'name-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-01T00:00:00Z'};
const session={access_token:'offline-qa-test-only',refresh_token:'offline-qa-no-refresh',expires_at:4102444800,expires_in:999999999,token_type:'bearer',user};
(async()=>{const browser=await chromium.launch({headless:true});try{for(const[w,h]of[[320,700],[390,844],[430,900]]){
 const ctx=await browser.newContext({viewport:{width:w,height:h},isMobile:true,hasTouch:true,reducedMotion:w===430?'reduce':'no-preference'});try{
 const page=await ctx.newPage(),errors=[],calls=[];page.on('pageerror',e=>errors.push(e.message));let gate='unconfigured',saved=null,fail=false,wrong=false;
 await page.addInitScript(s=>{if(!localStorage.getItem('sb-lifequest-demo-auth-token'))localStorage.setItem('sb-lifequest-demo-auth-token',JSON.stringify(s))},session);
 await ctx.route('https://lifequest-demo.invalid/**',async r=>{const u=new URL(r.request().url()),method=r.request().method(),headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS'};const reply=(data,status=200)=>r.fulfill({status,headers,json:data});if(method==='OPTIONS')return r.fulfill({status:200,headers});let data=[];
 if(u.pathname==='/auth/v1/user')data=user;
 if(u.pathname.endsWith('/rest/v1/profiles'))data={user_id:owner,display_name:'Nora',gender:'unset',timezone:'UTC',onboarded_at:'2026-12-01T00:00:00Z',prayer_location:null,intensity:1,nags_enabled:false,quiet_hours_start:null,quiet_hours_end:null};
 if(u.pathname.endsWith('/rest/v1/user_state'))data={user_id:owner,level:25,xp_total:500,coins:4,trust:75,streak_current:0,streak_best:0,shutdowns_today:0};
 if(u.pathname.includes('/rpc/')){const action=u.pathname.split('/').at(-1),args=r.request().postDataJSON();data={};if(action==='x_name_encounter'){
 assert.equal(args.expected_owner,owner);calls.push(args.p_choice);
 if(fail){fail=false;return reply({message:'offline'},503)}
 if(wrong){wrong=false;return reply({owner_id:'wrong-owner',status:'revealed',name:'Wrong owner',choice:'fine_without'})}
 if(saved)data=saved;
 else if(gate==='unconfigured')data={owner_id:owner,status:gate};
 else if(gate==='locked'||!args.p_choice)data={owner_id:owner,status:gate,minimum_level:25,minimum_trust:75};
 else data=saved={owner_id:owner,status:'revealed',name:'Fixture Only',choice:args.p_choice};
 }else if(action==='log_owned_event')data={client_event_id:args.p_client_event_id,logged:true};}
 return reply(data);});
 const b=name=>page.getByRole('button',{name,exact:true}),t=text=>page.getByText(text,{exact:true});
 const ask=async()=>{await page.getByLabel('Message X').fill('What’s your real name?');await b('Send message').tap();};
 await page.goto(site);await t('Nora').waitFor();await b('Chat with X').tap();await page.getByRole('button',{name:'Quick actions',exact:true}).tap();await page.getByRole('tab',{name:'X & me',exact:true}).tap();await b('X’s real name').tap();await t('This story moment is not available in this build yet.').waitFor();assert.deepEqual(calls,[null]);await b('Return to chat').tap();
 gate='locked';await ask();await t('Unlock with both level 25 and trust 75. It cannot be purchased.').waitFor();assert.equal(await b('No no, please tell me!').count(),0);await b('Return to chat').tap();
 gate='ready';await ask();await b('No no, please tell me!').waitFor();assert.equal(await t('Fixture Only').count(),0);await page.getByTestId('x-name-encounter').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/name-ready-'+w+'.png'});
 fail=true;await b('No no, please tell me!').tap();await t('Couldn’t check this moment. Nothing unconfirmed will appear. Try again.').waitFor();assert.equal(saved,null);
 wrong=true;await b('Check again').tap();await t('Couldn’t check this moment. Nothing unconfirmed will appear. Try again.').waitFor();assert.equal(await t('Wrong owner').count(),0);await b('Check again').tap();await b('No no, please tell me!').waitFor();
 const choice=w===390?'I guess I could live without knowing.':'No no, please tell me!';await b(choice).tap();await b('Let X finish').waitFor();await page.getByTestId('x-name-encounter').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/name-reaction-'+w+'.png'});assert.equal(await t('it’s Fixture Only. there, happy now?').count(),0);await b('Let X finish').tap();await t('it’s Fixture Only. there, happy now?').waitFor();assert.equal(saved.choice,w===390?'fine_without':'please_tell');
 await page.reload();await page.getByLabel('Message X').or(b('Chat with X')).first().waitFor();if(await b('Chat with X').isVisible())await b('Chat with X').tap();await ask();await t('it’s Fixture Only. there, happy now?').waitFor();assert.equal(calls.filter(x=>x!==null).length,2);await page.getByTestId('x-name-encounter').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/name-revealed-'+w+'.png'});assert.deepEqual(errors,[]);console.log('X name encounter '+w+'px: unconfigured, locked, failure, wrong owner, choice, reaction, revealed and reload PASS');
 }finally{await ctx.close()}
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
