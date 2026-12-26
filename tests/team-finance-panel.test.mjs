import test from 'node:test';
import assert from 'node:assert/strict';
import {projectIncome,projectAdminReport,financeButtons,renderIncome,mountFinanceManager} from '../app/js/team/finance-panel.js';
import {reportFor} from '../app/js/statistics-view.js';
import {mountAdmin} from '../app/js/team/panel.js';
import {createTeamAccess} from '../app/js/team/connection.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const bid=id(1),uid=id(2),member={id:bid,slug:'qa',name:'Negocio',role:'admin',suspended:false},day='2026-12-24',from='2026-12-01';
const base={business:{id:bid,name:'Negocio',plan:'barberia',hours:[]},appointments:[],staff:[],services:[]};
function rawReport(args){return {...reportFor(base,{statsPeriod:args.period,statsFrom:args.from,statsTo:args.to,statsStaff:args.staff,statsService:args.service},day),businessId:bid,period:args.period,plan:'barberia',today:day,metric:'booking_value_not_payment',currency:'MXN',private:'SECRET'};}
const line=(i=3)=>({id:id(i),date:day,staff_name:'Ana <img>',service_name:'Corte',status:'confirmada',quoted_value_mxn:250,client_name:'SECRET',whatsapp:'SECRET'});
const rawLines=(items=[line()],a=from,b=day)=>({metric:'booking_value_not_payment',currency:'MXN',from:a,to:b,items});
const reportGrant=new Set(['finance.reports']),incomeGrant=new Set(['finance.income']);
const pr=p=>({suspended:false,permissions:[...p].map(key=>({key,effective:true}))});
const tick=()=>new Promise(r=>setImmediate(r));
function ui(){
 const handlers={},fields={},docHandlers={};
 const root={innerHTML:'',querySelector:k=>({value:fields[k]??''}),addEventListener:(k,fn,opts)=>{(handlers[k]??=[]).push({fn,signal:opts?.signal});}};
 const click=async(attr,dataset={})=>{for(const h of [...(handlers.click||[])])if(!h.signal?.aborted)await h.fn({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})}});};
 const doc={hidden:false,getElementById:()=>root,addEventListener:(k,fn,opts)=>{(docHandlers[k]??=[]).push({fn,signal:opts?.signal});}};
 const hidden=async(value)=>{doc.hidden=value;for(const h of docHandlers.visibilitychange||[])if(!h.signal?.aborted)await h.fn();};
 return {root,fields,click,doc,hidden};
}
test('finance permissions are independent and only authorized modules are displayed',()=>{
 assert.match(financeButtons(reportGrant),/Estadísticas/);assert.doesNotMatch(financeButtons(reportGrant),/Importes/);
 assert.match(financeButtons(incomeGrant),/Importes/);assert.doesNotMatch(financeButtons(incomeGrant),/Estadísticas/);
 assert.equal(financeButtons(new Set()),'');
});
test('individual amounts are projected without customer data, reject invalid order, period, amount',()=>{
 const rows=projectIncome(rawLines(),from,day);assert.deepEqual(rows,[{id:id(3),date:day,staff:'Ana <img>',service:'Corte',status:'confirmada',value:250}]);
 const html=renderIncome({from,to:day,items:rows});assert.doesNotMatch(html,/SECRET|<img>/);
 for(const patch of [{id:'bad'},{date:'2026-11-30'},{quoted_value_mxn:-1},{status:'unknown'}])assert.throws(()=>projectIncome(rawLines([{...line(),...patch}]),from,day));
 assert.throws(()=>projectIncome(rawLines([line(5),line(3)]),from,day));assert.throws(()=>projectIncome(rawLines(),from,day,id(3)));
});
test('report rejects Solo and foreign tenant, no individual lines, exact request',()=>{
 const args={bid,period:'month',staff:null,service:null,from:null,to:null},raw=rawReport(args);
 assert(!('private' in projectAdminReport(raw,args).report));
 for(const patch of [{plan:'solo'},{businessId:id(99)},{period:'today'}])assert.throws(()=>projectAdminReport({...raw,...patch},args));
});
test('report-only admin enters from menu without agenda, rechecks grant on export and never reads income',async()=>{
 const {root,doc,click}=ui(),old=globalThis.document;globalThis.document=doc;let granted=reportGrant,reads=0,lineReads=0;
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(granted),bookingStatistics:async args=>{reads++;return rawReport(args);},financeLines:async()=>{lineReads++;throw Error('unexpected');},agenda:async()=>{throw Error('unexpected');}}};
 try{
  mountAdmin(data,member,uid);await tick();assert.match(root.innerHTML,/No tienes acceso a la agenda/);assert.match(root.innerHTML,/data-team-finance="reports"/);assert.doesNotMatch(root.innerHTML,/data-team-finance="income"/);
  await click('data-team-finance',{teamFinance:'reports'});await tick();assert.equal(reads,1);assert.match(root.innerHTML,/Ocupación/);assert.doesNotMatch(root.innerHTML,/SECRET/);
  granted=new Set();await click('data-stats-export');assert.equal(reads,1);assert.doesNotMatch(root.innerHTML,/data-stats-export/);assert.match(root.innerHTML,/acceso cambió/);assert.equal(lineReads,0);
  await click('data-tf-back');await tick();assert.doesNotMatch(root.innerHTML,/data-team-finance/);
 }finally{globalThis.document=old;}
});
test('income-only reads 50 rows and next/previous cursor, never reads report; clears while backgrounded',async()=>{
 const {root,doc,click,hidden}=ui(),old=globalThis.document;globalThis.document=doc;let argsList=[],grant=incomeGrant;
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(grant),financeLines:async args=>{argsList.push(args);return rawLines(args.after?[line(55)]:Array.from({length:50},(_,i)=>line(i+3)),args.from,args.to);},bookingStatistics:async()=>{throw Error('unexpected');}}};
 try{
  mountFinanceManager({root,data,member,userId:uid,mode:'income',onBack(){},now:()=>day});await tick();assert.match(root.innerHTML,/data-tf-next/);assert.doesNotMatch(root.innerHTML,/data-stats-export/);
  await click('data-tf-next');assert.equal(argsList[1].after,id(52));assert.match(root.innerHTML,/data-tf-prev/);
  await click('data-tf-prev');assert.equal(argsList[2].after,null);
  await hidden(true);assert.doesNotMatch(root.innerHTML,/Corte|250/);
  grant=new Set();await hidden(false);await tick();assert.match(root.innerHTML,/acceso cambió/);assert.equal(argsList.length,3);
 }finally{globalThis.document=old;}
});
test('permission revoked during report response: no render or export; allowed export refetches',async()=>{
 const {root,doc,click}=ui(),old=globalThis.document;globalThis.document=doc;let grant=reportGrant,loads=0,exported=0,revoke=false;
 const data={team:{businesses:async()=>[member],permissions:async()=>pr(grant),bookingStatistics:async args=>{loads++;if(revoke)grant=new Set();return rawReport(args);}}};
 try{
  mountFinanceManager({root,data,member,userId:uid,mode:'reports',onBack(){},saveCsv:x=>{assert.match(x,/Capacidad programada/);exported++;},now:()=>day});await tick();
  await click('data-stats-export');assert.equal(exported,1);assert.equal(loads,2);
  revoke=true;await click('data-stats-export');assert.equal(exported,1);assert.equal(loads,3);assert.doesNotMatch(root.innerHTML,/data-stats-export/);
 }finally{globalThis.document=old;}
});
test('finance lines RPC sends exact scoped arguments',async()=>{
 const calls=[],a=createTeamAccess(async()=>({rpc:async(name,args)=>{calls.push([name,args]);return{data:null};}}));
 await a.financeLines({bid,from,to:day,after:id(3),limit:50});
 assert.deepEqual(calls,[['team_finance_lines',{p_bid:bid,p_from:from,p_to:day,p_after:id(3),p_limit:50}]]);
});
