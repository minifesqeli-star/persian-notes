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
      // Use one lossless dictionary for the closely related font metric arrays.
      // It is decompressed only when a PDF font is first used, not on page load.
      const glyphs=[...new Set(packedColumns.flatMap(x=>[...x.names,...x.left,...x.right]))];
      const index=new Map(glyphs.map((name,i)=>[name,i]));
      // Whole-array interning avoids re-encoding identical glyph orders,
      // widths and kerning columns when they are outside deflate's window.
      // All references are local to this payload; no approximation or dropped
      // glyphs, widths, metadata, or kerning pairs.
      const arrays: number[][] = [];
      const arrayIndex = new Map<string, number>();
      function intern(values: number[]) {
        const key = JSON.stringify(values);
        const existing = arrayIndex.get(key);
        if (existing !== undefined) return existing;
        const id = arrays.length;
        arrays.push(values);
        arrayIndex.set(key, id);
        return id;
      }
      const glyphIds = (names: string[]) => names.map(n => index.get(n)!);
      type Row = [(typeof packedColumns)[number]["metadata"], number, number, number, number, number];
      // The order of the five references is the original column order.
      const packed: Row[] = packedColumns.map(({metadata,names,widths,left,right,amount}) => [
        metadata, intern(glyphIds(names)), intern(widths), intern(glyphIds(left)),
        intern(glyphIds(right)), intern(amount),
      ]);
      const encoded=deflateSync(Buffer.from(JSON.stringify({glyphs,packed,arrays}),"latin1"),{level:9}).toString("base64");
      function unpack(data:{glyphs:string[];packed:typeof packed;arrays:number[][]}){
        return data.packed.map(([metadata,n,w,l,r,a]) => ({metadata,
          names:data.arrays[n].map(i=>data.glyphs[i]), widths:data.arrays[w],
          left:data.arrays[l].map(i=>data.glyphs[i]), right:data.arrays[r].map(i=>data.glyphs[i]),
          amount:data.arrays[a],
        }));
      }
      const verify=unpack(JSON.parse(inflateSync(Buffer.from(encoded,"base64")).toString("latin1")));
      originals.forEach((original,index)=>deepStrictEqual(restore(verify[index]),original));
      return {
        code: source.replace(load,"fontColumns ||= ("+unpack.toString()+")(JSON.parse(decompressJson(fontColumnsPacked)));\nvar json = fontColumns[compressedJsonForFontName[fontName]];")
          .replace(read,"("+restore.toString()+")(json)")
          .replace("var fontCache = {};","var fontCache = {};\nconst fontColumnsPacked="+JSON.stringify(encoded)+";\nlet fontColumns;"),
        map: null,
      };
    },
  };
}
