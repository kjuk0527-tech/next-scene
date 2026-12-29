import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {similarity} from './films.ts'
const dir=mkdtempSync(join(tmpdir(),'scene-')),base='http://127.0.0.1:43819/api/'
function client(){
let cookie=''
async function call(action,d={},bad=false){
const r=await fetch(base+(action?'action':'state'),{method:action?'POST':'GET',headers:{cookie,'Content-Type':'application/json'},body:action?JSON.stringify({eid:1,action,...d}):undefined})
if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
const j=await r.json()
assert.equal(r.ok,!bad,action+' '+j.error)
return j}
return call}
test('REC-03',()=>assert.equal(similarity({likes:[1,2,3,4,5],genres:[1,2,3]},{likes:[1,2,6,7,8],genres:[1,2,4]}),36))
test('booking, restart, two rounds, private notes, vote and consent',async t=>{
let child
async function start(){child=spawn(process.execPath,['server.ts'],{env:{...process.env,PORT:'43819',SCENE_DIR:dir},stdio:['ignore','pipe','inherit']});await new Promise((r,j)=>{child.once('exit',j);child.stdout.once('data',r)})}
await start();t.after(()=>child.kill())
const clients=[]
for(const line of readFileSync(join(dir,'accounts.txt'),'utf8').trim().split('\n').slice(1)){
const [,email,password]=line.split(/\s+/),c=client();await c('login',{email,password});clients.push(c)}
const [admin,h,a,b,c,d]=clients
const reg=client();await reg('register',{email:'NEW@test.local',password:'test12345',terms:true,privacy:true,adult:true,year:1998,region:'Busan',name:'test'})
await reg('book',{eid:2,g:'A',wait:false},true)
for(const genre of ['드라마','로맨스','모험'])await reg('taste',{genre})
for(let f=0;f<5;f++)await reg('taste',{key:'likes',f})
await reg('book',{eid:2,g:'A',wait:false});await admin('approve',{eid:2,uid:7});await reg('pay',{eid:2});await reg('pay',{eid:2},true)
await admin('create',{title:'test',area:'test',address:'test',start:Date.now()+10*86400000,fee:0,cap:1,minimum:1,seconds:60})
let race=await Promise.allSettled([a,b].map(x=>x('book',{eid:3,g:'A',wait:false})))
assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
let w=race[0].status==='fulfilled'?a:b,l=w===a?b:a
await l('book',{eid:3,g:'A',wait:true});await w('cancel',{eid:3});await l('accept',{eid:3})
await new Promise(r=>{child.once('exit',r);child.kill()});await start()
assert.equal((await reg()).user.likes.length,5)
const event=async x=>(await x()).events.find(e=>e.id===1)
await a('close',{},true);await admin('close')
for(let uid=3;uid<=6;uid++)await h('checkin',{uid})
await h('start')
const cmd=async action=>h(action,{rev:(await event(h)).rev})
await cmd('pause');await cmd('resume')
for(let round=0;round<2;round++){
const peer=(await event(a)).partner.id
await a('note',{round,peer,version:0,body:'private'+round})
for(const x of [admin,h,c,d])assert(!JSON.stringify(await x()).includes('private'+round))
await cmd('finish');await cmd('next')}
assert.equal((await event(a)).candidates[1].note.body,'private1')
await a('vote',{picks:[4]},true);await a('vote',{picks:[5,6]});await c('vote',{picks:[3]});await d('vote',{picks:[]})
await cmd('publish')
assert.equal((await event(a)).results.length,1);assert.equal((await event(d)).results.length,0)
await a('consent',{uid:5,yes:true});assert.equal((await event(c)).results[0].card,null)
await c('consent',{uid:3,yes:true});assert((await event(a)).results[0].card)
await c('consent',{uid:3,yes:false});assert.equal((await event(a)).results[0].card,null)
await a('block',{uid:5});assert.equal((await event(c)).results.length,0)
})
