export const genres=['드라마','로맨스','모험','미스터리','코미디','애니메이션']
export const films='바다 편지/봄의 창/정오의 길/모래의 밤/우리 집 극장/달빛 우체국/다섯 번째 계절/오후의 온도/북쪽 정거장/열세 번째 방/한밤의 식탁/구름 수집가/여름의 문장/일요일의 약속/유리 섬/사라진 표/우연한 손님/별의 지도/파란 의자/두 번째 왈츠/바람의 땅/그림자 정원/수요일의 고양이/작은 행성'.split('/').map((title,id)=>({title,id,genre:genres[id%6],year:2018+id%8,director:['윤해','박연','이봄','민서','김솔'][id%5],actor:['정현','서우','이빈','김온'][id%4]}))
export function similarity(a,b){
const j=(x,y)=>x.filter(v=>y.includes(v)).length/new Set([...x,...y]).size
if([a,b].some(x=>x.likes.length<5||x.genres.length<3))return null
let sum=30*j(a.likes,b.likes)+25*j(a.genres,b.genres),weight=55
const add=(w,v)=>{weight+=w;sum+=w*v}
const ids=a.likes.filter(i=>a.ratings?.[i]&&b.ratings?.[i])
if(ids.length>=3)add(15,1-ids.reduce((s,i)=>s+Math.abs(a.ratings[i]-b.ratings[i]),0)/ids.length/4.5)
for(const [k,w] of [['taste',15],['people',10],['freq',5]] as const)if(a[k]?.length&&b[k]?.length)add(w,j(a[k],b[k]))
return Math.round(sum*100/weight)
}
