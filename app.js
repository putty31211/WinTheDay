const $=s=>document.querySelector(s),modal=$('dialog'),form=$('form'),key='winTheDayFresh1:'+new URL('.',location.href).pathname,esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:2})
const icons={Today:'M3 10L12 3L21 10V21H15V14H9V21H3Z',History:'M3 12a9 9 0 1 0 3-6L3 9m0-6v6h6m3-2v6l4 2',Settings:'M3 6h4m4 0h10M3 18h10m4 0h4M9 4a2 2 0 1 0 .01 0M15 16a2 2 0 1 0 .01 0',plus:'M12 5v14M5 12h14',left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',date:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',Food:'M12 22C-2 20 10 10 10 3q6 3 5 10l3-4q7 11-6 13Z',Water:'M12 2C9 7 4 12 5 16a7 7 0 0 0 14 0C20 12 15 7 12 2ZM9 15q0 2 2 3',Exercise:'M3 10l4-4 11 11-4 4zM2 13l4 4m4-15 4 4m-2-2 2-2 8 8-2 2M8 16l8-8',Steps:'M4 13Q1 1 7 2q5 1 2 11ZM5 16h4v2q-2 3-4 0ZM15 16q-3-10 2-10 6 0 3 10ZM15 19h4q0 5-4 2Z',Breakfast:'M2 18h20M5 15a7 7 0 0 1 14 0M12 3v2M3 6l2 2m16-2-2 2M6 21h12',Lunch:'M12 7a5 5 0 1 0 .01 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',Dinner:'M21 14A9 9 0 0 1 10 3 9 9 0 1 0 21 14ZM17 3v6m-3-3h6',Snacks:'M12 9C0 2 2 24 12 20 22 24 24 2 12 9Zm0 0q-1-6 5-7-1 5-5 5'}
icons.Exercise='M4 8l-2 2 12 12 2-2M8 4l2-2 12 12-2 2M7 15l8-8m-6 10 8-8M2 15l7 7M15 2l7 7'
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[k]+'"/></svg>'
const today=()=>{let d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)},date=k=>new Date(k+'T12:00:00'),pretty=k=>date(k).toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',...(k.slice(0,4)!=today().slice(0,4)?{year:'numeric'}:{})})
let data=JSON.parse(localStorage.getItem(key)||'null')||{goals:{Food:2000,Water:64,Exercise:30,Steps:10000},days:{}},day=today(),historyMode=false,last=today()
const meals=['Breakfast','Lunch','Dinner','Snacks'],types=['Water','Exercise','Steps'],units=['fl oz','min','steps'],colors=['#1967ba #e3f2ff','#107b61 #dcf7ed','#c24d36 #ffebe6','#b86611 #fff0d7','#a66c00 #fff6cf','#6248ca #eeeaff','#ae426f #ffe6f0']
function blankTracker(){return {goals:{Food:2000,Water:64,Exercise:30,Steps:10000},days:{}}}
function localTracker(){return JSON.parse(localStorage.getItem(key)||'null')||blankTracker()}
function localReminder(){return JSON.parse(localStorage.getItem(reminderKey)||'null')||{schedule:null,done:{}}}
function trackerPayload(d,r){
 const {days,goals,favorites,products,goalHistory,calculator,winRules}=d
 return {days,goals,favorites,products,goalHistory,calculator,winRules,reminder:r}
}
let rev=null,ready=false,busy=false,epoch=0,cloudMessage='',review=false
function devicePlan(){
 const local=localTracker(),med=localReminder(),first=!rev
 const merged=structuredClone(first?local:data)
 delete merged.notes
 const combined=structuredClone(first?med:reminder)
 let added=0,skipped=0,favorites=0,checks=0
 for(const [k,items] of Object.entries(local.days)){
  if(!first&&merged.days[k]){skipped++;continue}
  merged.days[k]=items;added++
 }
 if(first)favorites=local.favorites?.length||0
 else for(const item of local.favorites||[]){
  if(!merged.favorites?.some(f=>favoriteId(f)===favoriteId(item))){saveFavorite(merged,item);favorites++}
 }
 for(const [k,v] of Object.entries(med.done)){
  if(!first&&combined.done[k])continue
  combined.done[k]=v;checks++
 }
 const schedule=!!med.schedule&&(first||!combined.schedule&&!combined.scheduleSet)
 if(schedule)combined.schedule=med.schedule
 let products=0
 for(const [code,p] of Object.entries(local.products||{})){
  if(!first&&merged.products?.[code])continue
  ;(merged.products??={})[code]=p
  products++
 }
 const has=!!(products||added||favorites||checks||schedule||first&&(local.goalHistory||local.calculator||local.winRules||JSON.stringify(local.goals)!==JSON.stringify(blankTracker().goals)))
 return {has,merged,combined,products,first,added,skipped,favorites,checks,schedule}
}
function resetTracker(){
 epoch++;rev=null;busy=false;cloudMessage='';review=false;ready=!session
 data=session?blankTracker():localTracker()
 reminder=session?{schedule:null,done:{}}:localReminder()
 $('#foodToast').hidden=true
 render()
 if(session)return loadTracker()
}
async function loadTracker(){
 if(!session||busy||ready&&modal.open)return
 const id=++epoch
 try{
  const row=await accountRPC('load_tracker',{p_known:rev})
  if(epoch!==id||busy||ready&&modal.open)return
  if(!row.unchanged){
   const {reminder:r,...d}=row.payload||{...blankTracker(),reminder:{schedule:null,done:{}}}
   data=d;reminder=r;rev=row.revision||null
   review=!rev&&devicePlan().has
  }
  ready=true;cloudMessage=''
 }catch{if(id!==epoch)return;cloudMessage='Could not refresh your account. Check your connection or sign in again.'}
 render()
}
function trackerStatus(){
 const el=$('#syncStatus')
 if(!el)return
 el.innerHTML=!session?'<button class=plain onclick="weightAccount()">Device only · Sign in to sync</button>':busy?'Saving…':cloudMessage?'<button class=plain onclick="loadTracker()">Refresh needed · Retry</button>':ready?'Synced to your account':'Connecting…'
}
function gateTracker(){
 trackerStatus()
 if(!session||ready&&!review)return false
 $('main').innerHTML=review?`<article class=importBox><h2>Bring over your daily logs</h2><p>This device has entries or settings that haven’t been copied to this account. Review them before starting.</p><button class=primary onclick="reviewImport()">Review import</button><button onclick="weightAccount()">Account &amp; sync</button></article>`:
 `<article class=importBox><p>${cloudMessage||'Loading your tracker…'}</p>${cloudMessage?'<button class=soft onclick="loadTracker()">Retry</button><button onclick="weightAccount()">Account &amp; sync</button>':''}</article>`
 return true
}
function reviewImport(){
 const plan=devicePlan(),version=rev
 show('Import device logs',`<p>Copy to <b>${esc(session.email)}</b></p>
 <p>${plan.added} days of meals, water, exercise and manual steps · ${plan.favorites} favorites · ${plan.products} saved barcodes · ${plan.checks} medication checkmarks</p>
 <p>${plan.schedule?'Includes your GLP-1 reminder schedule. ':''}${plan.first?'Includes goals, calculator inputs and win rules.':'Keeps your account goals, calculator settings and win rules. Skips '+plan.skipped+' overlapping days.'}</p>
 <small>Originals stay on this device. Notes and weigh-ins have separate import buttons in Account &amp; sync. Your USDA key stays on this device.</small>
 ${plan.has?'<button class=primary>Copy to my account</button>':'<p>No missing tracker entries to copy.</p>'}
 ${review?'<button type=button id=skipImport>Start with an empty account</button>':''}`,()=>{
 if(version===rev&&plan.has)saveCloud(plan.merged,plan.combined).then(ok=>{if(ok)alert('Tracker imported. Device notes and weigh-ins can be copied separately in Account & sync.')})
 })
 form.oninput=null
 if(review)$('#skipImport').onclick=()=>saveCloud(blankTracker(),{schedule:null,done:{}})
}
async function saveCloud(d,r){
 if(!ready||busy||!session)return false
 $('#foodToast').hidden=true
 const id=++epoch
 busy=true;trackerStatus()
 const blocker=document.createElement('dialog')
 blocker.className='syncWait';blocker.textContent='Saving…';blocker.oncancel=e=>e.preventDefault()
 document.body.append(blocker);blocker.showModal()
 let failed=''
 try{
  const result=await accountRPC('save_tracker',{p_previous:rev,p_payload:trackerPayload(d,r)})
  if(id!==epoch)return false
  if(!result.revision){failed='Your tracker changed on another device. The latest data will load. Please reapply your change.';return false}
  rev=result.revision;data=d;reminder=r;review=false;cloudMessage=''
  modal.close()
  return true
 }catch{failed='Could not confirm the save. Check your connection and refresh before repeating the entry.';return false}
 finally{
  blocker.close();blocker.remove()
  if(id===epoch){
   busy=false
   if(failed){
    cloudMessage=failed
    if(failed.startsWith('Your tracker')){modal.close();ready=false;review=false;loadTracker()}
    alert(failed)
   }
   render()
  }
 }
}

