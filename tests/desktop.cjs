// Offline Desktop SDK harness for the published ESM entry, with all outgoing requests blocked.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const path = require('node:path');
const modules = (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean);
const sdk = `export const SIDEBAR_NAV_AREA='sidebar',ROUTES_AREA='routes',PALETTE_AREA='palette';
export const host={notify(){},status:async()=>({gateway_running:false,gateway_platforms:{}}),
 profileRoutes:async()=>[],requestProfile:async()=>{window.attempts++;throw Error('Unexpected agent call')}};`;
const entry = `import plugin from './desktop/plugin.js';import {createRoot} from 'react-dom/client';
window.attempts=0;
const entries=[]; const store=new Map();
plugin.register({storage:{get:(k,d)=>store.has(k)?store.get(k):d,set:(k,v)=>store.set(k,v)},
 register:x=>entries.push(x),onDispose:()=>{},rest:()=>{window.attempts++;throw Error('Unexpected REST')}});
const view=entries.find(x=>x.area==='routes');
if(!entries.some(x=>x.area==='sidebar' && x.data.path===view.data.path))throw Error('Missing navigation');
createRoot(document.getElementById('root')).render(view.render());`;
(async()=>{
 const result=await require('esbuild').build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'js'},bundle:true,write:false,format:'iife',nodePaths:modules,define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'sdk',setup(b){b.onResolve({filter:/^@hermes\/plugin-sdk$/},()=>({path:'sdk',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:sdk}));}}]});
 const b=await chromium.launch({channel:'chrome',headless:true});
 try {
 const p=await b.newPage({viewport:{width:1320,height:890}});p.setDefaultTimeout(6000);
 const errors=[];p.on('pageerror',err=>errors.push(err.message));
 await p.route('**/*',r=>r.request().url()==='http://localhost:34567/'?r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><body style="margin:0"><div id="root" style="height:100vh"></div></body>'}):r.abort());
 await p.goto('http://localhost:34567/');await p.addScriptTag({content:result.outputFiles[0].text});
 const button=name=>p.getByRole('button',{name,exact:true}).first(),click=name=>button(name).click(),see=text=>p.getByText(text,{exact:true}).first().waitFor();
 await p.getByLabel('Select workflow').waitFor();
 await click('Templates');await click('Approval sandbox');await click('Fit');await click('Run');await click('Start run');
 await button('Approve on card').waitFor();await click('Runs');await click('Approve');await see('Completed');
 assert.equal(await p.evaluate(()=>window.attempts),0);assert.deepEqual(errors,[]);
 console.log('PASS',process.platform,'Desktop route, sidebar, offline journey, zero agent or REST requests');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
