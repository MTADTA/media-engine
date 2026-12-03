
export const HIVE: { t: string; sub: string; cls: "human" | "ag" }[] = [
  { t: "Your direction", sub: "Story, voice, goals", cls: "human" },
  { t: "Research", sub: "Dated sources", cls: "ag" },
  { t: "Draft variations", sub: "Clips, carousels, words", cls: "ag" },
  { t: "Quality check", sub: "Facts, fit and rights", cls: "ag" },
  { t: "Your Yes", sub: "Yes, Change or No", cls: "human" },
  { t: "Verified sharing", sub: "Only what you approve", cls: "ag" },
  { t: "Your results", sub: "Available evidence", cls: "ag" },
  { t: "Useful patterns", sub: "Inform the next draft", cls: "ag" },
];

const W = 760, H = 520, CX = 380, CY = 262, RX = 232, RY = 182;
const T = 8;
const N = 6;
const GAP = T / N;
const f = (n: number) => n.toFixed(1);

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const agentBrainMarkup = (() => {
  const r = rng(17);
  const step = 360 / HIVE.length;
  const at = (deg: number, rx = RX, ry = RY) => [CX + rx * Math.sin(deg * Math.PI / 180), CY - ry * Math.cos(deg * Math.PI / 180)];


  const BR = { rx: 150, ry: 104 };
  const clusters = [[-70, -30], [62, -38], [-50, 42], [72, 36]];
  const notes: { x: number; y: number; s: number }[] = [];
  for (let i = 0; i < 78; i++) {
    const [ox, oy] = clusters[i % 4];
    const a = r() * Math.PI * 2, d = Math.sqrt(r());
    const x = CX + ox + Math.cos(a) * d * 60, y = CY + oy + Math.sin(a) * d * 40;
    if (((x - CX) / BR.rx) ** 2 + ((y - CY) / BR.ry) ** 2 > 1) { i--; continue; }
    notes.push({ x, y, s: 1.5 + r() * r() * 4 });
  }
  const links = new Set<string>();
  notes.forEach((n, i) => {
    const near = notes.map((m, j) => [j, (m.x - n.x) ** 2 + (m.y - n.y) ** 2] as const).filter(([j]) => j !== i).sort((a, b) => a[1] - b[1]);
    near.slice(0, 2).forEach(([j]) => links.add(i < j ? `${i}-${j}` : `${j}-${i}`));
  });

  notes.forEach((n, i) => { if (n.s > 3.6) links.add(`h-${i}`); });
  const pos = (k: string) => k === "h" ? { x: CX, y: CY } : notes[+k];
  const linkSvg = [...links].map((k) => { const [a, b] = k.split("-").map(pos); return `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}"/>`; }).join("");
  const noteSvg = notes.map((n, i) => `<circle class="note" cx="${f(n.x)}" cy="${f(n.y)}" r="${f(n.s)}" style="--d:${(5 + (i % 7)).toFixed(0)}s;--dl:-${(i * .37 % 5).toFixed(2)}s"/>`).join("");


  const LONG = GAP * 12;
  const grow = Array.from({ length: 8 }, (_, k) => {
    const a = r() * Math.PI * 2, x = CX + Math.cos(a) * (40 + r() * 70), y = CY + Math.sin(a) * (28 + r() * 46);
    const land = (k + .5) / 8.6;
    const on = Math.min(land + .03, .97);
    return `<circle class="note new" cx="${f(x)}" cy="${f(y)}" r="0"><animate attributeName="r" dur="${f(LONG)}s" repeatCount="indefinite" calcMode="linear" keyTimes="0;${land.toFixed(3)};${on.toFixed(3)};.97;1" values="0;0;3.4;3.4;0"/></circle>`;
  }).join("");


  const ring = `M${CX} ${CY - RY}A${RX} ${RY} 0 1 1 ${CX} ${CY + RY}A${RX} ${RY} 0 1 1 ${CX} ${CY - RY}`;
  const lane = (d: number) => `M${CX} ${CY - RY - d}A${RX + d} ${RY + d} 0 1 1 ${CX} ${CY + RY + d}A${RX + d} ${RY + d} 0 1 1 ${CX} ${CY - RY - d}`;
  const move = (path: string, begin: number, extra = "") => `<animateMotion dur="${T}s" repeatCount="indefinite" begin="-${f(begin)}s" path="${path}"${extra}/>`;
  const show = (begin: number, keyTimes: string, values: string) => `<animate attributeName="opacity" dur="${T}s" repeatCount="indefinite" begin="-${f(begin)}s" calcMode="discrete" keyTimes="${keyTimes}" values="${values}"/>`;


  const SKIPPED = new Set([1, 4]);
  const pulses = Array.from({ length: N }, (_, k) => {
    const b = k * GAP;
    const draft = `<circle class="mv pulse" r="4.2">${move(ring, b)}${show(b, "0;.5;1", "1;0;0")}</circle>`;
    const passed = SKIPPED.has(k) ? "" : `<circle class="mv ok" r="4.2">${move(ring, b)}${show(b, "0;.5;1", "0;1;1")}</circle>`;
    const variants = [-14, 14].map((d) => `<circle class="mv lane" r="2.6">${move(lane(d), b)}${show(b, "0;.25;.49;1", "0;1;0;0")}</circle>`).join("");
    return draft + passed + variants;
  }).join("");


  const nodes = HIVE.map((h, i) => {
    const deg = i * step, [x, y] = at(deg);

    const side = Math.abs(x - CX) < 4 || Math.abs(y - CY) < 4 ? "mid" : x > CX ? "r" : "l";
    const lx = side === "mid" ? x : side === "r" ? x + 16 : x - 16;
    const ly = side !== "mid" ? y - 2 : y < CY - 4 ? y - 44 : y > CY + 4 ? y + 34 : y - 40;
    const anchor = side === "mid" ? "middle" : side === "r" ? "start" : "end";
    const flash = h.cls === "human"
      ? `<circle class="mv flash" cx="${f(x)}" cy="${f(y)}" r="9"><animate attributeName="r" dur="${f(GAP)}s" begin="0s" repeatCount="indefinite" keyTimes="0;.4;1" values="9;26;26"/><animate attributeName="opacity" dur="${f(GAP)}s" begin="0s" repeatCount="indefinite" keyTimes="0;.4;1" values=".9;0;0"/></circle>`
      : "";
    const work = h.cls === "ag" ? `<circle class="mv work" cx="${f(x)}" cy="${f(y)}" r="13" style="--wd:${(3 + (i % 3)).toFixed(0)}s"/>` : "";
    return `${flash}${work}<circle class="node ${h.cls}" cx="${f(x)}" cy="${f(y)}" r="${h.cls === "human" ? 9 : 7}"/><text class="t" x="${f(lx)}" y="${f(ly)}" text-anchor="${anchor}">${h.t}</text><text class="sub" x="${f(lx)}" y="${f(ly + 19)}" text-anchor="${anchor}">${h.sub}</text>`;
  }).join("");


  const nearest = (x: number, y: number) => notes.reduce((b, n) => ((n.x - x) ** 2 + (n.y - y) ** 2 < (b.x - x) ** 2 + (b.y - y) ** 2 ? n : b));
  const reads = HIVE.map((h, i) => {
    if (h.cls === "human" || h.t === "Useful patterns") return "";
    const [x, y] = at(i * step), n = nearest(x, y);
    const d = 1.6 + (i % 3) * .5;
    const p = `M${f(n.x)} ${f(n.y)}L${f(x)} ${f(y)}`;
    return `<line class="read" x1="${f(x)}" y1="${f(y)}" x2="${f(n.x)}" y2="${f(n.y)}"><animate attributeName="opacity" dur="${(3.1 + i * .7).toFixed(1)}s" begin="-${(i * .9).toFixed(1)}s" repeatCount="indefinite" values="0;.7;0"/></line>` +
      [0, .5].map((o) => `<circle class="mv fetch" r="2.2"><animateMotion dur="${f(d)}s" begin="-${(i * .37 + o * d).toFixed(2)}s" repeatCount="indefinite" path="${p}"/></circle>`).join("");
  }).join("");
  const writes = HIVE.map((h, i) => {
    if (h.t !== "Your Yes" && h.t !== "Useful patterns") return "";
    const deg = i * step, [x, y] = at(deg);
    const when = (deg / 360 * T) % GAP;
    const p = `M${f(x)} ${f(y)}L${CX} ${CY}`;
    return `<path class="write" d="${p}"/><circle class="mv learn" r="3.4"><animateMotion dur="${f(GAP * 2)}s" begin="${f(when)}s" repeatCount="indefinite" keyTimes="0;.5;1" keyPoints="0;1;1" calcMode="linear" path="${p}"/><animate attributeName="opacity" dur="${f(GAP * 2)}s" begin="${f(when)}s" repeatCount="indefinite" keyTimes="0;.49;.5;1" values="1;1;0;0"/></circle>`;
  }).join("");


  const linkList = [...links].map((k) => k.split("-").map(pos));
  const sparks = Array.from({ length: 22 }, (_, k) => {
    const [a, b] = linkList[Math.floor(r() * linkList.length)];
    const d = .6 + r() * 1.1, back = k % 2 ? `M${f(b.x)} ${f(b.y)}L${f(a.x)} ${f(a.y)}` : `M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`;
    return `<circle class="mv spark" r="1.7"><animateMotion dur="${f(d)}s" begin="-${(r() * 3).toFixed(2)}s" repeatCount="indefinite" path="${back}"/><animate attributeName="opacity" dur="${f(d)}s" begin="-${(r() * 3).toFixed(2)}s" repeatCount="indefinite" values="0;1;0"/></circle>`;
  }).join("");



  const stream = (cls: string, from: [number, number], to: [number, number], n: number, d: number, off = 0) =>
    Array.from({ length: n }, (_, k) => {
      const jx = (r() - .5) * 60, jy = (r() - .5) * 40;
      const p = `M${f(from[0] + jx)} ${f(from[1] + jy)}L${f(to[0])} ${f(to[1])}`;
      return `<circle class="mv ${cls}" r="2.4"><animateMotion dur="${f(d)}s" begin="-${f(off + k * d / n)}s" repeatCount="indefinite" path="${p}"/><animate attributeName="opacity" dur="${f(d)}s" begin="-${f(off + k * d / n)}s" repeatCount="indefinite" keyTimes="0;.15;.85;1" values="0;1;1;0"/></circle>`;
    }).join("");
  const nodeAt = (t: string) => at(HIVE.findIndex((h) => h.t === t) * step) as [number, number];
  const research = nodeAt("Research"), posting = nodeAt("Verified sharing"), perf = nodeAt("Your results");
  const world = stream("sig", [W - 30, 40], research, 5, 2.2) +
    stream("out", posting, [24, H - 26], 4, 1.8, .4) +
    stream("sig", [10, CY + 120], perf, 4, 2.0, .9);



  const trees = HIVE.map((h, i) => {
    if (h.cls !== "ag") return "";
    const deg = i * step, [x, y] = at(deg);
    const when = ((deg / 360 * T) % GAP) + .05;
    const len = Math.hypot(CX - x, CY - y), ux = (CX - x) / len, uy = (CY - y) / len;
    const dir = (a: number, d: number, ox: number, oy: number) => { const c = Math.cos(a), s2 = Math.sin(a); return [ox + (ux * c - uy * s2) * d, oy + (ux * s2 + uy * c) * d]; };
    const seg = (ax: number, ay: number, bx: number, by: number) => `M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}`;
    const dot = (cls: string, p: string, kt: string, kp: string, ot: string, ov: string, rad: number) =>
      `<circle class="mv ${cls}" r="${rad}"><animateMotion dur="${f(GAP)}s" begin="${f(when)}s" repeatCount="indefinite" calcMode="linear" keyTimes="${kt}" keyPoints="${kp}" path="${p}"/><animate attributeName="opacity" dur="${f(GAP)}s" begin="${f(when)}s" repeatCount="indefinite" calcMode="discrete" keyTimes="${ot}" values="${ov}"/></circle>`;
    let out = "";

    const gen = (ox: number, oy: number, a0: number, depth: number) => {
      const spread = [.58, .3, .17][depth], d = [32, 26, 20][depth], k0 = depth / 3, k1 = (depth + 1) / 3;
      const angles = depth === 0 ? [-spread, 0, spread] : [-spread, spread];
      angles.forEach((a) => {
        const [bx, by] = dir(a0 + a, d, ox, oy);
        const p = seg(ox, oy, bx, by);
        const t0 = (k0 * .9).toFixed(2), t1 = (k1 * .9).toFixed(2);
        out += `<path class="twig" d="${p}"/>` + dot(["bud", "leaf", "tip"][depth], p, depth ? `0;${t0};${t1};1` : `0;${t1};1`, depth ? "0;0;1;1" : "0;1;1",
          depth ? `0;${t0};${(+t1 + .06).toFixed(2)};1` : `0;${(+t1 + .06).toFixed(2)};1`, depth ? "0;1;0;0" : "1;0;0", [2.6, 2, 1.5][depth]);
        if (depth < 2) gen(bx, by, a0 + a, depth + 1);
      });
    };
    gen(x, y, 0, 0);
    return out;
  }).join("");


  const winners = nodeAt("Useful patterns"), deriv = nodeAt("Draft variations");
  const recycle = `M${f(winners[0])} ${f(winners[1])}Q${CX} ${f(CY - RY * .62)} ${f(deriv[0])} ${f(deriv[1])}`;
  const seed = Array.from({ length: 4 }, (_, k) => `<circle class="mv ok" r="2.8"><animateMotion dur="3.2s" begin="-${f(k * .8)}s" repeatCount="indefinite" path="${recycle}"/></circle>`).join("");

  const label = "An illustrative agent brain and content loop: your story and goals, research, draft variations, quality checks, your Yes or changes, verified sharing, available results and useful patterns. Notes and feedback inform future drafts. The pulses illustrate the process, not live account activity or measured results.";
  return `<svg class="diagram hive" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">
  <ellipse class="ring" cx="${CX}" cy="${CY}" rx="${RX}" ry="${RY}"/>
  <g class="links">${linkSvg}</g>${reads}${writes}
  <g class="notes">${noteSvg}${grow}</g>${sparks}${world}<path class="recycle" d="${recycle}"/>${trees}${seed}
  <circle class="hub" cx="${CX}" cy="${CY}" r="11"/>
  <text class="hubt" x="${CX}" y="${CY - BR.ry - 14}" text-anchor="middle">AGENT MEMORY</text>
  ${pulses}${nodes}
</svg>
<ol class="fly-list">${HIVE.map((h) => `<li class="${h.cls}"><b>${h.t}</b><span>${h.sub}</span></li>`).join("")}</ol>`;
})();
