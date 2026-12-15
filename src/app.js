import {emptyState,loadState,saveState,validateState,validateTask,validateHandover,validateInvoice,upsert,blankInvoice,uid,localDate,escapeHTML as e,STORAGE_KEY,MAX_CSV_BYTES,parseCSV,detectDelimiter,cleanCSV,serializeCSV,handoverText,CURRENCIES} from './core.js';
import { routes, navView, homeView, initWorkbench } from './workbench.js';
import { mountImages } from './images.js';
import { mountPDFs } from './pdfs.js';
import { mountAccess } from './access.js';
import { mountRecords } from './records.js';
import { initOffline } from './offline.js';
import {tasksView,handoversView,csvView,csvResultView,invoicesView,invoicePreview,invoiceRow,taskForm,handoverForm,settingsView,icon} from './views.js';

const $ = selector => document.querySelector(selector);
const main=$('#main'),nav=$('#nav'),modal=$('#modal'),modalContent=$('#modal-content');
let state=emptyState(),storageMode='normal',toastTimer;
try{state=loadState(localStorage);}catch(error){storageMode='blocked';console.warn('Local data could not be loaded:',error);}
let route='home',taskQuery='',taskPriority='all',handoverQuery='',handoverFilter='all';
const defaultCSV=()=>({text:'',delimiter:'auto',options:{header:true,trim:true,skipEmpty:true,dedupe:true,pad:true,protect:true},result:null,error:'',exportDelimiter:','});
let csv=defaultCSV(),draft=newInvoice(),invoiceDirty=false;
function newInvoice(){const inv=blankInvoice();const base=inv.number.slice(0,-3);let index=1;while(state.invoices.some(x=>x.number===`${base}${String(index).padStart(3,'0')}`))index++;inv.number=`${base}${String(index).padStart(3,'0')}`;return inv;}
function toast(message,kind='success') {const el=$('#toast');(modal.open ? modal : document.body).append(el);el.textContent=message;el.dataset.kind=kind;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;},5000);}
function commit(next,{force=false}={}){
  try{
    if(storageMode==='blocked'&&!force)throw new Error('Stored data could not be read. Restore a backup or clear data from settings before saving.');
    state=saveState(localStorage,next);storageMode='normal';return true;
  }catch(error){toast(error?.name==='QuotaExceededError'?'Storage is full. Export a backup and remove old records.':error.message||'Unable to save data.','error');return false;}
}
const workbench = initWorkbench({showModal,toast});
initOffline($('#offline-btn'),toast);
const helpers = {toast,download};
const classicViews = {
  home: () => homeView(state),
  tasks: () => tasksView(state,taskQuery,taskPriority),
  handovers: () => handoversView(state,handoverQuery,handoverFilter),
  csv: () => csvView(csv),
  invoices: () => invoicesView(state,draft),
};
const mounts = {
  compress: mountImages, redact: mountImages,
  merge: mountPDFs, extract: mountPDFs,
  reader: mountAccess, captions: mountAccess,
  compare: mountRecords, batch: mountRecords,
};
let teardown;
async function openTool(root, tool) {
  try {
    if (mounts[tool.key] === mountPDFs) {
      root.innerHTML = '<p role="status">Loading PDF tools…</p>';
      await import('./vendor/pdf-lib.js');
      if (!root.isConnected) return;
      root.replaceChildren();
    }
    teardown = mounts[tool.key](root,tool.key,helpers);
  } catch (error) {
    console.error('Unable to open tool',error);
    root.innerHTML = '<p class="notice error" role="alert">This tool could not open. Reload the page with a connection and try again.</p>';
  }
}
function render({focus}={}) {
  teardown?.();
  teardown = null;
  const page = routes.find(r=>r.key===route) || routes[0];
  document.body.dataset.view = route;
  document.title = page.label + ' · Athena Workbench';
  $('#breadcrumb').textContent = page.label;
  nav.innerHTML = navView(route);
  $('#settings-btn').innerHTML = icon('settings') + '<span>Data &amp; settings</span>';
  if (Object.hasOwn(classicViews,route)) {
    main.innerHTML = classicViews[route]();
    if (route==='home') teardown = workbench.home();
  } else {
    main.innerHTML = `<section class="page-head">
      <div><h1>${e(page.label)}</h1><p>${e(page.description)}</p></div>
      <span class="tool-local">${icon('shield')} Processed on this device</span>
    </section><div id="tool-root"></div>`;
    openTool($('#tool-root'),page);
  }
  if (storageMode==='blocked') main.insertAdjacentHTML('afterbegin',`<div class="notice error">
    ${icon('info')} Saved data is unavailable. Use Data &amp; settings to restore a backup or clear it before saving new records.</div>`);
  if (focus) main.focus({preventScroll:true});
}
function navigate() {
  closeModal();
  workbench.closeNav();
  const next=location.hash.slice(1);
  route=routes.some(r=>r.key===next)?next:'home';
  render({focus:true});
  window.scrollTo(0,0);
}
// Finish in-app navigation before the next keystroke can open the search dialog.
// Native hash changes still handle bookmarks and browser Back / Forward.
document.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href^="#"]');
  if (!link || !routes.some(item => item.key === link.hash.slice(1))) return;
  event.preventDefault();
  if (link.hash === location.hash) {
    closeModal();
    workbench.closeNav();
    main.focus();
    return;
  }
  history.pushState(null, '', link.hash);
  navigate();
});
window.addEventListener('hashchange',navigate);
$('.skip-link').addEventListener('click',event=>{event.preventDefault();main.focus();});
function showModal(title,content){modalContent.innerHTML=`<header class="modal-header"><h2 id="modal-heading">${e(title)}</h2><button type="button" class="icon-btn" aria-label="Close dialog" data-action="close-modal">${icon('close')}</button></header>${content}`;if(!modal.open)modal.showModal();modal.querySelector('form input')?.focus();}
function closeModal(){if(modal.open)modal.close();}
modal.addEventListener('close',()=>{const el=$('#toast');if(modal.contains(el)){el.hidden=true;document.body.append(el);}});
modal.addEventListener('click',event=>{if(event.target===modal)closeModal();});
function taskEditor(id,status='todo'){const record=id?state.tasks.find(t=>t.id===id):{id:uid(),title:'',description:'',priority:'normal',status,created:localDate(),due:''};if(record)showModal(id?'Edit task':'New task',taskForm(record));}
function handoverEditor(id){const record=id?state.handovers.find(t=>t.id===id):{id:uid(),date:localDate(),shift:'Morning',team:'',author:'',summary:'',pending:'',incidents:'',acknowledged:false};if(record)showModal(id?'Edit handover':'New handover',handoverForm(record));}
function values(form){return Object.fromEntries(new FormData(form));}
function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function removeRecord(key,id,label){if(!state[key].some(x=>x.id===id))return;if(!confirm(`Delete this ${label}? This cannot be undone.`))return;if(commit({...state,[key]:state[key].filter(x=>x.id!==id)})){if(key==='invoices'&&draft.id===id){draft=newInvoice();invoiceDirty=false;}render();toast(`${label[0].toUpperCase()+label.slice(1)} deleted.`);}}
function cleanCSVNow(){try{if(!csv.text.trim())throw Error('Paste CSV text or choose a file first.');const delimiter=csv.delimiter==='auto'?detectDelimiter(csv.text):csv.delimiter==='tab'?'\t':csv.delimiter;csv.result=cleanCSV(parseCSV(csv.text,delimiter),csv.options);csv.exportDelimiter=delimiter;csv.error='';toast('CSV cleaned.');}catch(error){csv.result=null;csv.error=error.message;toast('Check the CSV source data.','error');}$('#csv-result').innerHTML=csvResultView(csv);}
function invalidateCSV(){if(csv.result||csv.error){csv.result=null;csv.error='';const result=$('#csv-result');if(result)result.innerHTML=csvResultView(csv);}}
async function readCSV(file){if(!file)return;try{if(file.size>MAX_CSV_BYTES)throw new Error('File exceeds the 5 MB limit.');const text=await file.text();csv.text=text;invalidateCSV();if(route==='csv'){render();cleanCSVNow();}}catch(error){toast(error.message,'error');}}
function readInvoiceForm({strict=false}={}){
  const form=$('#invoice-form');if(!form)return draft;
  const f=values(form);const items=[...form.querySelectorAll('.invoice-line:not(.line-label)')].map(line=>{const quantity=line.querySelector('[name="item-quantity"]').valueAsNumber,rate=line.querySelector('[name="item-rate"]').valueAsNumber;return {description:line.querySelector('[name="item-description"]').value,quantity:strict?quantity:(Number.isFinite(quantity)?quantity:0),rate:strict?rate:(Number.isFinite(rate)?rate:0)};});
  const tax=form.elements.tax.valueAsNumber;return {id:draft.id,number:f.number,issued:f.issued,due:f.due,currency:f.currency,sender:f.sender,senderDetails:f.senderDetails,client:f.client,clientDetails:f.clientDetails,items,tax:strict?tax:(Number.isFinite(tax)?tax:0),notes:f.notes};
}
function refreshInvoice(){draft=readInvoiceForm();invoiceDirty=true;try{$('#invoice-preview').innerHTML=invoicePreview(draft);}catch{$('#invoice-preview').textContent='Enter valid line items to preview this invoice.';}}
function saveInvoice({print=false}={}){const form=$('#invoice-form');if(!form.reportValidity())return;try{const inv=validateInvoice(readInvoiceForm({strict:true}));if(state.invoices.some(x=>x.id!==inv.id&&x.number===inv.number))throw new Error('That invoice number is already in use.');if(!commit({...state,invoices:upsert(state.invoices,inv)}))return;draft=inv;invoiceDirty=false;render();toast('Invoice saved.');if(print)window.print();}catch(error){toast(error.message,'error');}}
function changeDraft(next){if(invoiceDirty&&!confirm('Discard unsaved changes to this invoice?'))return;draft=structuredClone(next);invoiceDirty=false;render();}
function replaceData(next,message){if(commit(next,{force:true})){draft=newInvoice();invoiceDirty=false;taskQuery='';taskPriority='all';handoverQuery='';handoverFilter='all';if(Object.hasOwn(classicViews,route))render();closeModal();toast(message);}}
async function importBackup(file){if(!file)return;try{if(file.size>10*1024*1024)throw new Error('Backup exceeds 10 MB.');const incoming=validateState(JSON.parse(await file.text()));if(!confirm(`Replace current records with ${incoming.tasks.length} tasks, ${incoming.handovers.length} handovers and ${incoming.invoices.length} invoices? Export a backup first if needed.`))return;replaceData(incoming,'Workspace restored.');}catch(error){toast(`Backup not imported: ${error.message}`,'error');}}

