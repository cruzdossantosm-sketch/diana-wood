import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const barlow = readFileSync(
  "/workspace/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff",
).toString("base64");
const outfit = readFileSync(
  "/workspace/node_modules/@fontsource/outfit/files/outfit-latin-500-normal.woff",
).toString("base64");

const ticks = Array.from({ length: 60 }, (_, i) => {
  const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
  const long = i % 5 === 0;
  const inner = long ? 100 : 106;
  const outer = 114;
  const x1 = (120 + Math.cos(angle) * inner).toFixed(2);
  const y1 = (120 + Math.sin(angle) * inner).toFixed(2);
  const x2 = (120 + Math.cos(angle) * outer).toFixed(2);
  const y2 = (120 + Math.sin(angle) * outer).toFixed(2);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#b7a49c" stroke-width="${long ? 1.6 : 0.9}"/>`;
}).join("");

const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  @font-face {
    font-family: "Barlow Condensed";
    src: url("data:font/woff;base64,${barlow}") format("woff");
    font-weight: 700;
    font-style: normal;
  }
  @font-face {
    font-family: "Outfit";
    src: url("data:font/woff;base64,${outfit}") format("woff");
    font-weight: 500;
    font-style: normal;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1200px; height: 630px; overflow: hidden; background: #140c0e; }
  .card {
    width: 1200px;
    height: 630px;
    background: #140c0e;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 64px;
  }
  .btn {
    position: relative;
    width: 268px;
    height: 268px;
    flex: none;
  }
  .btn svg { position: absolute; inset: 0; width: 268px; height: 268px; }
  .disc {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 184px;
    height: 184px;
    transform: translate(-50%, -50%);
    border-radius: 999px;
    background: #e10600;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #f6f0ea;
    font-family: "Barlow Condensed", sans-serif;
    font-weight: 700;
    font-size: 72px;
    line-height: 1;
    letter-spacing: 0.14em;
    text-indent: 0.14em;
  }
  .copy { display: flex; flex-direction: column; align-items: flex-start; }
  .title {
    font-family: "Barlow Condensed", sans-serif;
    font-weight: 700;
    font-size: 214px;
    line-height: 0.8;
    letter-spacing: 0.16em;
    text-indent: 0.16em;
    color: #f6f0ea;
  }
  .sub {
    margin-top: 22px;
    font-family: "Outfit", sans-serif;
    font-weight: 500;
    font-size: 28px;
    line-height: 1;
    letter-spacing: 0.02em;
    color: #b7a49c;
  }
</style>
</head>
<body>
  <div class="card">
    <div class="btn">
      <svg viewBox="0 0 240 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        ${ticks}
        <circle cx="120" cy="120" r="92" fill="none" stroke="#e10600" stroke-width="3"/>
      </svg>
      <div class="disc">SOS</div>
    </div>
    <div class="copy">
      <div class="title">FAROL</div>
      <div class="sub">Pedido de socorro</div>
    </div>
  </div>
</body>
</html>`;

writeFileSync("/workspace/.grok/og-card.html", html);

const browser = await chromium.launch({
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1,
});
await page.goto("file:///workspace/.grok/og-card.html", { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
const metrics = await page.evaluate(() => {
  const ink = (sel) => {
    const el = document.querySelector(sel);
    const r = document.createRange();
    r.selectNodeContents(el);
    const b = r.getBoundingClientRect();
    return {
      x: Math.round(b.x),
      y: Math.round(b.y),
      w: Math.round(b.width),
      h: Math.round(b.height),
      right: Math.round(b.right),
      bottom: Math.round(b.bottom),
    };
  };
  const card = document.querySelector(".card").getBoundingClientRect();
  return { card: { w: card.width, h: card.height }, title: ink(".title"), sub: ink(".sub"), disc: ink(".disc") };
});
console.log(JSON.stringify(metrics, null, 2));
await page.screenshot({
  path: "/workspace/.grok/og-raw.png",
  type: "png",
  clip: { x: 0, y: 0, width: 1200, height: 630 },
});
await browser.close();
console.log("rendered");
