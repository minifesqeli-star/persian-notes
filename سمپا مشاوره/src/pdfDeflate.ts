import { zlibSync } from "fflate";

// Only the audited PDF stream writers call this browser-build adapter. The
// original pako inflate implementation is kept unchanged for all decoding.
// Generated PDF and PNG streams use zlib (not raw deflate or gzip), and the
// audited callers pass either no options or an explicit level-zero option.
export function generatedPdfDeflate(data:Uint8Array, options?:{level:0}):Uint8Array {
  if (!(data instanceof Uint8Array)) throw TypeError("PDF compression requires a byte array");
  if(options!==undefined&&(!options||Object.getPrototypeOf(options)!==Object.prototype||Reflect.ownKeys(options).length!==1||options.level!==0))
    throw Error("Unsupported generated PDF compression options");
  return zlibSync(data,{level:options===undefined?6:0});
}
