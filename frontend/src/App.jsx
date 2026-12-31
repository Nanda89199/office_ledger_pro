
import React,{useState,useEffect,useMemo} from 'react';
import htm from 'htm';
import {db,api,getToken,setToken,refresh} from './db.js';
const h=htm.bind(React.createElement);
const num=v=>Math.round((parseFloat(v)||0)*100)/100,sum=(a,f)=>num(a.reduce((s,x)=>s+f(x),0));
const inr=n=>(n<0?'-':'')+'₹'+Math.abs(n||0).toLocaleString('en-IN',{maximumFractionDigits:2});
const calc=e=>{const total=num(num(e.rec)+num(e.extra));return{total,has:num(total-num(e.ltp))}};
const today=()=>new Date().toISOString().slice(0,10),fdt=t=>t?new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}):'—';
const fd=d=>d?new Date(d+'T00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short'}):'';
const mon=d=>(d||'').slice(0,7),mlabel=m=>m==='all'?'All months':new Date(m+'-01T00:00').toLocaleDateString('en-IN',{month:'long',year:'numeric'});
async function hash(u,p){try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('ledger:'+u.toLowerCase()+':'+p));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){return 'plain:'+p}}
function useCol(db,n){const[s,set]=useState({d:[],ok:false});useEffect(()=>{if(!db)return;return db.collection(n).onSnapshot(q=>set(p=>({d:q.docs.map(x=>({id:x.id,...x.data()})),ok:p.ok||!q.metadata.fromCache})),()=>{})},[db]);return s}
const F=[['cid','ID'],['cust','Customer name'],['veh','Vehicle no'],['asset','Asset'],['comp','Company'],['type','STM / OOY'],['date','Date','date'],['rec','Receipt amt','number'],['extra','Extra','number'],['status','Status','sel'],['ltp','LTP office deposited','number'],['depDate','Deposit date','date'],['dep','Depositor name'],['rcp','Recipient name'],['remark','Remark']];

function Modal({title,onClose,children}){return h`<div class="ov" onMouseDown=${e=>e.target===e.currentTarget&&onClose()}><div class="md"><div class="top"><h2>${title}</h2><button class="b s" onClick=${onClose}>✕</button></div>${children}</div></div>`}
function Kpi({l,v,hi,sign}){return h`<div class=${'kpi'+(hi?' hi':'')}><small>${l}</small><b class=${sign?(v<0?'neg':'pos'):''}>${inr(v)}</b></div>`}

