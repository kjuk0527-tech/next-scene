import express from 'express'
import {DatabaseSync} from 'node:sqlite'
import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {films,genres} from './films.ts'
const app=express(),port=Number(process.env.PORT||4317),dir=process.env.SCENE_DIR||join(process.env.LOCALAPPDATA||'.','NextScene','data')
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync(join(dir,'app.sqlite'))
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password TEXT,role TEXT,profile TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,data TEXT);
CREATE TABLE IF NOT EXISTS notes(eid INTEGER,round INTEGER,uid INTEGER,peer INTEGER,body TEXT,heart INTEGER,version INTEGER,PRIMARY KEY(eid,round,uid));
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,uid INTEGER,action TEXT,eid INTEGER,at INTEGER);`)
const one=(sql,...p)=>db.prepare(sql).get(...p) as any,run=(sql,...p)=>db.prepare(sql).run(...p),all=(sql,...p)=>db.prepare(sql).all(...p) as any[]
const rnd=()=>randomBytes(24).toString('hex'),hash=s=>createHash('sha256').update(s).digest('hex'),pw=(s,salt=rnd())=>salt+':'+scryptSync(s,salt,64).toString('hex')
function check(cond,msg='접근 권한이 없거나 상태가 변경됐습니다.'){if(!cond)throw Error(msg)}
function user(id){const r=one('select id,email,role,profile from users where id=?',id);return r&&{...r,...JSON.parse(r.profile),profile:undefined}}
const profile=(id,data)=>run('update users set profile=? where id=?',JSON.stringify(data),id)
function create(email,password,name,role='member',extra={}){
check(!one('select id from users where email=?',email),'이미 등록된 이메일입니다.')
return Number(run('insert into users(email,password,role,profile) values(?,?,?,?)',email,pw(password),role,JSON.stringify({name,year:2000,region:'부산',genres:[],likes:[],ratings:{},seen:[],wish:[],best:[],shared:[],blocked:[],...extra})).lastInsertRowid)}
function save(e){e.rev++;run('update events set data=? where id=?',JSON.stringify(e),e.id)}
function newEvent(params){const id=Number(run("insert into events(data) values('{}')").lastInsertRowid)
return {id,rev:0,stage:'모집',book:{},votes:{},matches:[],reports:[],round:0,rounds:[],...params}}
const min=60000,day=min*1440
if(!one('select id from users limit 1')){
db.exec('begin immediate')
let accounts='다음장면 · 실습 계정 / 이메일 · 비밀번호\n'
for(const [i,name] of ['관리자','진행자','가람','나래','은하','하늘'].entries()){
const email=['admin','host','a1','a2','b1','b2'][i]+'@scene.test',password=rnd().slice(0,14)
create(email,password,name,i===0?'admin':i===1?'host':'member',{genres:genres.slice(0,3),likes:[0,1,2,3,4+i],shared:[0,1]})
accounts+=name+'  '+email+'  '+password+'\n'}
const defaults={host:2,area:'부산 서면',address:'필름 카페 2층 (가상)',start:Date.now()+day*7,fee:30000,cap:8,minimum:6,seconds:600,title:'서면 시네마 라운지'}
const demo=newEvent({...defaults,title:'첫 장면 · 현장 실습',start:Date.now()+day*2,cap:2,minimum:2,seconds:60,fee:0})
for(const uid of [3,4,5,6])demo.book[uid]={uid,g:uid<5?'A':'B',status:'확정',at:Date.now(),paid:0}
save(demo);save(newEvent(defaults))
writeFileSync(join(dir,'accounts.txt'),accounts);db.exec('commit')}
const list=()=>all('select * from events order by id desc').map(r=>JSON.parse(r.data))
const active=b=>b&&['검토','결제 대기','확정','제안'].includes(b.status)
const bookings=e=>Object.values(e.book) as any[],count=(e,g)=>bookings(e).filter(b=>active(b)&&b.g===g).length
const cutoff=e=>e.start-day
const blocked=(a,b)=>user(a).blocked.includes(b)||user(b).blocked.includes(a)
function expire(e,now){
if(e.stage==='모집'){
for(const b of bookings(e))if((b.until<=now&&['제안','결제 대기'].includes(b.status))||(now>=cutoff(e)&&['검토','대기','제안','결제 대기'].includes(b.status)))b.status='만료'
if(now>=cutoff(e)){e.stage=['A','B'].every(g=>count(e,g)>=e.minimum)?'마감':'취소';if(e.stage==='취소')cancel(e)}
else for(const g of ['A','B'])for(const b of bookings(e).filter(b=>b.g===g&&b.status==='대기').sort((a,b)=>a.at-b.at)){if(count(e,g)>=e.cap)break;b.status='제안';b.until=Math.min(now+30*min,cutoff(e))}
}
if(e.stage==='대화'&&now>=e.until)e.stage='전환 대기'
if(e.stage==='투표'&&now>=e.until)publish(e,now)
if(e.published&&now-e.published>=day&&!e.cleaned){run('delete from notes where eid=?',e.id);e.cleaned=true}
if(e.published&&now-e.published>=7*day){e.matches=[];e.votes={};e.stage='종료'}
}
function cancel(e){e.stage='취소';for(const b of bookings(e)){if(b.paid)b.refund='환불 완료';b.status='취소'}run('delete from notes where eid=?',e.id)}
function participants(e){return bookings(e).filter(b=>b.status==='확정'&&b.here)}
function pair(e,id,r=e.round){return e.rounds[r]?.find(p=>p.ids.includes(id))}
function peer(p,id){return p?.ids.find(x=>x!==id)}
function eligible(e,id){return e.rounds.flat().filter(p=>p.done&&!p.skip&&p.ids.includes(id)).map(p=>peer(p,id)).filter(x=>x&&e.book[x].here&&!blocked(x,id)&&e.book[id].here)}
function publish(e,now){
e.stage='발표';e.published=now
for(const {uid} of participants(e))for(const x of e.votes[uid]||[])if(x>uid&&e.votes[x]?.includes(uid)&&eligible(e,uid).includes(x))e.matches.push({ids:[uid,x],yes:[]})
}
function allowed(e,m,id){return m.ids.includes(id)&&!m.hidden&&!blocked(...m.ids)&&!e.reports.some(r=>!r.closed&&m.ids.every(x=>r.ids.includes(x)))}
function snapshot(e,u){
const id=u?.id,b=e.book[id],admin=u?.role==='admin',host=u?.role==='host'&&e.host===id
const {title,area,start,fee,seconds,stage,cap,minimum,rev,round,until}=e
const out:any={title,area,start,fee,seconds,stage,cap,minimum,rev,round,until,id:e.id,total:e.rounds.length,free:['A','B'].map(g=>cap-count(e,g)),mine:b}
if(admin||host||b?.status==='확정')out.address=e.address
if(admin||host){
out.roster=bookings(e).filter(x=>admin||x.status==='확정').map(x=>admin?{...x,name:user(x.uid).name}:{uid:x.uid,g:x.g,here:x.here,name:user(x.uid).name})
out.submitted=Object.keys(e.votes).length
if(host){out.tables=e.rounds[round]?.map(p=>p.skip?[]:p.ids);out.help=e.help}
if(admin){out.reports=e.reports;out.pairs=e.matches.length;out.connected=new Set(e.matches.flatMap(m=>m.ids)).size}
}
if(b?.here&&b.status==='확정'){
const p=pair(e,id),x=peer(p,id)
if(['대화','정지','전환 대기'].includes(stage)&&p){
out.seat=p.seat
if(!p.skip&&x&&!blocked(x,id)){
const v=user(x)
out.partner={id:x,name:e.book[x].name,common:u.shared.filter(f=>v.shared.includes(f))}
out.note=one('select body,heart,version from notes where eid=? and round=? and uid=?',e.id,round,id)
}}
if(stage==='투표'){out.candidates=eligible(e,id).map(x=>({id:x,name:e.book[x].name,note:one('select body,heart from notes where eid=? and uid=? and peer=?',e.id,id,x)}));out.vote=e.votes[id]}
if(stage==='발표')out.results=e.matches.filter(m=>allowed(e,m,id)).map(m=>{const x=peer(m,id);return {id:x,name:e.book[x].name,yes:m.yes.includes(id),card:m.yes.length===2?'DEMO-'+e.id+'-'+x:null}})
}
return out}
const streams=new Set<any>()
function blast(){for(const r of streams)r.write('data: update\n\n')}
function tick(){let changed=false;for(const e of list()){const before=JSON.stringify(e);expire(e,Date.now());if(before!==JSON.stringify(e)){save(e);changed=true}}if(changed)blast()}
setInterval(tick,1000).unref()
app.use(express.json({limit:'32kb'}))
app.use('/api',(req:any,res,next)=>{res.set('Cache-Control','no-store')
if(req.method==='POST'&&(!req.is('application/json')||req.get('origin')&&new URL(req.get('origin')).host!==req.get('host')))return res.sendStatus(403)
const token=req.headers.cookie?.match(/(?:^|; )scene=([a-f0-9]+)/)?.[1]||''
req.token=hash(token);req.u=user(one('select uid from sessions where token=? and expires>?',req.token,Date.now())?.uid||0)
next()})
app.get('/api/live',(req,res)=>{res.set({'Content-Type':'text/event-stream',Connection:'keep-alive'});res.write('data: ready\n\n');streams.add(res);res.on('close',()=>streams.delete(res))})
app.get('/api/state',(req:any,res)=>{tick();const u=req.u;res.json({user:u,now:Date.now(),events:list().filter(e=>u?.role!=='host'||u.id===e.host).map(e=>snapshot(e,u)),audit:u?.role==='admin'?all('select * from audit order by id desc limit 10'):[]})})
function act(req,res){
const d=req.body,a=d.action,u=req.u,id=u?.id,now=Date.now()
if(a==='login'||a==='register'){
const email=String(d.email).trim().toLowerCase()
check(typeof d.password==='string'&&d.password.length>=8&&d.password.length<=128&&/^\S+@\S+\.\S+$/.test(email),'이메일과 비밀번호(8~128자)를 확인하세요.')
if(a==='register'){
check(d.name?.trim()&&d.name.length<=15&&d.adult&&d.terms&&d.privacy&&d.year>=1900&&d.year<=new Date().getFullYear()-19&&d.region?.trim(),'성인 확인과 필수 항목을 확인하세요.')
create(email,d.password,d.name.trim(),'member',{year:d.year,region:d.region})}
const r=one('select * from users where email=?',email),salt=r?.password.split(':')[0]||rnd(),encoded=pw(d.password,salt)
check(r&&timingSafeEqual(Buffer.from(encoded),Buffer.from(r.password)),'로그인 정보를 확인하세요.')
const token=rnd();run('delete from sessions where token=? or expires<=?',req.token,now);run('insert into sessions values(?,?,?)',hash(token),r.id,now+day)
res.cookie('scene',token,{httpOnly:true,sameSite:'strict',maxAge:day});return}
if(a==='logout'){run('delete from sessions where token=?',req.token);res.clearCookie('scene');return}
check(u,'로그인이 필요합니다.')
if(a==='taste'){
check(u.role==='member')
const {email,role,id:uid,profile:_,...data}=u
if(d.genre){check(genres.includes(d.genre));toggle(data.genres,d.genre)}
else if(d.freq){data.freq=[String(d.freq).slice(0,20)]}
else{check(Number.isInteger(d.f)&&films[d.f])
if(d.key==='ratings'){check(Number.isInteger(d.value*2)&&d.value>=0&&d.value<=5);data.ratings[d.f]=d.value}
else{check(['likes','seen','wish','best','shared'].includes(d.key))
if(['shared','best'].includes(d.key))check(data.likes.includes(d.f),'먼저 좋아하는 영화로 등록하세요.')
toggle(data[d.key],d.f);check(data.best.length<=5,'인생 영화는 5편까지 등록해요.')
for(const k of ['shared','best'])data[k]=data[k].filter(f=>data.likes.includes(f))}}
profile(id,data);return}
if(a==='create'){
check(u.role==='admin'&&d.title?.trim()&&d.area?.trim()&&d.address?.trim()&&d.start>now+day&&[d.cap,d.minimum,d.fee,d.seconds].every(Number.isInteger)&&d.cap>=d.minimum&&d.minimum>=1&&d.cap<=24&&d.seconds>=10&&d.fee>=0,'시간·정원·참가비를 확인하세요.')
save(newEvent({title:d.title,area:d.area,address:d.address,cap:d.cap,minimum:d.minimum,fee:d.fee,start:d.start,seconds:d.seconds,host:2}));return}
const events=list(),e=events.find(x=>x.id===d.eid);check(e)
const b=e.book[id],target=e.book[d.uid],admin=u.role==='admin',host=u.role==='host'&&id===e.host
const conflict=uid=>events.some(v=>v.id!==e.id&&v.book[uid]?.status==='확정'&&v.start<end(e)&&e.start<end(v))
const ready=(v)=>v.likes.length>=5&&v.genres.length>=3
function confirm(x){check(!conflict(x.uid),'이미 확정된 일정과 겹쳐요.');x.status='확정';x.paid=e.fee}
if(a==='book'){
check(u.role==='member'&&['A','B'].includes(d.g)&&e.stage==='모집'&&now<cutoff(e)&&!active(b)&&b?.status!=='대기'&&!conflict(id),'신청 가능 기간과 중복 신청을 확인하세요.')
check(ready(u),'장르 3개와 좋아하는 영화 5편을 먼저 등록하세요.')
const full=count(e,d.g)>=e.cap;check(full===d.wait,'잔여석이 변경됐습니다. 다시 선택하세요.')
e.book[id]={uid:id,g:d.g,status:full?'대기':'검토',at:now,paid:0}
}else if(a==='accept'){
check(b?.status==='제안'&&b.until>now&&ready(u)&&!conflict(id));b.status='검토';delete b.until
}else if(a==='cancel'){
check(b&&(active(b)||b.status==='대기')&&['모집','마감'].includes(e.stage)&&now<e.start)
b.status='취소';if(b.paid)b.refund=now<=cutoff(e)?'환불 완료':'환불 검토'
}else if(a==='approve'||a==='reject'){
check(admin&&target?.status==='검토'&&e.stage==='모집'&&now<cutoff(e))
if(a==='reject'){target.status='반려';target.reason=d.reason||'조건 미충족'}
else{check(!conflict(target.uid));if(e.fee){target.status='결제 대기';target.until=Math.min(now+120*min,cutoff(e))}else confirm(target)}
}else if(a==='refund'){check(admin&&target?.refund==='환불 검토');target.refund='환불 완료'
}else if(a==='pay'){check(b?.status==='결제 대기'&&b.until>now);confirm(b)
}else if(a==='cancelEvent'){check(admin&&['모집','마감'].includes(e.stage));cancel(e)
}else if(a==='close'){check(admin&&e.stage==='모집'&&bookings(e).every(x=>!['검토','결제 대기','제안','대기'].includes(x.status)),'대기·검토·결제 중인 신청을 먼저 처리하세요.');e.stage='마감'
}else if(a==='checkin'){check(host&&e.stage==='마감'&&target?.status==='확정');target.here=!target.here
}else if(a==='start'){
check(host&&e.stage==='마감')
const [A,B]=['A','B'].map(g=>participants(e).filter(x=>x.g===g).map(x=>{x.name=user(x.uid).name;return x.uid}))
check(Math.min(A.length,B.length)>=e.minimum,'그룹별 최소 인원을 확인하세요.')
const n=Math.max(A.length,B.length)
e.rounds=Array.from({length:n},(_,r)=>Array.from({length:n},(_,i)=>{const ids=[A[i],B[(i+r)%n]].filter(Boolean);return {ids,seat:i+1,skip:ids.length!==2||blocked(ids[0],ids[1])}}))
e.stage='대화';e.until=now+e.seconds*1000
}else if(['pause','resume','finish','next','publish'].includes(a)){
check(host&&d.rev===e.rev,'진행 상태가 바뀌었습니다. 다시 확인하세요.')
if(a==='pause'){check(e.stage==='대화');e.left=Math.max(0,e.until-now);e.stage='정지'}
if(a==='resume'){check(e.stage==='정지');e.stage='대화';e.until=now+e.left;e.help=null}
if(a==='finish'){check(e.stage==='대화');e.stage='전환 대기';e.until=now}
if(a==='next'){check(e.stage==='전환 대기');for(const p of e.rounds[e.round])p.done=!p.skip
if(e.round+1===e.rounds.length){e.stage='투표';e.until=now+10*min}
else{e.round++;e.stage='대화';e.until=now+e.seconds*1000}}
if(a==='publish'){check(e.stage==='투표');publish(e,now)}
}else if(a==='leave'){check(host&&target?.here&&['정지','대화','전환 대기'].includes(e.stage));target.here=false
for(const p of e.rounds.flat())if(!p.done&&p.ids.includes(target.uid))p.skip=true
}else if(a==='note'){
const p=pair(e,id,d.round)
check(b?.here&&Number.isInteger(d.round)&&d.round<=e.round&&p&&!p.skip&&peer(p,id)===d.peer&&['대화','정지','전환 대기','투표'].includes(e.stage)&&typeof d.body==='string'&&d.body.length<=300)
const current=one('select version from notes where eid=? and round=? and uid=?',e.id,d.round,id)
check((current?.version||0)===d.version,'메모가 다른 화면에서 수정됐습니다. 다시 확인하세요.')
run('insert or replace into notes values(?,?,?,?,?,?,?)',e.id,d.round,id,d.peer,d.body,+!!d.heart,d.version+1);return
}else if(a==='vote'){
check(b?.here&&e.stage==='투표'&&now<e.until&&Array.isArray(d.picks)&&d.picks.length<=3&&new Set(d.picks).size===d.picks.length&&d.picks.every(x=>eligible(e,id).includes(x)))
e.votes[id]=d.picks
}else if(a==='consent'){
const m=e.matches.find(m=>m.ids.includes(id)&&peer(m,id)===d.uid)
check(e.stage==='발표'&&m&&allowed(e,m,id));m.yes=m.yes.filter(x=>x!==id);if(d.yes)m.yes.push(id)
}else if(a==='report'||a==='block'){
check(b?.here&&target?.here&&id!==d.uid&&e.rounds.slice(0,e.round+1).flat().some(p=>p.ids.includes(id)&&p.ids.includes(d.uid)))
if(a==='report')e.reports.push({ids:[id,d.uid],reason:String(d.reason||'도움 요청').slice(0,200)})
else{const data=JSON.parse(one('select profile from users where id=?',id).profile);data.blocked.push(d.uid);profile(id,data)}
if(pair(e,id)?.ids.includes(d.uid)&&['대화','정지','전환 대기'].includes(e.stage)){pair(e,id).skip=true;e.help=pair(e,id).seat;if(e.stage==='대화'){e.left=e.until-now;e.stage='정지'}}
}else if(a==='resolve'){check(admin&&e.reports[d.index]);e.reports[d.index].closed=true}
else check(false)
if(admin||host)run('insert into audit(uid,action,eid,at) values(?,?,?,?)',id,a,e.id,now)
expire(e,now);save(e)}
function end(e){return e.start+(30+e.cap-1)*min+e.seconds*1000*e.cap}
function toggle(arr,v){if(arr.includes(v))arr.splice(arr.indexOf(v),1);else arr.push(v)}
app.post('/api/action',(req,res)=>{
tick();db.exec('BEGIN IMMEDIATE')
try{act(req,res);db.exec('COMMIT');res.json({ok:true});if(req.body.action!=='note')blast()}
catch(err){db.exec('ROLLBACK');res.status(400).json({error:/[가-힣]/.test(err.message)?err.message:'요청 내용을 확인하세요.'})}})
app.use(express.static('dist'))
app.listen(port,process.env.LAN==='1'?'0.0.0.0':'127.0.0.1',()=>console.log('http://127.0.0.1:'+port,dir))
