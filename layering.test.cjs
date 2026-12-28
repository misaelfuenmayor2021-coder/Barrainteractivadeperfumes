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
