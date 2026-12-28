import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { inflateSync, deflateSync } from "node:zlib";
import { deepStrictEqual } from "node:assert";
import type { Plugin } from "vite";

// Keep the full set of PDF fonts within the existing JS budget. Encode
// repetitive metrics by column, then restore their exact shape on font load.
// No runtime request and no modification to the installed pdf-lib package.
type Metrics = {
  CharMetrics: { N: string; WX: number }[];
  KernPairs: [string, string, number][];
};
function columns({ CharMetrics: c, KernPairs: k, ...metadata }: Metrics) {
  return {
    metadata,
    names: c.map((x) => x.N),
    widths: c.map((x) => x.WX),
    left: k.map((x) => x[0]),
    right: k.map((x) => x[1]),
    amount: k.map((x) => x[2]),
  };
}
function restore({
  metadata,
  names,
  widths,
  left,
  right,
  amount,
}: ReturnType<typeof columns>) {
  return {
    ...metadata,
    CharMetrics: names.map((N, i) => ({ N, WX: widths[i] })),
    KernPairs: left.map((l, i) => [l, right[i], amount[i]]),
  };
}
export function compactFontMetrics(): Plugin {
  return {
    name: "consulting-pdf-metrics",
    enforce: "pre",
    apply: "build",
    transform(code, id) {
      if (
        !id
          .replaceAll("\\", "/")
          .endsWith("/@pdf-lib/standard-fonts/es/Font.js")
      )
        return;
      const read = "JSON.parse(json)";
      if (!code.includes(read)) return;
      const originals: Metrics[] = [];
      const packedColumns: ReturnType<typeof columns>[] = [];
      const source = code.replace(
        /import (\w+) from '\.\/([\w-]+\.compressed\.json)';/g,
        (_, name, file) => {
          const packed = JSON.parse(readFileSync(join(dirname(id), file), "utf8"));
          const original = JSON.parse(inflateSync(Buffer.from(packed, "base64")).toString("latin1"));
          const index = originals.length;
          originals.push(original);
          packedColumns.push(columns(original));
          return "const " + name + "=" + index + ";";
        },
      );
      const load = "var json = decompressJson(compressedJsonForFontName[fontName]);";
      if (originals.length !== 14 || !source.includes(load)) return;
      // The standard font kerning tables are sorted, unique sequences of
      // glyph pairs. Intern their exact shared union; each font retains its own
      // signed amount or explicit absence for every pair. No metric is removed.
      // The complete original arrays are compared below before emitting code.
      const glyphs=[...new Set(packedColumns.flatMap(x=>[...x.names,...x.left,...x.right]))].sort();
      const glyphIndex=new Map(glyphs.map((name,i)=>[name,i]));
      const pairKey=(l:string,r:string)=>l+"\0"+r;
      const pairs=[...new Set(packedColumns.flatMap(row=>row.left.map((l,i)=>pairKey(l,row.right[i]))))].sort();
      const pairColumns=[0,1].map(side=>pairs.map(p=>glyphIndex.get(p.split("\0")[side])!));
      const arrays:number[][]=[], arrayIndex=new Map<string,number>();
      function intern(values:number[]){
        const key=JSON.stringify(values), existing=arrayIndex.get(key);
        if(existing!==undefined)return existing;
        const id=arrays.length;arrays.push(values);arrayIndex.set(key,id);return id;
      }
      const amounts:(number|null)[][]=[], amountIndex=new Map<string,number>();
      function internAmounts(values:(number|null)[]){
        const key=JSON.stringify(values),existing=amountIndex.get(key);
        if(existing!==undefined)return existing;
        const id=amounts.length;amounts.push(values);amountIndex.set(key,id);return id;
      }
      type Row=[(typeof packedColumns)[number]["metadata"],number,number,number];
      const packed:Row[]=packedColumns.map(({metadata,names,widths,left,right,amount})=>{
        const lookup=new Map(left.map((l,i)=>[pairKey(l,right[i]),amount[i]]));
        return [metadata,intern(names.map(n=>glyphIndex.get(n)!)),intern(widths),internAmounts(pairs.map(p=>lookup.get(p)??null))];
      });
      // Retain names/widths as exact signed 16-bit integers. Kerning pair
      // columns are delta-coded signed integers with a variable-length byte
      // representation; the amount matrix is interleaved by pair. Zero is
      // reserved for absent, while a present signed amount uses zigzag+1.
      const lengths=arrays.map(a=>a.length), binary=Buffer.alloc(2*lengths.reduce((sum,n)=>sum+n,0));
      let at=0;
      for(const row of arrays)for(const value of row){binary.writeInt16LE(value,at);at+=2;}
      const bytes:number[]=[];
      const zigzag=(n:number)=>n<0?-2*n-1:2*n;
      function write(n:number){
        if(!Number.isSafeInteger(n)||n<0||n>0x7fffffff)throw Error("Invalid PDF font metric integer");
        while(n>=128){bytes.push((n&127)|128);n>>>=7;}bytes.push(n);
      }
      for(const column of pairColumns){let previous=0;for(const value of column){write(zigzag(value-previous));previous=value;}}
      for(let i=0;i<pairs.length;i++)for(const row of amounts){const n=row[i];write(n===null?0:zigzag(n)+1);}
      const encoded=deflateSync(Buffer.concat([Buffer.from(JSON.stringify({glyphs,packed,lengths,pairCount:pairs.length,amountCount:amounts.length})+"\0","latin1"),binary,Buffer.from(bytes)]),{level:9}).toString("base64");
      function unpack(raw:string){
        const split=raw.indexOf("\0");
        const data=JSON.parse(raw.slice(0,split)) as {glyphs:string[];packed:typeof packed;lengths:number[];pairCount:number;amountCount:number};
        let at=split+1;
        const arrays=data.lengths.map(n=>Array.from({length:n},()=>((raw.charCodeAt(at++)|raw.charCodeAt(at++)<<8)<<16)>>16));
        // Method shorthand remains self-contained when Vite/tsx transpiles
        // Function#toString; named local helpers may capture __name.
        const codec={read(){let n=0,shift=0,b=0;do{if(at>=raw.length||shift>=35)throw Error("Invalid PDF font metric payload");b=raw.charCodeAt(at++);n|=(b&127)<<shift;shift+=7;}while(b&128);return n>>>0;},signed(n:number){return n&1?-(n+1)/2:n/2;}};
        const pairColumns=[0,1].map(()=>{let previous=0;return Array.from({length:data.pairCount},()=>previous+=codec.signed(codec.read()));});
        const cols=Array.from({length:data.amountCount},()=>({left:[] as string[],right:[] as string[],amount:[] as number[]}));
        for(let i=0;i<data.pairCount;i++)for(const col of cols){const n=codec.read();if(n){col.left.push(data.glyphs[pairColumns[0][i]]);col.right.push(data.glyphs[pairColumns[1][i]]);col.amount.push(codec.signed(n-1));}}
        if(at!==raw.length)throw Error("Invalid PDF font metric payload");
        return data.packed.map(([metadata,n,w,a])=>({metadata,names:arrays[n].map(i=>data.glyphs[i]),widths:arrays[w],...cols[a]}));
      }
      const verify=unpack(inflateSync(Buffer.from(encoded,"base64")).toString("latin1"));
      originals.forEach((original,index)=>deepStrictEqual(restore(verify[index]),original));
      return {
        code: source.replace(load,"fontColumns ||= ("+unpack.toString()+" )(decompressJson(fontColumnsPacked));\nvar json = fontColumns[compressedJsonForFontName[fontName]];")
          .replace(read,"("+restore.toString()+")(json)")
          .replace("var fontCache = {};","var fontCache = {};\nconst fontColumnsPacked="+JSON.stringify(encoded)+";\nlet fontColumns;"),
        map: null,
      };
    },
  };
}
