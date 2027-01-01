// All nutrition values stored here are per labeled serving.
const facts=[
 ['protein','Protein',1003,'proteins'],['carbs','Carbs',1005,'carbohydrates'],
 ['fat','Fat',1004,'fat'],['fiber','Fiber',1079,'fiber'],
 ['sugar','Sugars',2000,'sugars'],['sodium','Sodium',1093,'sodium']
]
function retailCode(raw){
 const c=String(raw??'').replace(/[\s-]/g,'')
 if(![8,12,13,14].includes(c.length)||!/^[0-9]+$/.test(c)||/^0+$/.test(c))return ''
 if([...c].reverse().reduce((s,n,i)=>s+n*(i%2?3:1),0)%10)return ''
 return c.length===13&&c.startsWith('0')?c.slice(1):c
}
function scaled(n,m=1){
 if(n==null||!String(n).trim()||!(n>=0&&n*m<=1000000))return ''
 return Math.round(n*m*100)/100
}
function labelProduct(code,p,off=false){
 const source=off?'Open Food Facts':'USDA'
 const brand=String((off?p.brands:p.brandName||p.brandOwner)||'').slice(0,150)
 const name=String((off?p.product_name:p.description)||'').slice(0,150)
 const label=String((off?p.serving_size:p.householdServingFullText)||'').trim()
 const size=Number(off?p.serving_quantity:p.servingSize)
 const unitName=String((off?p.serving_quantity_unit:p.servingSizeUnit)||'').trim()
 const liquid=/^(ml|milliliters?)$/i.test(unitName)||(!unitName&&/\b\d+(?:\.\d+)?\s*ml\b/i.test(label))
 const mass=/^(g|grm|grams?)$/i.test(unitName)||(!unitName&&/\d\s*g\b/i.test(label))
 const qty=(mass||liquid)&&size>0&&size<=100000?size:100
 const unit=qty+(liquid?' ml':' g')
 const product={code,source,brand,name,unit}
 if(!liquid)product.gramsPerServing=qty
 const nutrients=p.nutriments||{}
 product.cal=scaled(off?nutrients['energy-kcal_100g']:kcalPer100(p),qty/100)
 for(const [key,,id,attr] of facts){
  const n=off?nutrients[attr+'_100g']:p.foodNutrients?.find(x=>Number(x?.nutrientId??x?.nutrient?.id)===id)
  product[key]=scaled(off?n:n?.value??n?.amount,qty/100*(off&&key==='sodium'?1000:1))
 }
 if(label&&size===qty&&label.toLowerCase()!==unit.toLowerCase())product.label=label.slice(0,150)
 return product
}
async function timedLookup(parent,fn){
 const controller=new AbortController()
 const abort=()=>controller.abort()
 parent.addEventListener('abort',abort)
 const timer=setTimeout(abort,6000)
 try{return await fn(controller.signal)}
 finally{clearTimeout(timer);parent.removeEventListener('abort',abort)}
}
async function findProduct(code,signal){
 const id=code.padStart(14,'0'),saved=data.products?.[id]
 if(saved)return {...saved,code,cached:true}
 let incomplete,failed=false
 if(activeKey)try{
  const r=await timedLookup(signal,s=>usda('search',{q:code,signal:s}))
  if(!r.ok)failed=true
  const hit=r.body?.foods?.find(f=>retailCode(f.gtinUpc).padStart(14,'0')===id)
  if(hit){
   incomplete=labelProduct(code,hit)
   if(incomplete.cal!=='')return incomplete
  }
 }catch{failed=true}
 for(const value of code.length===12?[code,'0'+code]:[code]){
  if(signal.aborted)throw Error()
  try{
   const url='https://world.openfoodfacts.org/api/v2/product/'+value+'.json?fields=code,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutriments'
   const b=await timedLookup(signal,async s=>{
    const r=await fetch(url,{signal:s,credentials:'omit',referrerPolicy:'no-referrer'})
    if(r.status===404)return null
    if(!r.ok)throw Error()
    return r.json()
   })
   if(b?.product&&retailCode(b.code||b.product.code).padStart(14,'0')===id)return labelProduct(code,b.product,true)
  }catch{failed=true;break}
 }
 return incomplete||{code,source:'Manual',unit:'1 serving',failed}
}
function productFields(p){
 const box=$('#productInfo')
 box.innerHTML=''
 box.product=p
 if(!p)return
 const source=p.source==='Open Food Facts'?'<a href="https://world.openfoodfacts.org/product/'+encodeURIComponent(p.code)+'" target="_blank" rel="noopener noreferrer">Open Food Facts (ODbL)</a>':esc(p.source)
 const hint=p.cached?'Saved product':p.failed?'Lookup unavailable. Enter the label below.':p.source==='Manual'&&!p.name?'No match. Enter the label below.':'Check the package before saving.'
 box.innerHTML='<div class=fill><b>'+esc(p.code)+' · '+source+'</b><small>'+hint+'</small></div>'+
 field('brand','Brand',p.brand,'text','')+
 (p.label?'<small>Package serving · '+esc(p.label)+'</small>':'')+
 '<details><summary>Nutrition per serving</summary><div class=macros>'+
 facts.map(([k,title])=>field(k,title+(k==='sodium'?' (mg)':' (g)'),p[k],'number','')).join('')+'</div></details>'+
 '<small>Saving remembers this label for future scans.</small>'
}
function captureProduct(item,v){
 const p=$('#productInfo')?.product
 if(!p)return
 const product={code:p.code,source:p.source,brand:v.brand.trim(),name:item.name,unit:item.unit,cal:item.cal}
 for(const [k] of facts)if(v[k]!=='')product[k]=+v[k]
 const basis=servingGrams(item.unit)||+v.basis
 if(p.label&&p.unit===item.unit)product.label=p.label
 if(basis>0)product.gramsPerServing=item.gramsPerServing=basis
 item.product=product
 return product
}
function cacheProduct(d,p){
 if(p)(d.products??={})[p.code.padStart(14,'0')]=p
}
function scanFood(){
 const owner=$('#productInfo'),dialog=document.createElement('dialog')
 dialog.innerHTML='<div class=line><h2>Scan barcode</h2><button class=soft aria-label="Close scanner">✕</button></div>'+
 '<form><video muted playsinline autoplay></video><p role=status>Hold the barcode horizontally in the center.</p>'+
 '<label>Or enter barcode digits<input inputmode=numeric required maxlength=24 autocomplete=off placeholder="Include all digits"></label>'+
 '<button class=primary>Look up food</button></form>'
 document.body.append(dialog)
 const video=dialog.querySelector('video'),status=dialog.querySelector('p'),input=dialog.querySelector('input')
 const control=new AbortController(),signal=control.signal
 let stream,timer,busyScan=false
 function stop(){
  clearTimeout(timer)
  stream?.getTracks().forEach(t=>t.stop())
  video.srcObject=null
  video.hidden=true
 }
 function close(){
  control.abort();stop();dialog.close();dialog.remove()
  document.removeEventListener('visibilitychange',hide)
  modal.removeEventListener('close',close)
 }
 function hide(){if(document.hidden)close()}
 dialog.querySelector('button').onclick=close
 dialog.oncancel=ev=>{ev.preventDefault();close()}
 document.addEventListener('visibilitychange',hide)
 modal.addEventListener('close',close)
 async function submit(raw){
  if(busyScan||signal.aborted)return
  const code=retailCode(raw)
  if(!code){status.textContent='Check the barcode length and digits, including leading zeros.';return}
  busyScan=true;stop()
  input.value=code;input.disabled=true;dialog.querySelector('.primary').disabled=true
  status.textContent='Looking up '+code+'…'
  const p=await findProduct(code,signal).catch(()=>({code,source:'Manual',unit:'1 serving',failed:true}))
  if(signal.aborted||owner!==$('#productInfo'))return close()
  close()
  const box=$('#results')
  box.req=(box.req||0)+1;box.textContent='';$('#q').value=''
  for(const key of ['name','unit','cal'])form.elements[key].value=p[key]??''
  productFields(p)
  initPortion(p)
  owner.querySelector('details').open=true
  owner.scrollIntoView({block:'start'})
 }
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();submit(input.value)}
 dialog.showModal()
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
 function unavailable(){
  stop()
  if(!busyScan)status.textContent='Camera unavailable. Allow camera access or enter the digits below.'
 }
 function frame(){
  if(signal.aborted||busyScan)return
  try{
   if(video.readyState>=2&&video.videoWidth){
    const w=video.videoWidth,h=Math.min(video.videoHeight,Math.round(w*.32))
    canvas.width=w;canvas.height=h
    ctx.drawImage(video,0,(video.videoHeight-h)/2,w,h,0,0,w,h)
    const code=retailCode(window.readRetailCode(ctx.getImageData(0,0,w,h)))
    if(code&&!input.value)return submit(code)
   }
   timer=setTimeout(frame,220)
  }catch{unavailable()}
 }
 async function camera(){
  try{
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
   if(signal.aborted||busyScan)return stop()
   video.srcObject=stream;await video.play();frame()
  }catch{unavailable()}
 }
 camera()
}
