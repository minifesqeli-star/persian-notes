import { PDFDocument } from "pdf-lib";

export const faPdf = (v: string | number) => String(v).replace(/\d/g, c => "۰۱۲۳۴۵۶۷۸۹"[+c]);
export async function pdfSurface(w: number, h: number, mono = false) {
  await Promise.all([document.fonts.load("400 12px Sahel"), document.fonts.load("700 12px Sahel")]);
  const pdf = await PDFDocument.create();
  const canvas = document.createElement("canvas");
  // 216 DPI on physical A4; keep only a single page in memory while drawing.
  canvas.width = Math.ceil(w * 3); canvas.height = Math.ceil(h * 3);
  const g = canvas.getContext("2d", { alpha: false });
  if (!g) throw Error("ساخت صفحه PDF در این مرورگر ممکن نیست.");
  const ink = mono ? "#202020" : "#281137", accent = mono ? "#303030" : "#77329e",
    muted = mono ? "#515151" : "#65586f", pale = mono ? "#f5f5f5" : "#f4eff9",
    line = mono ? "#c8c8c8" : "#ded5e7", green = mono ? "#ffffff" : "#ddfa77";
  function box(x:number,y:number,width:number,height:number,color:string,r=0,stroke?:string) {
    g!.beginPath(); g!.roundRect(x,y,width,height,r); g!.fillStyle=color;g!.fill();
    if(stroke){g!.strokeStyle=stroke;g!.lineWidth=.7;g!.stroke();}
  }
  function font(size:number,bold=false){g!.font=(bold?"700 ":"400 ")+size+"px Sahel,Vazir,Tahoma,sans-serif";}
  function text(value:string,x:number,y:number,size:number,color=ink,bold=false,align:CanvasTextAlign="right",direction:CanvasDirection="rtl"){
    font(size,bold);g!.fillStyle=color;g!.textAlign=align;g!.direction=direction;g!.textBaseline="top";g!.fillText(value,x,y);
  }
  function wrap(value:string,width:number,size:number,bold=false) {
    font(size,bold);
    const out:string[]=[];
    for(const paragraph of value.split(/\r?\n/)){
      let row="";
      for(const word of paragraph.split(/\s+/).filter(Boolean)){
        const candidate=row?row+" "+word:word;
        if(g!.measureText(candidate).width<=width){row=candidate;continue;}
        if(row){out.push(row);row="";}
        if(g!.measureText(word).width<=width){row=word;continue;}
        for(const c of Array.from(word)){if(row&&g!.measureText(row+c).width>width){out.push(row);row="";}row+=c;}
      }
      if(row)out.push(row);else if(!paragraph.trim()&&out.length)out.push("");
    }
    return out;
  }
  function start(){g!.setTransform(3,0,0,3,0,0);box(0,0,w,h,"#ffffff");}
  async function finish(){const img=await pdf.embedPng(canvas.toDataURL("image/png"));pdf.addPage([w,h]).drawImage(img,{x:0,y:0,width:w,height:h});await img.embed();}
  async function blob(){canvas.width=0;return new Blob([new Uint8Array(await pdf.save())],{type:"application/pdf"});}
  // Same logotype path as Brand(), not a substitute mascot. 
  function brand(x:number,y:number,scale:number,color=ink){
    g!.save();g!.translate(x,y);g!.scale(scale,scale);g!.fillStyle=color;
    g!.fill(new Path2D("M1 44C1 26 5 18 15 5C20 -2 25 0 24 6L23 31Q22 41 28 41Q40 41 47 35Q51 32 52 37Q53 41 58 41H62L71 24C80 28 93 23 107 41Q126 41 132 35Q136 32 138 37Q139 42 144 41Q148 41 152 36Q156 33 157 38Q159 42 163 41Q168 41 167 33Q167 27 173 29C180 33 186 51 185 60C184 77 165 80 157 71Q142 81 131 69Q120 78 109 68Q97 77 84 75H65Q56 75 55 65C38 81 1 82 1 44"));
    box(17,81,10,9,mono?color:accent,2);box(30,87,10,9,color,2);box(43,93,10,9,color,2);text("مشاوره",185,79,18,color,true);g!.restore();
  }
  return {pdf,g,w,h,mono,ink,accent,muted,pale,line,green,box,text,wrap,start,finish,blob,brand};
}
export function savePdf(file:Blob,name:string){const a=document.createElement("a");a.href=URL.createObjectURL(file);a.download=name.replace(/[/\\:*?"<>|]/g,"-");document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