function save(d){$('#foodToast').hidden=true;if(session)return saveCloud(d,reminder);try{localStorage.setItem(key,JSON.stringify(d))}catch{alert('Could not save. Check available storage.');return}data=d;modal.close();render()}
function go(k){day=k;historyMode=false;render();scrollTo(0,0)}
function shift(n){let d=date(day);d.setDate(d.getDate()+n);go(d.toLocaleDateString('sv-SE'))}
function total(k,list){return list.reduce((a,e)=>a+(e.kind==k?e.amount:k=='Food'&&meals.includes(e.kind)?e.cal*e.amount:0),0)}
icons.Reports='M4 20V10h4v10zm6 0V4h4v16zm6 0V8h4v12z'
let range='7'
const windows={'7':'7 days','30':'30 days','90':'90 days','180':'180 days','365':'365 days',week:'Last week',month:'Last month',quarter:'Last 3 months'}
const states={win:['Win','✓'],loss:['Loss','×'],partial:['Incomplete','◐'],empty:['No log','–'],open:['In progress','…'],ahead:['Winning so far','✓']}
const goalsFor=k=>{
 const changes=data.goalHistory||{}
 const since=Object.keys(changes).sort().reverse().find(d=>d<=k)
 return since?changes[since]:data.goals
}
function saveGoals(d){
 d.goalHistory??={'0000-00-00':{...data.goals}}
 d.goalHistory[today()]={...d.goals}
 save(d)
}
function rules(){return data.winRules||{average:85,min:60}}
function dayResult(k,now=today()){
 const entries=data.days[k]||[],g=goalsFor(k),watch=stepsByDay[k]
 const values={Food:Math.round(total('Food',entries)*100)/100,Water:total('Water',entries),Steps:watch?.steps??total('Steps',entries),Exercise:total('Exercise',entries)}
 const labels={Food:'Calories',Water:'Water',Steps:'Steps',Exercise:'Exercise'}
 const missing=Object.keys(labels).filter(x=>x==='Food'?!values.Food:x==='Steps'&&watch?false:!entries.some(e=>e.kind===x))
 const percentages=types.map(x=>Math.min(100,100*values[x]/g[x]))
 const score=percentages.reduce((a,b)=>a+b,0)/3
 const {min,average}=rules()
 const short=types.filter((x,i)=>percentages[i]+1e-8<min)
 const issues=[]
 if(values.Food>g.Food)issues.push(fmt(values.Food-g.Food)+' kcal over goal')
 if(short.length)issues.push(short.join(' and ')+' below '+min+'%')
 if(score+1e-8<average)issues.push('Average below '+average+'%')
 const pass=!missing.length&&!issues.length
 const state=k===now?(pass?'ahead':'open'):!entries.length&&!watch?'empty':missing.length?'partial':pass?'win':'loss'
 const reason=missing.length?'Missing logs for '+missing.map(x=>labels[x].toLowerCase()).join(', ')+'.':pass?'Calories within goal and all activity and water thresholds met.':issues.join(' · ')+'.'
 return {k,g,values,labels,score,state,reason,missing}
}
function localKey(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function reportDays(period,now=today()){
 const end=date(now),start=date(now)
 if(period==='week'){
  end.setDate(end.getDate()-end.getDay()-1)
  start.setTime(+end);start.setDate(start.getDate()-6)
 }else if(period==='month'||period==='quarter'){
  end.setDate(0);start.setDate(1);start.setMonth(start.getMonth()-(period==='month'?1:3))
 }else start.setDate(start.getDate()-Number(period)+1)
 const days=[]
 for(let d=start;d<=end;d.setDate(d.getDate()+1))days.push(dayResult(localKey(d),now))
 return days
}
function badge(r){
 return `<span class="verdict ${r.state}">${states[r.state].join(' ')}</span>`
}
icons.Scale='M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM7 8q5-4 10 0l-2 4H9zM12 12l2-3'
const weightKey=key+':weigh-ins'
function weightLog(){
 return JSON.parse(localStorage.getItem(weightKey)||'null')||{unit:'lb',days:{}}
}
function weightValue(entry,unit){
 if(entry.unit===unit)return entry.value
 return entry.unit==='lb'?entry.value*0.45359237:entry.value/0.45359237
}
async function accountRPC(name,body={}){
 const account=session?.email
 await ensureSession()
 if(!account||session?.email!==account)throw Error()
 const result=await request('/rest/v1/rpc/wtd_'+name,body,true)
 if(session?.email!==account||result===null)throw Error()
 return result
}
function weightAccount(){
 hideWeight()
 if(!session){watchPanel(true);return}
 const hasLocal=Object.keys(weightLog().days).length>0
 show('Win the Day account',`<p>Signed in as ${esc(session.email)}</p>
 <p>Daily logs, favorites, goals, calculator inputs, win rules, GLP-1 reminders, notes and weigh-ins sync with Supabase.</p>
 ${ready?'<button type=button class=soft onclick="reviewImport()">Import device logs</button>':''}
 <button type=button class=soft onclick="modal.close();loadTracker();syncNotes();refreshSteps()">Refresh account</button>
 ${Object.keys(localTracker().notes||{}).length?'<button type=button class=soft id=importNotes>Import device notes</button><small>Copies missing dates only. Local originals stay on this device.</small>':''}
 ${hasLocal?'<button type=button class=soft id=bringWeights>Import device weigh-ins</button><small>Copies missing dates only. Existing cloud readings and local originals stay unchanged.</small>':''}
 <button type=button id=accountLogout>Sign out on this device</button>`,()=>{})
 form.oninput=null
 $('#accountLogout').onclick=signOut
 if(Object.keys(localTracker().notes||{}).length)$('#importNotes').onclick=importNotes
 if(hasLocal)$('#bringWeights').onclick=async ev=>{
  const b=ev.currentTarget
  if(!confirm('Copy weigh-ins from this device into '+session.email+'? Existing cloud dates will be skipped.'))return
  b.disabled=true
  try{
   const count=await accountRPC('import_weights',{p_rows:weightLog().days})
   if(b.isConnected)b.textContent=count?'Imported '+count+' readings':'No missing dates'
  }catch{b.disabled=false;b.textContent='Import failed. Retry'}
 }
}
function signOut(){
 hideWeight()
 request('/auth/v1/logout?scope=local',{},true).catch(()=>{})
 setSession(null);modal.close();resetTracker()
}
async function loadWeights(callback){
 if(!session){weightAccount();return}
 const d=weightDialog('Weigh-ins','<p>Loading from Supabase…</p>')
 try{
  const days=await accountRPC('weight_log')
  if(privateView!==d)return
  const latest=Object.keys(days).sort().at(-1)
  callback({days,unit:days[latest]?.unit||'lb'})
 }catch{
  if(privateView===d)d.querySelector('p').innerHTML='Unable to load your readings. Check your connection or sign in again.<br><button class=soft onclick="weightAccount()">Account</button>'
 }
}
function weightPoints(log,period){
 const days=period==='all'?null:reportDays(period)
 const from=days?days[0].k:'',to=days?days.at(-1).k:today()
 return Object.keys(log.days).filter(k=>k>=from&&k<=to).sort().map(k=>({k,v:weightValue(log.days[k],log.unit)}))
}
function weightChart(points){
 if(points.length<2)return '<p>Add a second weigh-in on another date to see a trend.</p>'
 const values=points.map(p=>p.v),min=Math.min(...values),max=Math.max(...values)
 const mid=(max+min)/2,half=Math.max(1,(max-min)*0.65)
 const stamp=k=>Date.parse(k+'T00:00:00Z')
 const first=stamp(points[0].k),span=stamp(points.at(-1).k)-first
 const xy=points.map(p=>[61+250*(stamp(p.k)-first)/span,84-64*(p.v-mid)/half])
 return `<svg class=weightPlot viewBox="0 0 320 166" role=img aria-label="Weight trend by date. Measurements listed below.">
 ${[-1,0,1].map(n=>`<path d="M61 ${84+64*n}H311" stroke="#ded9ef" stroke-dasharray="4 3"/><text x="53" y="${89+64*n}" text-anchor="end" fill="#615e78" font-size="12">${fmt(mid-half*n)}</text>`).join('')}
 <polyline points="${xy.map(pair=>pair.join(',')).join(' ')}" fill="none" stroke="#6242d8" stroke-width="2.6" stroke-linejoin="round"/>
 ${xy.map(([x,y])=>`<circle cx="${x}" cy="${y}" r="${xy.length>45?1.6:4}" fill="#6242d8"/>`).join('')}</svg>
 <div class=line><small>${pretty(points[0].k)}</small><small>${pretty(points.at(-1).k)}</small></div>`
}
let privateView=null
function hideWeight(){
 if(!privateView)return
 const d=privateView
 privateView=null
 d.close()
 d.remove()
}
function weightDialog(title,html){
 hideWeight()
 const d=document.createElement('dialog')
 privateView=d
 d.setAttribute('aria-label',title)
 d.innerHTML=`<div class=line><h2>${title}</h2><button class=soft type=button onclick="hideWeight()">Hide</button></div>${html}`
 d.onclose=()=>{if(privateView===d)hideWeight()}
 document.body.append(d)
 d.showModal()
 return d
}
if(typeof window!=='undefined'){
 document.addEventListener('visibilitychange',()=>{if(document.hidden)hideWeight()})
 window.addEventListener('pagehide',hideWeight)
 window.addEventListener('storage',event=>{
  if(event.key!==sessionKey)return
  const fresh=JSON.parse(event.newValue||'null')
  if(fresh?.email===session?.email){session=fresh;return}
  hideWeight();modal.close();stepsByDay={};syncNote=''
  session=fresh
  resetTracker();resetNotes();syncNotes();refreshSteps()
 })
}
function weighIn(k,back=''){
 return loadWeights(log=>showReading(log,k,back))
}
function showReading(log,k,back){
 const old=log.days[k],unit=old?.unit||log.unit
 const d=weightDialog('Weigh-in',`<form autocomplete=off>
 <p>${pretty(k)}${old?' · Entry saved':''}</p>
 <div class=pair><label>Weight<input name=reading inputmode=decimal type=password required maxlength=8 autocomplete=off value="${old?.value??''}"></label>
 <label style="flex:0 0 86px">Unit<select name=unit><option value=lb>lb</option><option value=kg>kg</option></select></label></div>
 <button type=button class=soft id=revealWeight>Show value</button>
 <button class=primary>${old?'Update':'Save'} weigh-in</button>
 ${old?'<button type=button class=danger id=removeReading>Delete weigh-in</button>':''}
 <small>Optional. Saved to your Win the Day account in Supabase. Excluded from backups and daily scores.</small>
 <p role=alert></p></form>`)
 const f=d.querySelector('form'),input=f.elements.reading,button=d.querySelector('#revealWeight')
 f.elements.unit.value=unit
 button.onclick=()=>{
  input.type=input.type==='password'?'text':'password'
  button.textContent=input.type==='password'?'Show value':'Hide value'
 }
 f.elements.unit.onchange=()=>{
  const n=Number(input.value.replace(',','.'))
  if(n>0)input.value=Number((f.elements.unit.value==='kg'?n*0.45359237:n/0.45359237).toFixed(2))
 }
 async function commit(value){
  if(f.dataset.busy)return
  f.dataset.busy='yes'
  d.querySelector('[role=alert]').textContent='Saving…'
  try{
   await accountRPC('write_weight',{p_day:k,p_amount:value,p_unit:f.elements.unit.value})
   if(privateView!==d)return
   hideWeight()
   if(back)weightReport(back)
   else{
    const el=$('#scaleFeedback')
    if(el){el.textContent=value===null?'Removed':'Saved ✓';setTimeout(()=>el.textContent='',2400)}
   }
  }catch{delete f.dataset.busy;d.querySelector('[role=alert]').textContent='Could not confirm the change. Check your connection and reopen the log.'}
 }
 f.onsubmit=ev=>{
  ev.preventDefault()
  const raw=input.value.trim().replace(',','.')
  if(!/^\d{1,4}(\.\d{1,2})?$/.test(raw)||+raw<=0){d.querySelector('[role=alert]').textContent='Use a positive number with up to two decimal places.';return}
  commit(+raw)
 }
 if(old)d.querySelector('#removeReading').onclick=()=>{if(confirm('Delete this weigh-in?'))commit(null)}
 input.focus()
 input.select()
}
function weightReport(period='all'){
 return loadWeights(log=>showTrend(log,period))
}
function showTrend(log,period){
 const points=weightPoints(log,period),u=log.unit
 const start=points[0],end=points.at(-1),delta=end?Math.round((end.v-start.v)*100)/100:0
 const stats=points.length?`<div class=weightStats><div>Latest<b>${fmt(end.v)} ${u}</b></div><div>Change<b>${points.length<2?'—':(delta>0?'+':'')+fmt(delta)+' '+u}</b></div></div>
 ${weightChart(points)}
 <small>Only recorded dates are used. Tap an entry to edit it.</small>
 ${points.slice().reverse().map(p=>`<button class=entry onclick="weighIn('${p.k}','${period}')">${pretty(p.k)}<span>${fmt(p.v)} ${u}</span></button>`).join('')}`:'<p>No weigh-ins in this period. Use the scale icon beside Daily score to log any day.</p>'
 const d=weightDialog('Weight trend',`<div class="line weightTools"><select class=range aria-label="Weight period">${['all','7','week','30','month','90','quarter','180','365'].map(x=>`<option value="${x}" ${period===x?'selected':''}>${windows[x]||'All time'}</option>`).join('')}</select><button class=soft onclick="weighIn(today(),'all')">Weigh in</button></div>${Object.keys(weightLog().days).length?'<button class=soft onclick="weightAccount()">Import device weigh-ins</button>':''}${stats}`)
 d.querySelector('select').onchange=ev=>showTrend(log,ev.target.value)
}

function reportPage(){
 const days=reportDays(range),count=s=>days.filter(r=>r.state===s).length
 const wins=count('win'),losses=count('loss'),scored=wins+losses
 let best=0,run=0
 const months={}
 for(const r of days){
  run=r.state==='win'?run+1:0
  best=Math.max(best,run)
  ;(months[r.k.slice(0,7)]??=[]).push(r)
 }
 const {average,min}=rules()
 const current=days.at(-1)
 const live=['open','ahead'].includes(current.state)
 const calendars=Object.values(months).reverse().map(rows=>{
  const first=date(rows[0].k)
  return `<section class=month><h2>${first.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</h2><div class=weekGrid>
  ${'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map(n=>'<small>'+n+'</small>').join('')}
  ${rows.map(({k,state},i)=>`<button class="${state}" ${i?'':'style="grid-column:'+(first.getDay()+1)+'"'} aria-label="${pretty(k)}, ${states[state][0]}" onclick="dayBreakdown('${k}')">${Number(k.slice(-2))}<span>${states[state][1]}</span></button>`).join('')}</div></section>`
 }).join('')
 $('main').innerHTML=`<div class="line date"><h1>Reports</h1><select aria-label="Report period" class=range onchange="range=this.value;render()">${['7','week','30','month','90','quarter','180','365'].map(k=>`<option value="${k}" ${range===k?'selected':''}>${windows[k]}</option>`).join('')}</select></div>
 <article class=scorecard><b>${pretty(days[0].k)} – ${pretty(current.k)}</b>
 <div class=scoreStats>${[[wins,'Wins'],[losses,'Losses'],[scored?Math.round(100*wins/scored)+'%':'—','Win rate'],[best,'Best streak']].map(([v,s])=>`<div><b>${v}</b><small>${s}</small></div>`).join('')}</div>
 <p>${scored} completed · ${count('partial')} incomplete · ${count('empty')} without logs</p>
 ${live?`<button class=todayState onclick="dayBreakdown('${current.k}')">Today ${badge(current)}</button>`:''}</article>
 <button class=trendAccess onclick="weightReport()">${icon('Scale')} Weight trend</button>
 <article class=ruleBox><div class=line><h2>How to win</h2><button class=soft onclick="editRules()">Edit rules</button></div>
 <p>Stay at or below your calories. Average at least ${average}% across water, steps and exercise, with each at ${min}% or more. Each counts up to 100%.</p>
 <small>Only past days with all four logs count toward win rate. Gaps break a streak. Today stays provisional until midnight.</small></article>
 <article class=reportBody><div class=legend>${['win','loss','partial','empty'].map(state=>badge({state})).join('')}</div><p>Tap a day to see how it scored.</p><div class=calendars>${calendars}</div></article>`
}
function dayBreakdown(k){
 const r=dayResult(k)
 show(pretty(k),`<div>${badge(r)}</div><p>${r.reason}</p>
 ${Object.keys(r.labels).map(x=>{
 const n=r.values[x],target=r.g[x],missing=r.missing.includes(x)
 const unit={Food:'kcal',Water:'fl oz',Steps:'steps',Exercise:'min'}[x]
 const ratio=100*n/target
 const ok=x==='Food'?n<=target:ratio>=rules().min
 return `<div><div class=line><b>${r.labels[x]}</b><small>${missing?'No log':fmt(n)+' / '+fmt(target)+' '+unit}</small></div><div class=bar style="--tint:#efeff6;--ink:${ok?'#168066':'#cf583f'}"><div style="width:${Math.min(100,ratio)}%"></div></div></div>`
 }).join('')}
 <p>${r.missing.some(x=>x!=='Food')?'Log water, steps and exercise to see the average.':'Water, steps and exercise average '+fmt(r.score)+'%.'}</p>
 <button type=button class=primary onclick="modal.close();go('${k}')">Open daily log</button>`,()=>{})
 form.oninput=null
}
function editRules(){
 const {average,min}=rules()
 show('Win rules',`<p>Calories must stay at or below your daily goal. The other three goals carry equal weight.</p>
 <label>Required average (%)<input required type=number min=1 max=100 name=average value="${average}"></label>
 <label>Minimum for each goal (%)<input required type=number min=1 max=100 name=min value="${min}"></label>
 <small>Default rules use an 85% average and 60% minimum. Changing these rules rescores every day without changing your logs.</small>${saveButton}`,v=>{
 if(+v.min>+v.average)return $('#notice').textContent='The minimum cannot exceed the average.'
 const d=structuredClone(data);d.winRules={average:+v.average,min:+v.min};save(d)
 })
 form.oninput=null
}

const reminderKey=key+':glp1'
const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']
function readReminder(){
 return session?structuredClone(reminder):localReminder()
}
let reminder=localReminder()
function storeReminder(next){
 next.scheduleSet=true
 if(session)return saveCloud(data,next)
 try{localStorage.setItem(reminderKey,JSON.stringify(next))}
 catch{alert('Could not save the reminder. Check available storage.');render();return}
 reminder=next
 modal.close()
 render()
}
function reminderSummary(){
 const s=reminder.schedule
 return !s?'Off':s.frequency==='daily'?'Daily':'Every '+weekdays[s.weekday]
}
function reminderSettings(){
 const s=reminder.schedule
 show('GLP-1 reminder',`
 <p>Show a check-off reminder at the top of Today. Use your prescribed schedule.</p>
 <label>Medication name<input name=medication type=text required maxlength=80 autocomplete=off placeholder="Enter medication name" value="${esc(s?.name||'')}"></label>
 <label>Frequency<select name=frequency required>
 <option value="">Choose frequency</option>
 <option value=daily ${s?.frequency==='daily'?'selected':''}>Daily</option>
 <option value=weekly ${s?.frequency==='weekly'?'selected':''}>Weekly</option>
 </select></label>
 <label id=weekdayBox>Day of the week<select name=weekday required><option value="">Choose a day</option>
 ${weekdays.map((n,i)=>`<option value="${i}" ${s?.weekday===i?'selected':''}>${n}</option>`).join('')}</select></label>
 <button class=primary>Save reminder</button>
 ${s?'<button class=danger type=button id=disableReminder>Turn off reminder</button>':''}
 <small>In-app reminder. Schedules and checkmarks sync when signed in and stay out of exported backups. Turning off reminders keeps your completed days.</small>`,v=>{
 const name=v.medication.trim(),weekly=v.frequency==='weekly'
 if(!name||!['weekly','daily'].includes(v.frequency)||weekly&&!/^[0-6]$/.test(v.weekday))return $('#notice').textContent='Enter a medication name and choose your schedule.'
 storeReminder({...readReminder(),schedule:{name,frequency:v.frequency,weekday:weekly?Number(v.weekday):null}})
 })
 const toggle=()=>{form.elements.weekday.disabled=$('#weekdayBox').hidden=form.elements.frequency.value!=='weekly'}
 form.oninput=toggle
 form.elements.frequency.onchange=toggle
 toggle()
 if(s)$('#disableReminder').onclick=()=>storeReminder({...readReminder(),schedule:null})
}
function scheduled(k,s){
 return !!s&&(s.frequency==='daily'||s.weekday===date(k).getDay())
}
function reminderCard(k){
 const s=reminder.schedule,done=reminder.done[k],current=k===today()
 if(!done&&(!current||!scheduled(k,s)))return ''
 const time=done?new Date(done.at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):''
 return `<section class="medCard ${done?'taken':''}" aria-label="GLP-1 reminder">
 <div class=fill><small>GLP-1 · ${done?'Checked off at '+time:reminderSummary()}</small><b>${esc(done?.name??s.name)}</b></div>
 ${current?`<label><input type=checkbox ${done?'checked':''} onchange="markTaken('${k}',this.checked)">${done?'Taken':'Mark taken'}</label>`:'<b>✓ Taken</b>'}
 </section>`
}
function markTaken(k,checked){
 const next=readReminder()
 if(k!==today()||JSON.stringify(next)!==JSON.stringify(reminder)){
  reminder=next;go(today());return
 }
 if(checked){
  if(!scheduled(k,next.schedule)||next.done[k]){render();return}
  next.done[k]={name:next.schedule.name,at:new Date().toISOString()}
 }else{
  if(!confirm('Undo this checkmark for today?')){render();return}
  delete next.done[k]
 }
 storeReminder(next)
}
function checkLocalDay(){
 if(document.hidden||modal.open)return
 const now=today(),next=readReminder()
 if(now===last&&JSON.stringify(next)===JSON.stringify(reminder))return
 if(day===last)day=now
 last=now;reminder=next;render()
}

icons.Note='M14 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-9M18 2l4 4-11 11-5 1 1-5zM15 5l4 4'
let noteDates={},noteVersion=0,noteError=false
function visibleNotes(){return session?noteDates:data.notes||{}}
function resetNotes(){noteDates={};noteVersion++;noteError=false}
async function syncNotes(){
 if(!session)return
 const version=++noteVersion
 try{
  const dates=await accountRPC('note_days')
  if(version!==noteVersion)return
  noteDates=Object.fromEntries(dates.map(k=>[k,true]))
  noteError=false
 }catch{if(version!==noteVersion)return;noteError=true}
 render()
}
async function importNotes(ev){
 const b=ev.currentTarget
 if(!confirm('Copy local notes to '+session.email+'? Dates already in your account will be skipped. Original notes remain on this device.'))return
 b.disabled=true
 try{
  const count=await accountRPC('import_notes',{p_notes:localTracker().notes})
  if(b.isConnected)b.textContent=count?'Imported '+count+' notes':'No missing dates'
  await syncNotes()
 }catch{b.disabled=false;b.textContent='Import failed. Retry'}
}
function notesCard(k){
 const saved=!!visibleNotes()[k]
 return `<article class="dailyNotes"><div class=line><h2>${icon('Note')} Daily notes</h2>
 <button class=soft onclick="editNote('${k}')">${saved?'View / edit':session&&noteError?'Open note':'Add note'}</button></div>
 <p>${session&&noteError?'Unable to refresh notes. Open a note to retry.':saved?'Note saved · '+pretty(k):'How did you feel? What was hard? What went well?'}</p>
 ${!session?'<button class=plain onclick="weightAccount()">Sign in to sync notes</button>':Object.keys(localTracker().notes||{}).some(k=>!noteDates[k])?'<button class=plain onclick="weightAccount()">Import device notes</button>':''}</article>`
}
function storeNote(k,raw){
 const d=structuredClone(data)
 d.notes??={}
 if(raw.trim())d.notes[k]=raw.trim()
 else delete d.notes[k]
 save(d)
}
async function editNote(k){
 const user=session?.email
 if(!user)return noteEditor(k,data.notes?.[k]||'',null,null)
 show('Daily notes','<p id=loadingNote>Opening note…</p>',()=>{})
 form.oninput=null
 const waiting=$('#loadingNote')
 try{
  const row=await accountRPC('read_note',{p_day:k})
  if(!modal.open||waiting!==$('#loadingNote')||session?.email!==user)return
  noteEditor(k,row.body||'',row.revision||null,user)
 }catch{waiting.textContent='Could not load this note. Check your connection or sign in again.'}
}
function noteEditor(k,original,revision,user){
 show('Daily notes',`<label for=journal>${pretty(k)}</label>
 <textarea id=journal name=journal rows=8 maxlength=5000 placeholder="How did you feel? Any challenges or accomplishments?" required>${esc(original)}</textarea>
 <small>${user?'Saved to your Win the Day account.':'Saved on this device and included in exported backups.'} Notes don’t affect your daily score.</small>
 <button class=primary>Save note</button>
 ${original?'<button id=deleteNote type=button class=danger>Delete note</button>':''}`,v=>{
 if(!v.journal.trim())return $('#notice').textContent='Enter a note before saving.'
 return commitNote(v.journal.trim())
 })
 const field=$('#journal')
 if(typeof window!=='undefined')modal.addEventListener('close',()=>{if(!modal.open&&field===$('#journal')){form.replaceChildren();form.onsubmit=null}},{once:true})
 async function commitNote(body){
  if(!user)return storeNote(k,body)
  if(field.readOnly||user!==session?.email)return
  field.readOnly=true
  const buttons=form.querySelectorAll('button')
  buttons.forEach(b=>b.disabled=true)
  const active=()=>field===$('#journal')&&modal.open
  $('#notice').textContent='Saving…'
  try{
   const ok=await accountRPC('save_note',{p_day:k,p_body:body||null,p_revision:revision})
   if(!ok){
    if(active())$('#notice').textContent='This note changed elsewhere. Copy any edits, then reopen it to see the latest version.'
    return
   }
   noteVersion++
   if(body)noteDates[k]=true
   else delete noteDates[k]
   if(active())modal.close()
   render()
  }catch{if(active())$('#notice').textContent='Could not confirm the save. Keep this open and retry when connected.'}
  finally{field.readOnly=false;buttons.forEach(b=>b.disabled=false)}
 }
 form.oninput=null
 if(original)$('#deleteNote').onclick=()=>{if(confirm('Delete the note for '+pretty(k)+'?'))commitNote('')}
 if(!original)field.focus()
}
function render(){
if(gateTracker()){$('nav').innerHTML='';return}
$('nav').innerHTML=['Today','History','Reports','Settings'].map((x,i)=>`<button aria-label="${x}" class="${i===Number(historyMode)?'on':''}" onclick="${["go(today())","historyMode=true;render()", "historyMode=2;render()", "settings()"][i]}">${icon(x)}<span>${x}</span></button>`).join('')
if(historyMode===2)return reportPage()
if(historyMode){$('main').innerHTML='<h1 class=date>History</h1>'+ ([...new Set([...Object.keys(data.days),...Object.keys(stepsByDay),...Object.keys(reminder.done),...Object.keys(visibleNotes())])].sort().reverse().map(k=>{let a=data.days[k]||[];return `<button class=hist onclick="go('${k}')"><div>${pretty(k)}${visibleNotes()[k]?'<small class=noteFlag>✎ Note saved</small>':''}${reminder.done[k]?'<small>✓ GLP-1 taken</small>':''}<small>${fmt(total('Water',a))} fl oz · ${fmt(total('Exercise',a))} min · ${fmt(stepsByDay[k]?.steps??total('Steps',a))} steps</small></div>${fmt(total('Food',a))} kcal</button>`}).join('')||'<article>Your first entry will appear here. Choose a date on the dashboard to log a previous day.</article>');return}
let a=data.days[day]||[],g=goalsFor(day),cal=total('Food',a)
function block(k,i){
let reading=k==="Steps"&&stepsByDay[day],n=reading?reading.steps:total(k,a),[ink,tint]=colors[i].split(' '),meal=i>=3
return `<div style="--ink:${ink};--tint:${tint}"><div class=pair><div class=badge>${icon(k)}</div><button class="plain fill" onclick="${reading?'watchPanel()':'edit(\''+k+'\')'}"><div>${k}${meal?'<small>'+fmt(n)+' kcal</small>':''}</div></button><button class=add aria-label="Add ${k}" onclick="${reading?'watchPanel()':'edit(\''+k+'\')'}">${icon('plus')}</button></div>
${meal?'':`<div class=metric><b>${fmt(n)}</b> <span>/ ${fmt(g[k])} ${units[i]}</span></div><div class=bar><div style="width:${Math.min(100,n/g[k]*100)}%"></div></div>${i==0?'<div class=quick>'+[8,12,16,24].map(v=>'<button onclick="put({kind:\'Water\',amount:'+v+'})">+ '+v+' oz</button>').join('')+'</div>':''}`}${k==='Steps'?`<button type=button class=entry onclick="watchPanel()">Apple Watch · ${reading?'Synced '+new Date(reading.measured_at).toLocaleTimeString():(session?'Manage sync':'Set up sync')}</button>${reading&&total(k,a)?'<small>Manual steps below are excluded.</small>':''}`:''}${a.map((e,j)=>e.kind!=k?'':`<button class=entry onclick="edit('${k}',${j})"><div>${esc(e.name||k)}<small>${meal?portionText(e):e.burn?fmt(e.burn)+' kcal burned':''}</small></div><span>${fmt(meal?e.cal*e.amount:e.amount)} ${meal?'kcal':units[i]}</span></button>`).join('')}</div>`}
$('main').innerHTML=`<div class="line date"><h1>${day==today()?'Today':'Daily log'}</h1><div class=picker><button aria-label="Previous day" onclick="shift(-1)">${icon('left')}</button><label>${icon('date')}${pretty(day)}<input type=date aria-label="Select date" max="${today()}" value="${day}" onchange="if(this.value&&this.validity.valid)go(this.value)"></label><button aria-label="Next day" onclick="shift(1)" ${day>=today()?'disabled':''}>${icon('right')}</button></div></div>
${reminderCard(day)}<div class="line scoreLine"><button class=dayScore onclick="dayBreakdown('${day}')">${badge(dayResult(day))}<span>Daily score</span></button><div class=pair><small role=status id=scaleFeedback></small><button class=scaleIcon aria-label="Weigh in" onclick="weighIn('${day}')">${icon('Scale')}</button></div></div><div class=grid><div class=stack><article class=hero><div class=pair>${icon('Food')} Calories ${cal>g.Food?'over goal':'remaining'}</div><b>${fmt(Math.abs(g.Food-cal))}</b><p>${fmt(cal)} eaten of ${fmt(g.Food)} kcal</p><button class=primary onclick="edit(defaultMeal())">${icon('plus')} Add food</button></article><article class=meals><div class=line><h2>Meals</h2><p>${fmt(cal)} kcal</p></div>${favoritesBar()}${meals.map((k,i)=>'<section class=row style="display:block">'+block(k,i+3)+'</section>').join('')}</article></div><div class=stack>${types.map((k,i)=>'<article class="'+k.toLowerCase()+'">'+block(k,i)+'</article>').join('')}</div></div>${notesCard(day)}`}
function favoriteId(e){
 return JSON.stringify([e.kind,e.product?.code,e.name.trim().toLowerCase(),e.unit.trim().toLowerCase(),e.cal,e.byWeight?["g",e.gramsPerServing]:e.amount])
}
function saveFavorite(d,e,idx=-1){
 if(e.byWeight)e={...e,amount:1}
 const list=d.favorites??=[]
 if(idx>=0)list.splice(idx,1)
 const found=list.findIndex(x=>favoriteId(x)===favoriteId(e))
 if(found>=0)list.splice(found,1)
 list.unshift({...e})
}
function weightRate(e){return fmt(e.cal)+' kcal / '+fmt(e.gramsPerServing)+' g'}
function logWeight(e){
 show('Weigh food',`<div class=fill><b>${esc(e.name)}</b><small>${e.kind} · ${pretty(day)} · ${weightRate(e)}</small></div>
 <label>Weight eaten (g)<input type=number name=grams inputmode=decimal autofocus required min=0.001 max=1000000 step=any placeholder="Enter grams"></label>
 <p id=sub aria-live=polite></p><button class=primary>Log food</button>`,v=>{
 const amount=+v.grams/e.gramsPerServing
 if(!(amount>0&&amount<=1000000))return $('#notice').textContent='Check the weight.'
 put({...e,amount})
 })
 form.oninput=()=>$('#sub').textContent=form.elements.grams.value?fmt(+form.elements.grams.value/e.gramsPerServing*e.cal)+' kcal total':''
 form.elements.grams.focus()
}
function favoriteDetails(e){
 if(e.byWeight)return esc(e.name)+'<small>'+weightRate(e)+' · Enter weight</small>' 
 return esc(e.name)+'<small>'+portionText(e)+' · '+fmt(e.amount*e.cal)+' kcal</small>'
}
function favoritesBar(){
 if(!data.favorites?.length)return ''
 return `<div class="line favHead"><b>★ Favorites</b><button class=plain onclick="manageFavorites()">Manage</button></div><div class=favRail>${data.favorites.map((e,i)=>`<button class=favItem onclick="quickFood(${i})"><span>+ ${esc(e.name)}</span><small>${e.kind} · ${e.byWeight?'Enter grams':fmt(e.cal*e.amount)+' kcal'}</small><small>${e.byWeight?weightRate(e):portionText(e)}</small></button>`).join('')}</div>`
}
let feedbackTimeout
function quickFood(i){
 const entry={...data.favorites[i]},dateKey=day,prior=data
 if(entry.byWeight)return logWeight(entry)
 const result=put(entry)
 if(result?.then){result.then(ok=>{if(ok)foodFeedback(entry,dateKey)});return}
 if(data===prior)return
 foodFeedback(entry,dateKey)
}
function foodFeedback(entry,dateKey){
 const toast=$('#foodToast')
 clearTimeout(feedbackTimeout)
 toast.hidden=false
 toast.querySelector('span').textContent=entry.name+' added to '+entry.kind+' · '+pretty(dateKey)
 toast.querySelector('button').onclick=()=>{
  const idx=data.days[dateKey]?.indexOf(entry)??-1
  if(idx>=0){
   const d=structuredClone(data)
   d.days[dateKey].splice(idx,1)
   if(!d.days[dateKey].length)delete d.days[dateKey]
   save(d)
  }
  toast.hidden=true
 }
 feedbackTimeout=setTimeout(()=>toast.hidden=true,5500)
}
function manageFavorites(){
 show('Favorites',data.favorites.map((e,i)=>`<button type=button class=entry onclick="edit('${e.kind}',-1,${i})"><div>${favoriteDetails(e)}<small>${e.kind}</small></div><span>Edit</span></button>`).join(''),()=>{})
 form.oninput=null
}
function removeFavorite(i){
 const d=structuredClone(data)
 d.favorites.splice(i,1)
 save(d)
}
function pickFavorite(i){
 choices=[data.favorites[i]]
 choose(0)
 form.querySelector('details').open=false
 form.elements.amount.focus()
}

function put(e,i=-1,star=false,product){let d=structuredClone(data);if(product)cacheProduct(d,product);if(star)saveFavorite(d,e);let a=d.days[day]??=[];if(!e)a.splice(i,1);else if(i<0)a.push(e);else a[i]=e;if(!a.length)delete d.days[day];return save(d)}
function defaultMeal(){let h=new Date().getHours();return meals[h<11?0:h<15?1:h<20?2:3]}
function show(title,html,fn){$('#foodToast').hidden=true;$('#title').textContent=title;$('#notice').textContent='';form.innerHTML=html;form.onsubmit=e=>{e.preventDefault();fn(Object.fromEntries(new FormData(form)))};modal.showModal();modal.scrollTop=0}
const field=(name,label,value='',type='text',attrs='required')=>`<label>${label}<input type=${type} name="${name}" value="${esc(value)}" ${type=='number'?'inputmode=decimal min=0 max=1000000 step=0.01':'maxlength=150'} ${attrs}></label>`
const num=(n,l,v)=>field(n,l,v,'number','required'),saveButton='<button class=primary>Save</button>'
let choices=[]
function servingGrams(label){
 const match=String(label||'').trim().match(/^(\d+(?:\.\d+)?|\.\d+)\s*(?:g|grams?)$/i)
 return match&&+match[1]>0?+match[1]:0
}
function portionText(e){
 return e.byWeight&&Number.isFinite(e.gramsPerServing)?fmt(e.amount*e.gramsPerServing)+' g':fmt(e.amount)+' × '+esc(e.unit)
}
function portionFields(managing){
 return `<div class=portionMode role=group aria-label="Log by">
 <button type=button id=byCount onclick="switchPortion(false)">Servings</button>
 <button type=button id=byMass onclick="switchPortion(true)">Grams</button></div>
 <input type=hidden name=measure value=servings data-managing="${managing}">
 <label id=basisLabel hidden>Grams per serving<input name=basis inputmode=decimal type=number min=0.001 step=any max=1000000 required disabled placeholder="Weight of one serving"></label>
 <label><span id=amountLabel>Number of servings</span><input type=number inputmode=decimal min=0 max=1000000 step=any required name=amount value=1></label>
 <p id=sub aria-live=polite></p>`
}
function initPortion(e){
 const f=form.elements
 f.basis.value=e.gramsPerServing||''
 f.measure.value=e.byWeight?'grams':'servings'
 f.amount.value=e.byWeight?Number((e.amount*e.gramsPerServing).toPrecision(13)):e.amount??1
 updatePortion()
}
function switchPortion(weight){
 const f=form.elements
 if(weight===(f.measure.value==='grams'))return
 const basis=servingGrams(f.unit.value)||+f.basis.value
 f.amount.value=basis>0&&f.amount.value!==''?Number((weight?+f.amount.value*basis:+f.amount.value/basis).toPrecision(13)):''
 f.measure.value=weight?'grams':'servings'
 updatePortion()
 const target=weight&&!basis?f.basis:f.amount
 if(!target.disabled){target.focus();target.select()}
}
function updatePortion(ev){
 const f=form.elements,weight=f.measure.value==='grams',known=servingGrams(f.unit.value)
 if(ev?.target===f.unit)f.basis.value=''
 const basis=known||+f.basis.value
 const scanned=$('#productInfo')?.product
 f.basis.required=weight
 f.basis.disabled=$('#basisLabel').hidden=(!weight&&!scanned)||!!known
 $('#byCount').setAttribute('aria-pressed',String(!weight))
 $('#byMass').setAttribute('aria-pressed',String(weight))
 $('#amountLabel').textContent=weight?'Weight eaten (g)':'Number of servings'
 const amount=+f.amount.value/(weight?basis:1)
 const managing=f.measure.dataset.managing==='true'
 f.amount.disabled=f.amount.parentElement.hidden=weight&&managing
 if(weight&&managing){$('#sub').textContent='You’ll enter the weight each time you log this favorite.';return}
 $('#sub').textContent=weight&&!(basis>0)?'Enter the weight of one serving to calculate calories.':
 (weight?fmt(+f.amount.value)+' g · '+fmt(amount)+' servings · ':'')+fmt(+f.cal.value*amount)+' kcal total'+(weight?' · Favorites ask for grams each time.':'')
 if(scanned&&Number.isFinite(amount)){
  for(const [k,title] of facts)if(f[k].value!=='')$('#sub').textContent+=' · '+fmt(amount*f[k].value)+(k==='sodium'?' mg ':' g ')+title.toLowerCase()
 }
}
function portionValue(v){
 const weight=v.measure==='grams',basis=servingGrams(v.unit)||+v.basis
 if(weight&&!(basis>0))return null
 const amount=+v.amount/(weight?basis:1)
 if(!Number.isFinite(amount)||amount<=0||amount>1000000)return null
 return weight?{amount,byWeight:true,gramsPerServing:basis}:{amount}
}

function edit(k,i=-1,fav=-1){
let e=data.favorites?.[fav]||data.days[day]?.[i]||{},food=meals.includes(k),index=types.indexOf(k)
show(fav>=0?'Edit favorite':(i<0?'Add ':'Edit ')+(food?'food':k.toLowerCase()),(food?`
${fav<0&&data.favorites?.length?`<details><summary>★ Choose a favorite</summary>${data.favorites.map((x,j)=>`<button type=button class=entry onclick="pickFavorite(${j})"><div>${favoriteDetails(x)}</div></button>`).join('')}</details>`:''}
<button type=button class=soft onclick="scanFood()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 8V3h5m10 0h5v5M2 16v5h5m10 0h5v-5M6 7v10M10 7v10M13 7v10M18 7v10"/></svg> Scan barcode</button>
<div class=pair><input type=search aria-label="Search USDA" placeholder="Search USDA foods" id=q maxlength=80><button type=button class=soft style="flex:none" onclick="lookup()">Search</button></div><div id=foodStatus></div><div id=results aria-live=polite></div>
<label>Meal<select name=kind>${meals.map(m=>'<option '+(m==k?'selected':'')+'>'+m+'</option>').join('')}</select></label>
<div id=productInfo></div>${field('name','Food name',e.name)}<div class=pair>${field('unit','Serving size',e.unit||'1 serving')}${num('cal','kcal per serving',e.cal)}</div>
${portionFields(fav>=0)}${fav<0?'<label class=starBox><input type=checkbox name=star> ★ Save as favorite</label>':''}`:
(k=='Exercise'?field('name','Activity',e.name)+field('burn','Calories burned (optional)',e.burn,'number',''):'')+num('amount',k=='Steps'?'Steps to add':k=='Water'?'Water (fl oz)':'Duration (minutes)',e.amount))+(fav>=0?'<button class=primary>Update favorite</button><button type=button class=danger onclick="removeFavorite('+fav+')">Remove from favorites</button>':saveButton)+(i>=0?'<button type=button class=danger id=del>Delete entry</button>':''),v=>{
if(fav>=0&&v.measure==='grams')v.amount=servingGrams(v.unit)||+v.basis
if(+v.amount<=0||k=='Steps'&&!Number.isInteger(+v.amount)||v.name!==undefined&&!v.name.trim()||food&&!v.unit.trim())return $('#notice').textContent='Check the name and enter a positive amount. Use whole steps.'
const portion=food?portionValue(v):{amount:+v.amount}
if(!portion)return $('#notice').textContent='Check your portion and grams per serving.'
const item={kind:v.kind||k,...portion,...(food?{name:v.name.trim(),unit:v.unit.trim(),cal:+v.cal}:k=='Exercise'?{name:v.name.trim(),burn:+v.burn}:{})}
const selected=food&&$('#productInfo')?.product
const product=selected?captureProduct(item,v):null
const remember=product&&(!data.products?.[product.code.padStart(14,'0')]||['name','unit','cal','brand','gramsPerServing',...facts.map(([k])=>k)].some(k=>product[k]!==selected[k]))?product:null
if(fav>=0){const d=structuredClone(data);if(remember)cacheProduct(d,remember);saveFavorite(d,item,fav);save(d)}
else put(item,i,food&&v.star==='on',remember)})
if(i>=0)$('#del').onclick=()=>{if(confirm('Delete this entry?'))put(null,i)}
if(food){connection($('#foodStatus'));$('#q').oninput=()=>{const box=$('#results');if(box.req){box.req++;box.textContent=''}}
$('#q').onkeydown=ev=>{if(ev.key=='Enter'){ev.preventDefault();lookup()}}
form.oninput=updatePortion
if(e.product)productFields(e.product)
initPortion(e)
let recent=Object.keys(data.days).sort().reverse().flatMap(d=>data.days[d].slice().reverse()).filter(x=>meals.includes(x.kind))
results(recent.filter((x,j)=>recent.findIndex(y=>y.name==x.name)==j).slice(0,5),'Recent foods','Enter a food below or search FoodData Central.')}
else form.oninput=null}
function results(list,title,msg){choices=list;$('#results').innerHTML=list.length?'<small>'+title+'</small>'+list.map((x,i)=>`<button type=button class=entry onclick="choose(${i})">${esc(x.name)}<span>${fmt(x.cal)} kcal / ${esc(x.unit)}</span></button>`).join(''):'<p>'+msg+'</p>'}
function choose(i){let e=choices[i];for(let n of ['name','cal','unit','amount'])form.elements[n].value=e[n];$('#results').innerHTML='';if(e.product||$('#productInfo')?.product)productFields(e.product);initPortion(e);if(e.byWeight&&!form.elements.amount.disabled){form.elements.amount.value='';updatePortion()}}
function kcalPer100(f){
 const nutrients=Array.isArray(f?.foodNutrients)?f.foodNutrients:[]
 for(const n of nutrients){
  if(!n)continue
  const id=Number(n.nutrientId??n.nutrient?.id)
  const unit=String(n.unitName??n.nutrient?.unitName??'').trim().toLowerCase()
  const energy=[1008,2047,2048].includes(id)
  if(!energy&&!/^energy\b/i.test(n.nutrientName??n.nutrient?.name??''))continue
  if(unit!=='kcal'&&!(energy&&!unit))continue
  const value=n.value??n.amount
  if(value==null||!String(value).trim())continue
  const result=Number(value)
  if(Number.isFinite(result)&&result>=0)return result
 }
 return null
}
function foodMatches(foods){
 const items=[]
 for(const f of foods){
  if(typeof f?.description!=='string'||!f.description.trim())continue
  const cal=kcalPer100(f)
  if(cal===null)continue
  const brand=f.brandOwner||f.brandName
  items.push({name:(f.description+(brand?' · '+brand:'')).slice(0,150),cal,amount:1,unit:'100 g',byWeight:true,gramsPerServing:100})
 }
 return items
}
async function lookup(){
 const box=$('#results'),input=$('#q'),q=input.value.trim()
 const id=box.req=(box.req||0)+1
 box.scrollTop=0
 if(!q){box.textContent='Enter a food name to search.';input.focus();return}
 input.blur()
 box.textContent='Searching USDA…'
 const current=()=>box===$('#results')&&box.req===id&&input.value.trim()===q
 const r=await usda('search',{q})
 if(!current())return
 if(!r.ok){
  const saved=savedMatches(q)
  if(saved.length)results(saved,'From your log and favorites · USDA unavailable','')
  else box.replaceChildren()
  const warning=document.createElement('p')
  warning.textContent=r.message+' '
  box.prepend(warning)
  if(r.status===403)warning.append(connectButton('Replace USDA key'))
  else if(r.status!==428&&r.status!==429){
   const retry=document.createElement('button')
   retry.type='button';retry.className='soft';retry.textContent='Retry';retry.onclick=lookup;warning.append(retry)
  }
  return
 }
 const list=foodMatches(r.body.foods)
 if(!list.length){
  const saved=savedMatches(q)
  if(saved.length){results(saved,'From your log and favorites · No USDA calorie matches','');return}
 }
 results(list,'USDA FoodData Central · Choose a food to log grams or servings.',r.body.foods.length?'USDA returned foods without calorie values. Try another name or enter the label manually.':'No USDA matches. Try a shorter name or enter the food manually.')
 box.scrollTop=0
}
const activityLevels=[
 [1.2,'Mostly seated, little exercise'],
 [1.375,'Light exercise 1–3 days/week'],
 [1.465,'Moderate exercise 4–5 days/week'],
 [1.55,'Daily activity or hard exercise 3–4 days/week'],
 [1.725,'Hard exercise 6–7 days/week'],
 [1.9,'Physical job plus hard training']
]
function estimate(p){
 const {age,sex,kg,cm,activity}=p
 if(!Number.isFinite(kg)||!Number.isFinite(cm)||!Number.isInteger(age)||age<18||age>80||!['male','female'].includes(sex)||!(kg>=25&&kg<=600&&cm>=100&&cm<=260)||!activityLevels.some(([x])=>x===activity))return null
 const resting=10*kg+6.25*cm-5*age+(sex==='male'?5:-161)
 const maintenance=Math.round(resting*activity)
 const minimum=sex==='male'?1500:1200
 const low=kg/(cm/100)**2<18.5
 return {maintenance,resting:Math.round(resting),low,minimum,options:[0,250,500,750,1000].map(cut=>({cut,target:maintenance-cut,allowed:maintenance-cut>=minimum&&(!cut||!low)}))}
}
function calculator(p=data.calculator||{}){
 const metric=p.units==='metric'
 const number=(name,label,value,min,max,step='any')=>`<label>${label}<input required type=number name="${name}" inputmode="${step===1?'numeric':'decimal'}" min="${min}" max="${max}" step="${step}" value="${Number.isFinite(value)?value:''}"></label>`
 const round=n=>Math.round(n*100)/100
 const height=round(p.cm/2.54)
 show('Calorie calculator',`
 <p>Estimate how much to eat each day to maintain your weight or lose weight. For adults 18–80. Skip this calculator during pregnancy or breastfeeding.</p>
 <div class=pair><label>Units<select name=units><option value=us>lb · ft / in</option><option value=metric ${metric?'selected':''}>kg · cm</option></select></label>
 ${number('age','Age (years)',p.age,18,80,1)}</div>
 <div class=pair><label>Sex for formula<select name=sex required><option value="">Choose</option><option value=male ${p.sex==='male'?'selected':''}>Male</option><option value=female ${p.sex==='female'?'selected':''}>Female</option></select></label>
 ${number('weight',metric?'Weight (kg)':'Weight (lb)',round(metric?p.kg:p.kg/0.45359237),1,1400)}</div>
 ${metric?number('height','Height (cm)',round(p.cm),100,260):'<div class=pair>'+number('feet','Height (ft)',Math.floor(height/12),3,8,1)+number('inches','Inches',round(height-Math.floor(height/12)*12),0,11.99)+'</div>'}
 <label>Usual activity<select name=activity required><option value="">Choose your typical week</option>${activityLevels.map(([n,label])=>`<option value="${n}" ${n===p.activity?'selected':''}>${label}</option>`).join('')}</select></label>
 <small>Include your normal walking and workouts. Logged exercise won’t increase your food goal.</small>
 <button class=primary>Compare daily targets</button>
 <small>Applying a goal saves your inputs with your tracker and includes them in backups.</small>`,v=>{
 const profile=readProfile(v,metric)
 if(!estimate(profile))return $('#notice').textContent='Check age, height (100–260 cm) and weight (25–600 kg).'
 plannerResults(profile)
 })
 form.oninput=null
 form.elements.units.onchange=()=>calculator(readProfile(Object.fromEntries(new FormData(form)),metric))
}
function readProfile(v,metric){
 return {age:+v.age||undefined,sex:v.sex,activity:+v.activity,units:v.units,
 kg:v.weight?+v.weight*(metric?1:0.45359237):undefined,
 cm:metric?(+v.height||undefined):v.feet?(12*+v.feet+Number(v.inches||0))*2.54:undefined}
}
function plannerResults(p){
 const {maintenance,resting,low,minimum,options}=estimate(p)
 const selected=options.find(x=>x.allowed&&x.target===data.goals.Food)?.cut??0
 const rows=options.filter(x=>x.allowed).map(({cut,target})=>`<label class=planRow>
 <input type=radio name=cut required value="${cut}" ${cut===selected?'checked':''}>
 <span>${cut?'≈ '+cut/500+' lb/week loss':'Maintain weight'}<small>${cut?fmt(cut)+' fewer per day':'No deficit'}</small></span>
 <b>${fmt(target)}</b></label>`).join('')
 show('Daily calorie targets',`
 <div class=planTotal>Estimated maintenance<strong>${fmt(maintenance)} kcal/day</strong><small>Resting estimate ${fmt(resting)} × ${p.activity} activity factor</small></div>
 <p>Choose a daily food goal in kcal. Weekly changes are rough estimates. Recalculate as your weight or activity changes.</p>
 <div>${rows}</div>
 ${low?'<p>Weight loss options are hidden for a low weight relative to height. Check with a clinician before changing your intake.</p>':''}
 ${options.some(x=>x.target<minimum)?'<small>Targets below '+fmt(minimum)+' kcal/day are hidden. Ask a clinician about individual needs.</small>':''}
 ${rows?'<button class=primary id=applyPlan>Apply daily goal</button>':''}
 <button type=button id=revisePlan class=soft>Edit inputs</button>
 <small>Mifflin–St Jeor estimate. Applying a goal replaces the current '+fmt(data.goals.Food)+' kcal goal starting today. Food entries stay unchanged.</small>`,v=>{
 const choice=options.find(x=>x.allowed&&x.cut===Number(v.cut))
 if(!choice)return
 const d=structuredClone(data)
 d.calculator=p
 d.goals.Food=choice.target
 saveGoals(d)
 })
 $('#revisePlan').onclick=()=>calculator(p)
 form.oninput=()=>{
 const choice=options.find(x=>x.cut===Number(form.elements.cut?.value))
 if(choice?.allowed)$('#applyPlan').textContent='Use '+fmt(choice.target)+' kcal/day'
 }
 form.oninput()
}

function settings(){show('Settings',`<button class=soft type=button onclick="weightAccount()">Account &amp; sync</button><button class=soft type=button onclick="reminderSettings()">GLP-1 reminder · ${reminderSummary()}</button><h2>Daily goals</h2><p>Goal changes apply from today onward. Exercise stays separate from calories eaten.</p><button type=button class=soft onclick="calculator()">Calorie calculator</button>${['Food',...types].map((k,i)=>num(k,['Calories (kcal)','Water (fl oz)','Exercise (min)','Steps'][i],data.goals[k])).join('')}${saveButton}<button type=button class=soft onclick="modal.close();watchPanel()">Apple Watch sync</button><h2>USDA food search</h2><div id=connection></div><h2>Backup</h2><p>When signed in, tracker changes sync to your account. Backups include meal and activity logs, favorites, calculator settings and goals. Only signed-out backups include device notes. Backups exclude weigh-ins, Watch data and GLP-1 reminders and checkmarks. Clearing its data removes them. USDA receives only your search terms from the log form.</p><button type=button class=soft onclick="backup()">Export backup</button><label>Restore from backup<input type=file accept=".json" onchange="restore(this.files[0])"></label>`,v=>{let d=structuredClone(data);for(let k in d.goals){if(!(v[k]>0))return $('#notice').textContent='Goals must be positive.';d.goals[k]=+v[k]}saveGoals(d)});form.oninput=null;connection($("#connection"))}
function backup(){let a=document.createElement('a');a.download='Win-the-Day-'+today()+'.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
async function restore(f){if(!f)return;const owner=session?.email,original=data;try{let d=JSON.parse(await f.text());if(owner!==session?.email||original!==data)return;const valid=n=>Number.isFinite(n)&&n>=0&&n<=1000000
if(![...types,'Food'].every(k=>valid(d.goals[k])&&d.goals[k]>0)||Array.isArray(d.days)||typeof d.days!='object'||!Object.entries(d.days).every(([k,a])=>/^\d{4}-\d\d-\d\d$/.test(k)&&Array.isArray(a)&&a.every(e=>valid(e.amount)&&e.amount>0&&(types.includes(e.kind)||meals.includes(e.kind)&&valid(e.cal)&&typeof e.unit=='string')&&(!e.name||typeof e.name=='string')&&(!e.burn||valid(e.burn)))))throw Error()
if([...Object.values(d.days).flat(),...(d.favorites||[])].some(e=>e.byWeight&&(!valid(e.gramsPerServing)||e.gramsPerServing<=0)))throw Error()
if(d.winRules&&(![d.winRules.average,d.winRules.min].every(x=>Number.isInteger(x)&&x>=1&&x<=100)||d.winRules.min>d.winRules.average))throw Error()
if(d.goalHistory&&!Object.entries(d.goalHistory).every(([k,g])=>/^\d{4}-\d\d-\d\d$/.test(k)&&['Food',...types].every(x=>valid(g[x])&&g[x]>0)))throw Error()
if(d.calculator&&!estimate(d.calculator))throw Error()
d.products??=data.products||{}
if(typeof d.products!=='object'||Array.isArray(d.products)||Object.entries(d.products).some(([id,p])=>!p||!retailCode(p.code)||retailCode(p.code).padStart(14,'0')!==id||!valid(p.cal)||typeof p.name!=='string'||typeof p.unit!=='string'))throw Error()
d.favorites??=data.favorites||[]
if(!Array.isArray(d.favorites)||!d.favorites.every(e=>meals.includes(e.kind)&&typeof e.name==='string'&&e.name.trim()&&typeof e.unit==='string'&&e.unit.trim()&&valid(e.cal)&&valid(e.amount)&&e.amount>0))throw Error()
d.notes??=data.notes||{}
if(typeof d.notes!=='object'||Array.isArray(d.notes)||!Object.entries(d.notes).every(([k,v])=>/^\d{4}-\d\d-\d\d$/.test(k)&&localKey(date(k))===k&&typeof v==='string'&&v.trim()&&v.length<=5000))throw Error()
if(session)delete d.notes
if(confirm(session?'Replace account logs, goals and favorites across devices? Notes, medication and weigh-ins will stay unchanged.':'Replace device entries, notes, favorites and goals?'))save(d)
}catch{$('#notice').textContent='Invalid Win the Day backup.'}}
document.addEventListener('visibilitychange',checkLocalDay)
setInterval(checkLocalDay,30000)
if(typeof window!=='undefined'){
 window.addEventListener('storage',e=>{if(e.key===reminderKey)checkLocalDay()})
 modal.addEventListener('close',checkLocalDay)
}
const vault='winTheDay.usda.v1:'+new URL('.',location.href).pathname
let activeKey=''
const utf8=new TextEncoder()
async function derive(password,salt){
 const base=await crypto.subtle.importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function seal(value,password){
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const key=await derive(password,salt)
 const bytes=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,utf8.encode(value))
 return JSON.stringify({salt:[...salt],iv:[...iv],data:[...new Uint8Array(bytes)]})
}
async function unseal(saved,password){
 const {salt,iv,data}=JSON.parse(saved)
 const key=await derive(password,new Uint8Array(salt))
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(iv)},key,new Uint8Array(data)))
}
async function directFoodSearch(token,query,pageSize,signal){
 const base='https://api.nal.usda.gov/fdc/v1/foods/search'
 for(const post of [false,true]){
  const url=new URL(base)
  const options={headers:{'X-Api-Key':token},credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:signal||AbortSignal.timeout(post?14000:8500)}
  if(post){
   options.method='POST'
   options.headers['Content-Type']='application/json'
   options.body=JSON.stringify({query,pageSize})
  }else{
   url.searchParams.set('query',query)
   url.searchParams.set('pageSize',String(pageSize))
  }
  try{
   const response=await fetch(url,options)
   if(!post&&[408,500,502,503,504].includes(response.status))continue
   if(!response.ok)return {response}
   const body=await response.json()
   if(Array.isArray(body?.foods)||post)return {response,body}
  }catch(err){if(post||signal?.aborted)throw err}
 }
}
function savedMatches(q){
 const terms=q.toLowerCase().split(/\s+/)
 const all=[...(data.favorites||[]),...Object.keys(data.days).sort().reverse().flatMap(k=>data.days[k])]
 const seen=new Set()
 return all.filter(e=>{
  if(!meals.includes(e.kind)||!terms.every(t=>e.name?.toLowerCase().includes(t)))return false
  const id=JSON.stringify([e.name,e.unit,e.cal])
  if(seen.has(id))return false
  seen.add(id)
  return true
 }).slice(0,12)
}