const IC={home:'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',book:'M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4zM4 16a4 4 0 0 1 4-4h12',building:'M4 21V3h10v18M14 9h6v12M8 7h2M8 11h2M8 15h2',users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',pulse:'M3 12h4l3-8 4 16 3-8h4',wallet:'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2zM16 14h2',out:'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',check:'M5 12l5 5L20 7'};
const Ic=({n})=>h`<svg class="i" viewBox="0 0 24 24"><path d=${IC[n]}/></svg>`;
function Login({onIn}){
 const[st,setSt]=useState(null),[fg,setFg]=useState(false),[f,setF]=useState({name:'',username:'',password:'',code:''}),[er,setEr]=useState(''),[bz,setBz]=useState(false),[done,setDone]=useState(null),[sp,setSp]=useState(false);
 useEffect(()=>{api.status().then(setSt).catch(()=>setSt({error:1}))},[]);
 const setup=st&&st.need_setup,s=(k,v)=>setF({...f,[k]:v});
 async function go(e){e.preventDefault();setEr('');setBz(true);
  try{const un=f.username.trim().toLowerCase();let r;
   if(setup)r=await api.setup({name:f.name,username:un,password:f.password});
   else if(fg)r=await api.recover({username:un,code:f.code,password:f.password});
   else r=await api.login({username:un,password:f.password});
   setToken(r.token);r.recovery?setDone(r):onIn(r.id)}catch(x){setEr(x.message)}setBz(false)}
 const hero=h`<section class="hero"><div class="brand"><span class="logo"><${Ic} n="wallet"/></span><div>Office Ledger<small>Collections & accounts</small></div></div>
 <div class="hcopy"><h1>Every rupee,<br/>accounted for.</h1><p>Track collections, LTP deposits and office expenses across all your offices in one secure workspace.</p>
 <ul>${['Office-wise and user-wise reports in real time','Role-based access with a complete audit trail','Automatic daily backups of your data'].map(t=>h`<li key=${t}><span><${Ic} n="check"/></span>${t}</li>`)}</ul></div><div class="hfoot">Secure business workspace · Data stays on your office computer</div></section>`;
 let body;
 if(done)body=h`<div class="lf"><h2>Save your recovery code</h2><div class="note">Shown only once. If you ever forget the admin password, this code is the only way to reset it. Write it down and keep it safe.</div><div class="code">${done.recovery}</div><button class="b p" onClick=${()=>onIn(done.id)}>I have saved it, continue</button></div>`;
 else if(!st)body=h`<div class="spin"></div>`;
 else if(st.error)body=h`<div class="lf"><h2>Server not reachable</h2><div class="err">Cannot connect to the Ledger server. Make sure it is running on the office computer, then refresh this page.</div></div>`;
 else body=h`<form class="lf" onSubmit=${go}><div><h2>${setup?'Create admin account':fg?'Reset admin password':'Welcome back'}</h2><div class="mut" style=${{marginTop:6}}>${setup?'First-time setup. This account becomes the main administrator.':fg?'Enter your admin username, recovery code and a new password.':'Sign in to continue to your dashboard.'}</div></div>
 ${setup&&h`<div><label>Full name</label><input value=${f.name} onInput=${e=>s('name',e.target.value)}/></div>`}
 <div><label>Username</label><input value=${f.username} autoComplete="username" autoFocus onInput=${e=>s('username',e.target.value)}/></div>
 ${fg&&h`<div><label>Recovery code</label><input value=${f.code} placeholder="XXXX-XXXX-XXXX" onInput=${e=>s('code',e.target.value)}/></div>`}
 <div><label>${fg?'New password':'Password'}</label><div class="pw"><input type=${sp?'text':'password'} value=${f.password} autoComplete="current-password" onInput=${e=>s('password',e.target.value)}/><button type="button" onClick=${()=>setSp(!sp)}>${sp?'Hide':'Show'}</button></div></div>
 ${er&&h`<div class="err">${er}</div>`}<button class="b p" disabled=${bz}>${bz?'Please wait…':setup?'Create admin':fg?'Reset password':'Sign in'}</button>
 ${!setup&&h`<a onClick=${()=>{setFg(!fg);setEr('')}}>${fg?'Back to sign in':'Forgot admin password?'}</a>`}</form>`;
 return h`<div class="lg">${hero}<section class="panel">${body}</section></div>`}

const F0={off:'all',from:'',to:'',st:'all',u:'all',q:''};
const rng=k=>{const n=new Date(),y=n.getFullYear(),m=n.getMonth(),d=(Y,M,D)=>new Date(Date.UTC(Y,M,D)).toISOString().slice(0,10);if(k==='this')return{from:d(y,m,1),to:d(y,m+1,0)};if(k==='last')return{from:d(y,m-1,1),to:d(y,m,0)};return{from:'',to:''}};
function applyF(entries,exps,f,ids,oth=[]){
 const inO=o=>f.off==='all'?(!ids||ids.includes(o)):o===f.off,inD=d=>(!f.from||(d||'')>=f.from)&&(!f.to||(d||'')<=f.to),q=f.q.trim().toLowerCase();
 const E=entries.filter(e=>inO(e.office)&&inD(e.date)&&(f.st==='all'||e.status===f.st)&&(f.u==='all'||e.uid===f.u)&&(!q||[e.cid,e.cust,e.veh,e.asset,e.comp,e.dep,e.rcp,e.remark].some(v=>String(v||'').toLowerCase().includes(q))));
 const X=exps.filter(x=>inO(x.office)&&inD(x.date)&&(f.u==='all'||x.uid===f.u)&&(!q||String(x.label||'').toLowerCase().includes(q)));
 const inP=p=>(!f.from||(p||'')>=f.from.slice(0,7))&&(!f.to||(p||'')<=f.to.slice(0,7));
 const O=oth.filter(o=>inO(o.office)&&inP(o.period)&&(f.u==='all'||o.uid===f.u)&&(!q||String(o.label||'').toLowerCase().includes(q)));
 return{E,X,O}}
const totals=(E,X)=>{const T={rec:sum(E,e=>num(e.rec)),extra:sum(E,e=>num(e.extra)),total:sum(E,e=>calc(e).total),ltp:sum(E,e=>num(e.ltp)),has:sum(E,e=>calc(e).has),exp:sum(X,x=>num(x.amt))};T.net=num(T.has-T.exp);return T};
function FilterBar({f,setF,offices,users}){
 const s=(k,v)=>setF({...f,[k]:v}),P=k=>setF({...f,...rng(k)});
 return h`<div><div class="fg">
 <div><label>Office</label><select value=${f.off} onChange=${e=>s('off',e.target.value)}><option value="all">All offices</option>${offices.map(o=>h`<option key=${o.id} value=${o.id}>${o.name}</option>`)}</select></div>
 <div><label>From date</label><input type="date" value=${f.from} onInput=${e=>s('from',e.target.value)}/></div>
 <div><label>To date</label><input type="date" value=${f.to} onInput=${e=>s('to',e.target.value)}/></div>
 <div><label>Status</label><select value=${f.st} onChange=${e=>s('st',e.target.value)}><option value="all">All status</option><option>DONE</option><option>PENDING</option></select></div>
 ${users&&h`<div><label>Entered by</label><select value=${f.u} onChange=${e=>s('u',e.target.value)}><option value="all">All users</option>${users.map(u=>h`<option key=${u.id} value=${u.id}>${u.name}</option>`)}</select></div>`}
 <div><label>Search</label><input placeholder="Customer, vehicle, ID, expense…" value=${f.q} onInput=${e=>s('q',e.target.value)}/></div></div>
 <div class="row" style=${{marginTop:10}}><button class="b s" onClick=${()=>P('this')}>This month</button><button class="b s" onClick=${()=>P('last')}>Last month</button><button class="b s" onClick=${()=>P('all')}>All time</button><button class="b s" onClick=${()=>setF(F0)}>Clear filters</button></div></div>`}
const SEC={A:'A · Collections & payouts',B:'B · Salary, funding & expenses',C:'C · Bill payouts & adjustments',BANK:'Banking pending',ADV:'Advance'};
function Settle({f,others}){
 const[r,setR]=useState(null),[er,setEr]=useState('');
 const sig=others.length+':'+Math.max(0,...others.map(o=>o.updatedAt||0));
 useEffect(()=>{api.settlement(f.off,f.from.slice(0,7),f.to.slice(0,7)).then(x=>{setR(x);setEr('')}).catch(x=>setEr(x.message))},[f.off,f.from,f.to,sig]);
 if(er)return h`<div class="card err">${er}</div>`;
 if(!r)return null;
 const B=r.by_office,T=r.total,one=B.length===1?B[0]:null;
 const L=[['Total A · Collections & payouts','total_a'],['Total B · Salary, funding & expenses','total_b'],['Profit (A − B)','profit','key'],[one?`Profit share (${one.share}%)`:'Profit share (as per each office %)','profit_share'],['Other C items · bill payouts & adjustments','other_c'],['Total C · profit share + other C items','total_c','key'],['Banking pending','banking_pending'],['Balance after banking pending (C − banking pending)','after_banking','key'],['Total advance','total_advance'],['Final bill payout + office payout','final_payout','fin']];
 const M=[['Total A','total_a'],['Total B','total_b'],['Profit','profit'],['Share','profit_share'],['Other C','other_c'],['Total C','total_c'],['Banking','banking_pending'],['After banking','after_banking'],['Advance','total_advance'],['Final payout','final_payout']];
 return h`<div class="card"><h2>Settlement summary${one?' · '+one.name:''}</h2>${!B.length?h`<div class="mut">No settlement items for this selection. Use "+ Add other" or "Import Excel".</div>`:h`<div class="tw"><table class="stmt"><tbody>${L.map(([l,k,c])=>h`<tr key=${k} class=${c||''}><td>${l}</td><td class=${'n '+(T[k]<0?'neg':'')}>${inr(T[k])}</td></tr>`)}</tbody></table></div>
 ${B.length>1&&h`<h2 style=${{margin:'20px 0 10px'}}>Office-wise settlement</h2><div class="tw"><table><thead><tr><th>Office</th>${M.map(m=>h`<th class="n" key=${m[1]}>${m[0]}</th>`)}</tr></thead><tbody>${B.map(o=>h`<tr key=${o.office}><td><b>${o.name}</b> <span class="mut">${o.share}%</span></td>${M.map(m=>h`<td class="n" key=${m[1]}>${inr(o[m[1]])}</td>`)}</tr>`)}<tr class="tot"><td>TOTAL</td>${M.map(m=>h`<td class="n" key=${m[1]}>${inr(T[m[1]])}</td>`)}</tr></tbody></table></div>`}`}</div>`}
function ImportXl({offices,def,onClose}){
 const[off,setOff]=useState(def!=='all'?def:(offices[0]||{}).id||''),[file,setFile]=useState(null),[pv,setPv]=useState(null),[er,setEr]=useState(''),[bz,setBz]=useState(false),[done,setDone]=useState(null);
 const run=async c=>{setEr('');setBz(true);try{const r=await api.importExcel(off,file,c);if(c){setDone(r);refresh()}else setPv(r)}catch(x){setEr(x.message)}setBz(false)};
 const N=(o,k)=>o?o[k]:0,R=(r,l,k)=>h`<tr><td>${l}</td><td class="n">${r.new[k]}</td><td class="n">${r.dups[k]}</td></tr>`;
 const r=done||pv;
 return h`<${Modal} title="Import from Excel" onClose=${onClose}>
 ${!done&&h`<div class="fg"><div><label>Office</label><select value=${off} onChange=${e=>{setOff(e.target.value);setPv(null)}}>${offices.map(o=>h`<option key=${o.id} value=${o.id}>${o.name}</option>`)}</select></div>
 <div><label>Excel file (.xlsx)</label><input type="file" accept=".xlsx" onChange=${e=>{setFile(e.target.files[0]);setPv(null)}}/></div></div>
 <div class="mut" style=${{margin:'10px 0'}}>Reads the entries table, the kharcha block and the settlement block (A, B, C, banking pending, advance). Nothing is saved until you confirm. Records already in the system are skipped, so re-uploading is safe.</div>`}
 ${er&&h`<div class="err">${er}</div>`}
 ${r&&h`<div class="card" style=${{background:'var(--pri2)',marginTop:12}}><b>${done?'Imported':'Preview'} · ${mlabel(r.period)} · profit share ${r.share}%</b>
 <table style=${{marginTop:10}}><thead><tr><th></th><th class="n">${done?'Added':'New'}</th><th class="n">Already in system</th></tr></thead><tbody>${R(r,'Entries','entries')}${R(r,'Expenses (kharcha)','expenses')}${R(r,'Others (settlement items)','others')}</tbody></table>
 <div style=${{marginTop:10}}>Receipt ${inr(r.totals.rec)} · Extra ${inr(r.totals.extra)} · Total ${inr(r.totals.total)} · LTP deposited ${inr(r.totals.ltp)} · Office has money ${inr(r.totals.has)} · Expenses ${inr(r.totals.expenses)}</div>
 ${r.settlement&&h`<div style=${{marginTop:6}}>Final bill payout + office payout: <b>${inr(r.settlement.final_payout)}</b>${r.sheet_final!=null&&h` (sheet shows ${inr(r.sheet_final)})`}</div>`}</div>
 ${r.warnings.length>0&&h`<div class="note" style=${{marginTop:10}}>${r.warnings.map((w,i)=>h`<div key=${i}>• ${w}</div>`)}</div>`}`}
 <div class="row" style=${{marginTop:14}}>${done?h`<button class="b p" onClick=${onClose}>Done</button>`:h`<button class="b" disabled=${!file||!off||bz} onClick=${()=>run(false)}>${bz&&!pv?'Reading…':'Preview'}</button>${pv&&h`<button class="b p" disabled=${bz} onClick=${()=>run(true)}>Import ${N(pv.new,'entries')+N(pv.new,'expenses')+N(pv.new,'others')} new records</button>`}<button class="b" onClick=${onClose}>Cancel</button>`}</div><//>`}
function Ledger({me,admin,offices,entries,exps,db,users,others}){
 const mine=admin?offices:offices.filter(o=>o.active!==false&&(!me.access||me.access.includes(o.id)));
 const[f,setF]=useState(F0),[form,setForm]=useState(null),[xf,setXf]=useState(null),[of,setOf]=useState(null),[im,setIm]=useState(false),[ask,setAsk]=useState(null),[er,setEr]=useState('');
 const off=f.off,ids=mine.map(o=>o.id),oname=id=>(offices.find(o=>o.id===id)||{}).name||'—';
 const{E:E0,X:X0,O:O0}=applyF(entries,exps,f,ids,others);
 const E=[...E0].sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.createdAt-b.createdAt),X=[...X0].sort((a,b)=>(a.date||'').localeCompare(b.date||''));
 const O=[...O0].sort((a,b)=>(a.period||'').localeCompare(b.period||'')||a.createdAt-b.createdAt),T=totals(E,X);
 const can=r=>admin||r.uid===me.id;
 async function save(){const f=form;if(!f.cust.trim())return setEr('Customer name is required');if(num(f.rec)<0||num(f.extra)<0||num(f.ltp)<0)return setEr('Amounts cannot be negative');
  const d={...f,rec:num(f.rec),extra:num(f.extra),ltp:num(f.ltp),updatedAt:Date.now()};delete d.id;
  try{f.id?await db.doc('entries/'+f.id).update(d):await db.collection('entries').add({...d,office:off,uid:me.id,uname:me.name,createdAt:Date.now()});setForm(null);setEr('')}catch(x){setEr('Save failed: '+(x.message||x))}}
 async function saveX(){const x=xf;if(!x.label.trim())return setEr('Enter an expense name');if(num(x.amt)<=0)return setEr('Amount must be more than 0');
  const d={label:x.label.trim(),amt:num(x.amt),date:x.date};try{x.id?await db.doc('expenses/'+x.id).update(d):await db.collection('expenses').add({...d,office:off,uid:me.id,uname:me.name,createdAt:Date.now()});setXf(null);setEr('')}catch(e){setEr('Save failed')}}
 async function saveO(){const x=of;if(!x.label.trim())return setEr('Enter a name for this item');if(num(x.amt)<=0)return setEr('Amount must be more than 0');if(!x.period)return setEr('Choose the month');
  const d={section:x.section,label:x.label.trim(),amt:num(x.amt),period:x.period,remark:x.remark||''};try{x.id?await db.doc('others/'+x.id).update(d):await db.collection('others').add({...d,office:off});setOf(null);setEr('')}catch(e){setEr(e.message||'Save failed')}}
 const canAdd=off!=='all'&&off!=='';
 const labels=[...new Set(exps.map(x=>x.label))];
 return h`<div>
 <div class="card"><${FilterBar} f=${f} setF=${setF} offices=${mine} users=${admin?users:null}/><div class="row" style=${{marginTop:12}}><button class="b p" disabled=${!canAdd} onClick=${()=>{setEr('');setForm({date:today(),status:'PENDING',rec:'',extra:'',ltp:'',cid:'',cust:'',veh:'',asset:'',comp:'',type:'',depDate:'',dep:'',rcp:'',remark:''})}}>+ Add entry</button>
 <button class="b" disabled=${!canAdd} onClick=${()=>{setEr('');setXf({label:'',amt:'',date:today()})}}>+ Add expense</button>
 <button class="b" disabled=${!canAdd} onClick=${()=>{setEr('');setOf({section:'A',label:'',amt:'',period:today().slice(0,7),remark:''})}}>+ Add other</button>${admin&&h`<button class="b" onClick=${()=>setIm(true)}>Import Excel</button>`}</div>
 ${!canAdd&&h`<div class="mut" style=${{marginTop:8}}>${mine.length?'Choose a specific office in the filter to add entries or expenses.':'No office available yet. Ask admin to add one.'}</div>`}</div>
 <div class="grid"><${Kpi} l="Receipt amt" v=${T.rec}/><${Kpi} l="Extra" v=${T.extra}/><${Kpi} l="Total amt (Receipt + Extra)" v=${T.total}/><${Kpi} l="LTP office deposited" v=${T.ltp}/><${Kpi} l="Office has money (Total − LTP)" v=${T.has} hi=${1}/><${Kpi} l="Expenses" v=${T.exp}/><${Kpi} l="Net (Office has − Expenses)" v=${T.net} hi=${1} sign=${1}/></div>
 <div class="card"><h2>Entries · ${E.length}</h2><div class="tw"><table><thead><tr><th>SR</th>${off==='all'&&h`<th>Office</th>`}${F.slice(0,7).map(f=>h`<th key=${f[0]}>${f[1]}</th>`)}<th class="n">Receipt</th><th class="n">Total amt</th><th class="n">Extra</th><th>Status</th><th class="n">LTP deposited</th><th>Dep. date</th><th>Depositor</th><th>Recipient</th><th class="n">Office has money</th><th>Remark</th><th>Entered by</th><th></th></tr></thead><tbody>
 ${E.map((e,i)=>{const c=calc(e);return h`<tr key=${e.id}><td>${i+1}</td>${off==='all'&&h`<td>${oname(e.office)}</td>`}<td>${e.cid}</td><td>${e.cust}</td><td>${e.veh}</td><td>${e.asset}</td><td>${e.comp}</td><td>${e.type}</td><td>${fd(e.date)}</td><td class="n">${num(e.rec)}</td><td class="n"><b>${c.total}</b></td><td class="n">${num(e.extra)}</td><td><span class=${'badge '+e.status}>${e.status}</span></td><td class="n">${num(e.ltp)}</td><td>${fd(e.depDate)}</td><td>${e.dep}</td><td>${e.rcp}</td><td class="n"><b>${c.has}</b></td><td>${e.remark}</td><td class="mut">${e.uname}</td><td>${can(e)&&h`<button class="b s" onClick=${()=>{setEr('');setForm({...e,rec:e.rec,extra:e.extra,ltp:e.ltp})}}>Edit</button> <button class="b s d" onClick=${()=>setAsk({t:'entry for '+e.cust,f:()=>db.doc('entries/'+e.id).delete()})}>Del</button>`}</td></tr>`})}
 <tr class="tot"><td colSpan=${off==='all'?9:8}>TOTAL</td><td class="n">${T.rec}</td><td class="n">${T.total}</td><td class="n">${T.extra}</td><td></td><td class="n">${T.ltp}</td><td colSpan="3"></td><td class="n">${T.has}</td><td colSpan="3"></td></tr></tbody></table></div>${!E.length&&h`<div class="mut" style=${{padding:12}}>No entries for this selection.</div>`}</div>
 <div class="card"><h2>Expenses · ${X.length}</h2><div class="tw"><table><thead><tr><th>Date</th>${off==='all'&&h`<th>Office</th>`}<th>Expense name</th><th class="n">Amount</th><th>Entered by</th><th></th></tr></thead><tbody>
 ${X.map(x=>h`<tr key=${x.id}><td>${fd(x.date)}</td>${off==='all'&&h`<td>${oname(x.office)}</td>`}<td>${x.label}</td><td class="n">${inr(num(x.amt))}</td><td class="mut">${x.uname}</td><td>${can(x)&&h`<button class="b s" onClick=${()=>{setEr('');setXf({...x})}}>Edit</button> <button class="b s d" onClick=${()=>setAsk({t:'expense '+x.label,f:()=>db.doc('expenses/'+x.id).delete()})}>Del</button>`}</td></tr>`)}
 <tr class="tot"><td colSpan=${off==='all'?3:2}>TOTAL EXPENSES</td><td class="n">${inr(T.exp)}</td><td colSpan="2"></td></tr></tbody></table></div></div>
 <div class="card"><h2>Others · settlement items · ${O.length}</h2><div class="tw"><table><thead><tr><th>Month</th>${off==='all'&&h`<th>Office</th>`}<th>Section</th><th>Name</th><th class="n">Amount</th><th>Remark</th><th>Entered by</th><th></th></tr></thead><tbody>
 ${O.map(x=>h`<tr key=${x.id}><td>${mlabel(x.period)}</td>${off==='all'&&h`<td>${oname(x.office)}</td>`}<td><span class="badge sx">${SEC[x.section]}</span></td><td>${x.label}</td><td class="n">${inr(num(x.amt))}</td><td>${x.remark}</td><td class="mut">${x.uname}</td><td>${can(x)&&h`<button class="b s" onClick=${()=>{setEr('');setOf({...x})}}>Edit</button> <button class="b s d" onClick=${()=>setAsk({t:'item '+x.label,f:()=>db.doc('others/'+x.id).delete()})}>Del</button>`}</td></tr>`)}</tbody></table></div>${!O.length&&h`<div class="mut" style=${{padding:12}}>No items for this selection.</div>`}</div>
 <${Settle} f=${f} others=${others}/>
 ${form&&h`<${Modal} title=${form.id?'Edit entry':'New entry · '+oname(off)} onClose=${()=>setForm(null)}><div class="fg">${F.filter(x=>x[0]!=='status').map(([k,l,t])=>h`<div key=${k}><label>${l}</label>${t==='sel'?h`<select value=${form[k]} onChange=${e=>setForm({...form,[k]:e.target.value})}><option>PENDING</option><option>DONE</option></select>`:h`<input type=${t||'text'} step=${t==='number'?'0.01':null} min=${t==='number'?0:null} value=${form[k]??''} onInput=${e=>setForm({...form,[k]:e.target.value})}/>`}</div>`)}</div>
 <div class="card" style=${{marginTop:14,background:'var(--pri2)'}}>Total amt: <b>${inr(calc(form).total)}</b> · Office has money: <b>${inr(calc(form).has)}</b> · Status: <b>${calc(form).has===0?'DONE':'PENDING'}</b> <span class="mut">(automatic)</span></div>${er&&h`<div class="err">${er}</div>`}<div class="row" style=${{marginTop:10}}><button class="b p" onClick=${save}>Save entry</button><button class="b" onClick=${()=>setForm(null)}>Cancel</button></div><//>`}
 ${xf&&h`<${Modal} title=${xf.id?'Edit expense':'New expense'} onClose=${()=>setXf(null)}><div class="fg"><div><label>Expense name</label><input list="lb" value=${xf.label} onInput=${e=>setXf({...xf,label:e.target.value})}/><datalist id="lb">${labels.map(l=>h`<option key=${l} value=${l}/>`)}</datalist></div><div><label>Amount (₹)</label><input type="number" min="0" step="0.01" value=${xf.amt} onInput=${e=>setXf({...xf,amt:e.target.value})}/></div><div><label>Date</label><input type="date" value=${xf.date} onInput=${e=>setXf({...xf,date:e.target.value})}/></div></div>${er&&h`<div class="err">${er}</div>`}<div class="row" style=${{marginTop:14}}><button class="b p" onClick=${saveX}>Save expense</button><button class="b" onClick=${()=>setXf(null)}>Cancel</button></div><//>`}
 ${of&&h`<${Modal} title=${of.id?'Edit other item':'New other item · '+oname(off)} onClose=${()=>setOf(null)}><div class="fg"><div><label>Month</label><input type="month" value=${of.period} onInput=${e=>setOf({...of,period:e.target.value})}/></div>
 <div><label>Section</label><select value=${of.section} onChange=${e=>setOf({...of,section:e.target.value})}>${Object.entries(SEC).map(([k,v])=>h`<option key=${k} value=${k}>${v}</option>`)}</select></div>
 <div><label>Name</label><input list="ol" value=${of.label} placeholder="e.g. Salary, Funding, Extra" onInput=${e=>setOf({...of,label:e.target.value})}/><datalist id="ol">${[...new Set(others.filter(o=>o.section===of.section).map(o=>o.label))].map(l=>h`<option key=${l} value=${l}/>`)}</datalist></div>
 <div><label>Amount (₹)</label><input type="number" min="0" step="0.01" value=${of.amt} onInput=${e=>setOf({...of,amt:e.target.value})}/></div>
 <div><label>Remark</label><input value=${of.remark||''} onInput=${e=>setOf({...of,remark:e.target.value})}/></div></div>
 <div class="mut" style=${{marginTop:10}}>Totals (A, B, profit, C, banking, advance, final payout) are calculated automatically.</div>${er&&h`<div class="err">${er}</div>`}<div class="row" style=${{marginTop:12}}><button class="b p" onClick=${saveO}>Save item</button><button class="b" onClick=${()=>setOf(null)}>Cancel</button></div><//>`}
 ${im&&h`<${ImportXl} offices=${mine} def=${off} onClose=${()=>setIm(false)}/>`}
 ${ask&&h`<${Modal} title="Confirm delete\" onClose=${()=>setAsk(null)}><p>Delete ${ask.t}? This cannot be undone.</p><div class="row"><button class="b p" onClick=${async()=>{await ask.f();setAsk(null)}}>Delete</button><button class="b" onClick=${()=>setAsk(null)}>Cancel</button></div><//>`}</div>`}

function Overview({offices,entries,exps,users,others}){
 const[f,setF]=useState(F0),{E,X}=applyF(entries,exps,f),T=totals(E,X);
 const rows=offices.filter(o=>f.off==='all'||o.id===f.off).map(o=>({k:o.id,name:o.name,hid:o.active===false,n:E.filter(e=>e.office===o.id).length,...totals(E.filter(e=>e.office===o.id),X.filter(x=>x.office===o.id))}));
 const urows=users.map(u=>({k:u.id,name:u.name,n:E.filter(e=>e.uid===u.id).length,...totals(E.filter(e=>e.uid===u.id),X.filter(x=>x.uid===u.id))})).filter(r=>r.n||r.exp);
 const tbl=(title,first,R)=>h`<div class="card"><h2>${title}</h2><div class="tw"><table><thead><tr><th>${first}</th><th class="n">Entries</th><th class="n">Receipt</th><th class="n">Extra</th><th class="n">Total amt</th><th class="n">LTP deposited</th><th class="n">Office has money</th><th class="n">Expenses</th><th class="n">Net</th></tr></thead><tbody>
 ${R.map(r=>h`<tr key=${r.k}><td><b>${r.name}</b> ${r.hid&&h`<span class="badge OFF">hidden</span>`}</td><td class="n">${r.n}</td><td class="n">${inr(r.rec)}</td><td class="n">${inr(r.extra)}</td><td class="n">${inr(r.total)}</td><td class="n">${inr(r.ltp)}</td><td class="n">${inr(r.has)}</td><td class="n">${inr(r.exp)}</td><td class=${'n '+(r.net<0?'neg':'pos')}><b>${inr(r.net)}</b></td></tr>`)}
 <tr class="tot"><td>TOTAL</td><td class="n">${E.length}</td><td class="n">${inr(T.rec)}</td><td class="n">${inr(T.extra)}</td><td class="n">${inr(T.total)}</td><td class="n">${inr(T.ltp)}</td><td class="n">${inr(T.has)}</td><td class="n">${inr(T.exp)}</td><td class="n">${inr(T.net)}</td></tr></tbody></table></div>${!R.length&&h`<div class="mut" style=${{padding:12}}>Nothing to show for these filters.</div>`}</div>`;
 return h`<div><div class="card"><${FilterBar} f=${f} setF=${setF} offices=${offices} users=${users}/></div>
 <div class="grid"><${Kpi} l="Entire amount (Receipt + Extra)" v=${T.total} hi=${1}/><${Kpi} l="Receipt amt" v=${T.rec}/><${Kpi} l="Extra" v=${T.extra}/><${Kpi} l="LTP office deposited" v=${T.ltp}/><${Kpi} l="Office has money (Total − LTP)" v=${T.has} hi=${1}/><${Kpi} l="Expenses" v=${T.exp}/><${Kpi} l="Net (Office has − Expenses)" v=${T.net} hi=${1} sign=${1}/><div class="kpi"><small>Entries · Pending</small><b>${E.length} · ${E.filter(e=>e.status==='PENDING').length}</b></div></div>
 <${Settle} f=${f} others=${others}/>
 ${tbl('Office-wise summary','Office',rows)}${tbl('User-wise summary','User',urows)}</div>`}

function Offices({offices,db}){const[n,setN]=useState('');const add=async()=>{if(!n.trim())return;await db.collection('offices').add({name:n.trim(),active:true,createdAt:Date.now()});setN('')};
 return h`<div class="card"><h2>Offices</h2><div class="row" style=${{marginBottom:14}}><div style=${{minWidth:240}}><label>New office name</label><input value=${n} onInput=${e=>setN(e.target.value)} onKeyDown=${e=>e.key==='Enter'&&add()}/></div><button class="b p" onClick=${add}>+ Add office</button></div>
 <table><thead><tr><th>Office</th><th>Profit share %</th><th>Visible to users</th><th></th></tr></thead><tbody>${offices.map(o=>h`<tr key=${o.id}><td><input value=${o.name} onChange=${e=>e.target.value.trim()&&db.doc('offices/'+o.id).update({name:e.target.value.trim()})}/></td><td style=${{width:130}}><input type="number" min="0" max="100" step="0.5" defaultValue=${o.share??50} onBlur=${e=>e.target.value!==''&&db.doc('offices/'+o.id).update({share:e.target.value})}/></td><td><span class=${'badge '+(o.active===false?'OFF':'DONE')}>${o.active===false?'Hidden':'Visible'}</span></td><td><button class="b s" onClick=${()=>db.doc('offices/'+o.id).update({active:o.active===false})}>${o.active===false?'Show':'Hide'}</button></td></tr>`)}</tbody></table></div>`}

function Users({users,logins,entries,db,me,offices}){
 const[f,setF]=useState({name:'',username:'',pw:'',role:'user'}),[shown,setShown]=useState(null),[ac,setAc]=useState(null),[er,setEr]=useState(''),[rs,setRs]=useState(null),[np,setNp]=useState(''),[ask,setAsk]=useState(null);
 async function add(){const un=f.username.trim().toLowerCase();setEr('');if(!f.name.trim()||!un)return setEr('Name and username are required');if(f.pw.length<6)return setEr('Password must be at least 6 characters');if(users.find(u=>u.username===un))return setEr('Username already exists');
  try{const r=await api.createUser({name:f.name.trim(),username:un,password:f.pw,role:f.role});setF({name:'',username:'',pw:'',role:'user'});if(r.recovery)setShown({u:un,c:r.recovery})}catch(x){setEr(x.message)}}
 async function reset(){if(np.length<6)return setEr('Password must be at least 6 characters');try{await api.resetPassword(rs.id,np);setRs(null);setNp('');setEr('')}catch(x){setEr(x.message)}}
 const last=id=>Math.max(0,...logins.filter(l=>l.uid===id).map(l=>l.at));
 return h`<div><div class="card"><h2>Create user login</h2><div class="fg"><div><label>Full name</label><input value=${f.name} onInput=${e=>setF({...f,name:e.target.value})}/></div><div><label>Username</label><input value=${f.username} onInput=${e=>setF({...f,username:e.target.value})}/></div><div><label>Password</label><input value=${f.pw} onInput=${e=>setF({...f,pw:e.target.value})}/></div><div><label>Role</label><select value=${f.role} onChange=${e=>setF({...f,role:e.target.value})}><option value="user">User</option><option value="admin">Admin</option></select></div></div>${er&&!rs&&h`<div class="err">${er}</div>`}<div style=${{marginTop:12}}><button class="b p" onClick=${add}>Create user</button></div></div>
 <div class="card"><div class="row" style=${{justifyContent:'space-between',alignItems:'center',marginBottom:12}}><h2 style=${{margin:0}}>All users</h2><button class="b s" onClick=${async()=>{const r=await api.newRecovery();setShown({u:me.username,c:r.recovery})}}>Generate my recovery code</button><button class="b s" onClick=${()=>api.exportJson()}>Download backup (JSON)</button></div><div class="tw"><table><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Last login</th><th class="n">Entries</th><th>Office access</th><th></th></tr></thead><tbody>${users.map(u=>h`<tr key=${u.id}><td><b>${u.name}</b></td><td>${u.username}</td><td>${u.role}</td><td><span class=${'badge '+(u.active===false?'OFF':'DONE')}>${u.active===false?'Disabled':'Active'}</span></td><td>${fdt(last(u.id))}</td><td class="n">${entries.filter(e=>e.uid===u.id).length}</td><td>${u.role==='admin'||!u.access?'All offices':(u.access.map(id=>(offices.find(o=>o.id===id)||{}).name).filter(Boolean).join(', ')||'None')}</td><td>${u.role!=='admin'&&h`<button class="b s" onClick=${()=>setAc({u,all:!u.access,sel:u.access||[]})}>Office access</button> `}<button class="b s" onClick=${()=>{setEr('');setNp('');setRs(u)}}>Reset password</button> ${u.id!==me.id&&h`<button class="b s" onClick=${()=>db.doc('users/'+u.id).update({active:u.active===false})}>${u.active===false?'Enable':'Disable'}</button> <button class="b s d" onClick=${()=>setAsk(u)}>Delete</button>`}</td></tr>`)}</tbody></table></div></div>
 ${ac&&h`<${Modal} title=${'Office access · '+ac.u.name} onClose=${()=>setAc(null)}><div class="mut">Choose which offices this user can see and enter data for.</div><label style=${{display:'flex',gap:8,alignItems:'center',color:'var(--ink)',fontSize:14,margin:'10px 0',fontWeight:500}}><input type="checkbox" style=${{width:'auto'}} checked=${ac.all} onChange=${e=>setAc({...ac,all:e.target.checked})}/>All offices (including offices added later)</label>${!ac.all&&offices.map(o=>h`<label key=${o.id} style=${{display:'flex',gap:8,alignItems:'center',color:'var(--ink)',fontSize:14,margin:'10px 0',fontWeight:500}}><input type="checkbox" style=${{width:'auto'}} checked=${ac.sel.includes(o.id)} onChange=${e=>setAc({...ac,sel:e.target.checked?[...ac.sel,o.id]:ac.sel.filter(x=>x!==o.id)})}/>${o.name}</label>`)}<div class="row" style=${{marginTop:12}}><button class="b p" onClick=${async()=>{await db.doc('users/'+ac.u.id).update({access:ac.all?null:ac.sel});setAc(null)}}>Save access</button><button class="b" onClick=${()=>setAc(null)}>Cancel</button></div><//>`}
 ${shown&&h`<${Modal} title=${'Recovery code · '+shown.u} onClose=${()=>setShown(null)}><div class="note">Shown only once. Give it to that admin to keep safe; it resets their password if they forget it.</div><div style=${{fontSize:24,fontWeight:700,letterSpacing:2,textAlign:'center',fontFamily:'monospace',margin:'16px 0'}}>${shown.c}</div><button class="b p" onClick=${()=>setShown(null)}>Done</button><//>`}
 ${rs&&h`<${Modal} title=${'Reset password · '+rs.name} onClose=${()=>setRs(null)}><label>New password</label><input value=${np} onInput=${e=>setNp(e.target.value)}/>${er&&h`<div class="err">${er}</div>`}<div class="row" style=${{marginTop:12}}><button class="b p" onClick=${reset}>Set password</button><button class="b" onClick=${()=>setRs(null)}>Cancel</button></div><//>`}
 ${ask&&h`<${Modal} title="Delete user" onClose=${()=>setAsk(null)}><p>Delete ${ask.name}? Their past entries stay in the ledger.</p><div class="row"><button class="b p" onClick=${async()=>{await db.doc('users/'+ask.id).delete();setAsk(null)}}>Delete</button><button class="b" onClick=${()=>setAsk(null)}>Cancel</button></div><//>`}</div>`}

function Activity({users,logins,entries,exps,offices,audit}){
 const L=[...logins].sort((a,b)=>b.at-a.at),oname=id=>(offices.find(o=>o.id===id)||{}).name||'—';
 const feed=(audit||[]).map(a=>({at:a.at,who:a.uname,t:a.text}));
 return h`<div><div class="card"><h2>User work summary</h2><div class="tw"><table><thead><tr><th>User</th><th class="n">Logins</th><th>Last login</th><th class="n">Entries added</th><th class="n">Total amt entered</th><th class="n">Expenses added</th></tr></thead><tbody>${users.map(u=>{const E=entries.filter(e=>e.uid===u.id),ls=L.filter(l=>l.uid===u.id);return h`<tr key=${u.id}><td><b>${u.name}</b></td><td class="n">${ls.length}</td><td>${fdt(ls[0]&&ls[0].at)}</td><td class="n">${E.length}</td><td class="n">${inr(sum(E,e=>calc(e).total))}</td><td class="n">${exps.filter(x=>x.uid===u.id).length}</td></tr>`})}</tbody></table></div></div>
 <div class="grid" style=${{gridTemplateColumns:'repeat(auto-fit,minmax(320px,1fr))'}}><div class="card"><h2>Login history (latest 60)</h2><div class="tw" style=${{maxHeight:420}}><table><thead><tr><th>User</th><th>Role</th><th>Logged in at</th></tr></thead><tbody>${L.slice(0,60).map(l=>h`<tr key=${l.id}><td>${l.name}</td><td>${l.role}</td><td>${fdt(l.at)}</td></tr>`)}</tbody></table></div></div>
 <div class="card"><h2>Audit log · adds, edits, deletes</h2><div class="tw" style=${{maxHeight:420}}><table><thead><tr><th>When</th><th>User</th><th>Activity</th></tr></thead><tbody>${feed.map((a,i)=>h`<tr key=${i}><td>${fdt(a.at)}</td><td>${a.who}</td><td>${a.t}</td></tr>`)}</tbody></table></div></div></div></div>`}

function App(){
 const[uid,setUid]=useState(()=>localStorage.getItem('lg_uid')),[pg,setPg]=useState('overview');
 const U=useCol(db,'users'),O=useCol(db,'offices'),E=useCol(db,'entries'),X=useCol(db,'expenses'),L=useCol(db,'logins'),A=useCol(db,'audit'),OT=useCol(db,'others');
 const authed=!!getToken(),me=authed&&U.d.find(u=>u.id===uid&&u.active!==false),admin=me&&me.role==='admin';
 const login=id=>{localStorage.setItem('lg_uid',id);setUid(id);setPg('overview');refresh()},out=async()=>{await api.logout();location.reload()};
 if(authed&&!U.ok)return h`<div class="splash"><div class="spin"></div></div>`;
 if(!me)return h`<${Login} onIn=${login}/>`;
 const offs=[...O.d].sort((a,b)=>a.createdAt-b.createdAt);
 const nav=admin?[['overview','Overview','home','Collections, deposits and expenses across all offices'],['ledger','Ledger','book','Enter, review and edit entries and expenses'],['offices','Offices','building','Add offices and control their visibility'],['users','Users & access','users','Logins, passwords and office access'],['activity','Activity & audit','pulse','Sign-ins and a record of every change']]:[['ledger','My ledger','book','Enter and review your office collections']];
 const cur=admin?pg:'ledger',cp=nav.find(n=>n[0]===cur);
 return h`<div class="app"><aside class="side"><div class="brand"><span class="logo"><${Ic} n="wallet"/></span><div>Office Ledger<small>Collections & accounts</small></div></div>
 <nav>${nav.map(([k,l,i])=>h`<button key=${k} class=${'nav'+(cur===k?' on':'')} onClick=${()=>setPg(k)}><${Ic} n=${i}/>${l}</button>`)}</nav>
 <div class="who"><div class="av">${me.name[0]}</div><div><b>${me.name}</b><span>${admin?'Administrator':'User'}</span></div><button class="ic" title="Sign out" onClick=${out}><${Ic} n="out"/></button></div></aside>
 <main class="main"><header class="top"><div><h1>${cp[1]}</h1><div class="mut">${cp[3]}</div></div><span class="chip">${new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</span></header>
 ${cur==='overview'&&h`<${Overview} offices=${offs} entries=${E.d} exps=${X.d} users=${U.d} others=${OT.d}/>`}
 ${cur==='ledger'&&h`<${Ledger} me=${me} admin=${admin} offices=${offs} entries=${E.d} exps=${X.d} db=${db} users=${U.d} others=${OT.d}/>`}
 ${cur==='offices'&&h`<${Offices} offices=${offs} db=${db}/>`}
 ${cur==='users'&&h`<${Users} users=${U.d} logins=${L.d} entries=${E.d} db=${db} me=${me} offices=${offs}/>`}
 ${cur==='activity'&&h`<${Activity} users=${U.d} logins=${L.d} entries=${E.d} exps=${X.d} offices=${offs} audit=${A.d}/>`}</main></div>`}
export default App;

