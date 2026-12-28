const assert=require("node:assert/strict");
const {formula,records,choice}=require("./layering.js");
assert.deepEqual(formula(30,70),{essence:21,first:10.5,second:10.5,vehicle:9});
assert.deepEqual(formula(3,5),{essence:.15,first:.075,second:.075,vehicle:2.85});
assert.deepEqual(formula(50,100),{essence:50,first:25,second:25,vehicle:0});
assert.equal(formula(30,4),null);assert.equal(formula(-1,70),null);assert.equal(formula(30,71),null);
const f=records({fragancias:[{id:1,nombre:"A",disponible:true},{id:2,nombre:"B",disponible:false},{id:3,nombre:"C",disponible:"yes"}]},"fragancias");
const b=records({envases:[{id:"bot",nombre:"30 ml",ml:30,disponible:true},{id:"bad",nombre:"Invalid",ml:0,disponible:true}]},"envases");
assert.equal(f.length,2);assert.equal(b.length,1);assert.equal(choice(f,b,"1","1","bot",70),null);assert.equal(choice(f,b,"1","2","bot",70).listed,false);
for(const ml of [3,9,20,25,30,50,80,100])for(let p=5;p<=100;p+=5){const m=formula(ml,p);assert.ok(Math.abs(m.first+m.second+m.vehicle-ml)<1e-9);assert.equal(m.first,m.second);}
console.log("PASS: reparto 50/50, conservación de volumen, barra 5–100, dos fragancias distintas, referencias y disponibilidad.");
// Voice integration never starts independent speech or modifies music; it shares the original queue.
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const els=new Map();
function make(sel){
 const e={value:sel==="#layer-purity"?"70":sel==="#layer-qty"?"1":"",textContent:"",hidden:false,style:{setProperty(){}},events:{},addEventListener(n,f){this.events[n]=f;}};
 return e;
}
function stub(sel){if(!els.has(sel))els.set(sel,make(sel));return els.get(sel);}
const panel={querySelector:stub,querySelectorAll:()=>[],dataset:{catalogo:"https://example.test/"}};
const anchor=make("anchor"),recorded={paused:true,ended:false},calls=[];
const dialog={open:false,querySelectorAll:()=>[],addEventListener(){},showModal(){this.open=true},close(){this.open=false}};
const location={hash:"",pathname:"/",search:""};
const window={speechSynthesis:{},addEventListener(){}};
const history={state:null,pushState(s,t,h){location.hash=h},back(){location.hash=""},replaceState(){}};
const ctx={document:{body:{classList:{add(){},remove(){}}},querySelector:()=>panel,querySelectorAll:()=>[anchor],getElementById:id=>id==="layering-screen"?dialog:recorded},window,location,history,voiceGuideEnabled:false,speechQueue:[],drainSpeechQueue:()=>calls.push("original queue"),Intl,Number,Date,URL};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,"layering.js"),"utf8"),ctx);
stub("[data-layer-voice]").events.click();
assert.match(stub("[data-layer-voice-status]").textContent,/Activa la voz/);
assert.equal(calls.length,0);ctx.voiceGuideEnabled=true;recorded.paused=false;
stub("[data-layer-voice]").events.click();assert.match(stub("[data-layer-voice-status]").textContent,/70%/);assert.equal(calls.length,0);
recorded.paused=true;anchor.events.click({preventDefault(){}});assert.equal(dialog.open,true);assert.equal(calls.length,1);assert.match(ctx.speechQueue[0],/dos fragancias/);anchor.events.click({preventDefault(){}});assert.equal(calls.length,1);
console.log("PASS: reutiliza voz guía existente, respeta voz apagada, no solapa el MP3 del 70%.");
