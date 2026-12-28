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
      let count = 0;
      const source = code.replace(
        /import (\w+) from '\.\/([\w-]+\.compressed\.json)';/g,
        (_, name, file) => {
          const packed = JSON.parse(
            readFileSync(join(dirname(id), file), "utf8"),
          );
          const original = JSON.parse(
            inflateSync(Buffer.from(packed, "base64")).toString("latin1"),
          );
          const encoded = deflateSync(
            Buffer.from(JSON.stringify(columns(original)), "latin1"),
          ).toString("base64");
          deepStrictEqual(
            restore(
              JSON.parse(
                inflateSync(Buffer.from(encoded, "base64")).toString("latin1"),
              ),
            ),
            original,
          );
          count++;
          return "const " + name + '="' + encoded + '";';
        },
      );
      if (count !== 14) return;
      return {
        code: source.replace(
          read,
          "(" + restore.toString() + ")(JSON.parse(json))",
        ),
        map: null,
      };
    },
  };
}
