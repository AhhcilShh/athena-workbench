export const VERSION = 1;
export const STORAGE_KEY = 'athena-workbench:v1';
export const TASK_STATES = ['todo', 'doing', 'done'];
export const PRIORITIES = ['low', 'normal', 'high'];
export const CURRENCIES = {USD:2,IDR:0,EUR:2,GBP:2,SGD:2,AUD:2,JPY:0};
export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 25000;
export const MAX_COLS = 100;
export const emptyState = () => ({version: VERSION, tasks: [], handovers: [], invoices: []});
export const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
export function localDate(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
export function addDays(day, days) {const date=new Date(`${day}T12:00:00`);date.setDate(date.getDate()+days);return localDate(date);}
export const escapeHTML = value => String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function dateLabel(day) {if(!day)return 'No due date';const d=new Date(`${day}T12:00:00`);return Number.isNaN(d.getTime())?day:d.toLocaleDateString('en',{month:'short',day:'numeric',year:'numeric'});}
export const isOverdue = (task, today=localDate()) => task.status!=='done' && !!task.due && task.due<today;
const expect = (condition,message) => {if(!condition)throw new Error(message);};
function str(value,max,label,required=false){expect(typeof value==='string'&&value.length<=max&&(!required||value.trim()),`Invalid ${label}.`);return value;}
function day(value,label,required=false){str(value,10,label,required);if(value){expect(/^\d{4}-\d{2}-\d{2}$/.test(value),`Invalid ${label}.`);const parsed=new Date(`${value}T00:00:00Z`);expect(!Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===value,`Invalid ${label}.`);}return value;}
function id(value){str(value,100,'record ID',true);expect(/^[a-zA-Z0-9_-]+$/.test(value),'Invalid record ID.');return value;}
function boundedNumber(value,min,max,label){expect(typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max,`Invalid ${label}.`);return value;}
function choice(value,options,label){expect(options.includes(value),`Invalid ${label}.`);return value;}
function list(value,max,label){expect(Array.isArray(value)&&value.length<=max,`Invalid ${label}.`);return value;}
function unique(records){expect(new Set(records.map(x=>x.id)).size===records.length,'Duplicate record ID.');return records;}
export function validateTask(t){expect(t&&typeof t==='object','Invalid task.');return {id:id(t.id),title:str(t.title,140,'task title',true),description:str(t.description,2000,'task description'),status:choice(t.status,TASK_STATES,'task status'),priority:choice(t.priority,PRIORITIES,'priority'),due:day(t.due,'due date'),created:day(t.created,'creation date',true)};}
export function validateHandover(h){expect(h&&typeof h==='object','Invalid handover.');return {id:id(h.id),date:day(h.date,'shift date',true),shift:choice(h.shift,['Morning','Afternoon','Night','Other'],'shift'),team:str(h.team,100,'team',true),author:str(h.author,100,'author',true),summary:str(h.summary,3000,'summary',true),pending:str(h.pending,3000,'pending items'),incidents:str(h.incidents,3000,'incidents'),acknowledged:choice(h.acknowledged,[true,false],'acknowledgement')};}
export function validateInvoice(inv){
  expect(inv&&typeof inv==='object','Invalid invoice.');
  const currency=choice(inv.currency,Object.keys(CURRENCIES),'currency');
  const decimals=CURRENCIES[currency], scale=10**decimals;
  const items=list(inv.items,100,'invoice items').map(item=>{
    expect(item&&typeof item==='object','Invalid line item.');
    const quantity=boundedNumber(item.quantity,0.001,100000,'quantity');
    const rate=boundedNumber(item.rate,0,100000000,'unit price');
    expect(Math.abs(quantity*1000-Math.round(quantity*1000))<0.00001,'Quantity can have at most three decimals.');
    expect(Math.abs(rate*scale-Math.round(rate*scale))<0.001,`Unit price must use at most ${decimals} decimal places for ${currency}.`);
    return {description:str(item.description,220,'item description',true),quantity,rate};
  });
  expect(items.length>0,'Add at least one line item.');
  const tax=boundedNumber(inv.tax,0,100,'tax percentage');
  expect(Math.abs(tax*100-Math.round(tax*100))<0.00001,'Tax can have at most two decimals.');
  const result={id:id(inv.id),number:str(inv.number,80,'invoice number',true),issued:day(inv.issued,'issue date',true),due:day(inv.due,'payment due date'),currency,sender:str(inv.sender,150,'sender',true),senderDetails:str(inv.senderDetails,1000,'sender details'),client:str(inv.client,150,'client',true),clientDetails:str(inv.clientDetails,1000,'client details'),items,tax,notes:str(inv.notes,1500,'notes')};
  expect(!result.due||result.due>=result.issued,'Payment due date must not precede the issue date.');
  invoiceTotals(result);return result;
}
export function invoiceTotals(inv){
  const decimals=CURRENCIES[inv.currency];expect(Object.hasOwn(CURRENCIES,inv.currency),'Unsupported currency.');const scale=10**decimals;
  // Convert prices and quantities to integers and round each line to minor units.
  // BigInt avoids overflow in the intermediate multiplication.
  const minor=inv.items.map(item=>{const q=BigInt(Math.round(item.quantity*1000));const r=BigInt(Math.round(item.rate*scale));return (q*r+500n)/1000n;});
  const subtotal=minor.reduce((sum,x)=>sum+x,0n);
  const tax=(subtotal*BigInt(Math.round(inv.tax*100))+5000n)/10000n;
  const total=subtotal+tax;expect(total<=BigInt(Math.floor(Number.MAX_SAFE_INTEGER/2)),'Invoice total is too large.');
  return {lines:minor.map(x=>Number(x)/scale),subtotal:Number(subtotal)/scale,tax:Number(tax)/scale,total:Number(total)/scale};
}
export function money(value,currency){return new Intl.NumberFormat('en',{style:'currency',currency,currencyDisplay:'code',minimumFractionDigits:CURRENCIES[currency],maximumFractionDigits:CURRENCIES[currency]}).format(value);}
export function validateState(value){
  expect(value&&value.version===VERSION,'Unsupported backup format.');
  return {version:VERSION,tasks:unique(list(value.tasks,5000,'tasks').map(validateTask)),handovers:unique(list(value.handovers,5000,'handovers').map(validateHandover)),invoices:unique(list(value.invoices,1000,'invoices').map(validateInvoice))};
}
export function loadState(storage){const raw=storage.getItem(STORAGE_KEY);return raw===null?emptyState():validateState(JSON.parse(raw));}
export function saveState(storage,state){const validated=validateState(state);storage.setItem(STORAGE_KEY,JSON.stringify(validated));return validated;}
export function upsert(records,record){const i=records.findIndex(x=>x.id===record.id);return i<0?[record,...records]:records.map((x,j)=>j===i?record:x);}
export function blankInvoice(){const issued=localDate();return {id:uid(),number:`INV-${issued.replaceAll('-','')}-001`,issued,due:addDays(issued,14),currency:'IDR',sender:'',senderDetails:'',client:'',clientDetails:'',items:[{description:'',quantity:1,rate:0}],tax:0,notes:''};}
export function handoverText(record){return [`# Shift handover — ${record.team}`,`Date: ${record.date} | Shift: ${record.shift} | Prepared by: ${record.author}`,`Status: ${record.acknowledged?'Acknowledged':'Awaiting acknowledgement'}`,'','## Summary',record.summary,'','## Pending / next steps',record.pending||'None recorded.','','## Incidents / risks',record.incidents||'None recorded.'].join('\n');}

// RFC-style quoted CSV with support for CRLF, LF, CR and embedded newlines.
export function parseCSV(input,delimiter=','){
  expect(typeof input==='string','CSV must contain text.');expect([',',';','\t','|'].includes(delimiter),'Unsupported delimiter.');
  expect(new TextEncoder().encode(input).length<=MAX_CSV_BYTES,'CSV exceeds 5 MB.');
  const text=input.replace(/^\uFEFF/,'');if(text==='')return [];
  const rows=[];let row=[],field='',quoted=false,closed=false,ended=false;
  const pushField=()=>{row.push(field);expect(row.length<=MAX_COLS,`CSV exceeds ${MAX_COLS} columns.`);field='';closed=false;};
  const pushRow=()=>{pushField();rows.push(row);expect(rows.length<=MAX_ROWS,`CSV exceeds ${MAX_ROWS.toLocaleString('en')} rows.`);row=[];ended=true;};
  for(let i=0;i<text.length;i++){
    const c=text[i];ended=false;
    if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
    if(c===delimiter){pushField();continue;}
    if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;pushRow();continue;}
    if(closed)throw new Error(`Unexpected text after closing quote in record ${rows.length+1}.`);
    if(c==='"'){expect(field==='',`Unexpected quote in record ${rows.length+1}.`);quoted=true;}else field+=c;
  }
  expect(!quoted,`Unclosed quote in record ${rows.length+1}.`);if(!ended)pushRow();return rows;
}
export function detectDelimiter(text){
  const candidates=[',',';','\t','|'];let best=',',bestScore=0;
  for(const d of candidates){try{const rows=parseCSV(text,d).slice(0,20).filter(r=>r.some(x=>x.trim()));if(!rows.length)continue;const widths=new Map();for(const row of rows)widths.set(row.length,(widths.get(row.length)||0)+1);const score=Math.max(...[...widths].filter(([width])=>width>1).map(([width,count])=>count/rows.length*10+Math.min(width,100)/100),0);if(score>bestScore){best=d;bestScore=score;}}catch{/* candidate invalid */}}
  return best;
}
export function cleanCSV(rows,{header=true,trim=true,skipEmpty=true,dedupe=true,pad=true}={}){
  if(!rows.length)return {rows:[],removedEmpty:0,removedDuplicates:0,ragged:0,width:0};
  let data=rows.map(r=>r.map(c=>trim?c.trim():c));const heading=header?data.shift():null;
  const width=pad?data.reduce((m,r)=>Math.max(m,r.length),heading?.length??0):(heading?.length??data[0]?.length??0);
  const ragged=[...(heading?[heading]:[]),...data].filter(r=>r.length!==width).length;
  if(ragged&&!pad)throw new Error('Rows have different column counts. Enable padding to align them.');
  let removedEmpty=0,removedDuplicates=0;const seen=new Set();
  data=data.filter(row=>{if(skipEmpty&&row.every(c=>c.trim()==='')){removedEmpty++;return false;}return true;}).map(row=>[...row,...Array(width-row.length).fill('')]).filter(row=>{const key=JSON.stringify(row);if(dedupe&&seen.has(key)){removedDuplicates++;return false;}seen.add(key);return true;});
  return {rows:[...(heading?[[...heading,...Array(width-heading.length).fill('')]]:[]),...data],removedEmpty,removedDuplicates,ragged,width};
}
export function safeSpreadsheetCell(value){return /^[\s\u0000-\u001f]*[=+\-@]/.test(value)||/^[\t\r\n]/.test(value)?`'${value}`:value;}
export function serializeCSV(rows,delimiter=',',{protect=true}={}){expect([',',';','\t','|'].includes(delimiter),'Unsupported delimiter.');return rows.map(row=>row.map(cell=>{const v=protect?safeSpreadsheetCell(String(cell)):String(cell);return `"${v.replaceAll('"','""')}"`;}).join(delimiter)).join('\r\n')+(rows.length?'\r\n':'');}
