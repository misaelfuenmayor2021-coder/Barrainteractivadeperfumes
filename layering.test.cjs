const assert=require("node:assert/strict");
const {formula,records,choice,message,totals}=require("./layering.js");
assert.deepEqual(formula(30,70,2),{essence:21,parts:[10.5,10.5],vehicle:9});
assert.deepEqual(formula(30,70,3),{essence:21,parts:[7,7,7],vehicle:9});
assert.equal(formula(30,70,4),null);assert.equal(formula(30,71,2),null);
for(const n of [2,3])for(const ml of [3,9,20,25,30,50,80,100])for(let p=5;p<=100;p+=5){
 const x=formula(ml,p,n);assert.equal(x.parts.length,n);assert.ok(Math.abs(x.parts.reduce((a,b)=>a+b,0)+x.vehicle-ml)<1e-9);
}
const f=records({fragancias:[{id:1,nombre:"Uno",disponible:true,imagen:"foto.webp"},{id:2,nombre:"Dos",disponible:true},{id:3,nombre:"Tres",disponible:true},{id:4,nombre:"No disponible",disponible:false},{id:5,nombre:"Inválida",disponible:"sí"}]},"fragancias");
const b=records({envases:[{id:"a",nombre:"Disponible",ml:30,disponible:true,imagen:"envase.webp"},{id:"b",nombre:"Agotado",ml:30,disponible:false},{id:"c",nombre:"Capacidad desconocida",ml:null,disponible:true}]},"envases");
assert.equal(f.length,4);assert.equal(f[0].disponible,true);assert.equal(b.length,3);
assert.equal(choice(f,b,["1","1"],"a",70),null);
assert.equal(choice(f,b,["1","4"],"a",70),null);
assert.equal(choice(f,b,["1","2","4"],"a",70),null);
assert.equal(choice(f,b,["1","2"],"b",70),null);
assert.equal(choice(f,b,["1","2"],"c",70),null);
assert.equal(choice(f,b,["1","2","3","4"],"a",70),null);
assert.equal(choice(f,b,["1"],"a",70),null);
const sel=choice(f,b,["1","2","3"],"a",70);assert.ok(sel);assert.deepEqual(sel.mix.parts,[7,7,7]);assert.match(message(sel,2,70,String),/Fragancia 3: Tres · aprox. 7 ml/);assert.match(message(sel,2,70,String),/Vehículo: 9 ml/);
assert.equal(choice(f,b,["1","2"],"a",70).mix.parts[0],10.5);
assert.equal(choice(f.map(x=>x.id==="2"?{...x,disponible:false}:x),b,["1","2","3"],"a",70),null);
console.log("PASS: mezclas 2/3, reparto exacto, duplicados y agotados bloqueados, capacidad válida, mensaje y cambios de inventario.");

assert.deepEqual(totals(15,2,"detal",949.22),{unit:15,usd:30,bs:28476.6,min:1});
assert.deepEqual(totals(8.25,6,"mayor",null),{unit:8.25,usd:49.5,bs:null,min:6});
assert.equal(totals(8.25,5,"mayor",949.22),null);
assert.equal(totals(null,1,"detal",949.22),null);
assert.equal(totals(15,1,"detal",0).bs,null);
console.log("PASS: precios unitarios, cantidad mínima, USD y tasa ausente sin inventar bolívares.");
