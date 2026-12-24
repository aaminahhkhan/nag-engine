const assert=require('node:assert/strict');
/** Enter the actual single-card detail rather than controlling hidden editors. */
async function openProjectCard(page,title,{completed=false}={}){
 const detail=page.getByTestId('project-card-detail').filter({has:page.getByRole('heading',{name:title,exact:true})});
 if(await detail.isVisible())return detail;
 const library=page.getByTestId('project-card-library');
 if(!await library.isVisible()&&await page.getByRole('button',{name:'Show all cards',exact:true}).isVisible())await page.getByRole('button',{name:'Show all cards',exact:true}).tap();
 await library.waitFor();
 const filter=library.getByRole('radio',{name:completed?'Completed cards':'Current cards',exact:true});
 if(await filter.getAttribute('aria-checked')!=='true')await filter.tap();
 const open=library.getByRole('button',{name:'Open card: '+title,exact:true});await open.tap();await detail.waitFor();
 assert.equal(await library.isVisible(),false);
 return detail;
}
module.exports={openProjectCard};
