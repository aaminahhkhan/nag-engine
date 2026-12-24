const assert=require('node:assert/strict');
const labels={
 profile:'Profile settings',
 calendar:'Prayer and calendar settings',
 reminders:'Reminder settings',
 checkins:'Daily check-in settings',
 localAI:'Optional local AI settings',
};
/** Use the real accessible section control, never click a hidden input. */
async function openSettingsSection(page,id){
 const name=labels[id];assert(name,'Unknown Settings section '+id);
 const header=page.getByRole('button',{name,exact:true});
 await header.waitFor();
 if(await header.getAttribute('aria-expanded')!=='true')await header.tap();
 await page.getByTestId('settings-content-'+id).waitFor();
 assert.equal(await header.getAttribute('aria-expanded'),'true');
}
module.exports={openSettingsSection};
