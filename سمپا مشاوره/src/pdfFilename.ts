// The full identity remains inside the PDF. Limit the optional filename
// component by UTF-8 bytes for cross-platform filesystem limits.
export function planPdfFilename(student:string,date:string,format=""){
  const safe=(student||"برنامه").replace(/[/\\:*?"<>|\u0000-\u001f]/g,"-");
  const encoder=new TextEncoder();let name="",bytes=0;
  for(const char of safe){const n=encoder.encode(char).length;if(bytes+n>130)break;name+=char;bytes+=n;}
  return "سمپا-"+(name.trim()||"برنامه")+"-"+date.replaceAll("/","-")+(format?"-"+format:"")+".pdf";
}
