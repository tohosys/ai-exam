import PDFDocument from "pdfkit";
import { Document, Packer, Paragraph, HeadingLevel } from "docx";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { labels } from "../../../lib/demo";
import { readSession } from "../../../lib/session";
export const runtime = "nodejs";
async function figure(source) {
  if(source==="/capture.png") return readFile(join(process.cwd(),"public","capture.png"));
  if(typeof source==="string" && /^data:image\/(png|jpeg);base64,[\w+/=]+$/.test(source) && source.length<3000000)
    return Buffer.from(source.split(",")[1],"base64");
  return null;
}
export async function POST(request) {
  if(!readSession(request))return Response.json({error:"로그인 세션이 만료됐습니다. 다시 로그인해 주세요."},{status:401});
  try {
    const { format, school, grade, academy, passages = [], questions, material, title } = await request.json();
    const heading = academy+"  ·  "+school+"  ·  "+grade+"학년";
    let data;
    if (format==="docx" && material) {
      const doc = new Document({sections:[{children:[
        new Paragraph({text:title,heading:HeadingLevel.TITLE}),new Paragraph(heading+"  ·  시연용"),
        ...material.flatMap(([name,body])=>[new Paragraph({text:name,heading:HeadingLevel.HEADING_1}),...body.split("\n").map(line=>new Paragraph(line))])
      ]}]});
      data = await Packer.toBuffer(doc);
    } else {
      const font = await readFile(join(process.cwd(),"public","NotoSansKR.otf"));
      const figures = await Promise.all(passages.map(p=>figure(p.image)));
      const doc = new PDFDocument({size:"A4",margin:52,bufferPages:true});
      const output = [];
      const completed = new Promise((resolve,reject)=>{
        doc.on("data",chunk=>output.push(chunk));
        doc.on("error",reject);
        doc.on("end",()=>resolve(Buffer.concat(output)));
      });
      doc.font(font);
      const paragraph = (body,size=11) => {doc.fontSize(size).text(body,{lineGap:4});doc.moveDown(.65);};
      paragraph(title,23);
      if (material) {
        for(const [name,body] of material) {paragraph(name,15);paragraph(body);}
      } else {
        for(const [index,passage] of passages.entries()) {
          paragraph(passage.title,16);
          paragraph(passage.text);
          if(figures[index]){
            if(doc.y>570) doc.addPage();
            doc.image(figures[index],{fit:[450,195],align:"center"});
            doc.moveDown();
          }
          questions.forEach((q,i)=>{
            if(q.passageId!==passage.id)return;
            const lines=[(i+1)+". "+q.stem,...q.options.map((o,j)=>labels[j]+" "+o.text)];
            const height=lines.reduce((total,line)=>total+doc.fontSize(11).heightOfString(line,{lineGap:4}),22);
            if(doc.y+height>doc.page.height-60) doc.addPage();
            lines.forEach(line=>doc.fontSize(11).text(line,{lineGap:4}));
            doc.moveDown();
          });
        }
        doc.addPage();
        paragraph("정답 및 해설",23);
        paragraph(questions.map((q,i)=>(i+1)+"번 "+labels[q.options.findIndex(o=>o.id===q.answerId)]).join("   "));
        for(const [i,q] of questions.entries()) {
          paragraph((i+1)+". "+labels[q.options.findIndex(o=>o.id===q.answerId)]+"  "+q.explanation);
        }
      }
      const range=doc.bufferedPageRange();
      for(let i=range.start;i<range.start+range.count;i++){
        doc.switchToPage(i);
        doc.fontSize(9).fillColor("#555555").text(heading+"  ·  시연용",52,28,{lineBreak:false});
        doc.text((i+1)+" / "+range.count,500,28,{lineBreak:false});
      }
      doc.end();
      data = await completed;
    }
    return new Response(data,{headers:{"Content-Type":format==="docx"?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"application/pdf","Content-Disposition":"attachment; filename=demo."+format,"Cache-Control":"no-store"}});
  } catch(error) {
    console.error("Demo export failed",error.message);
    return Response.json({error:"파일을 만들지 못했습니다. 도표 이미지와 입력값을 확인해 주세요."},{status:422});
  }
}
