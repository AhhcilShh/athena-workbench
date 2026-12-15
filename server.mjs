import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import {resolve, extname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || '127.0.0.1';
const allowed = new Set(['.html','.js','.css','.svg','.png','.ico','.json']);
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.json':'application/json; charset=utf-8'};
const headers = {'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",'Cache-Control':'no-store'};
const server=createServer(async (req,res)=>{
  if (!['GET','HEAD'].includes(req.method)) {res.writeHead(405,{...headers,Allow:'GET, HEAD'});return res.end('Method not allowed');}
  try {
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const relative=pathname==='/'?'index.html':pathname.slice(1);
    const path=resolve(root,relative);
    const extension=extname(path);
    if(!path.startsWith(root.endsWith(sep)?root:root+sep)||!allowed.has(extension)||!(relative==='index.html'||relative==='sw.js'||relative==='favicon.svg'||relative.startsWith('src/')||relative.startsWith('assets/'))||relative.split('/').some(x=>x.startsWith('.'))) throw new Error('Not found');
    if(!(await stat(path)).isFile())throw new Error('Not found');
    const bytes=await readFile(path);
    res.writeHead(200,{...headers,'Content-Type':types[extension],'Content-Length':bytes.length});res.end(req.method==='HEAD'?undefined:bytes);
  } catch {
    res.writeHead(404,{...headers,'Content-Type':'text/plain; charset=utf-8'});res.end(req.method==='HEAD'?undefined:'Not found');
  }
});
server.listen(port,host,()=>console.log(`Athena Workbench: http://${host}:${server.address().port}`));
