// Optional end-to-end suite: npm install --no-save playwright; npx playwright install chromium
// Start the application first (npm start), then node tests/browser.smoke.mjs.
import { checkPDFs } from './pdfs.smoke.mjs';
import { checkImages } from './images.smoke.mjs';
import { checkRecords } from './records.smoke.mjs';
import { checkAccess } from './access.smoke.mjs';
import { checkOffline } from './offline.smoke.mjs';
import { routes } from '../src/workbench.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
const root=process.env.TEST_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
const page=await context.newPage(), errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
page.on('dialog',dialog=>dialog.accept());
const assertVisible=async locator=>assert.equal(await locator.isVisible(),true);
const click=async (label)=>page.getByRole('button',{name:label,exact:true}).click();
let checks=0;const pass=label=>{checks++;console.log(`PASS ${label}`);};
const nav=async label=>{
  if(page.viewportSize().width<=880)await click('Open navigation');
  await page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:label,exact:true}).click();
};
page.setDefaultTimeout(10000);
try{
  await page.goto(root);
  await page.getByRole('heading',{name:'Athena Workbench',exact:true}).waitFor();
  assert.equal(await page.locator('.bench-card').count(),12);
  await page.locator('#tool-search').fill('kompres foto');
  assert.equal(await page.locator('.bench-card').count(),1);
  await click('Favorite Image compressor');
  await page.locator('#tool-search').fill('');
  await click('Favorites');
  assert.equal(await page.locator('.bench-card').count(),1);
  await click('List view');
  await click('Switch to light theme');
  await click('Pause code rain');
  await page.reload();
  await click('Favorites');
  assert.equal(await page.locator('.bench-card').count(),1);
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
  assert.equal(await page.locator('#catalog').getAttribute('data-layout'),'list');
  await click('Favorite Image compressor');
  await click('Show all tools');
  await click('Grid view');
  await click('Switch to Matrix theme');
  await click('Play code rain');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByRole('button',{name:'Play code rain'}).waitFor();
  await page.emulateMedia({reducedMotion:'no-preference'});
  await click('Panduan Bahasa Indonesia');
  await page.locator('.guide-content a[href="#csv"]').click();
  await page.keyboard.press('Control+k');
  await page.locator('#quick-search').fill('gabung pdf');
  await page.locator('#quick-search').press('Enter');
  await page.locator('.pdf-workspace').waitFor();
  await page.goBack();
  await page.locator('body[data-view="csv"] #csv-text').waitFor();
  await page.goForward();
  await page.locator('body[data-view="merge"] .pdf-workspace').waitFor();
  await nav('Overview');
  pass('Dashboard, search, keyboard navigation, guide, favorites, layout and reduced motion');
  if(process.env.ARTIFACT_DIR){await mkdir(process.env.ARTIFACT_DIR,{recursive:true});await page.screenshot({path:join(process.env.ARTIFACT_DIR,'dashboard.png'),fullPage:true});}
  await nav('Task board');await click('New task');await page.getByLabel('Task title').fill('Review inventory <img src=x onerror=alert(1)>');await page.getByLabel('Description').fill('Check warehouse count');await page.locator('#task-form [name=priority]').selectOption('high');await page.getByLabel('Due date').fill('2026-12-19');await click('Save task');await assertVisible(page.getByRole('heading',{name:'Review inventory <img src=x onerror=alert(1)>'}));assert.equal(await page.locator('.task-card img').count(),0);pass('Task create and escaped content');
  await page.locator('.task-card select').selectOption('doing');assert.equal(await page.locator('.board-column').nth(1).locator('.task-card').count(),1);await page.locator('#task-search').fill('not a match');assert.equal(await page.locator('.task-card').count(),0);await page.locator('#task-search').fill('Review');assert.equal(await page.locator('.task-card').count(),1);await page.reload();assert.equal(await page.locator('.board-column').nth(1).locator('.task-card').count(),1);pass('Task move, filtering and persistence');
  await click('Edit task');await page.getByLabel('Task title').fill('Review inventory');await click('Save task');await assertVisible(page.getByRole('heading',{name:'Review inventory',exact:true}));pass('Task editing');
  await nav('Shift handover');await click('New handover');await page.getByLabel('Team / area').fill('Line 02');await page.getByLabel('Prepared by').fill('Alex');await page.getByLabel('Summary of completed work').fill('Completed inspection.');await page.getByLabel('Pending work / next shift actions').fill('Review label stock');await page.getByLabel('Incidents / risks').fill('None recorded');await click('Save handover');await assertVisible(page.getByRole('heading',{name:'Line 02'}));await click('Acknowledge');await assertVisible(page.locator('.green-pill'));const handoverDownload=page.waitForEvent('download');await click('Export handover');const handover=await handoverDownload;assert.match(await readFile(await handover.path(),'utf8'),/Review label stock/);pass('Handover create, acknowledgement and export');
  await nav('CSV cleaner');await click('Try example');await assertVisible(page.getByRole('heading',{name:'Cleaned data'}));assert.equal(await page.locator('.csv-metrics strong').nth(0).textContent(),'3');assert.equal(await page.locator('.csv-metrics strong').nth(2).textContent(),'1');const csvDownload=page.waitForEvent('download');await click('Export CSV');const csv=await csvDownload;assert.match(await readFile(await csv.path(),'utf8'),/"Name","Department","Email"/);await page.locator('#csv-text').fill('a,b\n"unclosed');await click('Clean data');await assertVisible(page.getByRole('alert'));await page.locator('#csv-file').setInputFiles({name:'test.csv',mimeType:'text/csv',buffer:Buffer.from('A,B\n=2+2,True')});await page.getByRole('heading',{name:'Cleaned data'}).waitFor();const safeDownload=page.waitForEvent('download');await click('Export CSV');assert.match(await readFile(await (await safeDownload).path(),'utf8'),/'=2\+2/);pass('CSV example, file upload, parsing error and safe export');
  await nav('Invoice builder');await page.getByLabel('From',{exact:false}).fill('Athena Studio');await page.getByLabel('Bill to').fill('Demo Client');await page.locator('[name="currency"]').selectOption('USD');await page.locator('[name="item-description"]').fill('Design services');await page.locator('[name="item-quantity"]').fill('2.5');await page.locator('[name="item-rate"]').fill('12.34');await click('Add item');await page.locator('[name="item-description"]').nth(1).fill('Review');await page.locator('[name="item-rate"]').nth(1).fill('4.2');await page.locator('[name="tax"]').fill('10');await click('Save invoice');assert.match(await page.locator('.invoice-totals .total').textContent(),/38\.56/);assert.equal(await page.locator('.saved-row').count(),1);await page.evaluate(()=>{window.print=()=>{window.__printed=true;};});await click('Print / PDF');assert.equal(await page.evaluate(()=>window.__printed),true);pass('Invoice edit, save, rounding and print action');
  if(process.env.ARTIFACT_DIR){await page.screenshot({path:join(process.env.ARTIFACT_DIR,'invoice.png'),fullPage:true});await page.pdf({path:join(process.env.ARTIFACT_DIR,'invoice-print.pdf'),format:'A4',printBackground:true,preferCSSPageSize:true});}
  await click('Data & settings');const backupDownload=page.waitForEvent('download');await click('Export');const backup=await backupDownload;const backupBytes=await readFile(await backup.path());const records=JSON.parse(backupBytes);assert.equal(records.tasks.length,1);assert.equal(records.handovers.length,1);assert.equal(records.invoices.length,1);await page.locator('#import-backup').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{bad')});await page.getByRole('status').filter({hasText:'Backup not imported'}).waitFor();await click('Clear data');await page.getByRole('status').filter({hasText:'Workspace cleared'}).waitFor();await click('Data & settings');await page.locator('#import-backup').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:backupBytes});await page.getByRole('status').filter({hasText:'Workspace restored'}).waitFor();assert.equal(await page.locator('.saved-row').count(),1);pass('Backup export, invalid import, reset, restore');
  await nav('Task board');await click('Delete task');assert.equal(await page.locator('.task-card').count(),0);await nav('Shift handover');await click('Delete handover');await assertVisible(page.getByRole('heading',{name:'Start a shift log'}));await nav('Invoice builder');await click('Delete invoice');assert.equal(await page.locator('.saved-row').count(),0);pass('Delete records');
  await nav('Overview');
  await checkPDFs(page,assert);
  pass('Merge, extract, reorder and read back PDF downloads');
  await checkImages(page,assert);
  pass('Compressed image byte limit, redacted pixels, coordinates and undo');
  await checkRecords(page,assert);
  pass('Compare lists, generate letters and export results');
  await checkAccess(page,assert);
  pass('Focus reader and captions, timing and transcript downloads');
  await checkOffline(page,assert);
  pass('Offline reload, PDF engine and cache removal without data loss');
  for(const width of [390,320,768,1024,1440]) {
    await page.setViewportSize({width,height:844});
    for(const route of routes) {
      await nav(route.label);
      await page.locator('body[data-view="'+route.key+'"]').waitFor();
      if (['merge','extract'].includes(route.key)) await page.locator('.pdf-workspace').waitFor();
      const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
      assert.ok(overflow<=1,route.label + ' overflow at ' + width + ' px by ' + overflow);
    }
  }
  await nav('Overview');
  pass('All routes at 320, 390, 768, 1024 and 1440 px without page overflow');
  assert.deepEqual(errors,[]);pass('No browser runtime or console errors');console.log(`${checks} browser smoke groups passed.`);
}finally{await browser.close();}