async function usda(action,fields={}){
 let fail=(message,status=400)=>({ok:false,status,message})
 try{
 if(action==='status')return {ok:true,body:{connected:!!activeKey}}
 if(action==='forget'){activeKey='';localStorage.removeItem(vault);return {ok:true}}
 const connecting=action==='connect'
 let token=connecting?fields.key:activeKey
 if(action==='unlock'){
  try{activeKey=await unseal(localStorage.getItem(vault),fields.password);return {ok:true}}
  catch{return fail('Unable to unlock. Check your passphrase or replace the saved key.')}
 }
 if(!token)return fail('Connect or unlock USDA to search.',428)
 if(!/^[a-zA-Z0-9]{40}$/.test(token))return fail('Enter your full 40-character USDA API key.')
 const {response,body}=await directFoodSearch(token,connecting?'apple':fields.q,connecting?1:25,fields.signal)
 if([401,403].includes(response.status))return fail('USDA rejected this key. Check the key and try again.',403)
 if(response.status===429)return fail('USDA search limit reached. Try again later.',429)
 if(!response.ok)return fail('USDA returned an error ('+response.status+'). Try again shortly.',response.status)
 if(!Array.isArray(body?.foods)||(connecting&&!body.foods.length))return fail('USDA returned an unexpected response. Please retry.',502)
 if(connecting){
  if(fields.password){
   try{
    const sealed=await seal(token,fields.password)
    localStorage.setItem(vault,sealed)
    if(await unseal(localStorage.getItem(vault),fields.password)!==token)throw Error()
   }catch{return fail('USDA accepted your key, but saving failed. Leave the passphrase blank for session use.')}
  }else localStorage.removeItem(vault)
  activeKey=token
 }
 return {ok:true,body}
 }catch(err){
 if(err.name==='TimeoutError'||err.name==='AbortError')return fail('USDA took too long to respond.',408)
 if(err.name==='SyntaxError')return fail('USDA sent an unreadable response.',502)
 return fail('Unable to reach USDA. Check your connection and retry.',503)
 }
}
function connectButton(label=localStorage.getItem(vault)?'Unlock USDA key':'Connect USDA key'){
 const b=document.createElement('button')
 b.type='button';b.className='soft';b.textContent=label;b.onclick=()=>setupKey();return b
}
async function connection(el){
 el.textContent='Checking USDA connection…'
 let r=await usda('status')
 if(!r.ok){el.textContent=r.message;return}
 el.replaceChildren()
 if(!r.body.connected){el.append(connectButton());return}
 if(el.id==='foodStatus'){el.hidden=true;return}
 el.innerHTML='<p>Connected on this device</p>'
 el.append(connectButton('Manage USDA key'))
}
function setupKey(replace=false){
 const saved=!!localStorage.getItem(vault),unlock=saved&&!replace&&!activeKey
 const d=document.createElement('dialog')
 d.innerHTML=`<div class=line><h2>USDA food search</h2><button aria-label="Close" class=soft>✕</button></div>
 <form autocomplete=off>
 ${unlock?'<p>Unlock your saved key for this session.</p>':`<p><a href="https://fdc.nal.usda.gov/api-key-signup/" target="_blank" rel="noopener noreferrer">Get a free USDA API key</a> or paste yours below. It goes directly to USDA.</p>
 <label>Personal API key<input name=token type=password required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="40-character key"></label>
 <p>Set a passphrase to encrypt the key on this device. Enter the passphrase again after reopening the app. Leave it blank to use the key only until reload and clear any previously saved key. Backups exclude keys.</p>`}
 <label>App passphrase${unlock?'':' (optional)'}<input name=pass type=password minlength=8 ${unlock?'required':''} autocomplete=off placeholder="At least 8 characters"></label>
 <button class=primary>${unlock?'Unlock':'Verify and connect'}</button>
 ${unlock?'<button type=button class=soft id=replace>Replace saved key</button>':''}
 ${saved||activeKey?'<button type=button class=danger>Forget key on this device</button>':''}
 <p role=status></p></form>`
 document.body.append(d)
 const f=d.querySelector('form'),note=f.querySelector('[role=status]')
 d.querySelector('[aria-label=Close]').onclick=()=>d.close()
 d.onclose=()=>{f.reset();d.remove()}
 if(unlock)d.querySelector('#replace').onclick=()=>{d.close();setupKey(true)}
 async function update(action){
 note.textContent=action==='connect'?'Checking with USDA…':'Updating…'
 for(const b of d.querySelectorAll('button'))b.disabled=true
 const r=await usda(action,{key:f.elements.token?.value.trim(),password:f.elements.pass.value})
 for(const b of d.querySelectorAll('button'))b.disabled=false
 if(!r.ok){note.textContent=r.message;return}
 f.reset();f.replaceChildren(note)
 note.textContent=action==='forget'?'Device key removed.':unlock?'Food search unlocked.':localStorage.getItem(vault)?'USDA verified your key. Encrypted key saved.':'USDA verified your key for this session.'
 d.querySelector('[aria-label=Close]').textContent='Done'
 const el=$('#foodStatus')||$('#connection')
 if(el){el.hidden=false;connection(el)}
 if($('#results')&&$('#q').value.trim()&&activeKey)lookup()
 }
 f.onsubmit=e=>{e.preventDefault();update(unlock?'unlock':'connect')}
 const remove=f.querySelector('.danger')
 if(remove)remove.onclick=()=>update('forget')
 d.showModal()
}

