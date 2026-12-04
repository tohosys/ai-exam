import { levels, pool, samples, handouts, balance } from "../../../lib/demo";
import { readSession } from "../../../lib/session";

function textQuestions(passage,bank) {
  const fragments=passage.text.split(/(?<=[.!?。])\s+|\n+/).map(line=>line.trim()).filter(Boolean);
  let offset=0;
  return levels.flatMap(level=>{
    const count=Number(passage.counts[level])-bank.filter(q=>q.passageId===passage.id&&q.level===level).length;
    if(!Number.isSafeInteger(count)||count<1)return [];
    const start=offset;
    offset+=count;
    return fragments.slice(start,offset).map((fragment,j)=>{
      const i=start+j;
      return {
        id:passage.id+":text:"+i,passageId:passage.id,level,type:"원문 확인",origin:"생성",fixed:false,
        stem:(i+1)+"번째 문장의 끝부분으로 원문과 일치하는 것은?",
        options:[fragment.slice(-100),...["항상 그렇다.","예외는 없다.","이미 바뀌었다.","확인할 수 없다."].map(ending=>fragment.slice(-78)+" "+ending)].map((text,k)=>({id:String(k),text})),
        answerId:"0",explanation:"입력한 지문의 "+(i+1)+"번째 문장은 ‘"+fragment+"’이다."
      };
    });
  });
}
const normalize = text => text.trim().normalize("NFKC");
const legacy = {
  literature:samples[0].text.split("\n\n")[0]+" 그날부터 나는 해가 지면 먼저 의자를 꺼냈다.",
  reading:samples[1].text.split("\n\n")[0]+" 다만 두 장소의 바람이나 습도를 통제하지 않았으므로, 관찰된 차이 모두를 증발의 효과로 볼 수는 없다."
};
export async function POST(request) {
  if(!readSession(request))return Response.json({error:"로그인 세션이 만료됐습니다. 다시 로그인해 주세요."},{status:401});
  const { passages, school, grade, bank = [], mode } = await request.json();
  const questions = [];
  const plan = [];
  const verification = [];
  for (const passage of passages) {
    const body=normalize(passage.text);
    const sample = samples.find(s=>normalize(s.text)===body || (legacy[s.id] && normalize(legacy[s.id])===body));
    if(mode==="materials") {
      if(!sample)return Response.json({error:"가상 수업 자료는 창작 샘플 지문에서 생성할 수 있습니다."},{status:422});
      return Response.json(handouts(sample));
    }
    const plannedCount=levels.reduce((total,level)=>total+Number(passage.counts[level]),0);
    if(plannedCount===0 && !bank.some(q=>q.passageId===passage.id))continue;
    if(!passage.text.trim())return Response.json({error:passage.title+"의 본문을 입력하거나 문항 수를 0개로 지정해 주세요."},{status:422});
    const candidates=sample?pool(sample.id):textQuestions(passage,bank);
    for (const level of levels) {
      const quantity = Number(passage.counts[level]);
      const available = candidates.filter(q=>q.level===level).map(q=>!sample || passage.id===sample.id
        ? q
        : {...q,id:passage.id+":"+q.id,passageId:passage.id,sourceId:q.id});
      const reused = bank.filter(q=>q.passageId===passage.id && q.level===level);
      const fresh = available.filter(q=>!reused.some(b=>b.sourceId===q.id || b.id===q.id || b.stem===q.stem));
      if (!Number.isInteger(quantity) || quantity<0 || quantity<reused.length || quantity>fresh.length+reused.length) {
        return Response.json({ error: passage.title+"의 "+level+" 문항 수는 "+reused.length+"~"+(fresh.length+reused.length)+"개로 지정해 주세요." },{status:422});
      }
      const selected = [...reused,...fresh.slice(0,quantity-reused.length).map(q=>({...q,school,grade}))];
      for (const q of selected) {
        plan.push({ id:q.id, passage:passage.title, level, type:q.type, origin:q.origin });
        if (!reused.includes(q)) {
          const retry = (q.sourceId||q.id)==="reading-3";
          verification.push({ id:q.id, stem:q.stem, status:retry?"재생성 후 통과":sample?"통과":"원문 대조용", evidence:q.explanation, reason:retry?"초안의 ‘열을 흡수한다’와 ‘주변을 냉각할 수 있다’가 모두 정답으로 읽혔습니다. 중복된 선지를 교체하고 발문을 연구팀의 설명으로 좁혔습니다.":null });
        }
      }
      questions.push(...selected);
    }
  }
  if (!questions.length) return Response.json({error:"문항 수를 한 개 이상 입력하세요."},{status:422});
  return Response.json({...balance(questions), plan, verification});
}
