/* Layering: selección en el catálogo real, sin modificar perfume individual, precios ni Máster. */
(function(){
 "use strict";
 function formula(capacity,purity,count=2){
  if(!Number.isFinite(capacity)||capacity<=0||capacity>1000||!Number.isInteger(purity)||purity<5||purity>100||purity%5!==0||![2,3].includes(count))return null;
  const essence=capacity*purity/100;
  return {essence,parts:Array(count).fill(essence/count),vehicle:capacity-essence};
 }
 function records(payload,key){
  if(!Array.isArray(payload?.[key]))throw Error("Fuente no válida");
  const seen=new Set();
  return payload[key].filter(x=>x&&(typeof x.id==="number"||typeof x.id==="string")&&String(x.id).length>0&&typeof x.nombre==="string"&&x.nombre.trim()&&x.nombre.length<=240&&typeof x.disponible==="boolean"&&!seen.has(String(x.id))&&seen.add(String(x.id)))
   .map(x=>({id:String(x.id),nombre:x.nombre,disponible:x.disponible,imagen:typeof x.imagen==="string"?x.imagen:"",imagenGrande:typeof x.imagenGrande==="string"?x.imagenGrande:"",...(key==="envases"?{ml:Number.isInteger(x.ml)&&x.ml>0&&x.ml<=1000?x.ml:null}:{categoria:typeof x.categoria==="string"?x.categoria:""})}))
   .sort((a,b)=>Number(b.disponible)-Number(a.disponible)||a.nombre.localeCompare(b.nombre,"es"));
 }
 function choice(fragancias,envases,ids,bottle,percent){
  if(!Array.isArray(ids)||![2,3].includes(ids.length)||new Set(ids).size!==ids.length)return null;
  const selected=ids.map(id=>fragancias.find(x=>x.id===id&&x.disponible===true));
  const e=envases.find(x=>x.id===bottle&&x.disponible===true);
  if(selected.some(x=>!x)||!e||!e.ml)return null;
  const mix=formula(e.ml,percent,ids.length);
  return mix?{selected,e,mix}:null;
 }
 // Pure helper: value supplied by the original price engine (not a separate price table).
 function totals(unit,qty,mode,rate){
  const min=mode==="mayor"?6:1;
  if(!["detal","mayor"].includes(mode)||!Number.isSafeInteger(qty)||qty<min||qty>999||typeof unit!=="number"||!Number.isFinite(unit)||unit<=0)return null;
  const usd=Math.round(unit*qty*100)/100;
  return {unit,usd,bs:typeof rate==="number"&&Number.isFinite(rate)&&rate>0?Math.round(usd*rate*100)/100:null,min};
 }
 function message(sel,qty,p,fmt){
  return "Hola, deseo solicitar un perfume Layering de "+sel.selected.length+" fragancias (partes iguales de la esencia total).\n"+sel.selected.map((x,i)=>"Fragancia "+(i+1)+": "+x.nombre+" · aprox. "+fmt(sel.mix.parts[i])+" ml por frasco").join("\n")+"\nFrasco: "+sel.e.nombre+" ("+fmt(sel.e.ml)+" ml)\nCantidad: "+qty+" unidad(es)\nConcentración total: "+p+"% · "+fmt(sel.mix.essence)+" ml de esencia por frasco\nVehículo: "+fmt(sel.mix.vehicle)+" ml por frasco.\nPor favor confirmar preparación, compatibilidad, disponibilidad y cotización.";
 }
 if(typeof module==="object"&&module.exports){module.exports={formula,records,choice,message,totals};return;}
 const panel=document.querySelector("[data-layering]");if(!panel)return;
 const $=s=>panel.querySelector(s),dialog=document.getElementById("layering-screen"),picker=dialog.querySelector("[data-layer-picker]"),frameHost=dialog.querySelector("[data-layer-frame]"),pickerStatus=dialog.querySelector("[data-layer-picker-status]"),closeButton=dialog.querySelector("[data-layer-close]");
 const form=$("[data-layer-final]"),load=$("[data-layer-load]"),status=$("[data-layer-status]"),requestStatus=$("[data-layer-request-status]"),purity=$("#layer-purity"),purityLabel=$("#layer-purity-label"),quantity=$("#layer-qty"),quote=$("[data-layer-quote]"),result=$("[data-layer-result]"),fill=$("[data-layer-fill]"),readout=$("[data-layer-readout]"),amounts=$("[data-layer-amounts]");
 const slots=[...panel.querySelectorAll("[data-layer-slot]")],base=new URL(panel.dataset.catalogo);
 const selected=["","",""];let bottleId="",size=null,fragrances=[],bottles=[],confirmed=false,refreshing=null,submitting=false,guidePlayed=false,lastGuideAt=0,activePicker=null,pickerTimer=0,trigger=null,previousHash="",openedFromButton=false,pickerReturnScroll=0;
 let saleMode="detal",collapsedBottleId="";
 const bottleSummary=$("[data-layer-bottle-summary]"),bottleChange=$("[data-layer-change-bottle]");
 const guideText="En el layering eliges dos fragancias disponibles, o una tercera si lo deseas. Abre el catálogo, elige tus aromas, selecciona el frasco y mueve la barra de concentración. Mezclamos las esencias en partes iguales y enviamos tu solicitud al laboratorio.";
 let lastLayerPurity=null,layerVoiceTimer=null;
 const celebrationNodes=[document.getElementById("fireworksCanvas70"),document.getElementById("fito70Message")].filter(Boolean);
 const celebrationHomes=celebrationNodes.map(n=>({n,parent:n.parentNode,next:n.nextSibling}));
 function layerCelebrationHome(inside){if(typeof stopFitoCelebration==="function")stopFitoCelebration();for(const {n,parent,next} of celebrationHomes){if(inside)dialog.append(n);else parent.insertBefore(n,next&&next.parentNode===parent?next:null)}}
 function layerSay(t){if(typeof voiceGuideEnabled==="undefined"||!voiceGuideEnabled||typeof drainSpeechQueue!=="function"||typeof speechQueue==="undefined"||!("speechSynthesis" in window))return;const a=document.getElementById("fitoRecorded70");if(a&&!a.paused)return;speechQueue.push(t);drainSpeechQueue()}
 function layerPurityFeedback(force=false){if(!dialog.open||!completeFrag()||!selectedBottle())return;const p=Number(purity.value);if(p===lastLayerPurity&&!force)return;const entering=p===70&&lastLayerPurity!==70;lastLayerPurity=p;clearTimeout(layerVoiceTimer);if(p!==70&&typeof stopFitoCelebration==="function")stopFitoCelebration();if(entering||force&&p===70){if(typeof launchFireworks70==="function")launchFireworks70();}layerVoiceTimer=setTimeout(()=>{if(!dialog.open||Number(purity.value)!==p)return;const model=selectedBottle();if(!model||!completeFrag())return;const v=currentTotals(model,p,Number(quantity.value));if(typeof speakPurityGuide==="function")speakPurityGuide(p,saleMode==="mayor"?"Al mayor":"Al detal","Tu mezcla de "+currentIds().length+" fragancias en "+model.ml+" mililitros",v?formatUSD(v.unit)+" por frasco":"por confirmar",entering||force);},p===70?120:450)}
 function explain(manual=false){
  if(!manual&&guidePlayed)return;
  const note=$("[data-layer-voice-status]");
  // The existing calculator owns voice preferences, speech queue and music ducking.
  // Do not start a second synthesizer or interrupt the recorded recommendation.
  if(typeof voiceGuideEnabled==="undefined"||typeof drainSpeechQueue!=="function"||typeof speechQueue==="undefined"){
   if(manual)note.textContent="Puedes leer la explicación en esta sección.";return;
  }
  if(!voiceGuideEnabled){
   if(!manual)return;if(typeof toggleVoiceGuide==="function"){toggleVoiceGuide();note.textContent="Voz guía activada. Escucha las indicaciones al elegir tu mezcla.";}else {note.textContent="Voz guía no disponible.";return;}
  }
  const recorded=document.getElementById("fitoRecorded70");
  if(recorded&&!recorded.paused&&!recorded.ended){
   if(manual)note.textContent="Espera a que termine la recomendación del 70% y vuelve a tocar Escuchar.";return;
  }
  if(!("speechSynthesis" in window)){
   if(manual)note.textContent="Tu dispositivo no dispone de voz guía.";return;
  }
  if(Date.now()-lastGuideAt<12000)return;
  if(!speechQueue.includes(guideText))speechQueue.push(guideText);
  lastGuideAt=Date.now();
  drainSpeechQueue();guidePlayed=true;note.textContent="";
 }

 const fmt=n=>new Intl.NumberFormat("es-VE",{maximumFractionDigits:3}).format(n);
 function photoUrl(v){if(!v)return "";try{const u=new URL(v,base);return u.protocol==="https:"||(u.protocol==="http:"&&u.origin===location.origin)?u.href:""}catch{return ""}}
 function photo(item,placeholder){const im=photoUrl(item?.imagen),fallback=photoUrl(item?.imagenGrande);const ph=document.createElement("span");ph.className="layer-photo-placeholder";ph.textContent=placeholder;if(!im&&!fallback)return ph;const img=document.createElement("img");img.alt=item.nombre;img.loading="lazy";img.decoding="async";img.src=im||fallback;img.onerror=()=>{if(fallback&&img.src!==fallback)img.src=fallback;else img.replaceWith(ph)};return img}
 const currentIds=()=>selected.filter(Boolean);
 function sharedUnit(ml,p,mode){
  // Uses exactly the price engine, capacity interpolation and cost floor of the existing calculator.
  try{
   const key=ml+"ml",table=pricingData[mode];
   let row=table?.find(x=>x.p===p);
   if(!row||!Object.hasOwn(row,key))row=buildFitoPricing([key])[mode]?.find(x=>x.p===p);
   return hasFitoUnitPrice(row,key)?row[key]:null;
  }catch{return null}
 }
 function sharedRate(){return typeof bcvRate==="number"&&Number.isFinite(bcvRate)&&bcvRate>0?bcvRate:null}
 function currentTotals(model,p,q,mode=saleMode){return model?totals(sharedUnit(model.ml,p,mode),q,mode,sharedRate()):null}
 function syncPrice(value){
  $("[data-layer-usd]").textContent=value?formatUSD(value.usd):"—";
  $("[data-layer-bs]").textContent=value?formatBS(value.usd):"Bs. —";
  $("[data-layer-unit]").textContent=value?"Por frasco: "+formatUSD(value.unit)+" · "+formatBS(value.unit):"";
  $("[data-layer-rate]").textContent=sharedRate()?formatRateNum()+" Bs./USD":"Por confirmar";
  $("[data-layer-bcv-source]").textContent=typeof fitoBCVSource==="string"?fitoBCVSource:"Tasa central no confirmada";
  $("[data-layer-refresh-bcv]").disabled=typeof bcvPending!=="undefined"&&bcvPending;
 }
 function syncMusic(){
  const player=document.getElementById("customAudioPlayer"),on=typeof caribbeanMusicEnabled!=="undefined"&&caribbeanMusicEnabled;
  const m=$("[data-layer-music]");m.textContent=on?"Ⅱ Música: ON":"▶ Música: OFF";m.setAttribute("aria-pressed",String(on));
  $("[data-layer-track]").value=typeof currentMusicStyle==="string"?currentMusicStyle:"salsa";
  const existingVolume=document.getElementById("customAudioVolume");if(existingVolume)$("[data-layer-volume]").value=existingVolume.value;
  $("[data-layer-music-status]").textContent=on?(player&&!player.paused?"Música en reproducción":"Música activada · esperando reproducción"):"Música en pausa";
 }
 function syncMode(){quantity.min=saleMode==="mayor"?"6":"1";for(const b of panel.querySelectorAll("[data-layer-mode]"))b.setAttribute("aria-pressed",String(b.dataset.layerMode===saleMode));}
 function completeFrag(){return confirmed&&selected[0]&&selected[1]&&currentIds().every(id=>fragrances.some(x=>x.id===id&&x.disponible===true))}
 function selectedBottle(){return confirmed&&bottles.find(x=>x.id===bottleId&&x.disponible===true&&x.ml)}
 function renderSlots(){
  for(let i=0;i<slots.length;i++){
   const btn=slots[i],item=fragrances.find(x=>x.id===selected[i]),host=btn.querySelector("[data-layer-image]");
   btn.classList.toggle("layer-chosen",!!item);btn.querySelector("[data-layer-pick-name]").textContent=item?item.nombre+(confirmed?" · Disponible":" · Por confirmar"):i===2?"Añadir desde el catálogo":"Seleccionar en catálogo";
   host.replaceChildren(item?photo(item,"Perfume"):document.createTextNode(""));btn.disabled=!!submitting;
   btn.setAttribute("aria-label",(i===2?"Tercera fragancia opcional":i===0?"Primera fragancia":"Segunda fragancia")+(item?": "+item.nombre+". Cambiar desde el catálogo":". Abrir catálogo"));
  }
  $("[data-layer-remove]").hidden=!selected[2];
 }
 function guideLayerStep(target,focusTarget){
  if(!target||target.hidden)return;
  requestAnimationFrame(()=>{
   const head=dialog.querySelector(".layer-screen-bar"),offset=(head?.getBoundingClientRect().height||0)+12;
   const top=Math.max(0,target.getBoundingClientRect().top-dialog.getBoundingClientRect().top+dialog.scrollTop-offset);
   dialog.scrollTo({top,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches||document.body.classList.contains("fito-motion-off")?"auto":"smooth"});
   focusTarget?.focus({preventScroll:true});
  });
 }
 function confirmLayerBottle(id){
  if(submitting||!completeFrag()||!bottles.some(x=>x.id===id&&x.disponible===true&&x.ml))return;
  bottleId=id;collapsedBottleId=bottleSummary?id:"";renderBottles();update();layerPurityFeedback(true);
  guideLayerStep($(".layer-range"),purity);
 }
 if(bottleChange)bottleChange.addEventListener("click",()=>{
  if(submitting)return;
  collapsedBottleId="";renderBottles();update();guideLayerStep($("[data-layer-bottles]"),$("[data-layer-sizes] button[aria-pressed=true]"));
 });
 function renderBottles(){
  const section=$("[data-layer-bottles]"),model=selectedBottle(),ready=!!completeFrag(),closed=!!(ready&&model&&bottleSummary&&collapsedBottleId===model.id);
  if(!closed&&confirmed)collapsedBottleId="";
  section.hidden=!ready||closed;
  if(bottleSummary){bottleSummary.hidden=!closed;const name=$("[data-layer-bottle-summary-name]");if(name)name.textContent=model?model.nombre+" · "+fmt(model.ml)+" ml · Disponible":""}
  if(bottleChange)bottleChange.disabled=submitting;
  if(section.hidden)return;
  const sizes=[...new Set(bottles.filter(x=>x.ml).map(x=>x.ml))].sort((a,b)=>a-b);
  if(size===null||!sizes.includes(size)){const avail=bottles.find(x=>x.disponible&&x.ml);size=avail?.ml??sizes[0]??null}
  const sizeHost=$("[data-layer-sizes]"),grid=$("[data-layer-bottle-grid]"),other=$("[data-layer-other-bottles]"),otherGrid=$("[data-layer-bottle-other-grid]");
  sizeHost.replaceChildren();grid.replaceChildren();otherGrid.replaceChildren();
  const available=bottles.filter(x=>x.disponible===true&&x.ml);
  $("[data-layer-stock-summary]").textContent=available.length+" modelos disponibles de "+bottles.length+" publicados · los agotados son referencias para consultas desde 100 unidades.";
  for(const n of sizes){const btn=document.createElement("button");btn.type="button";const count=available.filter(x=>x.ml===n).length;const label=document.createElement("strong");label.textContent=n+" ml";const stock=document.createElement("span");stock.textContent=count?count+" disponible"+(count===1?"":"s"):"A consulta";stock.className=count?"layer-capacity-yes":"layer-capacity-no";btn.append(label,stock);btn.className="layer-size";btn.setAttribute("aria-pressed",String(n===size));btn.addEventListener("click",()=>{if(submitting)return;if(size!==n)bottleId="";size=n;collapsedBottleId="";const options=available.filter(x=>x.ml===n);if(options.length===1){confirmLayerBottle(options[0].id);return}renderBottles();update();guideLayerStep(grid)});sizeHost.append(btn)}
  function card(item,target){
   const outer=document.createElement("div");outer.className="layer-bottle-card "+(item.disponible&&item.ml?"layer-bottle-in-stock":"layer-bottle-out-of-stock");
   const btn=document.createElement("button");btn.type="button";btn.dataset.layerBottleId=item.id;btn.className="layer-bottle-option";btn.disabled=!item.disponible||!item.ml||!confirmed||submitting;btn.setAttribute("aria-pressed",String(item.id===bottleId));btn.setAttribute("aria-label",item.nombre+" · "+(item.disponible&&item.ml?"Disponible":"A consulta"));
   const label=document.createElement("strong");label.textContent=item.nombre;const badge=document.createElement("span");badge.className=item.disponible&&item.ml?"layer-stock-yes":"layer-stock-no";badge.textContent=item.disponible?(item.ml?"✓ DISPONIBLE":"CAPACIDAD POR CONFIRMAR"):"NO DISPONIBLE · A CONSULTA";
   btn.append(photo(item,item.ml?item.ml+" ml":"Frasco"),label,badge);btn.onclick=()=>confirmLayerBottle(item.id);outer.append(btn);
   const im=photoUrl(item.imagenGrande)||photoUrl(item.imagen);if(im){const zoom=document.createElement("button");zoom.type="button";zoom.textContent="Ampliar foto";zoom.className="text-link layer-bottle-zoom";zoom.addEventListener("click",()=>{const view=document.getElementById("layer-bottle-photo");view.querySelector("img").src=im;view.querySelector("img").alt=item.nombre;view.querySelector("strong").textContent=item.nombre;view.showModal()});outer.append(zoom)}if(!item.disponible||!item.ml){const link=document.createElement("a");link.className="layer-consult-link";link.target="_blank";link.rel="noopener noreferrer";link.textContent="Consultar desde 100 unidades";const url=new URL("https://wa.me/584123184756");const msg="Hola, quiero consultar un pedido especial de 100 unidades o más del frasco "+item.nombre+(item.ml?" ("+item.ml+" ml)":"")+". Mezcla Layering: "+currentIds().map(id=>fragrances.find(x=>x.id===id)?.nombre).filter(Boolean).join(" + ")+". ¿Pueden confirmar disponibilidad, precio y plazo?";url.searchParams.set("text",window.FitoReferidos?.message(msg,0,0)||msg);link.href=url.href;outer.append(link)}target.append(outer);
  }
  for(const x of bottles.filter(x=>x.ml===size).sort((a,b)=>Number(b.disponible)-Number(a.disponible)))card(x,grid);
  const others=bottles.filter(x=>x.ml===null);other.hidden=!others.length;if(other.open)for(const x of others)card(x,otherGrid);
  other.ontoggle=()=>{if(other.open&&!otherGrid.children.length)for(const x of others)card(x,otherGrid)};
  $("[data-layer-bottle-status]").textContent=selectedBottle()?"✓ Frasco elegido: "+selectedBottle().nombre:"Elige un frasco disponible.";
 }
 function update(){
  const p=Number(purity.value),qty=Number(quantity.value),ids=currentIds();
  const min=saleMode==="mayor"?6:1,validQty=Number.isSafeInteger(qty)&&qty>=min&&qty<=999,model=selectedBottle(),sel=completeFrag()&&model?choice(fragrances,bottles,ids,bottleId,p):null;
  const value=sel?currentTotals(model,p,qty):null;syncPrice(value);syncMode();
  form.hidden=!sel;result.hidden=!sel;quote.hidden=!sel||!validQty||!value;quote.disabled=submitting||!confirmed;purityLabel.textContent=p+"%";purity.style.setProperty("--fito-range-fill",((p-5)/95*100)+"%");fill.style.setProperty("--essence",p+"%");fill.style.setProperty("--parts",String(ids.length||2));fill.classList.toggle("layer-three",ids.length===3);$("[data-layer-70]").hidden=p!==70;
  if(!sel)return;
  const tech=typeof getPurityTech==="function"?getPurityTech(p):null;
  if($("[data-layer-panel-frags]")){
  $("[data-layer-panel-frags]").textContent=sel.selected.map(x=>x.nombre).join(" + ");
  $("[data-layer-panel-bottle]").textContent=model.nombre+" · "+fmt(model.ml)+" ml";
  $("[data-layer-panel-qty]").textContent=(saleMode==="mayor"?"Al mayor":"Al detal")+" · "+qty+" "+(qty===1?"unidad":"unidades");
  if(tech){$("[data-layer-brief]").innerHTML=tech.brief;$("[data-layer-care]").textContent=tech.shortCare;for(const field of ["balance","volatility","oiliness","care","summary"]){const el=$("[data-layer-tech-"+field+"]");if(el)el.textContent=tech[field]}}
  $("[data-layer-formula]").textContent=p===100?"Sin vehículo ni aditivos añadidos.":p===70?"15 años de experiencia · Feromonas según fórmula.":"Feromonas según fórmula.";
  }
  readout.textContent=fmt(model.ml)+" ml · "+p+"% de concentración total · "+ids.length+" esencias en partes iguales";
  amounts.replaceChildren();
  const values=[...sel.selected.map((x,i)=>[x.nombre,sel.mix.parts[i],ids.length===3]),["Vehículo",sel.mix.vehicle,false]];
  for(const [name,volume,approx] of values){const box=document.createElement("div"),label=document.createElement("span"),number=document.createElement("strong");label.textContent=name;number.textContent=(approx?"≈ ":"")+fmt(volume)+" ml";box.append(label,number);amounts.append(box)}
  if(!validQty)requestStatus.textContent="Indica entre "+min+" y 999 frascos.";
  else if(!value)requestStatus.textContent="Precio temporalmente no disponible: revisa la capacidad y el costo registrado.";
  else if(!submitting)requestStatus.textContent="";
 }
 function render(){renderSlots();renderBottles();update()}
 async function refreshStock(){
  if(refreshing)return refreshing;
  confirmed=false;load.disabled=true;status.textContent="Consultando existencias publicadas…";update();
  refreshing=(async()=>{
   const control=new AbortController(),timeout=setTimeout(()=>control.abort(),9000);
   try{
    const get=async file=>{const u=new URL(file,base);u.searchParams.set("v",String(Date.now()));const r=await fetch(u,{cache:"no-store",signal:control.signal,credentials:"omit"});if(!r.ok)throw Error("No disponible");return r.json()};
    const [f,e]=await Promise.all([get("fragancias.json"),get("envases.json")]);
    const nextF=records(f,"fragancias"),nextB=records(e,"envases");if(!nextF.length||!nextB.length)throw Error("Sin datos");
    fragrances=nextF;bottles=nextB;confirmed=true;
    let changed=false;
    for(let i=0;i<selected.length;i++)if(selected[i]&&!fragrances.some(x=>x.id===selected[i]&&x.disponible)){selected[i]="";changed=true}
    if(bottleId&&!bottles.some(x=>x.id===bottleId&&x.disponible&&x.ml)){bottleId="";changed=true}
    status.textContent=(changed?"Una selección dejó de estar disponible. Elige otra. · ":"")+fragrances.filter(x=>x.disponible).length+" fragancias disponibles en el catálogo.";
    return true;
   }catch{status.textContent="No se pudieron verificar las existencias. Actualiza el catálogo para continuar; no se admiten pedidos sin confirmación.";return false}
   finally{clearTimeout(timeout);load.disabled=false;refreshing=null;render()}
  })();
  return refreshing;
 }
 function closePicker(){
  if(!activePicker)return;
  const slot=activePicker.slot;activePicker=null;clearTimeout(pickerTimer);frameHost.replaceChildren();picker.hidden=true;panel.hidden=false;dialog.classList.remove("layer-picker-open");closeButton.textContent="← Volver a la calculadora";dialog.scrollTop=pickerReturnScroll;
  slots[slot-1]?.focus({preventScroll:true});
 }
 function openPicker(slot){
  if(activePicker||submitting||base.origin!==location.origin){if(base.origin!==location.origin)status.textContent="Abre la calculadora oficial para elegir fragancias.";return}
  const nonce=crypto.randomUUID?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
  const url=new URL(base);url.searchParams.set("layeringPick","1");url.searchParams.set("layerSlot",String(slot));url.searchParams.set("layerNonce",nonce);selected.forEach((id,i)=>{if(id&&i!==slot-1)url.searchParams.append("exclude",id)});
  const frame=document.createElement("iframe");frame.title="Catálogo de perfumes disponibles · fragancia "+slot;frame.setAttribute("sandbox","allow-scripts allow-same-origin");frame.referrerPolicy="same-origin";
  activePicker={slot,nonce,frame,accepting:false};pickerReturnScroll=dialog.scrollTop;
  panel.hidden=true;picker.hidden=false;dialog.classList.add("layer-picker-open");closeButton.textContent="← Volver a mi mezcla";pickerStatus.textContent="Abriendo el catálogo de perfumes…";pickerStatus.hidden=false;
  frame.src=window.FitoReferidos?.url(url.href)||url.href;frameHost.replaceChildren(frame);dialog.scrollTop=0;closeButton.focus({preventScroll:true});
  pickerTimer=setTimeout(()=>{if(activePicker?.nonce===nonce&&!pickerStatus.hidden)pickerStatus.textContent="Si el catálogo no se abre, vuelve a tu mezcla e inténtalo nuevamente.";},10000);
 }
 window.addEventListener("message",async event=>{
  const p=activePicker,d=event.data;
  if(!p||event.origin!==base.origin||event.source!==p.frame.contentWindow||!d||d.nonce!==p.nonce||d.slot!==p.slot)return;
  if(d.type==="fito-layer-ready"){pickerStatus.hidden=true;clearTimeout(pickerTimer);return}
  if(d.type!=="fito-layer-pick"||typeof d.id!=="string"||p.accepting)return;
  p.accepting=true;pickerStatus.hidden=false;pickerStatus.textContent="Verificando disponibilidad…";
  const ok=await refreshStock();if(activePicker!==p)return;
  const duplicate=selected.some((id,i)=>i!==p.slot-1&&id===d.id);
  if(!ok||duplicate||!fragrances.some(x=>x.id===d.id&&x.disponible===true)){p.accepting=false;pickerStatus.textContent=duplicate?"Esa fragancia ya está en tu mezcla. Elige otra.":"No se ha podido confirmar la disponibilidad de esa fragancia. Elige otra o reintenta.";return}
  selected[p.slot-1]=d.id;closePicker();render();status.textContent="✓ Fragancia "+p.slot+" elegida. "+fragrances.filter(x=>x.disponible).length+" disponibles.";
  if(p.slot===1&&!selected[1]){guideLayerStep(slots[1],slots[1]);layerSay("Perfecto. Ahora elige tu segunda fragancia.");}else if(completeFrag()){layerSay("Excelente mezcla. Puedes añadir una tercera fragancia o elegir tu frasco. Te recomendamos una concentración total del setenta por ciento.");if(p.slot===3){if(bottleSummary&&!bottleSummary.hidden)guideLayerStep($(".layer-range"),purity);else guideLayerStep($("[data-layer-bottles]"));}else guideLayerStep(slots[2],slots[2]);}
 });
 function openScreen(){if(!dialog.open){dialog.showModal();layerCelebrationHome(true);lastLayerPurity=null;guidePlayed=false;document.body.classList.add("layering-screen-open");dialog.scrollTop=0;syncMusic();refreshStock();if(typeof fetchBCVRate==="function")fetchBCVRate()}explain()}
 function stopScreen(){closePicker();clearTimeout(layerVoiceTimer);if(dialog.open){layerCelebrationHome(false);dialog.close();}document.body.classList.remove("layering-screen-open");if(typeof speechQueue!=="undefined"){const i=speechQueue.indexOf(guideText);if(i!==-1)speechQueue.splice(i,1)}if(trigger){trigger.focus({preventScroll:true});trigger=null}}
 function closeScreen(){if(activePicker){closePicker();return}stopScreen();if(location.hash==="#layering"){if(openedFromButton){openedFromButton=false;history.back()}else history.replaceState(history.state,"",location.pathname+location.search+previousHash)}}
 function syncScreen(){if(location.hash==="#layering")openScreen();else{stopScreen();openedFromButton=false}}
 for(const link of document.querySelectorAll('a[href="#layering"]'))link.addEventListener("click",event=>{event.preventDefault();trigger=link;if(location.hash!=="#layering"){previousHash=location.hash;openedFromButton=true;history.pushState(history.state,"","#layering")}openScreen()});
 const photoView=document.getElementById("layer-bottle-photo");photoView.querySelector("button").addEventListener("click",()=>photoView.close());
 closeButton.addEventListener("click",closeScreen);dialog.addEventListener("cancel",event=>{event.preventDefault();closeScreen()});window.addEventListener("hashchange",syncScreen);window.addEventListener("popstate",syncScreen);
 for(const btn of slots)btn.addEventListener("click",()=>openPicker(Number(btn.dataset.layerSlot)));
 $("[data-layer-remove]").addEventListener("click",()=>{selected[2]="";render()});$("[data-layer-voice]").addEventListener("click",()=>explain(true));load.addEventListener("click",refreshStock);
 for(const btn of panel.querySelectorAll("[data-layer-mode]"))btn.addEventListener("click",()=>{saleMode=btn.dataset.layerMode;if(Number(quantity.value)<(saleMode==="mayor"?6:1))quantity.value=saleMode==="mayor"?"6":"1";update()});
 $("[data-layer-music]").addEventListener("click",()=>{if(typeof toggleCaribbeanMusic==="function")toggleCaribbeanMusic();syncMusic()});
 $("[data-layer-track]").addEventListener("change",event=>{if(typeof setMusicStyle==="function")setMusicStyle(event.target.value);syncMusic()});
 $("[data-layer-volume]").addEventListener("input",event=>{const original=document.getElementById("customAudioVolume");if(original){original.value=event.target.value;if(typeof setAudioVolume==="function")setAudioVolume(original.value)}});
 document.addEventListener("fito-layer-audio-change",syncMusic);
 const musicPlayer=document.getElementById("customAudioPlayer");if(musicPlayer)for(const event of ["play","pause","ended","error"])musicPlayer.addEventListener(event,syncMusic);
 $("[data-layer-refresh-bcv]").addEventListener("click",async()=>{if(typeof fetchBCVRate!=="function")return;const button=$("[data-layer-refresh-bcv]");button.disabled=true;try{await fetchBCVRate(true)}finally{button.disabled=false;update()}});
 document.addEventListener("fito-layer-bcv-change",()=>{if(dialog.open)update()});
 form.addEventListener("input",update);form.addEventListener("change",update);purity.addEventListener("input",layerPurityFeedback.bind(null,false));purity.addEventListener("change",layerPurityFeedback.bind(null,false));
 for(const button of panel.querySelectorAll("[data-layer-purity]"))button.addEventListener("click",()=>{purity.value=button.dataset.layerPurity;update();layerPurityFeedback(Number(purity.value)===70)});
 form.addEventListener("submit",async event=>{
  event.preventDefault();if(submitting)return;const q=Number(quantity.value),p=Number(purity.value),ids=currentIds(),b=bottleId,mode=saleMode;
  if(!choice(fragrances,bottles,ids,b,p)||!confirmed||!currentTotals(selectedBottle(),p,q,mode))return;
  submitting=true;quote.disabled=true;requestStatus.textContent="Verificando existencias antes de preparar el mensaje…";
  const ok=await refreshStock();submitting=false;
  const sel=ok&&String(currentIds())===String(ids)&&bottleId===b?choice(fragrances,bottles,ids,b,p):null;
  render();
  const value=sel?currentTotals(sel.e,p,q,mode):null;
  if(!sel||!value||!dialog.open||Number(quantity.value)!==q||Number(purity.value)!==p||saleMode!==mode){requestStatus.textContent="Las existencias, el precio o tu selección cambiaron. Revisa la mezcla y vuelve a intentarlo.";return}
  const msg=message(sel,q,p,fmt)+"\n\nModalidad: "+(mode==="mayor"?"Al mayor":"Al detal")+"\nPrecio por frasco: "+formatUSD(value.unit)+"\nTotal estimado: "+formatUSD(value.usd)+" / "+formatBS(value.usd)+"\nTasa BCV: "+(sharedRate()?formatRateNum()+" Bs./USD · "+(typeof fitoBCVSource==="string"?fitoBCVSource:""):"Por confirmar al pagar");
  const url=new URL("https://wa.me/584123184756");url.searchParams.set("text",window.FitoReferidos?.message(msg,mode==="detal"?value.usd:0,mode==="mayor"?value.usd:0)||msg);location.assign(url.href);
 });
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&dialog.open&&!activePicker)refreshStock()});
 setInterval(()=>{if(!document.hidden&&dialog.open&&!activePicker&&!submitting)refreshStock()},60000);
 syncMusic();if(location.hash==="#layering")openScreen();else render();
})();
