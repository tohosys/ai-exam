"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, LibraryBig, FileText, Sparkles, ArrowRight, Download, Plus, Trash2, X, CheckCircle2, Clipboard, Eye } from "lucide-react";
import { balance, labels, levels, samples, schools, starterBank } from "../lib/demo";

const tabs = [["출제 작업",Sparkles],["문제 은행",LibraryBig],["수업 자료",FileText]];
const grades = ["1","2","3"];
const blank = () => ({id:crypto.randomUUID(),title:"새 지문",text:"",counts:{상:0,중:0,하:0},image:null});
const seed = () => samples.slice(0,2).map(sample=>({...sample,counts:{...sample.counts}}));
const sampledOcrText = samples[1].text.replace("26℃, 나무", "26°C, 나무");
const fileData = file => new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
const imageOf = src => new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});
function pixels(img,crop={x:0,y:0,w:100,h:100}) {
  const canvas=document.createElement("canvas");
  const x=img.width*crop.x/100,y=img.height*crop.y/100;
  const w=img.width*crop.w/100,h=img.height*crop.h/100;
  canvas.width=Math.max(1,Math.round(w));canvas.height=Math.max(1,Math.round(h));
  canvas.getContext("2d").drawImage(img,x,y,w,h,0,0,canvas.width,canvas.height);
  return canvas.toDataURL("image/png");
}
async function post(path,data) {
  const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
  if(!r.ok) throw new Error((await r.json()).error || "처리에 실패했습니다.");
  return r;
}
function Question({q,index,show}) {
  return <article className="question"><div className="meta"><span>{q.level}</span><span>{q.type}</span><span>{q.origin}</span></div>
    <strong>{index+1}. {q.stem}</strong>
    <ol>{q.options.map((o,i)=><li key={o.id} className={show&&o.id===q.answerId?"correct":""}>{labels[i]} {o.text}</li>)}</ol>
    {show&&<p className="explain">{q.explanation}</p>}
  </article>;
}
export default function Page() {
  const [id,setId]=useState(null),[loaded,setLoaded]=useState(false);
  const [login,setLogin]=useState("user1"),[password,setPassword]=useState("");
  const [error,setError]=useState(""),[pending,setPending]=useState(false);
  useEffect(()=>{
    fetch("/api/session",{cache:"no-store"}).then(r=>r.json()).then(data=>setId(data.id)).catch(()=>{}).finally(()=>setLoaded(true));
  },[]);
  async function signIn(event) {
    event.preventDefault();
    setPending(true);setError("");
    try {
      const r=await post("/api/session",{id:login.trim(),password});
      setId((await r.json()).id);setPassword("");
    } catch(e){setError(e.message);}
    finally{setPending(false);}
  }
  async function signOut() {
    const r=await fetch("/api/session",{method:"DELETE"});
    if(!r.ok)throw new Error("로그아웃하지 못했습니다. 다시 시도해 주세요.");
    setId(null);
  }
  if(!loaded)return <div className="login-screen" role="status">로그인 확인 중…</div>;
  if(id)return <Workspace key={id} userId={id} signOut={signOut}/>;
  return <main className="login-screen"><form className="card login-card" onSubmit={signIn}>
    <div className="brand"><div className="brand-icon"><BookOpen size={21}/></div><div><b>지문출제</b><small>국어 출제실</small></div></div>
    <h1>로그인</h1>
    <label>계정<input required name="username" autoComplete="username" value={login} onChange={e=>setLogin(e.target.value)}/></label>
    <label>비밀번호<input required name="password" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
    {error&&<p className="form-error" role="alert">{error}</p>}
    <button className="primary wide" disabled={pending}>{pending?"로그인 중…":"로그인"}</button>
    <p className="login-hint">기본 계정과 비밀번호는 각각 user1입니다.</p>
  </form></main>;
}
function Workspace({userId,signOut}) {
  const [tab,setTab]=useState(tabs[0][0]),[screen,setScreen]=useState("input");
  const [passages,setPassages]=useState(seed),[active,setActive]=useState("literature");
  const [school,setSchool]=useState(schools[0]),[grade,setGrade]=useState("2"),[academy,setAcademy]=useState("한결 국어학원");
  const [bank,setBank]=useState(starterBank),[archive,setArchive]=useState(samples),[mix,setMix]=useState(["sample-past"]),[picked,setPicked]=useState([]);
  const [result,setResult]=useState(null),[excluded,setExcluded]=useState([]),[show,setShow]=useState(false),[history,setHistory]=useState(false);
  const [materials,setMaterials]=useState({}),[audience,setAudience]=useState("teacher"),[materialId,setMaterialId]=useState("literature");
  const [filter,setFilter]=useState({school:"",grade:"",level:"",type:""}),[edit,setEdit]=useState(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[ready,setReady]=useState(false);
  const [crop,setCrop]=useState(null);
  const [profile,setProfile]=useState({name:userId,email:""}),[profileDraft,setProfileDraft]=useState(null);
  const [generation,setGeneration]=useState({state:"idle",text:""});
  const [sampleChoice,setSampleChoice]=useState("");
  const storageKey="munjang-demo-v2:"+userId;
  const profileKey="munjang-profile:"+userId;
  const [ocrFile,setOcrFile]=useState(null);
  const filePicker=useRef(null);
  const ocrDialog=useRef(null);
  const passage=passages.find(p=>p.id===active);
  const material=materials[materialId];
  const selected=balance((result?.questions||[]).filter(q=>!excluded.includes(q.id)));
  const total=passages.reduce((sum,p)=>sum+levels.reduce((n,l)=>n+Number(p.counts[l]||0),0),0);
  const allPassages=[...new Map([...archive,...passages].map(p=>[p.id,p])).values()];
  const checkedBank=bank.filter(q=>mix.includes(q.id)&&passages.some(p=>p.id===q.passageId));
  const update=(id,values)=>setPassages(previous=>previous.map(p=>p.id===id?{...p,...values}:p));
  useEffect(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey)||(userId==="user1"?localStorage.getItem("munjang-demo-v1"):null));
      const savedProfile=JSON.parse(localStorage.getItem(profileKey));
      if(savedProfile)setProfile(savedProfile);
      if(saved){
        setPassages(saved.passages);setActive(saved.passages[0]?.id);
        setMaterials(saved.materials||(saved.material?{[saved.materialId]:saved.material}:{}));setMaterialId(saved.materialId);
        if(saved.result){setResult(saved.result);setExcluded(saved.excluded||[]);}
      }
      const shared=JSON.parse(localStorage.getItem("munjang-shared-bank"));
      if(shared){setBank(shared.bank);setArchive(shared.archive);}
      else if(saved?.bank){setBank(saved.bank);setArchive(saved.archive||samples);}
    }catch{}
    setReady(true);
  },[storageKey,profileKey,userId]);
  useEffect(()=>{
    if(ready)try{localStorage.setItem(storageKey,JSON.stringify({passages,materials,materialId,result,excluded}));}catch{}
  },[ready,storageKey,passages,materials,materialId,result,excluded]);
  useEffect(()=>{
    if(ready&&!localStorage.getItem("munjang-shared-bank"))saveSharedBank(bank,archive);
    function sync(event) {
      if(event.key!=="munjang-shared-bank"||!event.newValue)return;
      const shared=JSON.parse(event.newValue);setBank(shared.bank);setArchive(shared.archive);
    }
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[ready,bank,archive]);
  useEffect(()=>{
    const dialog=ocrDialog.current;
    if(ocrFile && !dialog.open) dialog.showModal();
    if(!ocrFile && dialog.open) dialog.close();
  },[ocrFile]);

  function addPassage() {
    const p=blank();setPassages([...passages,p]);setActive(p.id);
  }
  function saveSharedBank(nextBank,nextArchive) {
    try{localStorage.setItem("munjang-shared-bank",JSON.stringify({bank:nextBank,archive:nextArchive}));}
    catch{setMessage("문제 은행에 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.");return false;}
    setBank(nextBank);setArchive(nextArchive);
    return true;
  }
  function sampleOnly(id) {
    const original=samples.find(s=>s.id===id);if(!original)return;
    const values={...original,originalImage:null};
    const current=passages.find(p=>p.id===id);
    if(current)update(id,{...values,counts:current.counts});
    else setPassages([...passages,values]);
    setActive(id);
  }
  async function attach(file) {
    if(!file || ocrFile)return;
    if(!passage || !["image/png","image/jpeg"].includes(file.type) || file.size>1000000){setMessage("활성 지문에 1MB 이하 PNG 또는 JPEG 이미지를 넣어 주세요.");return;}
    const targetId=passage.id;
    setMessage("");
    setOcrFile(file.name);
    try {
      const [source]=await Promise.all([
        fileData(file),
        new Promise(resolve=>setTimeout(resolve,1200))
      ]);
      const [incoming,sample]=await Promise.all([imageOf(source),imageOf("/capture.png")]);
      const known=incoming.width===sample.width && incoming.height===sample.height && pixels(incoming)===pixels(sample);
      update(targetId,{image:source,originalImage:source,...(known?{text:sampledOcrText}:{})});
      setCrop(null);
      setMessage(known?"현재 지문에 가상 OCR 결과를 넣었습니다. 26°C 표기를 원문 형식인 26℃로 교정할 수 있습니다.":"현재 지문에 이미지를 첨부했습니다. 샘플 이외의 이미지에서 본문은 직접 입력해 주세요.");
    } catch {setMessage("이미지를 열 수 없습니다.");}
    finally {setOcrFile(null);}
  }
  async function run(action) {
    setBusy(true);setMessage("");
    try{await action();}catch(e){setMessage(e.message);}finally{setBusy(false);}
  }
  async function generate() {
    if(busy)return;
    setGeneration({state:"pending",text:"출제 계획을 세우고 문항을 검증하고 있습니다…"});
    setBusy(true);
    try{
      if(!total)throw new Error("지문별 문항 수를 한 개 이상 지정해 주세요.");
      const r=await post("/api/generate",{passages,school,grade,bank:checkedBank});
      setResult({...await r.json(),passages,school,grade,academy});setExcluded([]);setShow(false);setHistory(false);setScreen("result");
      setGeneration({state:"idle",text:""});
      window.scrollTo(0,0);
    }catch(e){setGeneration({state:"error",text:e.message});}
    finally{setBusy(false);}
  }
  async function download({questions,format="pdf",material:content,title,context}) {
    const ordered=questions?balance(questions).questions:[];
    const source=context?.passages||allPassages;
    const ids=[...new Set(ordered.map(q=>q.passageId))];
    const grouped=ids.flatMap(id=>ordered.filter(q=>q.passageId===id));
    if(questions&&(!grouped.length||ids.some(id=>!source.some(p=>p.id===id))))throw new Error("출력할 문항과 연결된 지문을 확인해 주세요.");
    const r=await post("/api/export",{questions:grouped,format,material:content,title,school:context?.school||school,grade:context?.grade||grade,academy:context?.academy||academy,
      passages:ids.map(id=>{const {id:passageId,title:heading,text,image}=source.find(p=>p.id===id);return {id:passageId,title:heading,text,image};})});
    const url=URL.createObjectURL(await r.blob()),a=document.createElement("a");
    a.href=url;a.download=title+"."+format;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function saveQuestions() {
    const additions=selected.questions.filter(q=>!bank.some(saved=>
      saved.origin===q.origin && saved.school===q.school && saved.grade===q.grade
      && saved.passageId===q.passageId && (saved.sourceId||saved.id)===(q.sourceId||q.id)));
    if(!additions.length){setMessage("선택한 문항이 모두 문제 은행에 있습니다.");return;}
    const nextBank=[...bank,...additions.map(q=>({...q,id:crypto.randomUUID(),sourceId:q.sourceId||q.id}))];
    const passageIds=new Set(additions.map(q=>q.passageId));
    const nextArchive=[...new Map([...archive,...result.passages.filter(p=>passageIds.has(p.id))].map(p=>[p.id,p])).values()];
    if(saveSharedBank(nextBank,nextArchive))setMessage("문제 은행에 "+additions.length+"문항을 저장했습니다.");
  }
  function editQuestion(q) {
    setEdit(q?structuredClone(q):{id:crypto.randomUUID(),passageId:allPassages[0]?.id,school,grade,level:"중",type:"내용 이해",origin:"기출",source:"",stem:"",options:labels.map((_,i)=>({id:String(i),text:""})),answerId:"0",explanation:"",fixed:true});
  }
  function saveEdit(e) {
    e.preventDefault();
    if(new Set(edit.options.map(o=>o.text.trim())).size!==5||edit.options.some(o=>!o.text.trim())){setMessage("서로 다른 선지 5개를 입력하세요.");return;}
    const nextBank=bank.some(q=>q.id===edit.id)?bank.map(q=>q.id===edit.id?edit:q):[...bank,edit];
    const source=allPassages.find(p=>p.id===edit.passageId);
    if(saveSharedBank(nextBank,source?[...new Map([...archive,source].map(p=>[p.id,p])).values()]:archive)){
      setEdit(null);setMessage("문항을 저장했습니다.");
    }
  }
  async function createMaterial() {
    await run(async()=>{
      const p=allPassages.find(row=>row.id===materialId);
      if(!p)throw new Error("지문을 선택하세요.");
      const r=await post("/api/generate",{passages:[p],mode:"materials"});
      const generated=await r.json();
      setMaterials(previous=>({...previous,[p.id]:{title:p.title,...generated}}));
    });
  }
  const matched=bank.filter(q=>Object.entries(filter).every(([k,v])=>!v||q[k]===v));
  const selectedSchool = <div className="fields">
    <label>학원명<input value={academy} onChange={e=>setAcademy(e.target.value)}/></label>
    <label>대상 학교<select value={school} onChange={e=>setSchool(e.target.value)}>{schools.map(x=><option key={x}>{x}</option>)}</select></label>
    <label>학년<select value={grade} onChange={e=>setGrade(e.target.value)}>{grades.map(x=><option key={x} value={x}>{x}학년</option>)}</select></label>
  </div>;

  return <div className="shell">
    <aside className="side">
      <div className="brand"><div className="brand-icon"><BookOpen size={21}/></div><div><b>지문출제</b><small>국어 출제실</small></div></div>
      <nav>{tabs.map(([name,Icon])=><button key={name} className={name===tab?"nav active":"nav"} onClick={()=>{setTab(name);setMessage("");}}><Icon size={18}/>{name}</button>)}</nav>
      <div className="side-bottom"><span className="dot"/> 시연 환경 <small>가상 AI · 브라우저 저장</small></div>
    </aside>
    <div className="workspace">
      <header><span>교사용 작업 공간</span><div className="row wrap">
        <button className="quiet" onClick={()=>{setPassages(seed());setActive("literature");setMix(["sample-past"]);setPicked([]);setMaterials({});setMaterialId("literature");setResult(null);setGeneration({state:"idle",text:""});setScreen("input");setTab(tabs[0][0]);setMessage("내 작업 샘플을 초기화했습니다.");}}>샘플 초기화</button>
        <button className="outline" aria-label="프로필 수정" onClick={()=>setProfileDraft({...profile})}>{profile.name} <small>{userId}</small></button>
        <button className="quiet" onClick={()=>void run(signOut)}>로그아웃</button>
      </div></header>
      <main>
        {message&&<div role="status" className="notice">{message}<button className="icon-button" aria-label="알림 닫기" onClick={()=>setMessage("")}><X size={17}/></button></div>}
        {tab==="출제 작업"&&<>
          <div className="intro"><h1>변형 문제 만들기</h1><p>지문을 등록하고 난이도를 정하면 검증 이력이 담긴 시험지를 만들 수 있습니다.</p></div>
          <div className="steps"><button className={screen==="input"?"current":""} onClick={()=>setScreen("input")}>1. 지문·출제 조건</button><ArrowRight size={15}/><button disabled={!result} className={screen==="result"?"current":""} onClick={()=>setScreen("result")}>2. 문항 검토·출력</button></div>
          {screen==="input"?<div className="columns"><div className="stack">
            <section className="card"><div className="card-title"><h2>시험지 정보</h2></div>{selectedSchool}</section>
            <section className="card">
              <div className="card-title"><h2>지문</h2><button className="outline" onClick={addPassage}><Plus size={16}/> 지문 추가</button></div>
              <label className="sample-picker">창작 샘플 지문<select value={sampleChoice} onChange={e=>{const id=e.target.value;setSampleChoice("");if(passages.some(p=>p.id===id))setActive(id);else sampleOnly(id);setCrop(null);}}><option value="" disabled>5개 샘플 중 선택</option>{samples.map(s=><option key={s.id} value={s.id}>{s.kind} · {s.title}</option>)}</select></label>
              <div className="pills">{passages.map(p=><button key={p.id} className={p.id===active?"selected":""} onClick={()=>{setActive(p.id);setCrop(null);}}>{p.title}</button>)}</div>
              {passage&&<>
                <div className="row">
                  <input aria-label="지문 제목" value={passage.title} onChange={e=>update(active,{title:e.target.value})}/>
                  <button className="icon-button" aria-label="지문 삭제" onClick={()=>{const next=passages.filter(p=>p.id!==active);setPassages(next);setActive(next[0]?.id);setCrop(null);}}><Trash2 size={18}/></button>
                </div>
                <textarea aria-label="지문 본문" rows={7} placeholder="지문을 입력하거나 캡처를 Ctrl+V로 붙여넣으세요." value={passage.text} onChange={e=>update(active,{text:e.target.value})} onPaste={e=>{const item=[...e.clipboardData.items].find(i=>i.type.startsWith("image/"));if(item){e.preventDefault();void attach(item.getAsFile());}}}/>
                <div className="row wrap">
                  {samples.some(s=>s.id===active)&&<button className="quiet" onClick={()=>sampleOnly(active)}>샘플 원문 복원</button>}
                  <button className="quiet" onClick={()=>void run(async()=>{const b=await (await fetch("/capture.png")).blob();await navigator.clipboard.write([new ClipboardItem({"image/png":b})]);setMessage("샘플 도표를 복사했습니다. 지문 입력란에 Ctrl+V로 붙여넣으세요.");})}><Clipboard size={15}/> 샘플 캡처 복사</button>
                  <input type="file" ref={filePicker} hidden accept="image/png,image/jpeg" aria-label="OCR 이미지 파일" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";void attach(file);}}/>
                  <button type="button" className="quiet" onClick={()=>filePicker.current.click()}>샘플 OCR 불러오기</button>
                </div>
                {passage.image&&<div className="figure"><img src={passage.image} alt="지문에 연결된 원본 도표"/><button className="quiet" onClick={()=>setCrop(crop?null:{x:0,y:0,w:100,h:100})}>도표 영역 조정</button>
                  {crop&&<div className="row wrap">{Object.keys(crop).map((key,i)=><label key={key}>{["왼쪽","위","너비","높이"][i]} %<input type="number" min="0" max="100" value={crop[key]} onChange={e=>setCrop({...crop,[key]:Number(e.target.value)})}/></label>)}<button className="outline" onClick={()=>void run(async()=>{if(crop.x<0||crop.y<0||crop.w<1||crop.h<1||crop.x+crop.w>100||crop.y+crop.h>100)throw new Error("원본 안에서 영역을 선택하세요.");const original=passage.originalImage||passage.image;update(active,{originalImage:original,image:pixels(await imageOf(original),crop)});setCrop(null);})}>적용</button></div>}
                </div>}
              </>}
            </section>
          </div><div className="stack">
            <section className="card"><div className="card-title"><h2>문항 구성</h2><span className="little">총 {total}문항</span></div>
              <p className="difficulty-help" id="difficulty-help">지문별 난이도 목표와 문항 수를 지정합니다. <b>상</b>은 여러 근거를 종합하거나 새 사례에 적용, <b>중</b>은 떨어진 정보를 연결하거나 자료를 해석, <b>하</b>는 지문에 명시된 내용을 확인하는 문항입니다.</p>
              {passages.map(p=><div className="quota" key={p.id}><b>{p.title}</b><div className="fields">{levels.map(l=><label key={l} className={"level level-"+l}>{l}<input aria-label={p.title+" 난이도 "+l} type="number" min="0" max="10" value={p.counts[l]} onChange={e=>update(p.id,{counts:{...p.counts,[l]:e.target.value}})}/></label>)}</div></div>)}
              <h3>문제 은행 혼합</h3>
              {bank.filter(q=>passages.some(p=>p.id===q.passageId)).map(q=><label className="check" key={q.id}><input type="checkbox" checked={mix.includes(q.id)} onChange={e=>setMix(e.target.checked?[...mix,q.id]:mix.filter(id=>id!==q.id))}/><span>{q.stem}<small>{q.level} · {q.origin}</small></span></label>)}
              <div className="tally"><span>은행 {checkedBank.length}개</span><span>신규 {Math.max(0,total-checkedBank.length)}개</span></div>
              <button className="primary wide" disabled={busy} onClick={generate}><Sparkles size={17}/>{generation.state==="pending"?"문항 생성 중…":"출제 계획 및 문항 생성"}<ArrowRight size={16}/></button>
              {generation.text&&<p className={generation.state==="error"?"form-error":"generation-status"} role={generation.state==="error"?"alert":"status"}>{generation.text}</p>}
            </section>
          </div></div>:<>
            <div className="card result-actions"><div><h2>시험지 미리보기</h2><p>{selected.questions.length}문항 · {result.school} · {result.grade}학년</p></div><div className="row wrap">
              <button className="outline" onClick={()=>setShow(!show)}><Eye size={16}/>{show?"정답 숨기기":"정답 보기"}</button>
              <button className="outline" disabled={!selected.questions.length} onClick={saveQuestions}>은행에 저장</button>
              <button className="primary" disabled={busy||!selected.questions.length} onClick={()=>run(()=>download({questions:selected.questions,context:result,title:"국어 변형 문제"}))}><Download size={16}/> 시험지 PDF</button>
            </div></div>
            <div className="card distribution"><b>정답 분포</b>{selected.counts.map((n,i)=><span key={i}>{labels[i]} {n}개</span>)}{Math.max(...selected.counts)-Math.min(...selected.counts)>1&&<p>순서가 고정된 기출로 인해 정답 번호가 고르지 않습니다. 문항 교체 후 다시 확인할 수 있습니다.</p>}</div>
            {result.questions.some(q=>q.type==="원문 확인")&&<p className="generation-status">직접 입력한 지문은 문장을 대조하는 가상 문항으로 표시됩니다.</p>}
            <section className="card"><button className="quiet" onClick={()=>setHistory(!history)}><CheckCircle2 size={17}/> {history?"출제 계획·검증 이력 닫기":"출제 계획·검증 이력 열기"}</button>{history&&<div className="history">
              {result.plan.map((p,i)=><p key={p.id}>{i+1}. {p.passage} · {p.level} · {p.type} · {p.origin}</p>)}
              {result.verification.map(v=><details key={v.id} open={!!v.reason}><summary>{v.status} · {v.stem}</summary><p>{v.reason}</p><p>{v.evidence}</p></details>)}
            </div>}</section>
            {result.passages.map(p=><section key={p.id} className="card passage-result"><h2>{p.title}</h2><p>{p.text}</p>{p.image&&<img src={p.image} alt="출제에 사용한 도표"/>}
              {result.questions.filter(q=>q.passageId===p.id).map(q=>{const index=selected.questions.findIndex(x=>x.id===q.id);return <div key={q.id} className="question-wrap">{index>=0&&<Question q={selected.questions[index]} index={index} show={show}/>}<button className="quiet" onClick={()=>setExcluded(index<0?excluded.filter(id=>id!==q.id):[...excluded,q.id])}>{index<0?"문항 복원 · "+q.stem:"문항 제외"}</button></div>;})}
            </section>)}
          </>}
        </>}
        {tab==="문제 은행"&&<>
          <div className="intro"><h1>문제 은행</h1><p>출제 문항과 기출을 저장하고 필요한 문항을 골라 새 시험지로 묶습니다.</p></div>
          <section className="card"><div className="card-title"><h2>저장된 문항</h2><button className="outline" onClick={()=>editQuestion()}><Plus size={16}/> 기출 등록</button></div>
            <div className="fields bank-filters">{[["school","학교",schools],["grade","학년",grades],["level","난이도",levels],["type","유형",[...new Set(bank.map(q=>q.type))]]].map(([key,label,values])=><label key={key}>{label}<select value={filter[key]} onChange={e=>setFilter({...filter,[key]:e.target.value})}><option value="">전체</option>{values.map(v=><option key={v}>{v}</option>)}</select></label>)}</div>
            <div className="row bank-tools"><button className="primary" disabled={busy||!picked.length} onClick={()=>run(()=>download({questions:bank.filter(q=>picked.includes(q.id)),title:"문제 은행 시험지"}))}><Download size={16}/> 선택 {picked.length}개 PDF</button><button className="quiet" onClick={()=>setPicked([])}>선택 해제</button></div>
            {!matched.length&&<p>조건에 맞는 문항이 없습니다.</p>}
            {matched.map(q=><div className="bank-row" key={q.id}><label className="check"><input type="checkbox" checked={picked.includes(q.id)} onChange={e=>setPicked(e.target.checked?[...picked,q.id]:picked.filter(id=>id!==q.id))}/><span><b>{q.stem}</b><small>{q.origin} · {q.school} · {q.grade}학년 · {q.level} · {q.type}{q.source?" · "+q.source:""}</small></span></label><button className="outline" onClick={()=>editQuestion(q)}>편집</button></div>)}
          </section>
        </>}
        {tab==="수업 자료"&&<>
          <div className="intro"><h1>수업 자료</h1><p>같은 지문으로 교사용 해설과 학생용 활동지를 만듭니다.</p></div>
          <section className="card"><div className="row wrap"><label>분석 지문<select value={materialId} onChange={e=>setMaterialId(e.target.value)}>{allPassages.map(p=><option value={p.id} key={p.id}>{p.title}</option>)}</select></label><button className="primary" disabled={busy} onClick={createMaterial}><Sparkles size={16}/>학습지 생성</button></div></section>
          {material&&<section className="card"><div className="card-title"><h2>{material.title}</h2><div className="row">{["pdf","docx"].map(f=><button className="outline" key={f} disabled={busy} onClick={()=>run(()=>download({format:f,material:material[audience],title:material.title+" "+(audience==="teacher"?"교사용":"학생용")}))}><Download size={15}/>{f.toUpperCase()}</button>)}</div></div>
            <div className="pills"><button className={audience==="teacher"?"selected":""} onClick={()=>setAudience("teacher")}>교사용</button><button className={audience==="student"?"selected":""} onClick={()=>setAudience("student")}>학생용</button></div>
            {material[audience].map(([title,body],i)=><label className="material" key={title}>{title}<textarea rows={4} value={body} onChange={e=>{const next=material[audience].map((pair,j)=>j===i?[title,e.target.value]:pair);setMaterials({...materials,[materialId]:{...material,[audience]:next}});}}/></label>)}
          </section>}
        </>}
      </main>
    </div>
    {profileDraft&&<div className="overlay"><form className="card dialog profile-card" role="dialog" aria-modal="true" aria-labelledby="profile-title" onSubmit={e=>{e.preventDefault();const updated={name:profileDraft.name.trim(),email:profileDraft.email.trim()};if(!updated.name)return;try{localStorage.setItem(profileKey,JSON.stringify(updated));setProfile(updated);setProfileDraft(null);setMessage("프로필을 저장했습니다.");}catch{setMessage("프로필을 저장하지 못했습니다.");}}}>
      <div className="card-title"><h2 id="profile-title">프로필 수정</h2><button type="button" className="icon-button" aria-label="프로필 닫기" onClick={()=>setProfileDraft(null)}><X size={18}/></button></div>
      <label>계정<input readOnly value={userId}/></label>
      <label>표시 이름<input required maxLength={40} value={profileDraft.name} onChange={e=>setProfileDraft({...profileDraft,name:e.target.value})}/></label>
      <label>이메일<input type="email" maxLength={100} value={profileDraft.email} onChange={e=>setProfileDraft({...profileDraft,email:e.target.value})}/></label>
      <button className="primary" type="submit">프로필 저장</button>
    </form></div>}
    <dialog className="ocr-dialog card" ref={ocrDialog} aria-labelledby="ocr-title" onCancel={e=>e.preventDefault()}>
      <span className="ocr-spinner" aria-hidden="true"/>
      <h2 id="ocr-title" role="status">문서 해독 중…</h2>
      <p>가상 OCR · {ocrFile}</p>
    </dialog>
    {edit&&<div className="overlay"><form className="card dialog" onSubmit={saveEdit}><div className="card-title"><h2>문항 편집</h2><button type="button" className="icon-button" aria-label="닫기" onClick={()=>setEdit(null)}><X size={19}/></button></div>
      {message&&<p role="status">{message}</p>}
      <div className="fields">{[["school","학교",schools],["grade","학년",grades],["level","난이도",levels]].map(([field,label,values])=><label key={field}>{label}<select value={edit[field]} onChange={e=>setEdit({...edit,[field]:e.target.value})}>{values.map(v=><option key={v}>{v}</option>)}</select></label>)}</div>
      <label>연결 지문<select required value={edit.passageId} onChange={e=>setEdit({...edit,passageId:e.target.value})}>{allPassages.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      <label>유형<input required value={edit.type} onChange={e=>setEdit({...edit,type:e.target.value})}/></label>
      <label>출처<input required={edit.origin==="기출"} value={edit.source||""} onChange={e=>setEdit({...edit,source:e.target.value})}/></label>
      <label>발문<textarea required rows={2} value={edit.stem} onChange={e=>setEdit({...edit,stem:e.target.value})}/></label>
      <fieldset><legend>선지와 정답</legend>{edit.options.map((o,i)=><div className="row option-row" key={o.id}><input type="radio" aria-label={labels[i]+" 정답 지정"} name="answer" checked={edit.answerId===o.id} onChange={()=>setEdit({...edit,answerId:o.id})}/><input required aria-label={labels[i]+" 선지"} value={o.text} onChange={e=>setEdit({...edit,options:edit.options.map(x=>x.id===o.id?{...x,text:e.target.value}:x)})}/></div>)}</fieldset>
      <label>해설<textarea required rows={3} value={edit.explanation} onChange={e=>setEdit({...edit,explanation:e.target.value})}/></label>
      <button className="primary" type="submit">문항 저장</button>
    </form></div>}
  </div>;
}
