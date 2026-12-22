import assert from 'node:assert/strict'
import {grid,loadout,step,update} from './physics.mjs'
assert.deepEqual(loadout([9,9,9]),[2,2,1])
function run(kit,boost,steer=0){
 const cars=grid([{id:'test',kit}]),a=cars[0]
 let jumps=0
 for(let n=0;n<90/step&&!a.done;n++){
  const air=a.air
  update(cars,{test:{steer,boost:boost&&n*step%6<1.2}},n*step)
  if(air>.18&&!a.air)jumps++
  assert(a.wheels.every(s=>s>=-.24&&s<=.22))
  assert(Math.abs(a.x)<=7&&a.fuel>=0&&a.fuel<=1)
 }
 return {time:a.done,jumps}
}
const standard=run([2,2,1],false)
assert.equal(standard.jumps,3)
assert(standard.time>0)
assert(run([2,2,1],true).time<standard.time)
assert(run([3,1,1],false).time<run([1,1,1],false).time)
assert(run([2,2,1],false,1).time>standard.time)
console.log('Three landings, steering bounds, upgrades and boost verified')
