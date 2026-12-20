import test from 'node:test'
import assert from 'node:assert/strict'
import { createBurstHold, createPointerBurstHold } from '../src/burst-control.js'

test('canvas left press starts burst only after a hold, drag remains available, and tap stays a tap',()=>{
  const calls=[],timers=[]
  let now=0
  const control=createPointerBurstHold(value=>calls.push(value),{delay:250,setTimer(fn,delay){timers.push({fn,delay});return timers.length},clearTimer(id){timers[id-1]=null}})
  const event=(time,extra={})=>({button:0,pointerId:1,pointerType:'mouse',clientX:20,clientY:30,timeStamp:time,preventDefault(){},...extra})
  control.down(event(0))
  control.move(event(50,{clientX:70}))
  assert.equal(control.isActive(),false,'drag rotation alone is not a particle burst')
  now=250;timers[0].fn();assert.deepEqual(calls,[true])
  control.up(event(300,{clientX:90}))
  assert.deepEqual(calls,[true,false],'release gathers after a held drag')
  control.down(event(400));now=500;control.up(event(500))
  assert.deepEqual(calls,[true,false],'short press remains eligible for ordinary photo picking')
  control.down(event(600));now=850;timers[2].fn();control.cancel()
  assert.deepEqual(calls,[true,false,true,false],'cancel releases a long-held burst')
})

function harness(){
  const calls=[],control=createBurstHold(value=>calls.push(value)),captured=[]
  const event=(id=1,extra={})=>({pointerId:id,button:0,preventDefault(){},stopPropagation(){},currentTarget:{setPointerCapture:id=>captured.push(id)},...extra})
  return {calls,control,event,captured}
}

test('only the held button scatters, pointer release/leave/cancel safely gather',()=>{
  const {control,calls,event,captured}=harness()
  control.pointerDown(event());assert.deepEqual(calls,[true]);assert.deepEqual(captured,[1])
  control.pointerUp(event(2));assert.deepEqual(calls,[true])
  control.pointerUp(event());assert.deepEqual(calls,[true,false])
  control.pointerDown(event());control.pointerLeave(event());assert.equal(calls.at(-1),false)
  control.pointerDown(event());control.cancel();assert.equal(calls.at(-1),false)
  control.cancel();assert.deepEqual(calls.slice(-2),[true,false],'cancel is idempotent')
  control.pointerDown(event(2,{button:2}));assert.equal(calls.at(-1),false)
})

test('leaving the held button gathers even when pointer capture is active',()=>{
  const {control,calls,event}=harness()
  const capturedEvent=event(1,{currentTarget:{setPointerCapture(){},hasPointerCapture:()=>true}})
  control.pointerDown(capturedEvent)
  control.pointerLeave(capturedEvent)
  assert.deepEqual(calls,[true,false])
})

test('Space and Enter hold without key-repeat toggles; releasing or blur cancels',()=>{
  const {control,calls,event}=harness()
  control.keyDown(event(1,{key:' '}));control.keyDown(event(1,{key:' ',repeat:true}))
  assert.deepEqual(calls,[true]);control.keyUp(event(1,{key:' '}));assert.deepEqual(calls,[true,false])
  control.keyDown(event(1,{key:'Enter'}));control.cancel();assert.equal(calls.at(-1),false)
})
