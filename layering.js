/* Layering: reproduce la lógica original 50/50 de las dos esencias.
   Solo referencias publicadas; no calcula precios, no descuenta stock y no escribe datos. */
(function(){
 "use strict";
 function formula(capacity,purity){
  if(!Number.isFinite(capacity)||capacity<=0||capacity>1000||!Number.isInteger(purity)||purity<5||purity>100||purity%5!==0)return null;
  const essence=capacity*purity/100;
  return {essence,first:essence/2,second:essence/2,vehicle:capacity-essence};
 }
 function records(payload,key){
  if(!Array.isArray(payload?.[key]))throw Error("Fuente no válida");
  return payload[key].filter(x=>x&&(typeof x.id==="number"||typeof x.id==="string")&&typeof x.nombre==="string"&&x.nombre.trim()&&x.nombre.length<=240&&typeof x.disponible==="boolean"&&(key!=="envases"||Number.isFinite(Number(x.ml))&&Number(x.ml)>0&&Number(x.ml)<=1000))
   .map(x=>({id:String(x.id),nombre:x.nombre,disponible:x.disponible,...(key==="envases"?{ml:Number(x.ml)}:{categoria:typeof x.categoria==="string"?x.categoria:""})}))
   .sort((a,b)=>Number(b.disponible)-Number(a.disponible)||a.nombre.localeCompare(b.nombre,"es"));
 }
 function choice(fragancias,envases,first,second,bottle,percent){
  const a=fragancias.find(x=>x.id===first),b=fragancias.find(x=>x.id===second),e=envases.find(x=>x.id===bottle);
  if(!a||!b||a.id===b.id||!e)return null;
  const mix=formula(e.ml,percent);
  return mix?{a,b,e,mix,listed:a.disponible&&b.disponible&&e.disponible}:null;
 }
 if(typeof module==="object"&&module.exports){module.exports={formula,records,choice};return;}
 const panel=document.querySelector("[data-layering]");if(!panel)return;
 const $=s=>panel.querySelector(s),form=$("form"),load=$("[data-layer-load]"),status=$("[data-layer-status]"),fields=$("[data-layer-fields]");
 const a=$("#layer-first"),b=$("#layer-second"),bottle=$("#layer-bottle"),purity=$("#layer-purity"),purityLabel=$("#layer-purity-label"),quantity=$("#layer-qty"),quote=$("[data-layer-quote]");
 const result=$("[data-layer-result]"),fill=$("[data-layer-fill]"),readout=$("[data-layer-readout]");
 let fragrances=[],bottles=[],guidePlayed=false,lastGuideAt=0;
 const guideText="En el layering eliges dos fragancias que te gustan. Selecciona tu frasco y la concentración total. Combinamos ambas esencias en partes iguales y enviamos tu solicitud al laboratorio.";
 function explain(manual=false){
  if(!manual&&guidePlayed)return;
  const note=$("[data-layer-voice-status]");
  // The existing calculator owns voice preferences, speech queue and music ducking.
  // Do not start a second synthesizer or interrupt the recorded recommendation.
  if(typeof voiceGuideEnabled==="undefined"||typeof drainSpeechQueue!=="function"||typeof speechQueue==="undefined"){
   if(manual)note.textContent="Puedes leer la explicación en esta sección.";return;
  }
  if(!voiceGuideEnabled){
   if(manual)note.textContent="Activa la voz guía en la calculadora para escuchar la explicación.";return;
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
 const lesson=$("[data-layer-voice]");
 lesson.addEventListener("click",()=>explain(true));
 // Separate mobile-friendly screen: preserve calculator DOM, cart and audio.
 const dialog=document.getElementById("layering-screen");
 const links=[...document.querySelectorAll('a[href="#layering"]')];
 let trigger=null,previousHash="",openedFromButton=false;
 function openScreen(){
  if(!dialog.open){dialog.showModal();document.body.classList.add("layering-screen-open");dialog.scrollTop=0;}
  explain();
 }
 function stopScreen(){
  if(dialog.open)dialog.close();
  document.body.classList.remove("layering-screen-open");
  // Remove only this lesson if it hasn't been spoken yet. Other existing audio stays intact.
  if(typeof speechQueue!=="undefined"){const pending=speechQueue.indexOf(guideText);if(pending!==-1)speechQueue.splice(pending,1);}
  if(trigger){trigger.focus({preventScroll:true});trigger=null;}
 }
 function closeScreen(){
  stopScreen();
  if(location.hash==="#layering"){
   if(openedFromButton){openedFromButton=false;history.back();}
   else history.replaceState(history.state,"",location.pathname+location.search+previousHash);
  }
 }
 function syncScreen(){if(location.hash==="#layering")openScreen();else{stopScreen();openedFromButton=false;}}
 for(const link of links)link.addEventListener("click",event=>{
  event.preventDefault();trigger=link;
  if(location.hash!=="#layering"){previousHash=location.hash;openedFromButton=true;history.pushState(history.state,"","#layering");}
  openScreen();
 });
 for(const button of dialog.querySelectorAll("[data-layer-close]"))button.addEventListener("click",closeScreen);
 dialog.addEventListener("cancel",event=>{event.preventDefault();closeScreen();});
 window.addEventListener("hashchange",syncScreen);
 window.addEventListener("popstate",syncScreen);
 if(location.hash==="#layering")openScreen();
 const fmt=n=>new Intl.NumberFormat("es-VE",{maximumFractionDigits:3}).format(n);
 const normalize=s=>String(s).normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
 function options(select,items,term=""){
  const current=select.value;
  const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Elige una opción";
  select.replaceChildren(placeholder);
  const filtered=items.filter(x=>x.id===current||normalize(x.nombre+" "+(x.categoria||"")).includes(normalize(term.trim())));
  for(const item of filtered){const opt=document.createElement("option");opt.value=item.id;opt.textContent=item.nombre+(item.disponible?" · Disponible en catálogo":" · Consulta");select.append(opt);}
  if(filtered.some(x=>x.id===current))select.value=current;
 }
 function update(){
  const p=Number(purity.value);purityLabel.textContent=p+"%";fill.style.setProperty("--essence",p+"%");$("[data-layer-70]").hidden=p!==70;
  const model=bottles.find(x=>x.id===bottle.value),v=model?formula(model.ml,p):null;
  for(const [key,val] of [["first",v?.first],["second",v?.second],["vehicle",v?.vehicle]])$("[data-layer-"+key+"]").textContent=v?fmt(val)+" ml":"—";
  result.hidden=!v;
  if(v)readout.textContent="Capacidad "+fmt(model.ml)+" ml · "+p+"% de esencias totales";
  const qty=Number(quantity.value);const validQty=Number.isSafeInteger(qty)&&qty>=1&&qty<=999;
  const sel=validQty?choice(fragrances,bottles,a.value,b.value,bottle.value,p):null;
  quote.hidden=!sel;
  if(!validQty){status.textContent="Indica una cantidad válida de 1 a 999 frascos.";}
  else if(a.value&&b.value&&a.value===b.value){status.textContent="Selecciona dos fragancias diferentes.";}
  else if(sel){
   status.textContent="Selección lista. "+(sel.listed?"Las tres referencias figuran disponibles; confirma existencias y cotización con nosotros.":"Una o más referencias requieren consulta de disponibilidad.")+" No se han reservado materiales.";
   const msg="Hola, deseo solicitar la preparación de un perfume Layering (50/50 de la esencia total).\nPrimera fragancia: "+sel.a.nombre+"\nSegunda fragancia: "+sel.b.nombre+"\nFrasco: "+sel.e.nombre+" ("+fmt(sel.e.ml)+" ml)\nCantidad: "+qty+" unidad(es)\nConcentración: "+p+"%\nEsencia 1: "+fmt(sel.mix.first)+" ml; esencia 2: "+fmt(sel.mix.second)+" ml; vehículo: "+fmt(sel.mix.vehicle)+" ml por frasco.\nPor favor confirmar preparación, disponibilidad y cotización.";
   const url=new URL("https://wa.me/584123184756");url.searchParams.set("text",window.FitoReferidos?.message(msg)||msg);quote.href=url.href;
  }else if(fragrances.length)status.textContent="Elige dos fragancias diferentes y un frasco para consultar tu combinación.";
 }
 load.addEventListener("click",async()=>{
  explain();load.disabled=true;status.textContent="Consultando catálogo y envases publicados…";
  fields.hidden=true;quote.hidden=true;result.hidden=true;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{
   const base=panel.dataset.catalogo;
   const get=async file=>{const u=new URL(file,base);u.searchParams.set("v",String(Math.floor(Date.now()/60000)));const r=await fetch(u,{cache:"no-store",signal:controller.signal,credentials:"omit"});if(!r.ok)throw Error("Fuente no disponible");return r.json();};
   const [f,e]=await Promise.all([get("fragancias.json"),get("envases.json")]);
   fragrances=records(f,"fragancias");bottles=records(e,"envases");
   if(!fragrances.length||!bottles.length)throw Error("Sin referencias");
   options(a,fragrances,$("#layer-first-search").value);options(b,fragrances,$("#layer-second-search").value);options(bottle,bottles);
   fields.hidden=false;load.textContent="Actualizar catálogo";update();
  }catch{fragrances=[];bottles=[];status.textContent="No pudimos leer el catálogo. Abre el catálogo completo o consulta directamente con nosotros.";load.textContent="Reintentar";}
  finally{clearTimeout(timer);load.disabled=false;}
 });
 for(const [search,select] of [[$("#layer-first-search"),a],[$("#layer-second-search"),b]])search.addEventListener("input",()=>{options(select,fragrances,search.value);update();});
 form.addEventListener("input",update);form.addEventListener("change",update);form.addEventListener("submit",e=>e.preventDefault());
 for(const button of panel.querySelectorAll("[data-layer-purity]"))button.addEventListener("click",()=>{purity.value=button.dataset.layerPurity;update();});
 quote.addEventListener("click",event=>{update();if(quote.hidden)event.preventDefault();});update();
})();
