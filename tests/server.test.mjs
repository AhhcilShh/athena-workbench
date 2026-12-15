import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

test('static server serves only intended files with security headers',async t=>{
  const proc=spawn(process.execPath,['server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'0',HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
  t.after(()=>{proc.kill();});
  const origin=await new Promise((resolve,reject)=>{
    let buf='';const timer=setTimeout(()=>reject(new Error('Server startup timed out')),5000);
    proc.stdout.on('data',chunk=>{buf+=chunk;const match=buf.match(/http:\/\/127\.0\.0\.1:\d+/);if(match){clearTimeout(timer);resolve(match[0]);}});proc.on('error',err=>{clearTimeout(timer);reject(err);});proc.on('exit',code=>{clearTimeout(timer);reject(new Error(`Server exited: ${code}`));});
  });
  const home=await fetch(origin);assert.equal(home.status,200);assert.match(await home.text(),/Athena Workbench/);assert.match(home.headers.get('content-security-policy'),/script-src 'self'/);assert.equal(home.headers.get('x-content-type-options'),'nosniff');
  const js=await fetch(origin+'/src/core.js');assert.equal(js.status,200);assert.match(js.headers.get('content-type'),/javascript/);
  const css=await fetch(origin+'/src/styles.css',{method:'HEAD'});assert.equal(css.status,200);assert.equal(await css.text(),'');
  for(const path of ['/package.json','/server.mjs','/.gitignore','/src/..%2Fpackage.json','/src/no-such.js'])assert.equal((await fetch(origin+path)).status,404,path);
  assert.equal((await fetch(origin,{method:'POST'})).status,405);
});
