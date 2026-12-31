import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import qrcode from "qrcode-generator";
import { DownloadBanner, DownloadPage } from "../src/Download";
import { detectDevice } from "../src/webInstall";
import { publicPage } from "../src/publicRoutes";
import links from "../src/downloadLinks.json";

test("download navigation, platform links and web entry are present before JavaScript", () => {
  const banner = renderToStaticMarkup(createElement(DownloadBanner));
  const html = renderToStaticMarkup(createElement(DownloadPage));
  assert.equal(publicPage("/download.html"), "download");
  assert.match(banner, /href="\/download\.html"/);
  for (const device of ["android", "windows", "ios"]) {
    assert.ok(banner.includes('href="/download.html?platform=' + device + '"'));
    assert.ok(html.includes('id="dl-view-' + device + '"'));
  }
  assert.equal((html.match(/href="\/app\/login\/"/g) ?? []).length, 3);
  assert.match(html, /Add to Home Screen/);
  assert.match(html, /Open as Web App/);
  assert.match(html, /Edge/);
  assert.doesNotMatch(
    html.slice(html.indexOf('id="dl-view-ios"')),
    /dl-channel|APK|مایکت|بازار/,
  );
});

test("only configured HTTPS distribution links are actionable", () => {
  const html = renderToStaticMarkup(createElement(DownloadPage));
  assert.doesNotMatch(html, /href="(?:|#)"/);
  let upcoming = 0;
  for (const href of Object.values(links)) {
    if (!href) {
      upcoming++;
      continue;
    }
    const url = new URL(href);
    assert.equal(url.protocol, "https:");
    assert.equal(url.username + url.password, "");
    assert.ok(html.includes('href="' + href.replaceAll("&", "&amp;") + '"'));
  }
  assert.equal(html.match(/به‌زودی/g)?.length ?? 0, upcoming);
});

test("device suggestions distinguish tablets in desktop mode from desktop browsers", () => {
  assert.equal(detectDevice("Windows NT 10.0", 0), "windows");
  assert.equal(detectDevice("Linux; Android 15", 3), "android");
  assert.equal(detectDevice("iPhone; CPU iPhone OS 17_0", 5), "ios");
  assert.equal(detectDevice("Macintosh; Intel Mac OS X", 5), "ios");
  assert.equal(detectDevice("Macintosh; Intel Mac OS X", 0), null);
});

test("QR code is a first-party public download link", async () => {
  const qr = qrcode(0, "M");
  qr.addData("https://sampastudy.ir/download.html");
  qr.make();
  const expected = qr
    .createSvgTag({ cellSize: 4, margin: 16, scalable: true })
    .replace('fill="black"', 'fill="#321b42"');
  assert.equal(
    (await readFile("public/download-qr.svg", "utf8")).trim(),
    expected,
  );
});