document.addEventListener('click',event=>{
  const btn=event.target.closest('[data-action]');if(!btn||btn.disabled||btn.tagName==='SELECT')return;
  const action=btn.dataset.action,id=btn.dataset.id;
  switch(action){
    case 'settings':showModal('Data & settings',settingsView());break;
    case 'close-modal':closeModal();break;
    case 'new-task':taskEditor(null,btn.dataset.status);break;
    case 'edit-task':taskEditor(id);break;
    case 'delete-task':removeRecord('tasks',id,'task');break;
    case 'new-handover':handoverEditor();break;
    case 'edit-handover':handoverEditor(id);break;
    case 'delete-handover':removeRecord('handovers',id,'handover');break;
    case 'toggle-handover':{const h=state.handovers.find(x=>x.id===id);if(h&&commit({...state,handovers:upsert(state.handovers,{...h,acknowledged:!h.acknowledged})})){render();toast(h.acknowledged?'Handover reopened.':'Handover acknowledged.');}break;}
    case 'export-handover':{const h=state.handovers.find(x=>x.id===id);if(h){download(handoverText(h),`handover-${h.date}-${h.id.slice(0,8)}.md`,'text/markdown;charset=utf-8');toast('Handover export prepared.');}break;}
    case 'csv-sample':csv.text='Name,Department,Email\nAlex, Operations ,alex@example.com\nAlex,Operations,alex@example.com\n,,\nMira, Finance,mira@example.com\nNoah,Support,noah@example.com';invalidateCSV();render();cleanCSVNow();break;
    case 'clean-csv':cleanCSVNow();break;
    case 'clear-csv':csv=defaultCSV();render();toast('CSV cleared.');break;
    case 'download-csv':if(csv.result?.rows.length){download(serializeCSV(csv.result.rows,csv.exportDelimiter,{protect:csv.options.protect}),'athena-cleaned.csv','text/csv;charset=utf-8');toast('CSV export prepared.');}break;
    case 'new-invoice':changeDraft(newInvoice());break;
    case 'open-invoice':{const inv=state.invoices.find(x=>x.id===id);if(inv)changeDraft(inv);break;}
    case 'delete-invoice':removeRecord('invoices',id,'invoice');break;
    case 'add-invoice-row':if($('#invoice-lines').children.length>=100){toast('Maximum 100 line items.','error');break;}$('#invoice-lines').insertAdjacentHTML('beforeend',invoiceRow({description:'',quantity:1,rate:0}));refreshInvoice();$('#invoice-lines').lastElementChild.querySelector('input').focus();break;
    case 'remove-invoice-row':if($('#invoice-lines').children.length<=1){toast('An invoice needs at least one line item.','error');break;}btn.closest('.invoice-line').remove();refreshInvoice();break;
    case 'print-invoice':saveInvoice({print:true});break;
    case 'export-backup':download(JSON.stringify(state,null,2),`athena-backup-${localDate()}.json`,'application/json;charset=utf-8');toast('Backup prepared.');break;
    case 'reset-data':if(confirm('Permanently clear every saved task, handover and invoice in this browser?'))replaceData(emptyState(),'Workspace cleared.');break;
  }
});
document.addEventListener('submit',event=>{
  const form=event.target;if(!['task-form','handover-form','invoice-form'].includes(form.id))return;event.preventDefault();
  if(form.id==='invoice-form'){saveInvoice();return;}
  try{const f=values(form);if(form.id==='task-form'){const existing=state.tasks.find(t=>t.id===form.dataset.id);const record=validateTask({...f,id:form.dataset.id,created:existing?.created||localDate()});if(commit({...state,tasks:upsert(state.tasks,record)})){closeModal();render();toast('Task saved.');}}
  else{const record=validateHandover({...f,id:form.dataset.id,acknowledged:form.elements.acknowledged.checked});if(commit({...state,handovers:upsert(state.handovers,record)})){closeModal();render();toast('Handover saved.');}}
  }catch(error){toast(error.message,'error');}
});
function searchRender(input){const start=input.selectionStart,end=input.selectionEnd,id=input.id;render();const next=document.getElementById(id);next.focus();if(start!==null&&end!==null)next.setSelectionRange(start,end);}
document.addEventListener('input',event=>{const el=event.target;if(el.id==='task-search'){taskQuery=el.value;searchRender(el);}else if(el.id==='handover-search'){handoverQuery=el.value;searchRender(el);}else if(el.id==='csv-text'){csv.text=el.value;invalidateCSV();}else if(el.closest('#invoice-form'))refreshInvoice();});
document.addEventListener('change',event=>{const el=event.target;if(el.id==='priority-filter'){taskPriority=el.value;render();$('#priority-filter').focus();}else if(el.id==='handover-filter'){handoverFilter=el.value;render();$('#handover-filter').focus();}else if(el.dataset.action==='move-task'){const t=state.tasks.find(x=>x.id===el.dataset.id);if(t&&commit({...state,tasks:upsert(state.tasks,{...t,status:el.value})})){render();toast('Task moved.');}else render();}else if(el.id==='csv-delimiter'){csv.delimiter=el.value;invalidateCSV();}else if(el.dataset.csvOption){csv.options[el.dataset.csvOption]=el.checked;invalidateCSV();}else if(el.id==='csv-file'){readCSV(el.files[0]);el.value='';}else if(el.id==='import-backup'){importBackup(el.files[0]);el.value='';}else if(el.closest('#invoice-form'))refreshInvoice();});
document.addEventListener('dragover',event=>{if(event.target.closest('#dropzone')){event.preventDefault();event.target.closest('#dropzone').classList.add('dragging');}});
document.addEventListener('dragleave',event=>{const zone=event.target.closest('#dropzone');if(zone&&!zone.contains(event.relatedTarget))zone.classList.remove('dragging');});
document.addEventListener('drop',event=>{const zone=event.target.closest('#dropzone');if(zone){event.preventDefault();zone.classList.remove('dragging');readCSV(event.dataTransfer.files[0]);}});
window.addEventListener('beforeunload',event=>{if(invoiceDirty){event.preventDefault();event.returnValue='';}});
window.addEventListener('storage',event=>{if(event.key===STORAGE_KEY){try{state=loadState(localStorage);storageMode='normal';if(Object.hasOwn(classicViews,route))render();toast('Workspace updated from another tab.');}catch{storageMode='blocked';if(Object.hasOwn(classicViews,route))render();}}});
navigate();
