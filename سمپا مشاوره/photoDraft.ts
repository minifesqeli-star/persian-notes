// Browser-side selection hints; server remains responsible for complete decoding.
export const photoAccept="image/png,image/jpeg,application/pdf,image/heic,image/heif,.heic,.heif";
export const isHeif=(mime?:string)=>mime==="image/heic"||mime==="image/heif";
export async function photoDraftType(file:File){
 const mime=file.type.toLowerCase(),name=file.name.toLowerCase();
 if(["image/png","image/jpeg","application/pdf"].includes(mime))return mime;
 if(!isHeif(mime)&&!(["","application/octet-stream"].includes(mime)&&/\.(heic|heif)$/.test(name)))return "";
 const b=new Uint8Array(await file.slice(0,4096).arrayBuffer()),str=(i:number)=>String.fromCharCode(...b.slice(i,i+4));
 if(b.length<16||str(4)!=="ftyp")return "";
 const size=new DataView(b.buffer).getUint32(0);if(size<16||size>b.length||size%4)return "";
 const brands=[str(8)];for(let i=16;i<size;i+=4)brands.push(str(i));
 if(brands.some(v=>v==="avif"||v==="avis")||!brands.some(v=>["heic","heix","hevc","hevx","heim","heis","hevm","hevs","mif1"].includes(v)))return "";
 return mime==="image/heif"||name.endsWith(".heif")?"image/heif":"image/heic";
}