const endpoint='https://nzsdyymbuptccwpinhay.supabase.co',apiKey='sb_publishable_-XRflCZcYCvYJSwqDYqYGw_ZZQqgfzb',sessionKey='wtd.watch.session'
let session=JSON.parse(localStorage.getItem(sessionKey)||'null'),stepsByDay={},syncNote='',syncing=false
async function request(path,body,auth=false){
 const r=await fetch(endpoint+path,{method:body?'POST':'GET',headers:{apikey:apiKey,'Content-Type':'application/json',...(auth?{Authorization:'Bearer '+session.access_token}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(15000)})
 const j=await r.json().catch(()=>null)
 if(!r.ok)throw Error(j?.msg||j?.message||'Request failed. Sign in again.')
 return j
}
function setSession(s){
 if(s){
 session={access_token:s.access_token,refresh_token:s.refresh_token,until:Date.now()+s.expires_in*1000,email:s.user.email}
 localStorage.setItem(sessionKey,JSON.stringify(session))
 }else{resetNotes();session=null;localStorage.removeItem(sessionKey);stepsByDay={};syncNote=''}
}
let renewal
async function ensureSession(){
 if(!session)throw Error('Sign in first.')
 if(session.until>Date.now()+60000)return
 const old=session
 renewal??=request('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token}).then(s=>{if(session===old)setSession(s)}).finally(()=>renewal=null)
 await renewal
}
async function refreshSteps(){
 if(!session||syncing)return
 syncing=true
 try{
 await ensureSession()
 const current=session
 const rows=await request('/rest/v1/wtd_watch_steps?select=local_day,steps,measured_at&order=local_day.desc&limit=1000',null,true)
 if(current!==session)return
 stepsByDay=Object.fromEntries(rows.map(r=>[r.local_day,r]))
 syncNote=rows.length?'Last Watch reading · '+new Date(rows[0].measured_at).toLocaleString():'Waiting for your first Shortcut run.'
 }catch{syncNote='Could not sync. Check your connection or sign in again.'}
 finally{syncing=false;render();if($('#syncNote'))$('#syncNote').textContent=syncNote}
}
function watchPanel(accountOnly=false){
 modal.addEventListener("close",()=>{const el=$("#secret");if(el)el.replaceChildren()},{once:true})
 const signed=!!session
 show(accountOnly?'Win the Day account':'Apple Watch',signed?`<p>Signed in as ${esc(session.email)}</p><p id=syncNote>${esc(syncNote)}</p>
 <button type=button class=soft id=sync>Refresh steps</button>
 <p>Weigh-ins and synced step totals are stored in Supabase. Watch totals take priority over manual entries for the same day. Days use Eastern time.</p>
 <button type=button class=primary id=pair>Create Shortcut token</button>
 <div id=secret></div>
 <details open><summary>iPhone Shortcut setup</summary>
 <ol style="line-height:1.55;padding-left:22px">
 <li>Create a token above. Keep it private. In Shortcuts, create a shortcut named Win the Day.</li>
 <li>Add Find Health Samples. Set Type to Steps, Start Date to today and Source to your Apple Watch only. Group by Day. Allow read access to steps.</li>
 <li>Use Get Details of Health Samples to get Value. Use Calculate Statistics to sum those values. Stop if there are no samples.</li>
 <li>Format Current Date as ISO 8601 with time and time zone.</li>
 <li>Add Get Contents of URL. Paste this URL and set Method to POST.</li></ol>
 <label>URL<input readonly onclick="this.select()" value="${endpoint}/rest/v1/rpc/wtd_submit_steps"></label>
 <label>Header named apikey<input readonly onclick="this.select()" value="${apiKey}"></label>
 <p>Set Request Body to JSON. Add these three fields using the variable picker for the last two.</p>
 <ul><li>p_token (Text) — your private token</li><li>p_steps (Number) — Sum</li><li>p_measured_at (Text) — Formatted Date</li></ul>
 <p>Run it once while unlocked, then refresh steps here. After it works, add a Time of Day automation to run the shortcut daily. Check the reading time after scheduled runs.</p></details>
 <button type=button class=danger id=revoke>Revoke Shortcut token</button><button type=button id=logout>Sign out on this device</button>`:`
 <p>Sign in to sync your daily logs, goals, favorites, medication reminders, notes and weigh-ins. Apple Watch setup is optional.</p>
 <label>Email<input type=email name=email autocomplete=username required></label>
 <label>Win the Day password<input type=password name=password autocomplete=current-password minlength=8 required></label>
 <button class=primary>Sign in</button><button class=soft name=create value=yes>Create account</button>
 <p>Use a separate Win the Day account, never your Apple or Supabase dashboard password. Stay signed in only on a trusted device.</p>`,()=>{})
 form.oninput=null
 const note=$('#notice')
 if(!signed){
 form.onsubmit=async e=>{
 e.preventDefault()
 const create=e.submitter?.name==='create'
 note.textContent='Please wait…'
 try{
 const s=await request(create?'/auth/v1/signup':'/auth/v1/token?grant_type=password',Object.fromEntries(new FormData(form)))
 if(!s?.access_token){note.textContent='Check your email for confirmation, then return here to sign in.';return}
 setSession(s);resetNotes();modal.close();await resetTracker();syncNotes();if(!accountOnly&&!review&&ready)watchPanel();refreshSteps()
 }catch(err){note.textContent=err.message}
 }
 return
 }
 $('#sync').onclick=refreshSteps
 $('#logout').onclick=signOut
 async function pair(remove){
 if(!confirm(remove?'Disable your current Shortcut?':'This replaces any previous Shortcut token. Continue?'))return
 try{
 await ensureSession()
 const token=remove?null:Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
 await request('/rest/v1/rpc/wtd_pair_watch',{p_token:token},true)
 $('#secret').innerHTML=remove?'<p>Token revoked.</p>':'<label>Private p_token · copy before closing<input readonly onclick="this.select()" value="'+token+'"></label>'
 note.textContent=remove?'Shortcut disabled.':''
 }catch(err){note.textContent=err.message}
 }
 $('#pair').onclick=()=>pair(false)
 $('#revoke').onclick=()=>pair(true)
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){refreshSteps();syncNotes();loadTracker()}})
setInterval(()=>{if(!document.hidden){refreshSteps();syncNotes();loadTracker()}},300000)

resetTracker()
refreshSteps()
syncNotes()

if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
