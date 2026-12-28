import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const style = readFileSync("src/style.css", "utf8");
const experience = readFileSync("src/experience.css", "utf8");

function declarations(source: string, selector: string) {
  const block = source.match(new RegExp(
    "(?:^|\\n)" + selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}",
  ))?.[1] ?? "";
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([,name,value]) => [name, value.trim()]));
}
function luminance(value: string) {
  const rgb = value === "white" ? "ffffff" : value.slice(1);
  assert.match(rgb, /^[0-9a-f]{6}$/i);
  const c = [0,2,4].map(i => parseInt(rgb.slice(i,i+2),16) / 255)
    .map(x => x <= .04045 ? x/12.92 : ((x+.055)/1.055)**2.4);
  return .2126*c[0]+.7152*c[1]+.0722*c[2];
}
function ratio(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
const base = {...declarations(style, ":root"), ...declarations(experience, ":root")};
const dark = {...base,...declarations(style, ".dark"), ...declarations(experience, ":root.dark")};
const contrast = {...base,...declarations(experience, ":root.contrast")};
const contrastDark = {...dark,...declarations(experience, ":root.contrast"),...declarations(experience, ":root.contrast.dark")};
for (const [mode, tokens] of Object.entries({base,dark,contrast,contrastDark})) {
  test("representative theme token contrast: " + mode, () => {
    for (const background of ["bg","card","soft"]) {
      for (const text of ["ink","muted","accent"]) {
        assert.ok(ratio(tokens[text],tokens[background]) >= 4.5, text + " on " + background);
      }
    }
    assert.ok(ratio("white",tokens.action) >= 4.5, "primary label");
    for (const background of ["bg","card"]) {
      assert.ok(ratio(tokens.field,tokens[background]) >= 3, "field boundary on " + background);
      assert.ok(ratio(tokens.focus,tokens[background]) >= 3,"keyboard focus on " + background);
    }
  });
}
