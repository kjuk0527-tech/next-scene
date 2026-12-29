import React,{useEffect,useState as S,useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {genres,films} from './films'
import './style.css'
const date=t=>new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false})
const money=n=>n?n.toLocaleString()+'원':'무료'
const api=async action=>{const r=await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action)});const v=await r.json();if(!r.ok)throw Error(v.error)}
function Timer({end,offset}){
const [t,set]=S(Date.now());useEffect(()=>{let h=setInterval(()=>set(Date.now()),250);return()=>clearInterval(h)},[])
let n=Math.max(0,Math.ceil((end-t-offset)/1000));return <div className="clock">{Math.floor(n/60)}:{String(n%60).padStart(2,'0')}</div>}
function Note({e,refresh}){
const [body,set]=S(e.note?.body||''),[heart,mark]=S(!!e.note?.heart),[msg,status]=S('본인에게만 표시됩니다.')
const data=useRef({version:e.note?.version||0,dirty:false,busy:false,body,heart,timer:0}).current
async function save(){if(!data.dirty||data.busy)return;data.busy=true;data.dirty=false
try{await api({action:'note',eid:e.id,peer:e.partner.id,round:e.round,version:data.version,body:data.body,heart:data.heart});data.version++;status('저장 완료');refresh()}
catch(err){status('저장 실패 · '+err.message);data.busy=false;return}
data.busy=false;if(data.dirty)save()}
function change(text,h){set(text);mark(h);status('저장 중…');Object.assign(data,{body:text,heart:h,dirty:true});clearTimeout(data.timer);data.timer=setTimeout(save,400)}
useEffect(()=>()=>{clearTimeout(data.timer);save()},[])
return <div className="paper"><div className="cap">PRIVATE NOTE · {e.partner.name}</div><label>나만의 메모<textarea maxLength={300} value={body} onChange={v=>change(v.target.value,heart)} onBlur={save}/></label><small>{msg}</small><label><input type="checkbox" checked={heart} onChange={()=>change(body,!heart)}/> 임시 하트 · 최종 투표와 별개</label></div>}
function Vote({e,act}){
const [p,set]=S(e.vote||[])
return <div className="box"><h2>다시 만나고 싶은 사람</h2>최대 3명 · {date(e.until)} 마감
{e.candidates?.map(x=><div key={x.id} className="line"><label><input type="checkbox" checked={p.includes(x.id)} onChange={()=>set(p.includes(x.id)?p.filter(y=>y!==x.id):[...p,x.id].slice(0,3))}/> {x.name}</label><details><summary>내 메모 보기</summary><div className="saved">{x.note?.heart?'♥ ':''}{x.note?.body||'기록 없음'}</div></details></div>)}
<button className="cta" disabled={!p.length} onClick={()=>act('vote',{picks:p})}>{p.length}명 선택 제출</button><button className="cta outline" onClick={()=>{set([]);act('vote',{picks:[]})}}>아무도 선택하지 않기</button><p>{e.vote?'제출 완료 · '+e.vote.length+'명 선택 · 마감 전 수정 가능':'미제출'}</p></div>}
function App(){
const [db,set]=S<any>({events:[]}),[page,P]=S('홈'),[id,I]=S(0),[msg,M]=S(''),[search,Q]=S(''),[q,J]=S(0),[online,O]=S(true),seq=useRef(0),timer=useRef(0)
const [intro,V]=S(()=>!localStorage.getItem('intro-seen-v2'))
function skip(){localStorage.setItem('intro-seen-v2','1');V(false)}
function toast(t){M(t);clearTimeout(timer.current);timer.current=setTimeout(()=>M(''),3600)}
async function refresh(){let n=++seq.current;try{const res=await fetch('/api/state');const d=await res.json();if(n===seq.current){set({...d,offset:d.now-Date.now()});O(true)}}catch{O(false)}}
useEffect(()=>{refresh();const s=new EventSource('/api/live');s.onmessage=refresh;s.onerror=()=>O(false);let h=setInterval(refresh,5000);return()=>{clearInterval(h);s.close()}},[])
const u=db.user,events=db.events,e=events.find(x=>x.id===id)||events[0],host=u?.role==='host',admin=u?.role==='admin',mine=e?.mine
function go(p,i=id){I(i);P(p);window.scrollTo(0,0)}
async function act(action,data={},to=''){try{await api({eid:e?.id,rev:e?.rev,action,...data});await refresh();if(to)go(to);toast(action==='vote'?'제출되었습니다.':'반영되었습니다.')}catch(err){toast(err.message);refresh()}}
const B=(t,a,d={},c='cta')=><button className={c} onClick={()=>act(a,d)}>{t}</button>
const link=(t,p,i=id,c='cta')=><button className={c} onClick={()=>go(p,i)}>{t}</button>
const tabs=host?['홈','진행','투표']:admin?['홈','회차 생성','신청','신고','통계']:['홈','일정','내 영화','내 신청','마이']
const ready=u&&u.likes.length>=5&&u.genres.length>=3
function ticket(x){return <div key={x.id} className="ticket"><div className="bar"><span className="cap">NEXT SCENE　/　0{x.id}</span><span className="tag">{x.mine?.status||x.stage}</span></div><h2>{x.title}</h2><b>{x.area} · {date(x.start)}</b><p>종료 예정 {date(x.start+(29+x.cap)*60000+x.seconds*x.cap*1000).slice(-5)} · {x.cap}대{x.cap} · {x.seconds/60}분씩</p><p>{money(x.fee)} · 음료 포함</p><hr/>{x.stage==='모집'?'A '+x.free[0]+'석 · B '+x.free[1]+'석 남음':x.stage}{link(host?'현장 제어':admin?'신청 관리':x.mine?.status==='확정'?'입장 · 결과 보기':'상세 보기 →',host?'진행':admin?'신청':'상세',x.id)}</div>}
function auth(){let reg=page==='가입';return <form className="box" onSubmit={v=>{v.preventDefault();const d=Object.fromEntries(new FormData(v.currentTarget));if(reg&&d.password!==d.verify)return toast('비밀번호가 다릅니다.');act(reg?'register':'login',{...d,year:Number(d.year)},reg?'내 영화':id?'상세':'홈')}}><h2>{reg?'회원가입':'로그인'}</h2><small>실습용 가상 정보만 입력해 주세요.</small><label>이메일<input required type="email" name="email"/></label><label>비밀번호<input required minLength={8} type="password" name="password"/></label>{reg&&<><label>비밀번호 확인<input required type="password" name="verify"/></label><label>닉네임<input required name="name" maxLength={15}/></label><label>출생연도<input required name="year" type="number"/></label><label>지역<input required name="region"/></label>{[['adult','성인입니다.'],['terms','수업용 가상 계정으로만 이용합니다.'],['privacy','계정과 영화 기록, 행사 참여 내역의 로컬 저장을 확인했습니다.']].map(([k,t])=><label key={k}><input type="checkbox" required name={k}/> {t}</label>)}</>}<button className="cta">{reg?'가입하기':'로그인'}</button><button type="button" className="cta outline" onClick={()=>go(reg?'로그인':'가입')}>{reg?'기존 계정 로그인':'회원가입'}</button></form>}
function movies(){
const score=f=>u.likes.reduce((s,i)=>s+['genre','director','actor'].filter(k=>films[i][k]===f[k]).length,0)
return <><div className="paper"><h2>나의 영화 취향</h2>선호 장르 {u.genres.length}/3 · 좋아하는 영화 {u.likes.length}/5
<div className="row">{genres.map(genre=>B(genre,'taste',{genre},u.genres.includes(genre)?'selected':''))}</div>
<p>인생 영화　{u.best.map(i=>films[i].title).join(' · ')||'미등록'}</p>
{u.likes.length>0&&<p>좋아한 작품과 장르·감독·배우가 겹치는 추천작<br/><b>{films.filter(f=>!u.seen.includes(f.id)&&!u.likes.includes(f.id)&&score(f)).sort((a,b)=>score(b)-score(a)||a.title.localeCompare(b.title)).slice(0,3).map(f=>f.title).join(' · ')||'추가 기록 필요'}</b></p>}
{ready&&link('회차로 돌아가기','상세',e.id)}</div>
<small>예시 영화 24편 · 공개를 선택한 작품만 상대와 비교해요.</small><input type="search" placeholder="영화 제목으로 검색" value={search} onChange={v=>Q(v.target.value)}/>
<div className="posters">{films.filter(f=>f.title.includes(search)).map(({id:f,title,genre,year,director,actor})=><div key={f}><div className="poster" style={{'--tone':['#983e36','#316753','#a98143','#344a66','#924d6a','#417987'][f%6]} as any}><span>NO. {f+1}　/　{year}</span><b>{title}</b><span>{genre}</span></div><small>감독 {director} · 출연 {actor}</small><div className="row">{[['likes','좋아요'],['seen','본 영화'],['wish','찜'],['best','인생'],['shared','공개']].map(([key,t])=>B(t,'taste',{key,f},u[key].includes(f)?'selected':''))}</div><select aria-label={title+' 별점'} value={u.ratings[f]||0} onChange={v=>act('taste',{key:'ratings',f,value:+v.target.value})}>{Array.from({length:11},(_,i)=><option key={i} value={i/2}>{i?'★ '+i/2:'미평가'}</option>)}</select></div>)}</div></>}
function safety(uid){return <div className="row"><button onClick={()=>{const reason=prompt('진행자 도움 요청 및 신고 사유');if(reason)act('report',{uid,reason})}}>도움 · 신고</button><button onClick={()=>confirm('상대를 차단할까요?')&&act('block',{uid})}>차단</button></div>}
function detail(){
if(mine?.here&&e.stage==='투표')return <Vote key={e.id} e={e} act={act}/>
if(e.results)return <div className="box"><h2>우리의 다음장면</h2>{!e.results.length&&'공개된 상호 매칭이 없습니다.'}{e.results.map(x=><div key={x.id}><h3>{x.name}</h3>{x.card||'두 분이 동의하면 가상 연락 카드가 열려요.'}{B(x.yes?'동의 철회':'내 카드 공유에 동의','consent',{uid:x.id,yes:!x.yes})}{safety(x.id)}</div>)}</div>
if(mine?.here&&['대화','정지','전환 대기'].includes(e.stage))return <div className="cols"><div className="dark"><div className="cap">SCENE 0{e.round+1} / {e.total}　·　{e.stage}</div>{e.stage==='대화'?<Timer end={e.until} offset={db.offset}/>:<p>안내를 기다려 주세요.</p>}<h2>{e.partner?e.seat+'번 테이블 · '+e.partner.name:'개별 휴식'}</h2>{e.partner&&<><hr/><small>기본 질문 · {e.partner.common.map(i=>films[i].title).join(', ')||'영화 취향'}</small><h3>{['가장 오래 기억에 남은 장면은 무엇인가요?','다시 보고 싶은 영화가 있나요?','상대에게 한 편을 추천한다면요?'][(q+e.round)%3]}</h3><button className="cta" onClick={()=>J(q+1)}>질문 바꾸기</button>{safety(e.partner.id)}</>}</div>{e.partner&&<Note key={e.id+':'+e.round} e={e} refresh={refresh}/>}</div>
return <div className="cols"><div className="box"><h2>{e.title}</h2><b>{date(e.start)} · {e.area}</b><p>{e.cap}대{e.cap} · 그룹별 최소 {e.minimum}명<br/>성인 · A 고정 / B 이동 · 최대 {e.cap}번 대화<br/>카페 1대1 대화 · 영화 관람 없음</p><p>모집 마감 {date(e.start-86400000)}<br/>결원 시 휴식 · 최소 인원 미달 시 취소<br/>시작 24시간 전까지 전액 모의 환불, 이후 검토</p>서로 선택하고 추가 동의하면 가상 연락 카드를 확인합니다.</div><div className="ticket"><h2>{money(e.fee)} · 음료 포함</h2>{mine&&<><b>{mine.g} 그룹 · {mine.status} {mine.reason} {mine.refund}</b>{['제안','결제 대기'].includes(mine.status)&&<p>기한 {date(mine.until)}</p>}{mine.status==='제안'&&B('자리 수락','accept')}{mine.status==='결제 대기'&&B('모의 결제','pay')}{mine.status==='확정'&&<p>{e.address}<br/>현장 · {mine.here?'출석 확인':'체크인 대기'} / {e.stage}</p>}{['모집','마감'].includes(e.stage)&&['검토','확정','대기','제안','결제 대기'].includes(mine.status)&&<button className="cta outline" onClick={()=>confirm('취소할까요? 모의 환불 '+(Date.now()<=e.start-86400000?money(mine.paid):'검토 대상'))&&act('cancel')}>신청 취소</button>}</>}
{(!mine||['취소','반려','만료'].includes(mine.status))&&(e.stage!=='모집'?'모집 종료':!u?link('로그인 후 신청','로그인',e.id):!ready?link('영화 취향 등록하기','내 영화',e.id):['A','B'].map((g,i)=>B(g+' 그룹 · '+(e.free[i]?e.free[i]+'석 신청':'대기 등록'),'book',{g,wait:!e.free[i]})))}</div></div>}
function ops(){
if(page==='회차 생성')return <form className="box" onSubmit={v=>{v.preventDefault();const d:any=Object.fromEntries(new FormData(v.currentTarget));for(const k of ['fee','seconds','minimum','cap'])d[k]=+d[k];d.start=Date.parse(d.start+':00+09:00');act('create',d,'홈')}}><h2>새 회차 · 담당 진행자 01</h2>{[['title','제목','text','필름 라운지'],['area','동네','text','부산 서면'],['address','확정자용 주소','text','카페 2층'],['start','시작 일시 (한국 · 24시간 이후)','datetime-local',''],['fee','모의 참가비','number','0'],['cap','그룹별 정원','number','2'],['minimum','그룹별 최소 인원','number','2'],['seconds','대화 시간 (초)','number','60']].map(([k,t,type,value])=><label key={k}>{t}<input name={k} type={type} required defaultValue={value}/></label>)}<button className="cta">회차 게시</button></form>
const roster=e.roster||[],attend=roster.filter(x=>x.here),paid=roster.reduce((s,x)=>s+(x.paid||0),0),refund=roster.reduce((s,x)=>s+(x.refund==='환불 완료'?x.paid:0),0)
return <><select value={e.id} onChange={v=>I(+v.target.value)}>{events.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select><h2>{e.title} · {e.stage}</h2>
{page==='신고'?<div className="box">{!e.reports?.length&&'접수된 신고가 없습니다.'}{e.reports?.map((r,index)=><div className="line" key={index}>{r.ids.join(' → ')} · {r.reason}{r.closed?' 종결':B('검토 종결','resolve',{index})}</div>)}</div>:page==='통계'?<div className="cols"><div className="box">출석 {attend.length} / 확정 {roster.filter(x=>x.status==='확정').length}<p>연결 {e.connected}명 · {e.pairs}쌍</p>모의 결제 {paid}원 · 환불 {refund}원 · 순액 {paid-refund}원</div><div className="box">최근 운영 이력{db.audit?.map(x=><div key={x.id}>{date(x.at)} · {x.action} · 회차 {x.eid}</div>)}</div></div>:<div className="cols"><div className="box"><h3>{host?'출석':'신청'} 명단</h3>{!roster.length&&'아직 신청자가 없어요.'}{roster.map(x=><div className="line" key={x.uid}>{x.g} · {x.name}　{host?x.here?'출석':'미확인':x.status} {x.refund}
{host&&e.stage==='마감'&&B(x.here?'출석 취소':'출석 확인','checkin',{uid:x.uid},'')}
{host&&x.here&&['대화','정지','전환 대기'].includes(e.stage)&&<button onClick={()=>confirm('이탈 처리할까요?')&&act('leave',{uid:x.uid})}>이탈</button>}
{admin&&x.status==='검토'&&<>{B('승인','approve',{uid:x.uid},'')}<button onClick={()=>{const reason=prompt('반려 사유');if(reason)act('reject',{uid:x.uid,reason})}}>반려</button></>}{admin&&x.refund==='환불 검토'&&B('환불 완료','refund',{uid:x.uid})}</div>)}</div>
{host?<div className="dark"><div className="cap">LIVE　/　{e.stage}</div>{e.help&&<h3>{e.help}번 테이블 · 도움 요청</h3>}{e.stage==='모집'&&'관리자가 모집을 마감하면 출석을 확인할 수 있습니다.'}{e.stage==='마감'&&B('출석 확정 · 시작','start')}{e.total>0&&<h3>SCENE {e.round+1} / {e.total}</h3>}{['대화','투표'].includes(e.stage)&&<Timer end={e.until} offset={db.offset}/>}
{e.stage==='대화'&&<>{B('일시정지','pause')}{B('대화 종료 · 전환 대기','finish',{},'cta outline')}</>}{e.stage==='정지'&&B('재개','resume')}{e.stage==='전환 대기'&&B(e.round+1===e.total?'완료 확인 · 투표 시작':'완료 확인 · 다음 라운드 시작','next')}{e.stage==='투표'&&<><p>제출 {e.submitted}명</p><button className="cta" onClick={()=>confirm('실습 투표를 조기 마감하고 발표할까요?')&&act('publish')}>실습 조기 마감 · 발표</button></>}
{e.tables?.map((ids,i)=><div className="line" key={i}>{i+1}번　{ids.length?ids.map(k=>roster.find(x=>x.uid===k)?.name).join(' ↔ '):'휴식'}</div>)}</div>:<div className="box">그룹별 최소 {e.minimum}명 · 정원 {e.cap}명{e.stage==='모집'&&B('실습 모집 마감','close')}{['모집','마감'].includes(e.stage)&&<button className="cta outline" onClick={()=>confirm('회차를 취소하고 모의 환불할까요?')&&act('cancelEvent')}>회차 취소</button>}{link('통계 보기','통계',e.id,'cta outline')}</div>}</div>}</>}
function main(){
if(!e)return '불러오는 중…'
if(!u&&['로그인','가입','내 신청','내 영화','마이'].includes(page))return auth()
if((host||admin)&&page!=='홈')return ops()
if(page==='내 영화'&&u)return movies()
if(page==='마이'&&u)return <div className="box"><h2>{u.name}</h2>{u.region} · {u.email}<p>상대에게 공개한 영화　{u.shared.map(i=>films[i].title).join(' · ')||'없음'}</p>{link('공개 영화 관리','내 영화')}{link('신청과 매칭 결과','내 신청')}</div>
if(page==='상세')return detail()
let show=events.filter(x=>page!=='내 신청'||x.mine).sort((a,b)=>a.start-b.start)
if(page==='홈'&&!admin&&!host){const first=show.find(x=>x.mine?.status==='확정'&&['대화','전환 대기','정지','투표'].includes(x.stage))||show.find(x=>x.stage==='모집'&&x.free.some(n=>n>0))||show[0]
return <><div className="cols"><div className="hero"><div className="cap">CINEMA LOUNGE　/　BUSAN</div><h1>좋아하는 영화로<br/>시작하는 만남</h1>서로의 영화 취향을 나누는<br/>오프라인 로테이션 소개팅{link('모든 일정 보기','일정',0,'cta outline')}</div>{ticket(first)}</div><div className="paper"><h3>첫 장면을 여는 질문</h3>“영화 속 장소 한 곳에 갈 수 있다면 어디인가요?”</div><details><summary>참가 방법과 공개 범위</summary>장르 3개와 영화 5편을 고른 뒤 회차를 신청하세요. 카페에서 짧은 대화를 나누고 서로 선택한 경우에만 결과가 표시됩니다. 메모는 본인만 볼 수 있으며 발표 24시간 뒤 삭제됩니다. 가상 연락 카드는 양쪽 동의 후 7일 이내에만 열립니다.</details></>}
return <><h2>{admin?'관리자 · 회차 관리':host?'진행자 · 담당 회차':page}</h2><div className="cols">{show.map(ticket)}</div>{!show.length&&link('일정 찾기','일정')}</>}
return <><article className="frame"><div className="logo bar"><button className="brand" onClick={()=>go('홈',0)}><i className="mark"/>다음장면</button><div className="row">{u?<><b>{u.name}</b><button className="text" onClick={()=>act('logout',{},'홈')}>로그아웃</button></>:link('로그인','로그인',id,'text')}</div></div>
{(msg||!online)&&<div className="toast" role="status">{!online?'연결 확인 중 · 잠시 기다려 주세요':msg}</div>}
<div className="layout"><nav>{tabs.map(t=><button key={t} className={page===t?'on':''} onClick={()=>go(t)}>{t}</button>)}</nav><div className="content">{main()}<div className="foot">다음장면　·　수업용 실습 / 가상 행사 · 모의 결제<br/><button className="text" onClick={()=>V(true)}>사용법 영상 보기</button></div></div></div></article>
{intro&&<div className="intro" role="dialog" aria-modal="true" aria-label="사용법 영상" onKeyDown={v=>v.key==='Escape'&&skip()}><video src="/demo.mp4" autoPlay muted playsInline controls onEnded={skip}/><button autoFocus onClick={skip}>건너뛰기 →</button></div>}</>}
createRoot(document.getElementById('root')!).render(<App/>)
