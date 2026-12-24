const assert=require('node:assert/strict');
const labels={active:'Active promises',new:'New promise',past:'Past promises'};
/** Actual focused pane selection, never click a hidden promise review. */
async function openPromiseView(page,id){
  const name=labels[id];assert(name,'Unknown promise view '+id);
  const tab=page.getByRole('tab',{name,exact:true});await tab.waitFor();
  // Explicitly choose even the initially selected tab: an empty-account
  // first-load affordance may otherwise open creation after data arrives.
  await tab.tap();
  assert.equal(await tab.getAttribute('aria-selected'),'true');await page.getByTestId('promises-scroll').waitFor();
}
module.exports={openPromiseView};
