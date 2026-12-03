{
/* ===== core: utilidades, cálculo ISO 748, gráficos ===== */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = s => { if (s === null || s === undefined || String(s).trim() === "") return NaN; return parseFloat(String(s).replace(",", ".")); };
const fmt = (x, d = 2) => Number.isFinite(x) ? x.toLocaleString("es-CL", {minimumFractionDigits: d, maximumFractionDigits: d}) : "–";
const dec = (x, d = 3) => String(+x.toFixed(d)).replace(".", ",");
const pad = n => String(n).padStart(2, "0");
const today = () => { const t = new Date(); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`; };
const nowHM = () => { const t = new Date(); return `${pad(t.getHours())}:${pad(t.getMinutes())}`; };
const uid = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const FIELDS = ["campana","punto","fecha","hi","ht","ri","rf","ancho","bl","dl","br","dr","inicio","aforador","anotador","este","norte","equipo","vmin","dur","metodo","obs","nplan"];
const ZN = {MI: "Margen izq.", C: "Centro", MD: "Margen der."};
const blankV = b => ({b: b ?? "", d: "", r6: ["","",""], r2: ["","",""], r8: ["","",""], th: "", flag: false, nota: "", zona: "auto"});
/* ---------- cálculo: sección media (ISO 748:2021, 8.1.3) ---------- */
const vals = arr => (arr || []).map(num).filter(Number.isFinite);
const mean = xs => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN;
const sd = xs => { if (xs.length < 2) return NaN; const m = mean(xs); return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1)); };
const useTwo = (a, d) => a.metodo === "2p" || (a.metodo !== "1p" && Number.isFinite(d) && d >= 0.75);

function compute(a) {
  const vs = a.verts.map((x, i) => {
    const d = num(x.d), two = useTwo(a, d);
    const v6 = mean(vals(x.r6)), v2 = mean(vals(x.r2)), v8 = mean(vals(x.r8));
    let v = two ? (v2 + v8) / 2 : v6;
    const th = num(x.th); if (Number.isFinite(th)) v *= Math.cos(th * Math.PI / 180);
    const rs = two ? [vals(x.r2), vals(x.r8)] : [vals(x.r6)];
    const cvs = rs.filter(r => r.length > 1).map(r => 100 * sd(r) / Math.abs(mean(r)));
    return {i, b: num(x.b), d, two, v, v2, v8, rs, cv: cvs.length ? Math.max(...cvs) : NaN, flag: x.flag, zsel: x.zona};
  });
  let bl = num(a.bl), br = num(a.br);
  const W0 = num(a.ancho);
  if (!Number.isFinite(bl)) bl = 0;
  if (!Number.isFinite(br)) br = Number.isFinite(W0) ? bl + W0 : NaN;
  const missingB = vs.some(x => !Number.isFinite(x.b));
  if (missingB && Number.isFinite(br)) vs.forEach((x, k) => x.b = bl + (br - bl) * (k + 0.5) / vs.length);
  const dl = Number.isFinite(num(a.dl)) ? num(a.dl) : 0, dr = Number.isFinite(num(a.dr)) ? num(a.dr) : 0;
  const pts = [{b: bl, d: dl}, ...vs, {b: br, d: dr}];
  let Q = 0, A = 0;
  for (let k = 1; k < pts.length - 1; k++) {
    const p = pts[k], w = (pts[k + 1].b - pts[k - 1].b) / 2;
    p.w = w; p.a = Number.isFinite(p.d) && Number.isFinite(w) ? p.d * w : NaN;
    p.q = Number.isFinite(p.a) && Number.isFinite(p.v) ? p.a * p.v : NaN;
    if (Number.isFinite(p.q)) Q += p.q;
    if (Number.isFinite(p.a)) A += p.a;
  }
  if (vs.length && Number.isFinite(br)) A += dl * (pts[1].b - bl) / 2 + dr * (br - pts[pts.length - 2].b) / 2;
  const W = br - bl, first = a.inicio === "MD" ? "MD" : "MI", last = first === "MI" ? "MD" : "MI";
  vs.forEach(p => {
    p.pct = Q > 0 && Number.isFinite(p.q) ? 100 * p.q / Q : NaN;
    if (ZN[p.zsel]) p.z = p.zsel;
    else { const t = (p.b - bl) / W; p.z = !Number.isFinite(t) ? "C" : t < 1 / 3 ? first : t < 2 / 3 ? "C" : last; }
  });
  return {vs, Q, A, W, bl, br, dl, dr, missingB, V: A > 0 ? Q / A : NaN};
}
function isoN(W) { return W < 0.5 ? 15 : W <= 5 ? 20 : 22; }
function isoOld(W) { return W < 0.5 ? 5 : W <= 1 ? 6 : W <= 3 ? 7 : W <= 5 ? 13 : 22; }

/* ---------- revisión ISO ---------- */
function checks(a, c) {
  const out = [], add = (k, t, s) => out.push({k, t, s: s || ""});
  const n = c.vs.length, W = Number.isFinite(c.W) ? c.W : num(a.ancho);
  if (!n) { add("bad", "Sin verticales", "Agrega la primera vertical."); return out; }
  const bs = a.verts.map(x => num(x.b));
  if (c.missingB) add("bad", "Faltan distancias b", "Se calculó suponiendo verticales equiespaciadas. Anota la distancia acumulada de cada vertical (6.2).");
  else if (bs.some((b, i) => i && b <= bs[i - 1])) add("bad", "Distancias b no crecientes", "Revisa el orden o los valores de b.");
  else add("ok", "Distancias b completas y en orden");
  if (Number.isFinite(W) && W > 0) {
    const req = isoN(W), old = isoOld(W);
    if (n >= req) add("ok", `${n} verticales (mínimo ${req} para ${fmt(W)} m)`, "7.1.2");
    else if (n >= old) add("warn", `${n} verticales: bajo el mínimo de ${req}`, `Cumple solo el criterio heredado (≥ ${old}), con mayor incertidumbre (7.1.2).`);
    else add("bad", `${n} verticales: bajo el mínimo de ${req}`, "No cumple ni el criterio heredado (7.1.2).");
    const W0 = num(a.ancho);
    if (Number.isFinite(W0) && Math.abs(W - W0) / W0 > 0.05) add("warn", "Ancho entre bordes distinto del ancho superficial", `${fmt(W)} m entre bordes frente a ${fmt(W0)} m anotado.`);
  } else add("bad", "Falta el ancho o los bordes", "Anota los bordes de agua en la huincha.");
  const mx = Math.max(...c.vs.map(p => p.pct).filter(Number.isFinite));
  if (Number.isFinite(mx)) {
    const who = c.vs.filter(p => p.pct > 10).map(p => p.i + 1).join(", ");
    if (mx <= 5) add("ok", `Segmento máximo ${fmt(mx, 1)} % del caudal`, "Bajo el 5 % recomendado.");
    else if (mx <= 10) add("warn", `Segmento máximo ${fmt(mx, 1)} % del caudal`, "Bajo el límite de 10 %, sobre el 5 % recomendado.");
    else add("bad", `Segmento máximo ${fmt(mx, 1)} % del caudal`, `Supera el 10 % en vertical ${who}: agrega verticales a su lado (7.1.2).`);
  }
  const vmin = num(a.vmin);
  if (Number.isFinite(vmin)) {
    const low = c.vs.filter(p => Number.isFinite(p.v) && Math.abs(p.v) < vmin).length;
    if (!low) add("ok", `Velocidades sobre ${fmt(vmin, 3)} m/s`, "Dentro del rango del equipo.");
    else add(low / n > 0.2 ? "bad" : "warn", `${low} de ${n} verticales bajo ${fmt(vmin, 3)} m/s`, "Fuera del rango calibrado del equipo (7.1.6 d).");
  } else add("warn", "Falta la velocidad mínima del equipo", "Anótala desde el certificado o la ficha técnica.");
  const ri = num(a.ri), rf = num(a.rf);
  if (!Number.isFinite(ri) || !Number.isFinite(rf)) add("bad", "Falta lectura de regla al inicio o al término", "Obligatoria (5.2.3). Sin ella el aforo no sirve para la curva nivel–caudal.");
  else if (Math.abs(rf - ri) > 1) add("warn", `La regla cambió ${fmt(Math.abs(rf - ri), 1)} cm durante el aforo`, "Flujo no permanente: registra el nivel cada 30 min (5.2.3).");
  else add("ok", "Regla estable durante el aforo");
  if (!a.hi || !a.ht) add("warn", "Falta hora de inicio o de término");
  const dur = num(a.dur);
  if (Number.isFinite(dur) && dur < 30) add("bad", `Lecturas de ${dur} s`, "Mínimo 30 s por punto (7.1.2).");
  const sp = c.vs.filter(p => p.cv > 10).map(p => p.i + 1);
  const tp = c.vs.filter(p => p.two && Number.isFinite(p.v2) && Number.isFinite(p.v8) && !(p.v8 < p.v2 && p.v2 < 2 * p.v8)).map(p => p.i + 1);
  const single = c.vs.every(p => p.rs.every(r => r.length < 2));
  if (sp.length) add("warn", "Lecturas repetidas difieren más de 10 %", `Vertical ${sp.join(", ")}: repite la medición.`);
  else if (single) add("warn", "Una sola lectura por punto", "Toma 2 o 3 lecturas para detectar pulsaciones.");
  else add("ok", "Lecturas repetidas consistentes");
  if (tp.length) add("warn", "Perfil anómalo en 2 puntos", `Vertical ${tp.join(", ")}: no cumple v0,8 < v0,2 < 2·v0,8.`);
  const fl = c.vs.filter(p => p.flag).map(p => p.i + 1);
  if (fl.length) add("bad", "Contraflujo, remolino o agua muerta", `Vertical ${fl.join(", ")}. Sitio a evitar (5.1 f).`);
  return out;
}

/* ---------- gráficos a escala ---------- */
function nice(min, max, count) {
  const span = max - min || 1, raw = span / Math.max(1, count), mag = 10 ** Math.floor(Math.log10(raw)), e = raw / mag;
  const step = (e >= 7.5 ? 10 : e >= 3.5 ? 5 : e >= 1.5 ? 2 : 1) * mag;
  const t = []; for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step) t.push(+v.toFixed(10));
  return {t, step};
}
const tl = (x, step) => fmt(x, step >= 1 ? 0 : step >= 0.1 ? 1 : 2);
const zc = z => `var(--z${z})`;
function drawSection(svg, a, opt) {
  const W = svg.clientWidth, H = svg.clientHeight; if (!W || !H) return;
  if (!a) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="15">Sin aforos en este punto</text>`; return; }
  const c = compute(a), narrow = W < 520;
  const vs = c.vs.filter(p => Number.isFinite(p.b));
  if (!vs.length || !Number.isFinite(c.br)) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="15">Ingresa el ancho y las verticales</text>`; return; }
  const m = {l: 50, r: 14, t: 22, b: 40}, gap = 30;
  const x0 = Math.min(c.bl, ...vs.map(p => p.b - (p.w || 0) / 2)), x1 = Math.max(c.br, ...vs.map(p => p.b + (p.w || 0) / 2));
  const X = b => m.l + (b - x0) / (x1 - x0) * (W - m.l - m.r);
  const tH = (H - m.t - m.b - gap) * 0.42, tB = m.t + tH, bT = tB + gap, bB = H - m.b;
  const pmaxRaw = Math.max(12, ...vs.map(p => p.pct).filter(Number.isFinite));
  const py = nice(0, pmaxRaw, narrow ? 3 : 4), pmax = py.t[py.t.length - 1] < pmaxRaw ? py.t[py.t.length - 1] + py.step : py.t[py.t.length - 1];
  const P = v => tB - v / pmax * tH;
  const dmaxRaw = Math.max(0.05, c.dl, c.dr, ...vs.map(p => p.d).filter(Number.isFinite));
  const dy = nice(0, dmaxRaw, narrow ? 3 : 4), dmax = dy.t[dy.t.length - 1] < dmaxRaw ? dy.t[dy.t.length - 1] + dy.step : dy.t[dy.t.length - 1];
  const Y = d => bT + d / dmax * (bB - bT);
  const sel = new Set(opt.zones || []), hl = sel.size > 0;
  let s = "";
  if (hl) ["MI", "C", "MD"].filter(z => sel.has(z)).forEach(z => {
    const zz = vs.filter(p => p.z === z); if (!zz.length) return;
    const a0 = Math.min(...zz.map(p => p.b - (p.w || 0) / 2)), a1 = Math.max(...zz.map(p => p.b + (p.w || 0) / 2));
    s += `<rect x="${X(a0)}" y="${m.t}" width="${X(a1) - X(a0)}" height="${bB - m.t}" fill="${zc(z)}" opacity=".12"/>`;
    s += `<text x="${(X(a0) + X(a1)) / 2}" y="${bT - 8}" text-anchor="middle" font-size="13" font-weight="600" fill="var(--pri)">${narrow ? z : ZN[z]}</text>`;
  });
  py.t.forEach(t => { if (t > pmax + 1e-9) return; s += `<line x1="${m.l}" x2="${W - m.r}" y1="${P(t)}" y2="${P(t)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${P(t) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${tl(t, py.step)}</text>`; });
  s += `<text x="${m.l}" y="14" font-size="13" fill="var(--mute)">Aporte al caudal, % de Q</text>`;
  vs.forEach(p => {
    if (!Number.isFinite(p.pct) || !Number.isFinite(p.w)) return;
    const xa = X(p.b - p.w / 2) + 0.5, xb = X(p.b + p.w / 2) - 0.5, col = hl ? zc(p.z) : p.pct > 10 ? "var(--bad)" : p.pct > 5 ? "var(--warn)" : "var(--dat)";
    s += `<rect x="${xa}" y="${P(p.pct)}" width="${Math.max(1, xb - xa)}" height="${tB - P(p.pct)}" fill="${col}" opacity="${hl && !sel.has(p.z) ? .22 : 1}"/>`;
  });
  if (10 <= pmax) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${P(10)}" y2="${P(10)}" stroke="var(--bad)" stroke-dasharray="5 4"/><text x="${W - m.r}" y="${P(10) - 4}" text-anchor="end" font-size="12" fill="var(--bad)">límite 10 %</text>`;
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${tB}" y2="${tB}" stroke="var(--ink)"/>`;
  const prof = [{b: c.bl, d: c.dl}, ...vs.filter(p => Number.isFinite(p.d)), {b: c.br, d: c.dr}];
  const bed = prof.map(p => `${X(p.b).toFixed(1)},${Y(p.d).toFixed(1)}`).join(" ");
  s += `<polygon points="${bed} ${X(c.br)},${bB} ${X(c.bl)},${bB}" fill="var(--bed)" opacity=".85"/>`;
  s += `<polygon points="${X(c.bl)},${bT} ${bed} ${X(c.br)},${bT}" fill="var(--waterSoft)"/>`;
  dy.t.forEach(t => { if (t > dmax + 1e-9) return; s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="var(--ink)" stroke-opacity=".12"/><text x="${m.l - 6}" y="${Y(t) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${tl(t, dy.step)}</text>`; });
  s += `<line x1="${X(c.bl)}" x2="${X(c.br)}" y1="${bT}" y2="${bT}" stroke="var(--dat)" stroke-width="2.5"/>`;
  s += `<polyline points="${bed}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>`;
  vs.forEach(p => {
    const x = X(p.b), d = Number.isFinite(p.d) ? p.d : 0, dim = hl && !sel.has(p.z);
    s += `<line x1="${x}" x2="${x}" y1="${bT}" y2="${Y(d)}" stroke="var(--ink)" stroke-opacity="${dim ? .12 : .4}"/>`;
    (p.two ? [0.2, 0.8] : [0.6]).forEach(f => { s += `<circle cx="${x}" cy="${Y(d * f)}" r="3.5" fill="${p.flag ? "var(--bad)" : hl ? zc(p.z) : "var(--dat)"}" opacity="${dim ? .3 : 1}"/>`; });
    if (!narrow || vs.length <= 12) s += `<text x="${x}" y="${bT - (hl ? 22 : 6)}" text-anchor="middle" font-size="11" fill="var(--mute)">${p.i + 1}</text>`;
  });
  s += `<text x="12" y="${(bT + bB) / 2}" font-size="12" fill="var(--mute)" transform="rotate(-90 12 ${(bT + bB) / 2})" text-anchor="middle">Profundidad (m)</text>`;
  const xt = nice(x0, x1, narrow ? 4 : 8);
  xt.t.forEach(t => { const x = X(t); if (x < m.l - 1 || x > W - m.r + 1) return; s += `<line x1="${x}" x2="${x}" y1="${bB}" y2="${bB + 5}" stroke="var(--ink)"/><text x="${x}" y="${bB + 18}" text-anchor="middle" font-size="12" fill="var(--mute)">${tl(t, xt.step)}</text>`; });
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${bB}" y2="${bB}" stroke="var(--ink)"/>`;
  s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 4}" text-anchor="middle" font-size="12" fill="var(--mute)">Distancia en la huincha, b (m)</text>`;
  const ex = ((bB - bT) / dmax) / ((W - m.l - m.r) / (x1 - x0));
  s += `<text x="${W - m.r}" y="${bB - 6}" text-anchor="end" font-size="12" fill="var(--ink)">Escala vertical ×${fmt(ex, ex < 10 ? 1 : 0)}</text>`;
  svg.innerHTML = s;
}
function statRow(name, xs, d, unit) {
  const m = mean(xs), s = sd(xs);
  return `<tr><td>${name}</td><td>${xs.length}</td><td>${fmt(m, d)} ${unit}</td><td>${fmt(s, d)}</td><td>${Number.isFinite(s) && m ? fmt(100 * s / Math.abs(m), 1) + " %" : "–"}</td><td>${xs.length ? fmt(Math.min(...xs), d) : "–"}</td><td>${xs.length ? fmt(Math.max(...xs), d) : "–"}</td></tr>`;
}
function zoneTable(c) {
  const rows = ["MI", "C", "MD"].map(z => { const vs = c.vs.filter(p => p.z === z), q = vs.reduce((s, p) => s + (Number.isFinite(p.q) ? p.q : 0), 0), A = vs.reduce((s, p) => s + (Number.isFinite(p.a) ? p.a : 0), 0), w = vs.reduce((s, p) => s + (Number.isFinite(p.w) ? p.w : 0), 0);
    return `<tr><td><span class="zdot" style="--zc:${zc(z)}"></span>${ZN[z]}</td><td>${vs.length}</td><td>${fmt(w, 2)}</td><td>${fmt(A, 3)}</td><td>${fmt(q * 1000, 1)}</td><td>${c.Q > 0 ? fmt(100 * q / c.Q, 1) : "–"}</td><td>${A > 0 ? fmt(q / A, 3) : "–"}</td></tr>`; }).join("");
  $("zTable").innerHTML = `<thead><tr><th>Margen</th><th>Vert.</th><th>Ancho (m)</th><th>Área (m²)</th><th>Q (L/s)</th><th>% de Q</th><th>v (m/s)</th></tr></thead><tbody>${rows}</tbody>`;
}

const dist = (a, b) => Math.hypot(a.e - b.e, a.n - b.n);
const DAY = 864e5;
const MESC = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
const fdate = t => { const d = new Date(t); return `${d.getDate()}-${MESC[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`; };
const tOf = a => { const t = Date.parse(`${a.fecha || ""}T${a.hi || "12:00"}`); return Number.isFinite(t) ? t : NaN; };
const qOf = a => compute(a).Q * 1000;
const hOf = a => { const ri = num(a.ri), rf = num(a.rf); return Number.isFinite(ri) && Number.isFinite(rf) ? (ri + rf) / 2 : Number.isFinite(ri) ? ri : rf; };
/* ---------- gráfico temporal genérico ---------- */
function tchart(el, o) {
  const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
  const pts = o.pts.filter(p => Number.isFinite(p.t) && Number.isFinite(p.y));
  if (!pts.length) { el.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="14">${esc(o.empty || "Sin datos")}</text>`; return; }
  let t0 = Math.min(...pts.map(p => p.t)), t1 = Math.max(...pts.map(p => p.t));
  if (t1 - t0 < 10 * DAY) { const c = (t0 + t1) / 2; t0 = c - 5 * DAY; t1 = c + 5 * DAY; } else { const pd = (t1 - t0) * 0.06; t0 -= pd; t1 += pd; }
  const bands = [];
  (o.bands || []).forEach(b => {
    if (b.month === undefined) { bands.push({...b, a: t0, z: t1}); return; }
    const d0 = new Date(t0);
    for (let d = new Date(d0.getFullYear(), d0.getMonth(), 1); d.getTime() < t1; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      if (d.getMonth() !== b.month) continue;
      bands.push({...b, a: Math.max(t0, d.getTime()), z: Math.min(t1, new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime())});
    }
  });
  const ys = [...pts.map(p => p.y), ...bands.flatMap(b => [b.y0, b.y1]), ...(o.hl || []).map(h => h.y)];
  if (o.trend) ys.push(o.trend.y0, o.trend.y1);
  let y0 = o.zero ? 0 : Math.min(...ys), y1 = Math.max(...ys);
  if (y1 - y0 < 1e-9) { y0 -= 1; y1 += 1; } else if (!o.zero) { const pd = (y1 - y0) * 0.08; y0 -= pd; y1 += pd; }
  const yt = nice(y0, y1, H < 240 ? 3 : 4), ya = o.zero ? 0 : Math.floor(y0 / yt.step + 1e-9) * yt.step, yb = Math.ceil(y1 / yt.step - 1e-9) * yt.step;
  const m = {l: 48, r: 12, t: 22, b: 26};
  const X = t => m.l + (t - t0) / (t1 - t0) * (W - m.l - m.r), Y = y => H - m.b - (y - ya) / ((yb - ya) || 1) * (H - m.t - m.b);
  let s = `<text x="${m.l}" y="14" font-size="12" fill="var(--mute)">${esc(o.ylab)}</text>`;
  for (let v = ya; v <= yb + yt.step * 1e-6; v += yt.step) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${tl(v, yt.step)}</text>`;
  bands.forEach(b => {
    s += `<rect x="${X(b.a)}" y="${Y(b.y1)}" width="${Math.max(1, X(b.z) - X(b.a))}" height="${Math.max(1, Y(b.y0) - Y(b.y1))}" fill="var(--band)" opacity=".38"/>`;
    if (Number.isFinite(b.ym)) s += `<line x1="${X(b.a)}" x2="${X(b.z)}" y1="${Y(b.ym)}" y2="${Y(b.ym)}" stroke="var(--dat)" stroke-dasharray="4 3"/>`;
  });
  (o.hl || []).forEach(h => { s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(h.y)}" y2="${Y(h.y)}" stroke="${h.color}" stroke-width="1.5" stroke-dasharray="6 4"/><text x="${W - m.r}" y="${Y(h.y) - 4}" text-anchor="end" font-size="12" fill="${h.color}">${esc(h.label)}</text>`; });
  if (o.trend) s += `<line x1="${X(o.trend.t0)}" x2="${X(o.trend.t1)}" y1="${Y(o.trend.y0)}" y2="${Y(o.trend.y1)}" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="3 3"/>`;
  if (o.line && pts.length > 1) s += `<polyline points="${pts.map(p => `${X(p.t).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ")}" fill="none" stroke="${o.color}" stroke-width="2"/>`;
  pts.forEach(p => { s += `<circle cx="${X(p.t)}" cy="${Y(p.y)}" r="${p.hollow ? 4 : 4.5}" fill="${p.hollow ? "var(--paper)" : o.color}" stroke="${o.color}" stroke-width="2"><title>${esc(fdate(p.t))}: ${esc(fmt(p.y, 1))}</title></circle>`; });
  const span = (t1 - t0) / DAY, maxT = W < 420 ? 3 : 6, st = [1, 2, 7, 14, 30, 61, 91, 182, 365].find(x => span / x <= maxT) || 365;
  const tick = (t, lab) => { const x = X(t); if (x < m.l - 1 || x > W - m.r + 1) return; s += `<line x1="${x}" x2="${x}" y1="${H - m.b}" y2="${H - m.b + 5}" stroke="var(--ink)"/><text x="${x}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--mute)">${lab}</text>`; };
  if (st >= 30) { const k = Math.round(st / 30), d0 = new Date(t0); for (let d = new Date(d0.getFullYear(), d0.getMonth() + 1, 1); d.getTime() <= t1; d = new Date(d.getFullYear(), d.getMonth() + k, 1)) tick(d.getTime(), `${MESC[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`); }
  else { const d0 = new Date(t0); for (let d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1); d.getTime() <= t1; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + st)) tick(d.getTime(), `${d.getDate()}-${MESC[d.getMonth()]}`); }
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="var(--ink)"/>`;
  el.innerHTML = s;
}

function trendOf(xs) {
  const u = xs.slice(-10); if (u.length < 2) return null;
  const d = u.map(p => (p.t - u[0].t) / DAY), y = u.map(p => p.y), mx = mean(d), my = mean(y), sxx = d.reduce((s, x) => s + (x - mx) ** 2, 0);
  if (d[d.length - 1] < 1 || !sxx) return null;
  const b = d.reduce((s, x, i) => s + (x - mx) * (y[i] - my), 0) / sxx, a0 = my - b * mx;
  return {b, n: u.length, span: d[d.length - 1], t0: u[0].t, t1: u[u.length - 1].t, y0: a0, y1: a0 + b * d[d.length - 1]};
}
const MES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const TO_M3S = {ls: 1e-3, m3s: 1, lmin: 1e-3 / 60, m3h: 1 / 3600, m3d: 1 / 86400};
const dim = (y, mo) => new Date(y, mo + 1, 0).getDate();
const cnum = (x, d) => Number.isFinite(x) ? x.toFixed(d).replace(".", ",") : "";
const cell = v => { const s = String(v ?? ""); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const META = ["campana","punto","fecha","hi","ht","ri","rf","ancho","inicio","aforador","anotador","este","norte","equipo","vmin","dur","metodo"];
const META_H = ["campaña","punto","fecha","hora_inicio","hora_termino","regla_inicio_cm","regla_termino_cm","ancho_superficial_m","huincha_parte_en","aforador","anotador","utm_este","utm_norte","equipo","vmin_equipo_ms","duracion_lectura_s","metodo"];
function vertRows(a) {
  const c = compute(a);
  return c.vs.map(p => { const x = a.verts[p.i];
    return [...META.map(k => a[k]), p.i + 1, p.z, cnum(p.b, 3), cnum(p.d, 3), p.two ? "0,2d+0,8d" : "0,6d", ...x.r6, ...x.r2, ...x.r8, x.th, x.flag ? "sí" : "", cnum(p.v, 4), cnum(p.cv, 1), cnum(p.w, 4), cnum(p.a, 4), cnum(p.q * 1000, 3), cnum(p.pct, 2), c.missingB ? "b supuesta" : "", x.nota]; });
}
const VH = [...META_H, "vertical","margen","b_m","prof_m","punto_medicion","v06_1","v06_2","v06_3","v02_1","v02_2","v02_3","v08_1","v08_2","v08_3","angulo_grados","contraflujo","v_media_ms","cv_lecturas_pct","ancho_parcial_m","area_m2","q_Ls","pct_Q","nota_b","nota"];
function sumRow(a) {
  const c = compute(a), mx = Math.max(...c.vs.map(p => p.pct).filter(Number.isFinite)), qc = checks(a, c);
  const zq = z => cnum(c.vs.filter(p => p.z === z).reduce((s, p) => s + (Number.isFinite(p.q) ? p.q : 0), 0) * 1000, 2);
  return [...META.map(k => a[k]), c.vs.length, cnum(c.W, 3), cnum(c.A, 4), cnum(c.V, 4), cnum(c.Q * 1000, 2), cnum(c.Q * 86400, 1), zq("MI"), zq("C"), zq("MD"), cnum(mx, 1), qc.filter(x => x.k === "bad").length, qc.filter(x => x.k === "warn").length, a.obs];
}
const SH = [...META_H, "n_verticales","ancho_entre_bordes_m","area_m2","v_media_ms","Q_Ls","Q_m3_dia","Q_margen_izq_Ls","Q_centro_Ls","Q_margen_der_Ls","segmento_max_pct","revisiones_falla","revisiones_aviso","observaciones"];
/* ===== geo: UTM (WGS84 / SIRGAS-Chile), KML/KMZ seguro, teselas ===== */
const ELL = {a: 6378137, f: 1 / 298.257223563};   /* SIRGAS usa GRS80: diferencia con WGS84 < 1 mm en UTM */
function utm(lat, lon, zone) {
  zone = zone || Math.floor((lon + 180) / 6) + 1;
  const {a, f} = ELL, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2);
  const l0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180, p = lat * Math.PI / 180, l = lon * Math.PI / 180;
  const N = a / Math.sqrt(1 - e2 * Math.sin(p) ** 2), T = Math.tan(p) ** 2, C = ep2 * Math.cos(p) ** 2, A = Math.cos(p) * (l - l0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const e = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  let n = k0 * (M + N * Math.tan(p) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  if (lat < 0) n += 1e7;
  return {e, n, zone};
}
function utmInv(e, n, zone, south = true) {
  const {a, f} = ELL, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const x = e - 500000, y = south ? n - 1e7 : n, l0 = ((zone - 1) * 6 - 180 + 3) * Math.PI / 180;
  const M = y / k0, mu = M / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256));
  const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
  const N1 = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2), T1 = Math.tan(p1) ** 2, C1 = ep2 * Math.cos(p1) ** 2, R1 = a * (1 - e2) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, D = x / (N1 * k0);
  const lat = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
  const lon = l0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
  return {lat: lat * 180 / Math.PI, lon: lon * 180 / Math.PI};
}
const validLL = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
function haversine(a, b) {
  const R = 6371008.8, r = Math.PI / 180, dl = (b.lat - a.lat) * r, dn = (b.lon - a.lon) * r;
  const h = Math.sin(dl / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/* ---------- lector ZIP mínimo y seguro (KMZ) ---------- */
const ZIP_LIMITS = {file: 30e6, entries: 400, total: 120e6};
async function unzip(buf) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  if (buf.byteLength > ZIP_LIMITS.file) throw new Error("El archivo supera 30 MB.");
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("No es un archivo KMZ/ZIP válido.");
  const count = dv.getUint16(eocd + 10, true), cdOff = dv.getUint32(eocd + 16, true);
  if (count > ZIP_LIMITS.entries) throw new Error("El KMZ tiene demasiados archivos.");
  const out = {}, td = new TextDecoder();
  let p = cdOff, total = 0;
  for (let k = 0; k < count; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("Directorio ZIP dañado.");
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nlen)).replace(/\\/g, "/");
    p += 46 + nlen + xlen + clen;
    if (name.endsWith("/") || name.includes("..") || name.startsWith("/")) continue;
    total += usize; if (total > ZIP_LIMITS.total) throw new Error("Contenido descomprimido demasiado grande.");
    const ln = dv.getUint16(lho + 26, true), lx = dv.getUint16(lho + 28, true), data = u8.subarray(lho + 30 + ln + lx, lho + 30 + ln + lx + csize);
    if (method === 0) out[name] = data.slice();
    else if (method === 8) {
      if (typeof DecompressionStream === "undefined") throw new Error("Este navegador no puede descomprimir KMZ; usa un KML.");
      const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      const res = new Uint8Array(await new Response(ds).arrayBuffer());
      if (res.byteLength > usize + 1024) throw new Error("Entrada ZIP inconsistente.");
      out[name] = res;
    }
  }
  return out;
}
const imgType = u8 => u8[0] === 0x89 && u8[1] === 0x50 ? "image/png" : u8[0] === 0xff && u8[1] === 0xd8 ? "image/jpeg" : u8[0] === 0x47 && u8[1] === 0x49 ? "image/gif" : u8[8] === 0x57 && u8[9] === 0x45 ? "image/webp" : null;

/* ---------- KML: solo geometrías y nombres; nunca se ejecuta contenido ---------- */
const clip = (s, n = 120) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
function parseCoords(t) {
  return String(t || "").trim().split(/\s+/).map(c => c.split(",").map(Number)).filter(c => validLL(c[1], c[0])).map(c => [c[0], c[1]]);
}
function parseKML(text, files) {
  if (text.length > 40e6) throw new Error("KML demasiado grande.");
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error("KML con declaraciones no permitidas.");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("El KML no se pudo leer.");
  const tag = (el, n) => el.getElementsByTagNameNS("*", n);
  const txt = (el, n) => { const x = tag(el, n)[0]; return x ? x.textContent : ""; };
  const res = {points: [], lines: [], polys: [], overlays: []};
  for (const pm of tag(doc, "Placemark")) {
    const name = clip(txt(pm, "name")), desc = clip(txt(pm, "description").replace(/<[^>]*>/g, " "), 300);
    for (const pt of tag(pm, "Point")) { const c = parseCoords(txt(pt, "coordinates"))[0]; if (c) res.points.push({name, desc, lon: c[0], lat: c[1]}); }
    for (const ls of tag(pm, "LineString")) { const c = parseCoords(txt(ls, "coordinates")); if (c.length > 1) res.lines.push({name, coords: c.slice(0, 20000)}); }
    for (const pg of tag(pm, "Polygon")) { const ob = tag(pg, "outerBoundaryIs")[0] || pg; const c = parseCoords(txt(ob, "coordinates")); if (c.length > 2) res.polys.push({name, coords: c.slice(0, 20000)}); }
  }
  for (const go of tag(doc, "GroundOverlay")) {
    const href = clip(txt(go, "href"), 300), box = tag(go, "LatLonBox")[0];
    if (!box || !files) continue;
    const n = +txt(box, "north"), s = +txt(box, "south"), e = +txt(box, "east"), w = +txt(box, "west"), rot = +txt(box, "rotation") || 0;
    const data = files[href] || files[decodeURIComponent(href)];
    if (!data || ![n, s, e, w].every(Number.isFinite)) continue;
    const type = imgType(data); if (!type) continue;
    res.overlays.push({name: clip(txt(go, "name")) || href, n, s, e, w, rot, type, data});
  }
  if (res.points.length > 500) res.points = res.points.slice(0, 500);
  return res;
}
async function readGeoFile(file) {
  const buf = await file.arrayBuffer(), u8 = new Uint8Array(buf);
  if (u8[0] === 0x50 && u8[1] === 0x4b) {
    const files = await unzip(buf), kml = Object.keys(files).find(k => /(^|\/)doc\.kml$/i.test(k)) || Object.keys(files).find(k => /\.kml$/i.test(k));
    if (!kml) throw new Error("El KMZ no contiene un KML.");
    return parseKML(new TextDecoder().decode(files[kml]), files);
  }
  if (buf.byteLength > ZIP_LIMITS.file) throw new Error("El archivo supera 30 MB.");
  return parseKML(new TextDecoder().decode(u8), null);
}

/* ---------- teselas ---------- */
const lon2x = (lon, z) => Math.floor((lon + 180) / 360 * 2 ** z);
const lat2y = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
function tilesFor(b, z0, z1) {
  const out = [];
  for (let z = z0; z <= z1; z++) {
    const x0 = lon2x(b[0], z), x1 = lon2x(b[2], z), y0 = lat2y(b[3], z), y1 = lat2y(b[1], z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([z, x, y]);
  }
  return out;
}
function bboxOf(lls, padM) {
  if (!lls.length) return null;
  let w = Math.min(...lls.map(p => p.lon)), e = Math.max(...lls.map(p => p.lon)), s = Math.min(...lls.map(p => p.lat)), n = Math.max(...lls.map(p => p.lat));
  const dLat = padM / 111320, dLon = padM / (111320 * Math.cos((s + n) / 2 * Math.PI / 180));
  return [w - dLon, s - dLat, e + dLon, n + dLat];
}

/* ===== arte: paisaje ilustrado (sin conexión) y logotipo ===== */
function rng(seed) { let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function ridge(r, W, base, amp, rough) {
  /* desplazamiento de punto medio: crestas naturales */
  let pts = [[0, base - amp * (0.2 + r() * 0.4)], [W, base - amp * (0.2 + r() * 0.4)]], d = amp * 1.6;
  for (let k = 0; k < 7; k++) {
    const nx = []; for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; nx.push(pts[i], [(x0 + x1) / 2, (y0 + y1) / 2 - (r() - 0.42) * d]); }
    nx.push(pts[pts.length - 1]); pts = nx; d *= rough;
  }
  return pts.map(([x, y]) => [x, Math.min(base, Math.max(base - amp * 1.25, y))]);
}
const pth = pts => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
/* devuelve un <svg> de paisaje: cielo, cordillera nevada, cerros con bosque, río que se pierde en el horizonte */
function landscape(seed, w = 800, h = 450, dark = true) {
  const r = rng(seed), t = themeColors(), id = "ls" + Math.abs([...String(seed) + w].reduce((a, c) => a * 33 + c.charCodeAt(0) | 0, 7)).toString(36);
  const sky1 = dark ? mixHex(t.pri, "#000000", 0.2) : mixHex(t.dat, "#ffffff", 0.3), sky2 = dark ? mixHex(t.dat, "#ffffff", 0.3) : mixHex(t.line, "#ffffff", 0.6);
  const far = mixHex(t.dat, "#ffffff", dark ? 0.2 : 0.45), mid = mixHex(t.sec, t.dat, 0.4), hill = mixHex(t.pri, "#2f5b4a", 0.5), front = mixHex(t.pri, "#1d3b30", 0.3), water = mixHex(t.dat, "#ffffff", 0.35);
  const portrait = h > w, hz = h * (portrait ? 0.56 : 0.5), A = Math.min(w, h) * (portrait ? 0.55 : 0.5);
  const m1 = ridge(r, w, hz, Math.min(A * 0.85, (hz - h * 0.16) / 1.25), 0.56), m2 = ridge(r, w, hz + h * 0.05, A * 0.4, 0.52);
  const top = Math.min(...m1.map(p => p[1])), snowY = top + (hz - top) * 0.3;
  let sl = `M0 ${snowY}`; for (let x = 0; x <= w; x += 14) sl += `L${x} ${(snowY + (r() - 0.3) * A * 0.09).toFixed(1)}`;
  const forest = (y0, amp, col, op, tree) => { let d = `M0 ${h}L0 ${y0}`; const ph = r() * 6; for (let x = 0; x <= w; x += tree * (0.6 + r() * 0.7)) { const y = y0 - amp * (0.5 + 0.5 * Math.sin(x / w * 5 + ph)); d += `L${x.toFixed(1)} ${(y + tree * 0.3).toFixed(1)}L${(x + tree * 0.45).toFixed(1)} ${(y - tree * (1.2 + r())).toFixed(1)}`; } return `<path d="${d}L${w} ${h}Z" fill="${col}" opacity="${op}"/>`; };
  /* río: eje que serpentea y se angosta hacia el horizonte */
  const y0 = hz + h * 0.1, n = 40, ph = r() * 6, cx0 = w * (0.35 + r() * 0.3), L = [], R = [];
  for (let i = 0; i <= n; i++) { const f = i / n, y = y0 + (h - y0) * f ** 1.3, cx = cx0 + Math.sin(f * 5.5 + ph) * w * 0.18 * f, half = 2 + f ** 1.6 * w * (portrait ? 0.32 : 0.2); L.push([cx - half, y]); R.push([cx + half, y]); }
  const river = pth([...L, ...R.reverse()]) + "Z";
  let glints = ""; for (let i = 0; i < 16; i++) { const k = 8 + Math.floor(r() * (n - 9)), p = L[k], q = R[n - k], gw = (q[0] - p[0]) * (0.15 + r() * 0.3); glints += `<path d="M${(p[0] + (q[0] - p[0]) * (0.2 + r() * 0.5)).toFixed(1)} ${p[1].toFixed(1)}h${gw.toFixed(1)}" stroke="#fff" stroke-opacity="${(0.2 + r() * 0.35).toFixed(2)}" stroke-width="${(1 + r() * 1.6).toFixed(1)}" stroke-linecap="round"/>`; }
  const tree = Math.max(7, w / 70);
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky1}"/><stop offset="1" stop-color="${sky2}"/></linearGradient>
<linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="${water}"/></linearGradient>
<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${dark ? .5 : .18}"/></linearGradient>
<clipPath id="${id}c"><path d="${sl}L${w} 0L0 0Z"/></clipPath></defs>
<rect width="${w}" height="${h}" fill="url(#${id}s)"/>
<circle cx="${w * (0.15 + r() * 0.7)}" cy="${h * 0.12}" r="${A * 0.06}" fill="#fff" opacity="${dark ? .12 : .5}"/>
<path d="${pth(m1)}L${w} ${h}L0 ${h}Z" fill="${far}"/>
<path d="${pth(m1)}L${w} ${h}L0 ${h}Z" fill="#fff" opacity=".88" clip-path="url(#${id}c)"/>
<path d="${pth(m2)}L${w} ${h}L0 ${h}Z" fill="${mid}"/>
${forest(hz + h * 0.1, h * 0.04, hill, 0.95, tree * 0.8)}
${forest(hz + h * 0.2, h * 0.05, mixHex(hill, "#000", 0.15), 1, tree)}
<path d="${river}" fill="url(#${id}w)"/>${glints}
${forest(h * 0.97, h * 0.03, front, 1, tree * 1.6)}
<rect width="${w}" height="${h}" fill="url(#${id}f)"/></svg>`;
}
/* logotipo: gota con cordillera y oleaje */
const LOGO = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 4C32 4 12 26 12 40a20 20 0 0 0 40 0C52 26 32 4 32 4Z" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M19 43l9-12 5 6 4-4 8 10" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/><path d="M18 50c4-2.5 8-2.5 12 0s8 2.5 14-.5" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg>`;

/* ===== store: proyectos, plantilla Batuco, migración, fusión, respaldo ===== */
const DBK = "aforos-db-v5", UIK = "aforos-ui-v5", OLDK = "libreta-aforos-v1";
const now = () => Date.now();
const pid = () => "p" + now().toString(36) + Math.random().toString(36).slice(2, 7);

/* Aforo de ejemplo (P4, campaña 1) */
function sample() {
  const d = [0.20,0.27,0.37,0.40,0.30,0.42,0.40,0.36,0.34,0.32,0.28,0.25,0.21,0.21,0.20,0.18];
  const v = [0.087,0.078,0.105,0.195,0.127,0.286,0.287,0.301,0.324,0.328,0.271,0.260,0.093,0.084,0.048,0.050];
  const w = 4.43 / 16;
  return {id: "sample", sample: true, updatedAt: 1, campana: "1", punto: "P4", fecha: "2026-11-27", hi: "11:20", ht: "12:15",
    ri: "", rf: "", ancho: "4,43", bl: "0", dl: "0", br: "4,43", dr: "0", inicio: "MI", aforador: "", anotador: "",
    este: "333404", norte: "6325160", equipo: "", vmin: "0,05", dur: "40", metodo: "auto", nplan: "",
    obs: "Ejemplo con los datos de la campaña 1. Posiciones b supuestas equiespaciadas (no se anotaron en terreno).",
    verts: d.map((dd, i) => ({...blankV(dec(w * (i + 0.5), 2)), d: dec(dd, 2), r6: [dec(v[i]), "", ""]}))};
}

function blankProject(name) {
  const t = now();
  return {id: pid(), v: 5, name: clip(name || "Proyecto sin nombre", 80), desc: "", createdAt: t, updatedAt: t, metaAt: t, template: null, noMap: false,
    crs: {datum: "WGS84", zone: 19}, points: [], geom: {lines: [], polys: []}, overlays: [],
    aforos: {}, lago: {cfgAt: 0, niveles: [], cfg: {}}, refs: {}, refRows: [], chain: [], balance: {in: [], out: []}, lakeName: "cuerpo de agua",
    map: {offline: {}}, drive: null};
}

function batucoProject() {
  const p = blankProject("Humedal de Batuco");
  p.template = "batuco"; p.lakeName = "laguna";
  p.desc = "Balance hídrico del Humedal de Batuco, comuna de Lampa. Licitación 3877-9-L126.";
  const t = now();
  p.points = [
    ["P1", "Entrada de agua al humedal", -33.198914, -70.815980],
    ["P2", "Compuerta de desagüe del espejo de agua", -33.216405, -70.834720],
    ["P3", "Canal de desagüe Lo Fontecilla", -33.242968, -70.823351],
    ["P4", "Descarga PTAS La Cadellada al Estero Sin Nombre", -33.199682, -70.787204]
  ].map(([code, name, lat, lon]) => ({id: code, code, name, lat, lon, desc: "Bases técnicas, tabla 1", updatedAt: t}));
  /* sector de lagunas: puntos de totora T1–T8 (Cox, 2007; UTM 19 S, datum no indicado en la fuente) */
  const tot = [[329601, 6325094], [329748, 6324428], [329927, 6323841], [329872, 6323104], [329211, 6323104], [328927, 6324089], [328800, 6324529], [328875, 6324963]];
  p.geom.polys.push({name: "Sector de lagunas (totora T1–T8, Cox 2007)", coords: [...tot, tot[0]].map(([e, n]) => { const g = utmInv(e, n, 19); return [g.lon, g.lat]; })});
  p.chain = [{from: "P4", to: "P1", loss: 0.10, src: "Miranda (2025)"}, {from: "P1", to: "P2"}, {from: "P2", to: "P3"}];
  p.balance = {in: ["P1"], out: ["P2"]};
  p.lago.cfg = {E: "", A: "2,25", V: "1022474"};
  /* Miranda (2025): descarga PTAS por mes calendario 2017–2023 [media, mín., máx., n]; Barrera (2011) Tabla N°6 */
  p.refs = {
    P4: {kind: "monthly", label: "Miranda (2025), descarga PTAS 2017–2023", monthly: [[132.8,88.9,224.1,6],[140.7,81.9,268.0,6],[130.8,64.9,235.8,6],[136.3,121.8,159.2,6],[123.2,91.0,155.1,6],[128.8,86.8,164.7,6],[132.8,102.0,157.9,6],[140.3,115.5,172.9,6],[145.0,127.7,162.1,6],[137.3,98.8,161.1,7],[151.2,131.8,170.7,7],[127.4,102.8,146.9,7]]},
    P1: {kind: "series", label: "Barrera (2011), afluente 1, jun-2007 a sep-2008", series: [["2007-06", 480.03], ["2007-09", 361.25], ["2008-04", 130.57], ["2008-05", 90.25], ["2008-06", 830.85], ["2008-07", 830.85], ["2008-09", 90.25]]},
    P2: {kind: "series", label: "Barrera (2011), efluente, jun-2007 a sep-2008", series: [["2007-06", 129.21], ["2007-09", 293.62], ["2008-04", 146.09], ["2008-05", 139.22], ["2008-06", 475.65], ["2008-07", 531.02], ["2008-09", 309.11]]}
  };
  p.refRows = [["Descarga PTAS La Cadellada (≈ P4)", "123–151 L/s de media según el mes; máx. mensual 268 L/s", "2017–2023", "Miranda (2025)"],
    ["Afluente 1 (≈ P1)", "90–831 L/s; jun–jul 2008: 831 L/s", "jun-2007 a sep-2008", "Barrera (2011), Tabla N°6"],
    ["Efluente de la laguna (≈ P2)", "129–531 L/s; jun–jul 2008: 476–531 L/s", "jun-2007 a sep-2008", "Barrera (2011), Tabla N°6"],
    ["Área del espejo", "media 2,25 km² (1,04–3,41)", "serie de Miranda", "Miranda (2025)"],
    ["Volumen de la laguna", "media 1.022.474 m³; mín. 780.984 (may-2020); máx. 1.289.112 (sep-2015)", "serie de Miranda", "Miranda (2025)"],
    ["Batimetría", "profundidad media 44,8 cm, máx. 83,75 cm; volumen ≈ 1,02 millones de m³", "oct-2009", "Barrera (2011)"],
    ["Profundidad y nivel", "0–1 m; nivel de referencia 507,6 m", "–", "TNC (2021)"],
    ["Supuestos de calibración", "pérdida de 10 % en el estero; 15 L/s en el tranque; uso antrópico 3.000.000 m³/año", "–", "Miranda (2025)"],
    ["Calidad del agua (promedios por sub-laguna)", "OD 2,7–4,4 mg/L; pH 8,4–8,7; CE 2,0–5,2 mS/cm; T 17,7–19,8 °C", "jun-2007 a jun-2009", "Barrera (2011), Tabla N°7"]];
  p.lago.depthNote = "Barrera (2011) midió en oct-2009 una profundidad media de 44,8 cm y máxima de 83,75 cm; TNC (2021) describe 0 a 1 m.";
  return p;
}

/* ---------- carga, migración y guardado ---------- */
let DB;
try { DB = JSON.parse(localStorage.getItem(DBK)); } catch (e) { DB = null; }
if (!DB || DB.v !== 5 || typeof DB.projects !== "object") DB = {v: 5, projects: {}, current: null, recent: []};
(function migrate() {
  if (DB.migratedV4) return;
  let old; try { old = JSON.parse(localStorage.getItem(OLDK)); } catch (e) { old = null; }
  DB.migratedV4 = true;
  const p = batucoProject(); p.id = "pbatuco";
  if (old && old.aforos) {
    Object.values(old.aforos).forEach(a => { if (a && a.id && !a.sample) p.aforos[a.id] = normAforo(a); });
    if (old.lago && Array.isArray(old.lago.niveles)) { p.lago.niveles = old.lago.niveles.map(x => ({...x, updatedAt: x.updatedAt || now()})); Object.assign(p.lago.cfg, old.lago.cfg || {}); }
  }
  if (!Object.keys(p.aforos).length) p.aforos.sample = sample();
  p.migratedFrom = old ? "v4" : null;
  DB.projects[p.id] = p; DB.recent = [p.id];
})();
function normAforo(a) { const x = {...a}; x.inicio = x.inicio || "MI"; x.verts = (x.verts || []).map(v => ({...blankV(), ...v})); x.updatedAt = x.updatedAt || now(); return x; }
Object.values(DB.projects).forEach(normProject);
function normProject(p) {
  const b = blankProject(p.name);
  for (const k of Object.keys(b)) if (p[k] === undefined) p[k] = b[k];
  p.lago.niveles = p.lago.niveles || []; p.lago.cfg = p.lago.cfg || {};
  Object.keys(p.aforos).forEach(k => { if (!p.aforos[k].deleted) p.aforos[k] = normAforo(p.aforos[k]); });
  return p;
}
let saveTimer = null;
function saveDB(now_) {
  clearTimeout(saveTimer);
  const doit = () => { try { localStorage.setItem(DBK, JSON.stringify(DB)); } catch (e) { toast("No hay espacio para guardar en este dispositivo. Exporta un respaldo.", "bad"); } };
  if (now_) doit(); else saveTimer = setTimeout(doit, 250);
}
window.addEventListener("pagehide", () => saveDB(true));
const P = () => DB.projects[DB.current] || null;
const liveAforos = p => Object.values((p || P()).aforos).filter(a => !a.deleted);
const livePoints = p => (p || P()).points.filter(x => !x.deleted);
const liveNiveles = p => (p || P()).lago.niveles.filter(x => !x.deleted);
const ptBy = (code, p) => livePoints(p).find(x => x.code === code);
const hasCoords = x => !!x && x.lat !== null && x.lon !== null && x.lat !== "" && x.lon !== "" && x.lat !== undefined && validLL(+x.lat, +x.lon);

/* ---------- fusión entre copias (Drive / otros dispositivos) ---------- */
function mergeById(a, b) {
  const out = {...a};
  for (const [k, v] of Object.entries(b || {})) if (!out[k] || (v.updatedAt || 0) > (out[k].updatedAt || 0)) out[k] = v;
  return out;
}
const arrToMap = arr => Object.fromEntries((arr || []).map(x => [x.id, x]));
function mergeProject(local, remote) {
  if (!remote) return local;
  const m = (remote.metaAt || 0) > (local.metaAt || 0) ? {...local, ...pickMeta(remote)} : {...local};
  m.aforos = mergeById(local.aforos, remote.aforos);
  m.points = Object.values(mergeById(arrToMap(local.points), arrToMap(remote.points)));
  m.lago = {...local.lago};
  m.lago.niveles = Object.values(mergeById(arrToMap(local.lago.niveles), arrToMap(remote.lago && remote.lago.niveles)));
  if ((remote.lago && remote.lago.cfgAt || 0) > (local.lago.cfgAt || 0)) { m.lago.cfg = {...remote.lago.cfg}; m.lago.cfgAt = remote.lago.cfgAt; }
  m.updatedAt = Math.max(local.updatedAt || 0, remote.updatedAt || 0);
  return normProject(m);
}
const META_KEYS = ["name", "desc", "noMap", "crs", "geom", "refs", "refRows", "chain", "balance", "lakeName", "template", "metaAt"];
const pickMeta = p => Object.fromEntries(META_KEYS.filter(k => p[k] !== undefined).map(k => [k, p[k]]));

/* ---------- validación de archivos importados (respaldo o Drive) ---------- */
const S_ = (v, n = 400) => typeof v === "string" ? v.slice(0, n) : typeof v === "number" && Number.isFinite(v) ? String(v) : "";
function cleanAforo(a) {
  if (!a || typeof a !== "object" || typeof a.id !== "string") return null;
  if (a.deleted) return {id: S_(a.id, 40), deleted: true, updatedAt: +a.updatedAt || 0};
  const o = {id: S_(a.id, 40), updatedAt: +a.updatedAt || now(), sample: !!a.sample};
  FIELDS.forEach(f => o[f] = S_(a[f], f === "obs" ? 2000 : 200));
  o.inicio = a.inicio === "MD" ? "MD" : "MI";
  o.by = S_(a.by, 120);
  if (a.gps && Number.isFinite(+a.gps.lat)) o.gps = {lat: +a.gps.lat, lon: +a.gps.lon, acc: +a.gps.acc || 0, t: +a.gps.t || 0};
  o.photos = (Array.isArray(a.photos) ? a.photos : []).slice(0, 60).map(p => ({id: S_(p.id, 40), label: S_(p.label, 30), t: +p.t || 0, w: +p.w || 0, h: +p.h || 0, by: S_(p.by, 120), driveId: S_(p.driveId, 80), ...(Number.isFinite(+p.lat) && p.lat !== undefined ? {lat: +p.lat, lon: +p.lon} : {})})).filter(p => p.id);
  o.verts = (Array.isArray(a.verts) ? a.verts : []).slice(0, 200).map(v => ({
    b: S_(v.b, 20), d: S_(v.d, 20), th: S_(v.th, 20), nota: S_(v.nota, 200), flag: !!v.flag, zona: ["MI", "C", "MD"].includes(v.zona) ? v.zona : "auto",
    r6: [0, 1, 2].map(i => S_((v.r6 || [])[i], 20)), r2: [0, 1, 2].map(i => S_((v.r2 || [])[i], 20)), r8: [0, 1, 2].map(i => S_((v.r8 || [])[i], 20))}));
  return o;
}
function cleanProject(raw) {
  if (!raw || typeof raw !== "object" || raw.v !== 5 || typeof raw.id !== "string") throw new Error("El archivo no es un proyecto de la Libreta de aforos.");
  const p = blankProject(S_(raw.name, 80));
  p.id = S_(raw.id, 40); p.desc = S_(raw.desc, 1000); p.template = raw.template === "batuco" ? "batuco" : null; p.noMap = !!raw.noMap;
  ["createdAt", "updatedAt", "metaAt"].forEach(k => p[k] = +raw[k] || now());
  p.crs = {datum: raw.crs && raw.crs.datum === "SIRGAS" ? "SIRGAS" : "WGS84", zone: [17, 18, 19].includes(+(raw.crs || {}).zone) ? +raw.crs.zone : 19};
  p.lakeName = S_(raw.lakeName, 40) || "cuerpo de agua";
  p.points = (raw.points || []).slice(0, 200).map(x => ({id: S_(x.id, 40), code: S_(x.code, 20), name: S_(x.name, 120), desc: S_(x.desc, 300), lat: Number.isFinite(+x.lat) ? +x.lat : null, lon: Number.isFinite(+x.lon) ? +x.lon : null, updatedAt: +x.updatedAt || 0, deleted: !!x.deleted})).filter(x => x.id && x.code);
  const geo = c => (Array.isArray(c) ? c : []).slice(0, 20000).filter(q => Array.isArray(q) && validLL(+q[1], +q[0])).map(q => [+q[0], +q[1]]);
  p.geom = {lines: ((raw.geom || {}).lines || []).slice(0, 300).map(l => ({name: S_(l.name, 120), coords: geo(l.coords)})), polys: ((raw.geom || {}).polys || []).slice(0, 300).map(l => ({name: S_(l.name, 120), coords: geo(l.coords)}))};
  p.overlays = ((raw.overlays) || []).slice(0, 20).map(o => ({id: S_(o.id, 40), name: S_(o.name, 120), n: +o.n, s: +o.s, e: +o.e, w: +o.w, rot: +o.rot || 0})).filter(o => [o.n, o.s, o.e, o.w].every(Number.isFinite));
  Object.values(raw.aforos || {}).slice(0, 5000).forEach(a => { const c = cleanAforo(a); if (c) p.aforos[c.id] = c; });
  const lg = raw.lago || {};
  p.lago.niveles = (lg.niveles || []).slice(0, 20000).map(x => ({id: S_(x.id, 40), fecha: S_(x.fecha, 10), hora: S_(x.hora, 5), cm: S_(x.cm, 20), regla: S_(x.regla, 20), nota: S_(x.nota, 300), by: S_(x.by, 120), updatedAt: +x.updatedAt || 0, deleted: !!x.deleted})).filter(x => x.id);
  p.lago.cfg = Object.fromEntries(Object.entries(lg.cfg || {}).slice(0, 20).map(([k, v]) => [S_(k, 20), S_(v, 40)]));
  p.lago.cfgAt = +lg.cfgAt || 0; p.lago.depthNote = S_(lg.depthNote, 400);
  p.refs = {}; Object.entries(raw.refs || {}).slice(0, 200).forEach(([k, r]) => {
    if (!r) return;
    const o = {kind: ["monthly", "series", "range"].includes(r.kind) ? r.kind : "range", label: S_(r.label, 200)};
    if (o.kind === "monthly") o.monthly = (r.monthly || []).slice(0, 12).map(q => (q || []).slice(0, 4).map(Number));
    if (o.kind === "series") o.series = (r.series || []).slice(0, 500).map(q => [S_(q[0], 10), +q[1]]);
    if (o.kind === "range") { o.min = +r.min; o.max = +r.max; o.mean = +r.mean; }
    p.refs[S_(k, 20)] = o;
  });
  p.refRows = (raw.refRows || []).slice(0, 100).map(r => [0, 1, 2, 3].map(i => S_((r || [])[i], 300)));
  p.chain = (raw.chain || []).slice(0, 50).map(c => ({from: S_(c.from, 20), to: S_(c.to, 20), loss: Number.isFinite(+c.loss) ? +c.loss : undefined, src: S_(c.src, 120)}));
  p.balance = {in: ((raw.balance || {}).in || []).slice(0, 20).map(x => S_(x, 20)), out: ((raw.balance || {}).out || []).slice(0, 20).map(x => S_(x, 20))};
  return normProject(p);
}

/* ---------- respaldo con cifrado opcional (AES-GCM 256, PBKDF2-SHA256) ---------- */
const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function kdf(pass, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256"}, base, {name: "AES-GCM", length: 256}, false, ["encrypt", "decrypt"]);
}
async function packBackup(projects, pass) {
  const body = JSON.stringify({kind: "libreta-aforos-respaldo", v: 5, createdAt: new Date().toISOString(), projects});
  if (!pass) return body;
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: "AES-GCM", iv}, await kdf(pass, salt), new TextEncoder().encode(body)));
  return JSON.stringify({kind: "libreta-aforos-cifrado", v: 5, alg: "AES-GCM-256/PBKDF2-SHA256-310000", salt: b64(salt), iv: b64(iv), data: b64(ct)});
}
async function unpackBackup(text, askPass) {
  if (text.length > 25e6) throw new Error("El respaldo supera 25 MB.");
  let j; try { j = JSON.parse(text); } catch (e) { throw new Error("El archivo no es un respaldo válido."); }
  if (j.kind === "libreta-aforos-cifrado") {
    const pass = await askPass(); if (!pass) throw new Error("Importación cancelada.");
    try { const pt = await crypto.subtle.decrypt({name: "AES-GCM", iv: unb64(j.iv)}, await kdf(pass, unb64(j.salt)), unb64(j.data)); j = JSON.parse(new TextDecoder().decode(pt)); }
    catch (e) { throw new Error("Contraseña incorrecta o archivo dañado."); }
  }
  if (j.kind === "libreta-aforos-respaldo" && Array.isArray(j.projects)) return j.projects.map(cleanProject);
  if (j.v === 5 && j.id) return [cleanProject(j)];
  throw new Error("El archivo no es un respaldo de la Libreta de aforos.");
}

/* ===== Google Drive: sesión (drive.file), archivo por proyecto, sincronización, compartir =====
   Seguridad: sin servidor propio; el token vive solo en memoria; alcance mínimo drive.file
   (la app solo ve los archivos que crea o que el usuario elige en el selector de Google). */
const CFG = Object.assign({googleClientId: "", googleApiKey: "", googleAppId: ""}, window.AFOROS_CONFIG || {});
const DRIVE_OK = !window.claude && !window.Capacitor && location.protocol === "https:" && !!CFG.googleClientId;
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const MIME = "application/json", FOLDER = "Libreta de aforos";
const G = {token: null, exp: 0, user: null, tc: null, pending: [], folder: null, timer: null, busy: false, dirty: false, last: 0, err: ""};
const loadScript = src => new Promise((ok, ko) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const s = document.createElement("script"); s.src = src; s.async = true; s.onload = ok; s.onerror = () => ko(new Error("No se pudo cargar " + src)); document.head.appendChild(s); });

async function gisInit() {
  if (G.tc) return;
  await loadScript("https://accounts.google.com/gsi/client");
  G.tc = google.accounts.oauth2.initTokenClient({client_id: CFG.googleClientId, scope: SCOPE, callback: r => {
    const q = G.pending.splice(0);
    if (r.error) { q.forEach(p => p.ko(new Error(r.error_description || r.error))); return; }
    G.token = r.access_token; G.exp = now() + (r.expires_in - 60) * 1000; q.forEach(p => p.ok(G.token));
  }, error_callback: e => { G.pending.splice(0).forEach(p => p.ko(new Error(e.type === "popup_closed" ? "Se cerró la ventana de Google." : "No se pudo iniciar sesión."))); }});
}
async function token(interactive) {
  if (G.token && now() < G.exp) return G.token;
  if (!interactive) { setSync("auth"); throw new Error("Toca «Conectar Drive» para continuar la sincronización."); }
  await gisInit();
  return new Promise((ok, ko) => { G.pending.push({ok, ko}); G.tc.requestAccessToken({prompt: "", login_hint: UIS.driveHint || undefined}); });
}
async function api(path, opt = {}, interactive = false) {
  const t = await token(interactive);
  const r = await fetch(path.startsWith("http") ? path : "https://www.googleapis.com/drive/v3/" + path, {...opt, headers: {...(opt.headers || {}), Authorization: "Bearer " + t}});
  if (r.status === 401) { G.token = null; throw new Error("La sesión de Google expiró."); }
  if (!r.ok) { let m = r.status + ""; try { m = (await r.json()).error.message; } catch (e) {} throw new Error("Drive: " + m); }
  return r.status === 204 ? null : (opt.raw ? r : r.json());
}
async function driveSignIn() {
  await token(true);
  const ab = await api("about?fields=user(displayName,emailAddress,photoLink)");
  G.user = ab.user; UIS.driveLinked = true; UIS.driveHint = ab.user.emailAddress; saveUI(); renderDriveBadges();
  startSync(); return G.user;
}
function driveSignOut() {
  if (G.token && window.google) try { google.accounts.oauth2.revoke(G.token, () => {}); } catch (e) {}
  G.token = null; G.user = null; G.folder = null; UIS.driveLinked = false; UIS.driveHint = ""; saveUI(); stopSync(); renderDriveBadges();
}
async function ensureFolder() {
  if (G.folder) return G.folder;
  const q = encodeURIComponent(`name='${FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const r = await api(`files?q=${q}&fields=files(id)&spaces=drive`);
  G.folder = r.files[0] ? r.files[0].id : (await api("files?fields=id", {method: "POST", headers: {"Content-Type": MIME}, body: JSON.stringify({name: FOLDER, mimeType: "application/vnd.google-apps.folder"})})).id;
  return G.folder;
}
const fileName = p => `${p.name.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "Proyecto"}.aforos.json`;
async function upload(p, asCopy) {
  const meta = {name: asCopy ? fileName(p).replace(".aforos.json", ` (respaldo ${today()}).aforos.json`) : fileName(p), mimeType: MIME, description: "Proyecto de la Libreta de aforos"};
  const body = JSON.stringify(stripLocal(p));
  if (p.drive && p.drive.fileId && !asCopy) {
    return api(`https://www.googleapis.com/upload/drive/v3/files/${p.drive.fileId}?uploadType=media&fields=id,version,modifiedTime`, {method: "PATCH", headers: {"Content-Type": MIME}, body});
  }
  meta.parents = [await ensureFolder()];
  const bd = "aforos" + Math.random().toString(36).slice(2);
  const mp = `--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bd}\r\nContent-Type: ${MIME}\r\n\r\n${body}\r\n--${bd}--`;
  return api("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,version,modifiedTime", {method: "POST", headers: {"Content-Type": `multipart/related; boundary=${bd}`}, body: mp});
}
const stripLocal = p => { const c = JSON.parse(JSON.stringify(p)); delete c.drive; delete c.map; delete c.curAforo; delete c.aforos.sample; return c; };
async function fetchRemote(fileId) {
  const r = await api(`files/${fileId}?alt=media`, {raw: true});
  const txt = await r.text(); if (txt.length > 25e6) throw new Error("Archivo de Drive demasiado grande.");
  return cleanProject(JSON.parse(txt));
}
async function linkProject(p) {
  const r = await upload(p); p.drive = {fileId: r.id, version: +r.version, modifiedTime: r.modifiedTime, lastSync: now()}; saveDB(); return r;
}
/* sincronizar: bajar si cambió, fusionar, subir si hay cambios locales */
async function syncProject(p, force) {
  if (!p || !p.drive || !p.drive.fileId || !G.token || G.busy) return;
  G.busy = true; setSync("sync");
  try {
    const m = await api(`files/${p.drive.fileId}?fields=version,modifiedTime,lastModifyingUser(displayName),trashed`);
    if (m.trashed) throw new Error("El archivo del proyecto está en la papelera de Drive.");
    let changed = false;
    if (+m.version !== p.drive.version) {
      const merged = mergeProject(p, await fetchRemote(p.drive.fileId));
      merged.drive = {...p.drive, version: +m.version, modifiedTime: m.modifiedTime, by: m.lastModifyingUser && m.lastModifyingUser.displayName};
      DB.projects[p.id] = merged; p = merged; changed = true;
    }
    if (navigator.onLine) { try { await syncPhotos(p); } catch (e) {} }
    if (p.drive.pending || force) {
      const r = await upload(p); p.drive.pending = false; p.drive.version = +r.version; p.drive.modifiedTime = r.modifiedTime; p.drive.by = G.user && G.user.displayName;
    }
    p.drive.lastSync = now(); G.err = ""; saveDB();
    if (changed) onRemoteChange();
    setSync("ok");
  } catch (e) { G.err = e.message; setSync(!G.token ? "auth" : navigator.onLine ? "err" : "off"); }
  G.busy = false;
}
function markDirty() { if (!DRIVE_OK) return; const p = P(); if (!p || !p.drive) return; p.drive.pending = true; saveDB(); clearTimeout(G.push); G.push = setTimeout(() => syncProject(P()), 2500); }
function startSync() {
  stopSync(); if (!DRIVE_OK) return;
  G.timer = setInterval(() => { if (document.visibilityState === "visible" && navigator.onLine && G.token) syncProject(P()); }, 15000);
  syncProject(P());
}
function stopSync() { clearInterval(G.timer); G.timer = null; }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && G.token) syncProject(P()); });
window.addEventListener("online", () => { if (G.token) syncProject(P()); });

/* compartir con otros operadores */
async function shareWith(p, email, role) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Correo no válido.");
  return api(`files/${p.drive.fileId}/permissions?sendNotificationEmail=true&emailMessage=${encodeURIComponent(`Te comparto el proyecto «${p.name}» de la Libreta de aforos. Ábrelo en la app con «Abrir desde Drive».`)}`,
    {method: "POST", headers: {"Content-Type": MIME}, body: JSON.stringify({type: "user", role: role === "reader" ? "reader" : "writer", emailAddress: email})});
}
async function listShares(p) { const r = await api(`files/${p.drive.fileId}?fields=permissions(id,emailAddress,displayName,role,type)`); return r.permissions || []; }
async function unshare(p, id) { return api(`files/${p.drive.fileId}/permissions/${id}`, {method: "DELETE"}); }

/* abrir un proyecto compartido: selector de Google (concede acceso por archivo) */
async function pickFromDrive(preselect) {
  if (!CFG.googleApiKey || !CFG.googleAppId) throw new Error("Falta configurar la clave de API y el número de proyecto de Google (config.js).");
  const t = await token(true);
  await loadScript("https://apis.google.com/js/api.js");
  await new Promise(ok => gapi.load("picker", ok));
  return new Promise(ok => {
    const view = new google.picker.DocsView(google.picker.ViewId.DOCS).setMimeTypes(MIME).setQuery(".aforos.json").setIncludeFolders(true);
    if (preselect && view.setFileIds) view.setFileIds(preselect.join(","));
    new google.picker.PickerBuilder().addView(view).enableFeature(google.picker.Feature.SUPPORT_DRIVES).setOAuthToken(t).setDeveloperKey(CFG.googleApiKey).setAppId(CFG.googleAppId)
      .setLocale("es").setTitle("Elige un proyecto .aforos.json").setCallback(d => { if (d.action === "picked") ok(d.docs[0].id); else if (d.action === "cancel") ok(null); }).build().setVisible(true);
  });
}
async function openFromDrive(fileId) {
  const p = await fetchRemote(fileId), m = await api(`files/${fileId}?fields=version,modifiedTime`);
  const exist = DB.projects[p.id], merged = exist ? mergeProject(exist, p) : p;
  merged.drive = {fileId, version: +m.version, modifiedTime: m.modifiedTime, lastSync: now()};
  DB.projects[merged.id] = merged; saveDB(true); return merged;
}
async function backupToDrive(p) { const r = await upload(p, true); return r; }

/* ===== ui 1: personalización, utilidades de interfaz, navegación, inicio y asistente ===== */
const IS_ART = !!(window.claude && window.claude.use);
const ICON = name => (document.querySelector(`#icons [data-i="${name}"]`) || {}).innerHTML || "";

/* ---------- personalización ---------- */
const THEMES = {
  navy:   {name: "Navy",    pri: "#172B3A", sec: "#30495B", dat: "#557C8C", line: "#DCE5EA", bg: "#F4F6F8", ink: "#27333D"},
  grafito:{name: "Grafito", pri: "#1F2328", sec: "#3A4149", dat: "#5B6B7A", line: "#E1E4E8", bg: "#F6F8FA", ink: "#24292F"},
  bosque: {name: "Bosque",  pri: "#1E3A2F", sec: "#2F5242", dat: "#4E8466", line: "#DCE8E0", bg: "#F3F7F4", ink: "#23302A"},
  oceano: {name: "Océano",  pri: "#0F3554", sec: "#1D4E79", dat: "#2F80B8", line: "#D6E6F2", bg: "#F2F7FB", ink: "#1C2B36"},
  arena:  {name: "Arena",   pri: "#3B2F2A", sec: "#5A4A40", dat: "#A0785A", line: "#EADFD3", bg: "#FAF6F1", ink: "#2F2724"},
  noche:  {name: "Noche",   pri: "#0B151C", sec: "#2B4456", dat: "#7FA7B8", line: "#28404F", bg: "#0F1A21", ink: "#E3EAEE", dark: true}
};
const UI_DEF = {name: "", mode: "light", blk: "m", theme: "navy", custom: {}, font: "Inter", fs: 100, dens: "n", rad: 16, anim: true, splash: true, layout: null, zones: [], pt: null, driveLinked: false, driveHint: "", cv: null, base: "osm", kmz: true};
let UIS; try { UIS = Object.assign({}, UI_DEF, JSON.parse(localStorage.getItem(UIK)) || {}); } catch (e) { UIS = {...UI_DEF}; }
function saveUI() { try { localStorage.setItem(UIK, JSON.stringify(UIS)); } catch (e) {} }
const hex2rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ""); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : null; };
const mixHex = (a, b, t) => { const A = hex2rgb(a), B = hex2rgb(b); if (!A || !B) return a; return "#" + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, "0")).join(""); };
const lum = h => { const c = hex2rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
function themeColors() {
  const t = {...THEMES[UIS.theme] || THEMES.navy}, c = UIS.custom || {};
  ["pri", "sec", "dat", "bg"].forEach(k => { if (hex2rgb(c[k])) t[k] = c[k]; });
  const wantDark = UIS.mode === "dark" || (UIS.mode === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  if (wantDark && lum(t.bg) >= 0.2) { const p0 = t.pri; t.bg = mixHex(p0, "#000000", 0.45); t.pri = mixHex(p0, "#000000", 0.6); t.sec = mixHex(t.sec, "#ffffff", 0.12); t.dat = mixHex(t.dat, "#ffffff", 0.3); t.line = mixHex(t.bg, "#ffffff", 0.16); t.ink = "#E3EAEE"; }
  const dark = lum(t.bg) < 0.2;
  t.dark = dark;
  t.paper = dark ? mixHex(t.bg, "#ffffff", 0.06) : "#ffffff";
  t.tile = dark ? mixHex(t.bg, "#ffffff", 0.1) : (c.bg ? mixHex(t.bg, t.line || "#DCE5EA", 0.25) : t.bg);
  if (c.bg && !dark) t.line = mixHex(t.bg, t.dat, 0.14);
  if (dark) { t.ink = t.ink && lum(t.ink) > 0.5 ? t.ink : "#E3EAEE"; t.line = mixHex(t.bg, "#ffffff", 0.16); }
  t.mute = dark ? "#9AAEB9" : mixHex(t.ink, "#ffffff", 0.33);
  t.onPri = lum(t.pri) > 0.5 ? "#14202A" : "#ffffff";
  t.onPriMute = lum(t.pri) > 0.5 ? "#3B4A55" : mixHex(t.pri, "#ffffff", 0.62);
  t.waterSoft = dark ? mixHex(t.bg, t.dat, 0.35) : mixHex("#ffffff", t.dat, 0.26);
  t.bed = dark ? mixHex(t.bg, "#ffffff", 0.32) : mixHex("#ffffff", t.sec, 0.5);
  t.lake = mixHex(dark ? t.bg : "#ffffff", t.dat, 0.45);
  t.band = mixHex(dark ? t.bg : "#ffffff", t.dat, 0.55);
  t.zMI = dark ? mixHex(t.dat, "#ffffff", 0.45) : t.pri; t.zC = t.dat; t.zMD = mixHex(t.dat, dark ? t.bg : "#ffffff", 0.45);
  return t;
}
function applyUI() {
  const t = themeColors(), r = document.documentElement.style;
  [["pri", "pri"], ["sec", "sec"], ["dat", "dat"], ["line", "line"], ["bg", "bg"], ["ink", "ink"], ["paper", "paper"], ["tile", "tile"], ["mute", "mute"], ["onPri", "onPri"], ["onPriMute", "onPriMute"],
    ["waterSoft", "waterSoft"], ["bed", "bed"], ["lake", "lake"], ["band", "band"], ["zMI", "zMI"], ["zC", "zC"], ["zMD", "zMD"]].forEach(([k, v]) => r.setProperty("--" + v, t[k]));
  r.setProperty("--info", t.dat);
  r.setProperty("--font", `"${UIS.font}"`);
  r.setProperty("--fs", UIS.fs / 100);
  const D = {c: ["10px", "14px"], n: ["16px", "20px"], a: ["22px", "26px"]}[UIS.dens] || ["16px", "20px"];
  r.setProperty("--gap", D[0]); r.setProperty("--pad", D[1]);
  r.setProperty("--r", UIS.rad + "px"); r.setProperty("--rs", Math.max(4, Math.round(UIS.rad * 0.75)) + "px");
  document.documentElement.toggleAttribute("data-dark", !!t.dark);
  document.documentElement.toggleAttribute("data-noanim", !UIS.anim);
  const mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.content = t.pri;
  if (window.redrawAll) redrawAll();
}
applyUI();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (UIS.mode === "auto") applyUI(); });

/* ---------- utilidades de interfaz ---------- */
let toastT;
function toast(msg, kind, action) {
  const t = $("toast"); t.textContent = msg; t.className = "on " + (kind || "") + (action ? " act" : "");
  if (action) { const b = document.createElement("button"); b.type = "button"; b.textContent = action.label; b.onclick = () => { t.className = ""; action.fn(); }; t.appendChild(b); }
  clearTimeout(toastT); toastT = setTimeout(() => t.className = "", action ? 7000 : 3200);
}
let dlgCb = null;
function ask(txt, fn, opt = {}) {
  $("dlgTxt").textContent = txt; $("dlgInBox").hidden = !opt.input;
  if (opt.input) { $("dlgInL").textContent = opt.input; $("dlgIn").type = opt.type || "text"; $("dlgIn").value = opt.value || ""; $("dlgIn").autocomplete = opt.type === "password" ? "new-password" : "off"; }
  $("dlgOk").textContent = opt.ok || "Aceptar"; $("dlgOk").className = opt.danger ? "pri del" : "pri";
  $("dlgNo").hidden = !!opt.alert;
  dlgCb = fn; $("dlg").showModal(); if (opt.input) setTimeout(() => $("dlgIn").focus(), 50);
}
const askP = (txt, opt) => new Promise(ok => { ask(txt, v => ok(v), opt); $("dlg").addEventListener("close", () => setTimeout(() => ok(null), 0), {once: true}); });
$("dlgOk").onclick = () => { const f = dlgCb, v = $("dlgInBox").hidden ? true : $("dlgIn").value; dlgCb = null; $("dlg").close(); if (f) f(v); };
$("dlgNo").onclick = () => { dlgCb = null; $("dlg").close(); };
function sheet(items) {
  $("sheetMenu").innerHTML = items.map((x, i) => x === "-" ? `<hr style="border:0;border-top:1px solid var(--line);margin:4px 0">` : `<button type="button" data-si="${i}"${x.danger ? ' class="del"' : ""}>${ICON(x.ic)}${esc(x.t)}</button>`).join("");
  $("sheetMenu").onclick = e => { const b = e.target.closest("[data-si]"); if (!b) return; $("sheet").close(); items[+b.dataset.si].f(); };
  $("sheet").showModal();
}
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) $("sheet").close(); });

/* guardar archivos: Android (Capacitor) → compartir; artefacto → capacidad de descargas; navegador → descarga */
const dlP = IS_ART ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);
async function saveFile(name, data, type) {
  const fname = name.replace(/[^\w.\-]/g, "_"), cap = window.Capacitor && window.Capacitor.Plugins;
  if (cap && cap.Filesystem) {
    try {
      const isB = data instanceof Blob, payload = isB ? b64(new Uint8Array(await data.arrayBuffer())) : data;
      await cap.Filesystem.writeFile({path: fname, data: payload, directory: "CACHE", ...(isB ? {} : {encoding: "utf8"})});
      const r = await cap.Filesystem.getUri({path: fname, directory: "CACHE"}); if (cap.Share) await cap.Share.share({title: fname, url: r.uri});
      return true;
    } catch (e) {}
  }
  if (IS_ART) {
    const dl = await dlP;
    if (dl) { try { await dl.save({filename: fname, data: data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data, mimeType: type}); return true; } catch (e) {
      if (data instanceof Blob) { try { await dl.save({filename: fname, data: await blobToDataURL(data)}); return true; } catch (e2) {} } } }
    return false;
  }
  try {
    const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], {type: type || "application/octet-stream"})), l = document.createElement("a");
    l.href = u; l.download = fname; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 8000); return true;
  } catch (e) { return false; }
}
const blobToDataURL = b => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });

/* gráficos descargables: SVG con colores resueltos, PNG a 2× con la fuente embebida */
let fontData = null;
async function fontCSS() {
  if (fontData !== null) return fontData;
  fontData = "";
  try {
    const f = {"Inter": "inter", "IBM Plex Sans": "ibm-plex-sans", "Source Sans 3": "source-sans-3", "Roboto Slab": "roboto-slab", "JetBrains Mono": "jetbrains-mono", "Atkinson Hyperlegible": "atkinson-400"}[UIS.font] || "inter";
    const src = window.FONT_DATA ? window.FONT_DATA[f] : await blobToDataURL(await (await fetch(`fonts/${f}.woff2`)).blob());
    if (src) fontData = `@font-face{font-family:"${UIS.font}";src:url(${src}) format("woff2");font-weight:100 900}`;
  } catch (e) {}
  return fontData;
}
function resolveVars(str, cs) { return str.replace(/var\((--[\w-]+)(?:,[^)]*)?\)/g, (m, v) => cs.getPropertyValue(v).trim() || m); }
async function svgBlob(svg, title) {
  const cs = getComputedStyle(document.documentElement), W = svg.clientWidth, H = svg.clientHeight, pad = title ? 40 : 0;
  const inner = resolveVars(svg.innerHTML, cs), bg = cs.getPropertyValue("--paper").trim(), ink = cs.getPropertyValue("--ink").trim();
  const css = (await fontCSS()) + `text{font-family:"${UIS.font}",Inter,Arial,sans-serif;paint-order:stroke;stroke:${bg};stroke-width:3px;font-variant-numeric:tabular-nums}`;
  const head = title ? `<text x="16" y="26" font-size="16" font-weight="600" fill="${ink}" style="stroke:none">${esc(title)}</text>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H + pad}" viewBox="0 0 ${W} ${H + pad}"><style>${css}</style><rect width="100%" height="100%" fill="${bg}"/>${head}<g transform="translate(0 ${pad})">${inner}</g></svg>`;
}
async function svgToPng(text, W, H) {
  const img = new Image(), url = URL.createObjectURL(new Blob([text], {type: "image/svg+xml"}));
  await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url; });
  const c = document.createElement("canvas"); c.width = W * 2; c.height = H * 2;
  const g = c.getContext("2d"); g.scale(2, 2); g.drawImage(img, 0, 0, W, H); URL.revokeObjectURL(url);
  return new Promise(ok => c.toBlob(ok, "image/png"));
}
async function downloadChart(id, name, fmtKind) {
  const p = P(), base = `${(p ? p.name : "grafico").replace(/\s+/g, "_")}_${name}_${today()}`;
  if (id === "map") return downloadMap(base);
  const svg = $(id); if (!svg || !svg.clientWidth) return toast("Abre el gráfico antes de descargarlo.");
  const btn = document.querySelector(`[data-dl="${id}"]`), hd = svg.closest(".card").querySelector("h2,h3");
  const t = [(btn && btn.dataset.title) || (hd ? hd.textContent.trim() : ""), p ? p.name : ""].filter(Boolean).join(" · ");
  const text = await svgBlob(svg, t);
  const ok = fmtKind === "svg" ? await saveFile(base + ".svg", new Blob([text], {type: "image/svg+xml"}), "image/svg+xml") : await saveFile(base + ".png", await svgToPng(text, svg.clientWidth, svg.clientHeight + 40), "image/png");
  toast(ok ? "Gráfico descargado." : "Este entorno no permite descargar archivos.", ok ? "ok" : "bad");
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-dl]"); if (!b) return;
  const id = b.dataset.dl, nm = b.dataset.name || id;
  sheet([{ic: "image", t: "Imagen PNG", f: () => downloadChart(id, nm, "png")}, ...(id === "map" ? [] : [{ic: "file", t: "Vector SVG (editable)", f: () => downloadChart(id, nm, "svg")}])]);
});

/* ---------- navegación ---------- */
const SCREENS = ["inicio", "empezar", "nuevo", "ajustes"], PVIEWS = ["resumen", "aforo", "resultados", "mapa", "analisis", "herramientas", "proyecto"];
const TITLES = {inicio: "Libreta de aforos", empezar: "Empezar proyecto", nuevo: "Nuevo proyecto", ajustes: "Ajustes"};
let ROUTE = {s: "inicio"};
function go(h) { if (location.hash !== "#/" + h) location.hash = "/" + h; else route(); }
function parseHash() {
  const h = location.hash.replace(/^#\/?/, "").split("/");
  if (h[0] === "p" && PVIEWS.includes(h[1]) && P()) return {p: h[1]};
  if (h[0] === "p" && P()) return {p: "resumen"};
  if (SCREENS.includes(h[0])) return {s: h[0], sub: h[1]};
  return {s: "inicio"};
}
function route() {
  ROUTE = parseHash();
  const p = P(), inP = !!ROUTE.p;
  if (inP && p.noMap && ROUTE.p === "mapa") { go("p/resumen"); return; }
  document.body.classList.toggle("proj", inP);
  document.body.classList.toggle("proj-a", inP && ["aforo", "resultados"].includes(ROUTE.p));
  document.body.dataset.view = ROUTE.p || ROUTE.s;
  SCREENS.forEach(s => $("s-" + s).hidden = ROUTE.s !== s);
  PVIEWS.forEach(v => $("v-" + v).hidden = ROUTE.p !== v);
  $("nav").hidden = !inP; $("dock").hidden = !inP;
  if (inP) {
    const vis = PVIEWS.slice(0, 5).filter(v => !(v === "mapa" && p.noMap));
    document.querySelectorAll("#nav a").forEach(a => { a.hidden = !vis.includes(a.dataset.v); a.toggleAttribute("aria-current", false); if (a.dataset.v === ROUTE.p) a.setAttribute("aria-current", "page"); });
    $("nav").style.setProperty("--n", vis.length);
  }
  $("hdBack").hidden = ROUTE.s === "inicio";
  $("hdTitle").textContent = inP ? p.name : TITLES[ROUTE.s];
  $("hdSub").textContent = inP ? ({resumen: "Resumen", aforo: "Aforo", resultados: "Resultados", mapa: "Mapa", analisis: "Análisis", herramientas: "Herramientas", proyecto: "Editar proyecto"})[ROUTE.p] : "Hidrometría en terreno";
  $("hdAforo").hidden = !(inP && ["aforo", "resultados"].includes(ROUTE.p));
  renderDriveBadges();
  window.scrollTo(0, 0);
  ({inicio: renderHome, empezar: renderEmpezar, nuevo: renderWizard, ajustes: renderSettings})[ROUTE.s || ""]?.();
  if (inP) renderView(ROUTE.p);
  if (ROUTE.s === "ajustes" && ROUTE.sub === "seguridad") setTimeout(() => $("secCard").scrollIntoView({behavior: "smooth"}), 50);
}
window.addEventListener("hashchange", route);
$("hdBack").onclick = () => { if (ROUTE.p && ["herramientas", "proyecto"].includes(ROUTE.p)) go("p/resumen"); else if (ROUTE.p) go("inicio"); else if (ROUTE.s === "nuevo") go("empezar"); else go("inicio"); };
$("hdMenu").onclick = () => {
  const inP = !!ROUTE.p, items = [];
  if (inP) items.push({ic: "tool", t: "Herramientas: conversión, CSV y respaldo", f: () => go("p/herramientas")}, {ic: "share", t: "Compartir con operadores", f: () => { go("p/herramientas"); setTimeout(() => $("shCard").scrollIntoView({behavior: "smooth"}), 80); }}, {ic: "edit", t: "Editar proyecto y puntos", f: () => go("p/proyecto")}, "-", {ic: "home", t: "Volver al inicio", f: () => go("inicio")});
  else items.push({ic: "home", t: "Inicio", f: () => go("inicio")}, {ic: "folder", t: "Empezar proyecto", f: () => go("empezar")});
  items.push({ic: "palette", t: "Personalizar", f: () => go("ajustes")}, {ic: "lock", t: "Seguridad y privacidad", f: () => go("ajustes/seguridad")});
  sheet(items);
};

/* ---------- animación de entrada ---------- */
function splash() {
  const sp = $("splash"), skip = !UIS.splash || sessionStorage.getItem("aforos-splash") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const end = () => { sp.classList.add("out"); setTimeout(() => sp.remove(), 700); };
  if (skip) { sp.remove(); return; }
  sessionStorage.setItem("aforos-splash", "1");
  const port = innerHeight > innerWidth; $("spBg").innerHTML = landscape("entrada", port ? 420 : 1200, port ? 900 : 700, true);
  sp.addEventListener("click", end, {once: true});
  setTimeout(end, 2700);
}

/* ---------- inicio ---------- */
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
function projStats(p) {
  const as = liveAforos(p).filter(a => !a.sample), qs = as.map(qOf).filter(q => q > 0), camp = new Set(as.map(a => a.campana).filter(Boolean));
  const last = as.map(tOf).filter(Number.isFinite).sort((a, b) => b - a)[0];
  return {n: as.length, camp: camp.size, pts: livePoints(p).length, qm: mean(qs), last};
}
function pcard(p, attr) {
  const s = projStats(p);
  return `<button type="button" class="pcard" ${attr}="${esc(p.id)}"><h3>${esc(p.name)}</h3>
    <span class="sm">${s.last ? "Último aforo " + esc(fdate(s.last)) : "Sin aforos aún"}${p.drive ? " · en Drive" : ""}</span>
    <span class="meta"><span class="tag">${s.pts} punto${s.pts === 1 ? "" : "s"}</span><span class="tag">${s.n} aforo${s.n === 1 ? "" : "s"}</span><span class="tag">${s.camp} campaña${s.camp === 1 ? "" : "s"}</span>${p.noMap ? '<span class="tag">sin mapa</span>' : ""}</span></button>`;
}
const byRecent = () => Object.values(DB.projects).sort((a, b) => (DB.recent.indexOf(a.id) + 1 || 999) - (DB.recent.indexOf(b.id) + 1 || 999) || b.updatedAt - a.updatedAt);
function renderHome() {
  const d = new Date(), h = d.getHours();
  const nm = (UIS.name || (G.user ? G.user.displayName : "")).split(" ")[0];
  $("homeHello").textContent = nm ? `¡Hola, ${nm}!` : (h < 12 ? "¡Buenos días!" : h < 20 ? "¡Buenas tardes!" : "¡Buenas noches!");
  if (!$("homeBg").innerHTML) $("homeBg").innerHTML = landscape("inicio", 800, 300, true);
  $("homeDate").textContent = `${DIAS[d.getDay()][0].toUpperCase() + DIAS[d.getDay()].slice(1)} ${d.getDate()} de ${MES[d.getMonth()].toLowerCase()}`;
  const ps = byRecent(), last = ps[0];
  $("homeContinue").hidden = !last; if (last) $("homeContinue").innerHTML = `Continuar: ${esc(last.name)}`;
  $("homeCount").textContent = ps.length ? `Tus proyectos (${ps.length})` : "Aún no hay proyectos";
  $("homeProjects").innerHTML = ps.map(p => pcard(p, "data-open")).join("");
  renderDriveCard($("homeDrive"));
}
$("homeStart").onclick = () => go("empezar");
document.querySelectorAll(".quick [data-q]").forEach(b => b.onclick = () => {
  const q = b.dataset.q, last = byRecent()[0];
  if (q === "ajustes") return go("ajustes");
  if (q === "proyectos") { go("empezar"); setTimeout(() => $("chOpen").click(), 50); return; }
  if (!last) return toast("Primero crea o abre un proyecto.");
  openProject(last.id, q === "mapa" && last.noMap ? "resumen" : q);
});
$("homeContinue").onclick = () => openProject(byRecent()[0].id);
function openProject(id, view) {
  if (!DB.projects[id]) return;
  DB.current = id; DB.recent = [id, ...DB.recent.filter(x => x !== id)].slice(0, 20); saveDB();
  const p = P(); if (!p.curAforo || !p.aforos[p.curAforo] || p.aforos[p.curAforo].deleted) p.curAforo = (liveAforos(p).sort((a, b) => (tOf(b) || 0) - (tOf(a) || 0))[0] || {}).id || null;
  UIS.pt = null;
  go("p/" + (view || "resumen"));
  if (DRIVE_OK && G.token) startSync();
}
document.addEventListener("click", e => { const b = e.target.closest("[data-open]"); if (b && !b.closest("#ptTable")) openProject(b.dataset.open); });

/* ---------- empezar ---------- */
function renderEmpezar() {
  const ps = byRecent();
  $("openList").innerHTML = ps.length ? ps.map(p => pcard(p, "data-open")).join("") : `<p class="status">No hay proyectos en este dispositivo.</p>`;
  $("openDrive").hidden = !DRIVE_OK;
}
$("chOpen").onclick = () => { $("openPane").hidden = false; $("chOpen").setAttribute("aria-pressed", "true"); $("chNew").removeAttribute("aria-pressed"); $("openPane").scrollIntoView({behavior: "smooth", block: "start"}); };
$("chNew").onclick = () => { WZ = null; go("nuevo"); };
$("chGo").onclick = () => { if (!$("openPane").hidden) return $("openPane").scrollIntoView({behavior: "smooth"}); WZ = null; go("nuevo"); };
$("chKmz").onclick = () => { WZ = newWZ(); WZ.mode = "kmz"; go("nuevo"); toast("Escribe el nombre y en el paso 2 elige tu KMZ."); };
$("chCoords").onclick = () => { WZ = newWZ(); WZ.mode = "coords"; WZ.rows = [{code: "P1", name: "", x: "", y: ""}]; go("nuevo"); };
$("openFile").onclick = () => $("openFileIn").click();
$("stImport").onclick = () => $("openFileIn").click();
$("openFileIn").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const ps = await unpackBackup(await f.text(), () => askP("Este respaldo está cifrado. Escribe la contraseña.", {input: "Contraseña", type: "password"}));
    ps.forEach(p => { const ex = DB.projects[p.id]; DB.projects[p.id] = ex ? mergeProject(ex, p) : p; });
    saveDB(true); toast(`${ps.length} proyecto${ps.length === 1 ? "" : "s"} importado${ps.length === 1 ? "" : "s"}.`, "ok");
    if (ps.length === 1) openProject(ps[0].id); else route();
  } catch (err) { toast(err.message, "bad"); }
};
$("openDrive").onclick = async () => {
  try { if (!G.token) await driveSignIn(); const id = await pickFromDrive(); if (!id) return; const p = await openFromDrive(id); toast("Proyecto abierto desde Drive.", "ok"); openProject(p.id); }
  catch (err) { toast(err.message, "bad"); }
};

/* ---------- asistente de proyecto nuevo ---------- */
let WZ = null;
const newWZ = () => ({step: 1, mode: null, sys: "utm-WGS84", zone: 19, rows: [], geo: null, overlays: []});
function wzRows() {
  const geo = WZ.sys === "geo";
  return WZ.rows.map((r, i) => `<tr><td><input data-wr="${i}" data-k="code" value="${esc(r.code)}" maxlength="20" style="width:5.5em" aria-label="Código"></td><td><input data-wr="${i}" data-k="name" value="${esc(r.name)}" maxlength="120" aria-label="Nombre"></td>` +
    (WZ.mode === "none" ? "" : `<td><input data-wr="${i}" data-k="x" value="${esc(r.x)}" inputmode="decimal" style="width:8.5em" aria-label="${geo ? "Latitud" : "Este"}"></td><td><input data-wr="${i}" data-k="y" value="${esc(r.y)}" inputmode="decimal" style="width:8.5em" aria-label="${geo ? "Longitud" : "Norte"}"></td>`) +
    `<td><button type="button" class="mini-btn" data-wdel="${i}" aria-label="Quitar">${ICON("x")}</button></td></tr>`).join("");
}
function rowLL(r) {
  const x = num(r.x), y = num(r.y);
  if (WZ.sys === "geo") return validLL(x, y) ? {lat: x, lon: y} : null;
  if (!(x > 100000 && x < 900000 && y > 1e6 && y < 1e7)) return null;
  return utmInv(x, y, WZ.zone, true);
}
function renderWizard() {
  if (!WZ) WZ = newWZ();
  document.querySelectorAll("[data-wz]").forEach(c => c.hidden = +c.dataset.wz !== WZ.step);
  document.querySelectorAll("#wizBar i").forEach((i, k) => i.classList.toggle("on", k < WZ.step));
  $("wizStep").textContent = `Paso ${WZ.step} de 3 · ${["Datos del proyecto", "Ubicación y puntos", "Confirmar"][WZ.step - 1]}`;
  $("nwPrev").style.visibility = WZ.step === 1 ? "hidden" : "visible";
  $("nwNext").textContent = WZ.step === 3 ? "Crear proyecto" : "Siguiente";
  document.querySelectorAll("#nwMode button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === WZ.mode));
  $("nwKmz").hidden = WZ.mode !== "kmz"; $("nwCoords").hidden = WZ.mode !== "coords"; $("nwPtsBox").hidden = !WZ.mode;
  $("nwSys").value = WZ.sys; $("nwZone").value = WZ.zone; $("nwZone").disabled = WZ.sys === "geo";
  const geo = WZ.sys === "geo";
  $("nwPtsT").textContent = WZ.mode === "none" ? "Puntos de aforo (solo nombres)" : "Puntos de aforo";
  $("nwPts").innerHTML = `<thead><tr><th>Código</th><th>Nombre</th>${WZ.mode === "none" ? "" : `<th>${geo ? "Latitud" : "Este (m)"}</th><th>${geo ? "Longitud" : "Norte (m)"}</th>`}<th></th></tr></thead><tbody>${wzRows()}</tbody>`;
  const bad = WZ.mode && WZ.mode !== "none" ? WZ.rows.filter(r => (r.x || r.y) && !rowLL(r)).length : 0;
  $("nwPtsNote").textContent = WZ.mode === "none" ? "Sin coordenadas: la pestaña Mapa no aparece. Puedes agregar coordenadas después." : bad ? `${bad} fila${bad === 1 ? "" : "s"} con coordenadas fuera de rango (revisa huso y sistema).` : WZ.mode === "kmz" ? "Puntos del KMZ. Puedes editar códigos y nombres." : "SIRGAS-Chile y WGS84 difieren en menos de un metro para este uso.";
  if (WZ.step === 3) {
    const pts = WZ.rows.filter(r => r.code), wc = pts.filter(r => WZ.mode !== "none" && rowLL(r)).length, tpl = $("nwTpl").value;
    $("nwSum").innerHTML = `<dl class="coords"><dt>Nombre</dt><dd>${esc($("nwName").value || "Proyecto sin nombre")}</dd><dt>Plantilla</dt><dd>${tpl === "batuco" ? "Humedal de Batuco" : "En blanco"}</dd>
      <dt>Puntos</dt><dd>${tpl === "batuco" && !pts.length ? "P1–P4 de la plantilla" : `${pts.length} (${wc} con coordenadas)`}</dd><dt>Mapa</dt><dd>${WZ.mode === "none" ? "Sin mapa" : WZ.geo ? `KMZ: ${WZ.geo.lines.length} líneas, ${WZ.geo.polys.length} polígonos, ${WZ.overlays.length} imágenes` : "Coordenadas"}</dd></dl>`;
  }
}
$("nwMode").onclick = e => { const b = e.target.closest("[data-m]"); if (!b) return; WZ.mode = b.dataset.m; if (!WZ.rows.length && WZ.mode !== "kmz") WZ.rows = [{code: "P1", name: "", x: "", y: ""}]; renderWizard(); };
$("nwSys").onchange = e => { WZ.sys = e.target.value; renderWizard(); };
$("nwZone").onchange = e => { WZ.zone = +e.target.value; renderWizard(); };
$("nwAddPt").onclick = () => { WZ.rows.push({code: "P" + (WZ.rows.length + 1), name: "", x: "", y: ""}); renderWizard(); };
$("nwPts").addEventListener("input", e => { const t = e.target; if (t.dataset.wr === undefined) return; WZ.rows[+t.dataset.wr][t.dataset.k] = t.value; });
$("nwPts").addEventListener("change", () => renderWizard());
$("nwPts").addEventListener("click", e => { const b = e.target.closest("[data-wdel]"); if (b) { WZ.rows.splice(+b.dataset.wdel, 1); renderWizard(); } });
$("nwPasteGo").onclick = () => {
  const rows = $("nwPaste").value.split(/\r?\n/).map(l => l.split(/[;\t]|,(?=\s)/).map(x => x.trim())).filter(c => c.length >= 3).slice(0, 200);
  rows.forEach(c => WZ.rows.push(c.length >= 4 ? {code: c[0], name: c[1], x: c[2], y: c[3]} : {code: c[0], name: "", x: c[1], y: c[2]}));
  WZ.rows = WZ.rows.filter(r => r.x || r.y || r.name); $("nwPaste").value = ""; renderWizard();
};
$("nwKmzIn").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  const out = $("nwKmzRes");
  try {
    const g = await readGeoFile(f);
    WZ.geo = {lines: g.lines, polys: g.polys}; WZ.overlays = g.overlays; WZ.sys = "geo";
    WZ.rows = g.points.map((p, i) => ({code: /^[A-Z]{0,3}\d{1,3}$/i.test(p.name) ? p.name.toUpperCase() : "P" + (i + 1), name: p.name, x: p.lat.toFixed(6), y: p.lon.toFixed(6)}));
    out.innerHTML = [`${g.points.length} puntos`, `${g.lines.length} líneas`, `${g.polys.length} polígonos`, `${g.overlays.length} imágenes`].map(t => `<li class="ok"><i>✓</i><span>${esc(t)}</span></li>`).join("") +
      (!g.points.length ? `<li class="warn"><i>!</i><span>El archivo no trae puntos<small>Agrega los puntos de aforo a mano en la tabla.</small></span></li>` : "");
  } catch (err) { WZ.geo = null; out.innerHTML = `<li class="bad"><i>✕</i><span>${esc(err.message)}</span></li>`; }
  renderWizard();
};
$("nwPrev").onclick = () => { WZ.step = Math.max(1, WZ.step - 1); renderWizard(); };
$("nwNext").onclick = async () => {
  if (WZ.step === 1) { if (!$("nwName").value.trim() && $("nwTpl").value !== "batuco") { $("nwName").setAttribute("aria-invalid", "true"); $("nwName").focus(); return; } $("nwName").removeAttribute("aria-invalid"); if ($("nwTpl").value === "batuco" && !WZ.mode) { WZ.mode = "coords"; WZ.sys = "geo"; } WZ.step = 2; if (WZ.mode === "kmz" && !WZ.geo) setTimeout(() => $("nwKmzIn").click(), 300); }
  else if (WZ.step === 2) { if (!WZ.mode) return toast("Elige cómo ubicar el proyecto."); WZ.step = 3; }
  else return createFromWizard();
  renderWizard(); window.scrollTo({top: 0, behavior: "smooth"});
};
async function createFromWizard() {
  const tpl = $("nwTpl").value, p = tpl === "batuco" ? batucoProject() : blankProject($("nwName").value.trim());
  if ($("nwName").value.trim()) p.name = clip($("nwName").value, 80);
  if ($("nwDesc").value.trim()) p.desc = clip($("nwDesc").value, 1000);
  p.noMap = WZ.mode === "none";
  p.crs = {datum: WZ.sys === "utm-SIRGAS" ? "SIRGAS" : "WGS84", zone: WZ.sys === "geo" ? (WZ.rows[0] && rowLL(WZ.rows[0]) ? utm(rowLL(WZ.rows[0]).lat, rowLL(WZ.rows[0]).lon).zone : 19) : WZ.zone};
  const rows = WZ.rows.filter(r => r.code.trim());
  if (rows.length) {
    const t = now();
    const pts = rows.map((r, i) => { const ll = WZ.mode === "none" ? null : rowLL(r); return {id: pid(), code: clip(r.code, 20), name: clip(r.name, 120), desc: "", lat: ll ? ll.lat : null, lon: ll ? ll.lon : null, updatedAt: t}; });
    if (tpl === "batuco") pts.forEach(n => { const ex = p.points.find(x => x.code === n.code); if (ex) Object.assign(ex, {name: n.name || ex.name, ...(n.lat !== null ? {lat: n.lat, lon: n.lon} : {})}); else p.points.push(n); });
    else p.points = pts;
  }
  if (WZ.geo) { p.geom.lines.push(...WZ.geo.lines); p.geom.polys.push(...WZ.geo.polys); }
  for (const o of WZ.overlays) await addOverlay(p, o);
  if (!p.chain.length && p.points.length > 1) p.chain = p.points.slice(1).map((x, i) => ({from: p.points[i].code, to: x.code}));
  DB.projects[p.id] = p; saveDB(true); WZ = null;
  $("nwName").value = ""; $("nwDesc").value = ""; $("nwTpl").value = ""; $("nwKmzRes").innerHTML = ""; $("nwKmzIn").value = "";
  toast("Proyecto creado.", "ok"); openProject(p.id);
}
async function addOverlay(p, o) {
  const id = pid();
  try { if (window.caches) { const c = await caches.open("aforos-img"); await c.put(`https://local.invalid/ov/${id}`, new Response(new Blob([o.data], {type: o.type}))); } } catch (e) { return; }
  p.overlays.push({id, name: o.name, n: o.n, s: o.s, e: o.e, w: o.w, rot: o.rot});
}

/* ===== ui 2: aforo, resultados, estadística ===== */
const cur = () => { const p = P(); return p && p.curAforo && p.aforos[p.curAforo] && !p.aforos[p.curAforo].deleted ? p.aforos[p.curAforo] : null; };
const userName = () => G.user ? G.user.displayName : "";
function touch() {
  const p = P(), a = cur(); if (!p) return;
  if (a) { a.updatedAt = now(); if (userName()) a.by = userName(); }
  p.updatedAt = now(); saveDB(); markDirty(); artQueue();
}
function touchMeta() { const p = P(); p.metaAt = now(); p.updatedAt = now(); saveDB(); markDirty(); artQueue(); }
function touchLago(cfg) { const p = P(); if (cfg) p.lago.cfgAt = now(); p.updatedAt = now(); saveDB(); markDirty(); artQueue(); }

/* ---------- aforo ---------- */
function pickList() {
  const p = P(), as = liveAforos(p).sort((x, y) => (y.fecha || "").localeCompare(x.fecha || "") || (y.hi || "").localeCompare(x.hi || ""));
  $("pick").innerHTML = as.length ? as.map(a => `<option value="${esc(a.id)}" ${a.id === p.curAforo ? "selected" : ""}>${esc(a.punto)} · C${esc(a.campana)} · ${esc(a.fecha)} ${esc(a.hi)}${a.sample ? " (ejemplo)" : ""}</option>`).join("") : `<option value="">Sin aforos</option>`;
}
function puntoOptions(sel) {
  const pts = livePoints(), codes = pts.map(x => x.code);
  return pts.map(x => `<option value="${esc(x.code)}">${esc(x.code)}${x.name ? " · " + esc(x.name.slice(0, 40)) : ""}</option>`).join("") + (sel && !codes.includes(sel) ? `<option value="${esc(sel)}">${esc(sel)}</option>` : "") + `<option value="Otro">Otro</option>`;
}
function fillHead() {
  const a = cur(); $("head").hidden = !a; $("planCard").hidden = true; $("edBar").hidden = !a;
  if (a) $("edTitle").textContent = `${a.punto} · C${a.campana || "–"} · ${a.fecha ? fdate(tOf(a)) : "sin fecha"}${a.hi ? " " + a.hi : ""}${a.sample ? " · ejemplo" : ""}`;
  ["fotoCard"].forEach(i => $(i).hidden = !a); $("vlist").closest(".card").hidden = !a;
  if (!a) return;
  $("f_punto").innerHTML = puntoOptions(a.punto);
  FIELDS.forEach(f => { const el = $("f_" + f); if (el) el.value = a[f] ?? ""; }); $("sampleNote").hidden = !a.sample;
  $("gpsTxt").textContent = gpsText(a); $("btnGps").hidden = IS_ART; $("fotoCard").hidden = false; renderPhotos();
}
function ptRow(i, key, label, a) {
  const r = a.verts[i][key];
  return `<div class="pt"><span>${label}</span>${[0, 1, 2].map(k => `<input id="v${i}_${key}_${k}" data-i="${i}" data-k="${key}" data-n="${k}" inputmode="decimal" aria-label="${label} lectura ${k + 1}" value="${esc(r[k])}" placeholder="v${k + 1}">`).join("")}</div>`;
}
function renderVerts() {
  const a = cur(); if (!a) { $("vlist").innerHTML = ""; return; }
  $("vlist").innerHTML = a.verts.map((x, i) => {
    const two = useTwo(a, num(x.d));
    const pts = two ? ptRow(i, "r2", "0,2d m/s", a) + ptRow(i, "r8", "0,8d m/s", a) : ptRow(i, "r6", "0,6d m/s", a);
    return `<div class="v" id="vc${i}"><div class="vh"><span class="n">${i + 1}</span><span class="z" id="vz${i}"></span>
      <label>b (m)<input id="v${i}_b" data-i="${i}" data-f="b" inputmode="decimal" value="${esc(x.b)}"></label>
      <label>Prof. d (m)<input id="v${i}_d" data-i="${i}" data-f="d" inputmode="decimal" value="${esc(x.d)}"></label>
      <span class="vtools"><button type="button" data-insv="${i}" aria-label="Insertar una vertical después de la ${i + 1}" title="Insertar después">${ICON("plus")}</button><button type="button" class="vdel" data-delv="${i}" aria-label="Quitar vertical ${i + 1}" title="Quitar">${ICON("trash")}</button></span></div>
      <p class="status" id="pos${i}"></p>${pts}<div class="calc" id="calc${i}"></div>
      <details><summary>Más</summary><div class="grid">
        <label>Margen<select id="v${i}_zona" data-i="${i}" data-f="zona"><option value="auto">Automático</option><option value="MI">Margen izq.</option><option value="C">Centro</option><option value="MD">Margen der.</option></select></label>
        <label>Ángulo del flujo θ (°)<input id="v${i}_th" data-i="${i}" data-f="th" inputmode="decimal" value="${esc(x.th)}"></label>
        <label>Nota<input id="v${i}_nota" data-i="${i}" data-f="nota" maxlength="200" value="${esc(x.nota)}"></label>
        <label class="chk"><input type="checkbox" id="v${i}_flag" data-i="${i}" data-f="flag" ${x.flag ? "checked" : ""}>Contraflujo, remolino o agua muerta</label></div></details></div>`;
  }).join("") || `<p class="status">Sin verticales. Usa las posiciones sugeridas o el botón + de arriba.</p>`;
  $("vCount").textContent = a.verts.length;
  a.verts.forEach((x, i) => { const s = $("v" + i + "_zona"); if (s) s.value = ZN[x.zona] ? x.zona : "auto"; });
}
const svgP = $("prof");
const draw = () => { const a = cur(); if (a) drawSection(svgP, a, {zones: UIS.zones}); else svgP.innerHTML = ""; };
new ResizeObserver(draw).observe(svgP);
function plan() {
  const a = cur(), card = $("planCard"); if (!a) { card.hidden = true; return null; }
  const W = num(a.ancho);
  card.hidden = !(W > 0); if (card.hidden) return null;
  const bl = Number.isFinite(num(a.bl)) ? num(a.bl) : 0, req = isoN(W);
  const n = Math.max(1, Math.min(200, Math.round(num(a.nplan)) || req)), s = W / n;
  const pos = Array.from({length: n}, (_, i) => bl + s * (i + 0.5));
  $("planTxt").textContent = `Para ${fmt(W)} m de ancho, la ISO 748:2021 pide al menos ${req} verticales. Separación uniforme, con la primera y la última a media separación de cada borde.`;
  if (document.activeElement !== $("f_nplan")) $("f_nplan").placeholder = String(req);
  $("planSep").value = `${fmt(s, 3)} m`;
  $("planList").innerHTML = pos.map((b, i) => `<li>${i + 1}: <b>${esc(fmt(b, 2))} m</b></li>`).join("");
  return {W, bl, n, s, pos, req};
}
const planSvg = $("planSvg");
function drawPlan() {
  const p = plan(); if (!p) return;
  const W = planSvg.clientWidth; if (!W) return;
  const m = {l: 14, r: 14}, X = b => m.l + (b - p.bl) / p.W * (W - m.l - m.r), y = 46;
  let s = `<rect x="${X(p.bl)}" y="${y - 14}" width="${X(p.bl + p.W) - X(p.bl)}" height="28" rx="4" fill="var(--waterSoft)" stroke="var(--dat)"/>`;
  const lab = Math.max(1, Math.ceil(p.n / Math.max(1, Math.floor((W - 28) / 34))));
  p.pos.forEach((b, i) => { s += `<line x1="${X(b)}" x2="${X(b)}" y1="${y - 14}" y2="${y + 14}" stroke="var(--dat)" stroke-width="2"/>`; if (i % lab === 0 || i === p.n - 1) s += `<text x="${X(b)}" y="${y - 20}" text-anchor="middle" font-size="12" fill="var(--ink)">${i + 1}</text>`; });
  const xt = nice(p.bl, p.bl + p.W, W < 520 ? 4 : 8);
  xt.t.forEach(t => { s += `<line x1="${X(t)}" x2="${X(t)}" y1="${y + 18}" y2="${y + 24}" stroke="var(--ink)"/><text x="${X(t)}" y="${y + 40}" text-anchor="middle" font-size="12" fill="var(--mute)">${tl(t, xt.step)} m</text>`; });
  s += `<line x1="${X(p.bl)}" x2="${X(p.bl + p.W)}" y1="${y + 18}" y2="${y + 18}" stroke="var(--ink)"/>`;
  planSvg.innerHTML = s;
}
new ResizeObserver(drawPlan).observe(planSvg);
function stats(a, c) {
  const sel = new Set(UIS.zones), vs = sel.size ? c.vs.filter(p => sel.has(p.z)) : c.vs;
  $("statSub").textContent = sel.size ? `Verticales de: ${[...sel].map(z => ZN[z]).join(", ")}.` : "Todas las verticales. Selecciona márgenes en el gráfico para filtrar.";
  const f = k => vs.map(p => p[k]).filter(Number.isFinite);
  $("stTable").innerHTML = `<thead><tr><th>Variable</th><th>n</th><th>Promedio</th><th>Desv. est.</th><th>CV</th><th>Mín.</th><th>Máx.</th></tr></thead><tbody>
    ${statRow("Profundidad", f("d"), 2, "m")}${statRow("Velocidad media", f("v"), 3, "m/s")}${statRow("Caudal parcial", vs.map(p => p.q * 1000).filter(Number.isFinite), 2, "L/s")}
    ${statRow("Ancho parcial", f("w"), 3, "m")}${statRow("CV entre lecturas (%)", f("cv"), 1, "")}</tbody>`;
  const same = liveAforos().filter(o => o.punto === a.punto && o.campana === a.campana && !!o.sample === !!a.sample);
  const qs = same.map(o => ({o, q: qOf(o)})).filter(x => x.q > 0);
  $("repSub").textContent = `${a.punto}, campaña ${a.campana}: ${qs.length} aforo${qs.length === 1 ? "" : "s"}.` + (qs.length > 1 ? " Diferencia aceptable entre repeticiones: hasta 5 %." : " Repite el aforo para evaluar la repetibilidad.");
  const Qs = qs.map(x => x.q), m = mean(Qs), s = sd(Qs), dif = qs.length > 1 ? 100 * (Math.max(...Qs) - Math.min(...Qs)) / m : NaN;
  $("repTable").innerHTML = `<thead><tr><th>Aforo</th><th>Q (L/s)</th><th>Desvío del promedio</th></tr></thead><tbody>` +
    qs.map(x => `<tr><td>${esc(x.o.fecha)} ${esc(x.o.hi)}${x.o.by ? ` <span class="tag">${esc(x.o.by.split(" ")[0])}</span>` : ""}</td><td>${fmt(x.q, 1)}</td><td>${fmt(100 * (x.q - m) / m, 1)} %</td></tr>`).join("") +
    `<tr><td><b>Promedio ± desv. est.</b></td><td><b>${fmt(m, 1)}</b></td><td>${Number.isFinite(s) ? "± " + fmt(s, 1) + " L/s" : "–"}</td></tr>` +
    (Number.isFinite(dif) ? `<tr><td>Diferencia máx.–mín.</td><td colspan="2"><span class="pill ${dif > 5 ? "bad" : "ok"}">${fmt(dif, 1)} % ${dif > 5 ? "· haz un tercer aforo" : "· aceptable"}</span></td></tr>` : "") + "</tbody>";
}
const qcLi = x => `<li class="${x.k}"><i>${x.k === "ok" ? "✓" : x.k === "warn" ? "!" : x.k === "bad" ? "✕" : "i"}</i><span>${esc(x.t)}${x.s ? `<small>${esc(x.s)}</small>` : ""}</span></li>`;
function update() {
  const a = cur();
  if (!a) { $("qBar").textContent = "–"; $("sBar").textContent = "Sin aforo abierto"; ["kQ", "kA", "kV", "kW", "kH"].forEach(k => $(k).textContent = "–"); $("qc").innerHTML = ""; $("zTable").innerHTML = ""; $("stTable").innerHTML = ""; $("repTable").innerHTML = ""; draw(); return; }
  const c = compute(a), ls = c.Q * 1000;
  $("kQ").textContent = `${fmt(ls, 1)} L/s`; $("qBar").textContent = `${fmt(ls, 1)} L/s`;
  $("kA").textContent = `${fmt(c.A, 3)} m²`; $("kV").textContent = `${fmt(c.V, 3)} m/s`; $("kW").textContent = `${fmt(c.W)} m`;
  const h = hOf(a); $("kH").textContent = Number.isFinite(h) ? `${fmt(h, 1)} cm` : "–";
  const mx = Math.max(...c.vs.map(p => p.pct).filter(Number.isFinite));
  $("sBar").textContent = `${a.punto} · ${c.vs.length} vert.${Number.isFinite(mx) ? ` · máx. ${fmt(mx, 1)} %` : ""}`;
  c.vs.forEach(p => {
    const el = $("calc" + p.i); if (!el) return;
    const d = p.d;
    $("pos" + p.i).textContent = Number.isFinite(d) ? (p.two ? `Sensor a ${fmt(0.2 * d)} y ${fmt(0.8 * d)} m bajo la superficie (${fmt(0.8 * d)} y ${fmt(0.2 * d)} m sobre el fondo)` : `Sensor a ${fmt(0.6 * d)} m bajo la superficie = ${fmt(0.4 * d)} m sobre el fondo`) + (d >= 0.75 && !p.two ? " · d ≥ 0,75 m: usa 2 puntos" : "") : "";
    el.innerHTML = `<span>v̄ <b>${esc(fmt(p.v, 3))} m/s</b></span><span>ancho <b>${esc(fmt(p.w, 3))} m</b></span><span>q <b>${esc(fmt(p.q * 1000, 2))} L/s</b></span><span><b>${esc(fmt(p.pct, 1))} %</b></span>${Number.isFinite(p.cv) ? `<span>CV lecturas <b>${esc(fmt(p.cv, 1))} %</b></span>` : ""}`;
    const card = $("vc" + p.i); card.classList.toggle("hot", p.pct > 10 || p.flag); card.style.setProperty("--zc", zc(p.z));
    $("vz" + p.i).textContent = p.z;
  });
  $("qc").innerHTML = checks(a, c).map(qcLi).join("");
  document.querySelectorAll("#v-resultados .chip").forEach(b => b.setAttribute("aria-pressed", UIS.zones.includes(b.dataset.z)));
  zoneTable(c); stats(a, c); draw(); drawPlan();
  if (!update.h) update.h = requestAnimationFrame(() => { update.h = 0; if (ROUTE.p === "aforo") { renderHist(); const b = cur(); if (b) $("edTitle").textContent = `${b.punto} · C${b.campana || "–"} · ${b.fecha ? fdate(tOf(b)) : "sin fecha"}${b.hi ? " " + b.hi : ""}${b.sample ? " · ejemplo" : ""}`; } });
}
function fullAforo() { pickList(); renderHist(); fillHead(); renderVerts(); update(); }

document.addEventListener("input", e => {
  const t = e.target, a = cur(), p = P();
  if (!p || !ROUTE.p) return;
  if (t.id && t.id.startsWith("cfg_")) { p.lago.cfg[t.id.slice(4)] = t.value; touchLago(true); renderAnalisis(); return; }
  if (!a) return;
  if (t.id && t.id.startsWith("f_")) { a[t.id.slice(2)] = t.value; if (t.id === "f_metodo") renderVerts(); if (["f_punto", "f_campana", "f_fecha", "f_hi"].includes(t.id)) pickList(); }
  else if (t.dataset.k) a.verts[+t.dataset.i][t.dataset.k][+t.dataset.n] = t.value;
  else if (t.dataset.f) {
    const v = a.verts[+t.dataset.i]; v[t.dataset.f] = t.type === "checkbox" ? t.checked : t.value;
    if (t.dataset.f === "d" && a.metodo === "auto") { const was = useTwo(a, num(t.defaultValue)), nw = useTwo(a, num(t.value)); t.defaultValue = t.value; if (was !== nw) { renderVerts(); $("v" + t.dataset.i + "_d").focus(); } }
  } else return;
  touch(); update();
});
function addVert() {
  const a = cur(); if (!a) return newAforo();
  const last = a.verts[a.verts.length - 1], p = plan(), step = p ? p.s : NaN;
  let b = "";
  if (last && Number.isFinite(num(last.b)) && Number.isFinite(step)) b = dec(num(last.b) + step);
  else if (!last && p) b = dec(p.pos[0]);
  a.verts.push(blankV(b)); touch(); if (ROUTE.p !== "aforo") go("p/aforo"); renderVerts(); update();
  setTimeout(() => { const el = $("v" + (a.verts.length - 1) + "_d"); if (el) { el.scrollIntoView({block: "center"}); el.focus(); } }, 60);
}
$("btnAddV").onclick = addVert; $("btnAddV2").onclick = addVert;
$("btnApplyPlan").onclick = () => {
  const p = plan(), a = cur(); if (!p || !a) return;
  const doIt = () => { p.pos.forEach((b, i) => { if (!a.verts[i]) a.verts.push(blankV()); a.verts[i].b = dec(b); }); touch(); renderVerts(); update(); };
  if (a.verts.some(x => x.b !== "")) ask(`Se escribirán ${p.n} posiciones b en las verticales${a.verts.length > p.n ? ` 1 a ${p.n}; las demás no cambian` : ""}. ¿Continuar?`, doIt); else doIt();
};
document.addEventListener("click", e => {
  const t = e.target.closest("button"); if (!t || !ROUTE.p) return;
  const p = P();
  if (t.dataset.now) { const v = nowHM(); $(t.dataset.now).value = v; if (t.dataset.now.startsWith("f_") && cur()) { cur()[t.dataset.now.slice(2)] = v; touch(); update(); pickList(); } }
  if (t.dataset.openaf) { p.curAforo = t.dataset.openaf; saveDB(); go("p/resultados"); }
  if (t.dataset.delv !== undefined) delVert(+t.dataset.delv);
  if (t.dataset.insv !== undefined) insVert(+t.dataset.insv);
  if (t.dataset.exp) exportCSV(t.dataset.exp);
  if (t.dataset.z) { const z = t.dataset.z; UIS.zones = UIS.zones.includes(z) ? UIS.zones.filter(x => x !== z) : [...UIS.zones, z]; saveUI(); update(); }
});
$("zAll").onclick = () => { UIS.zones = ["MI", "C", "MD"]; saveUI(); update(); };
$("zNone").onclick = () => { UIS.zones = []; saveUI(); update(); };
$("pick").onchange = e => { P().curAforo = e.target.value; saveDB(); fullAforo(); };
/* ---------- verticales: agregar, insertar y quitar con «Deshacer» ---------- */
function vertHasData(v) { return !!(v.d || [...v.r6, ...v.r2, ...v.r8].some(x => x !== "") || v.nota || v.th); }
function delVert(i) {
  const a = cur(); if (!a || !a.verts[i]) return;
  const v = a.verts.splice(i, 1)[0], id = a.id; touch(); renderVerts(); update();
  toast(`Vertical ${i + 1} quitada.`, "", {label: "Deshacer", fn: () => { const b = P().aforos[id]; if (!b || b.deleted) return; b.verts.splice(i, 0, v); if (P().curAforo === id) { touch(); renderVerts(); update(); } }});
}
function insVert(i) {
  const a = cur(); if (!a) return;
  const b0 = num(a.verts[i] && a.verts[i].b), b1 = num(a.verts[i + 1] && a.verts[i + 1].b), p = plan();
  let b = "";
  if (Number.isFinite(b0) && Number.isFinite(b1)) b = dec((b0 + b1) / 2);
  else if (Number.isFinite(b0) && p) b = dec(b0 + p.s);
  a.verts.splice(i + 1, 0, blankV(b)); touch(); renderVerts(); update();
  setTimeout(() => { const el = $("v" + (i + 1) + "_d"); if (el) { el.scrollIntoView({block: "center", behavior: "smooth"}); el.focus({preventScroll: true}); } }, 60);
  toast(`Vertical insertada en la posición ${i + 2}${b ? ` (b = ${b} m)` : ""}.`);
}
$("vPlus").onclick = () => addVert();
$("vMinus").onclick = () => { const a = cur(); if (!a || !a.verts.length) return; const i = a.verts.length - 1; delVert(i); };

/* ---------- historial de aforos del proyecto ---------- */
if (!UIS.histPt) UIS.histPt = "all";
function renderHist() {
  const p = P(), all = liveAforos(p).sort((x, y) => (tOf(y) || 0) - (tOf(x) || 0) || (y.updatedAt || 0) - (x.updatedAt || 0));
  const codes = [...new Set([...livePoints(p).map(x => x.code), ...all.map(a => a.punto)])];
  if (UIS.histPt !== "all" && !codes.includes(UIS.histPt)) UIS.histPt = "all";
  $("histFilter").innerHTML = [`<button type="button" class="chip" data-hp="all" aria-pressed="${UIS.histPt === "all"}" style="--zc:var(--pri)">Todos (${all.length})</button>`, ...codes.map(c => { const n = all.filter(a => a.punto === c).length; return `<button type="button" class="chip" data-hp="${esc(c)}" aria-pressed="${UIS.histPt === c}" style="--zc:var(--dat)">${esc(c)} (${n})</button>`; })].join("");
  const xs = all.filter(a => UIS.histPt === "all" || a.punto === UIS.histPt), lim = histAll ? xs.length : 6;
  $("histSub").textContent = all.length ? `${all.length} aforo${all.length === 1 ? "" : "s"} · toca uno para abrirlo y editarlo.` : "Aún no hay aforos en este proyecto.";
  $("histList").innerHTML = xs.length ? xs.slice(0, lim).map(a => { const c = compute(a), q = c.Q * 1000, bad = checks(a, c).filter(k => k.k === "bad").length;
    return `<div class="hrow${a.id === p.curAforo ? " on" : ""}"><button type="button" class="hmain" data-openaf2="${esc(a.id)}"><b>${esc(a.punto)} · C${esc(a.campana || "–")}${a.id === p.curAforo ? '<span class="tag">abierto</span>' : ""}${a.sample ? '<span class="tag">ejemplo</span>' : ""}</b><span>${a.fecha ? esc(fdate(tOf(a))) : "sin fecha"}${a.hi ? " " + esc(a.hi) : ""} · ${a.verts.length} vert.${bad ? ` · ${bad} falla${bad === 1 ? "" : "s"} ISO` : ""}${a.by ? " · " + esc(a.by.split(" ")[0]) : ""}</span></button><b class="hq">${q > 0 ? esc(fmt(q, 1)) + " L/s" : "–"}</b><button type="button" class="mini-btn vdel" data-delaf="${esc(a.id)}" aria-label="Eliminar aforo ${esc(a.punto)} ${esc(a.fecha)}" style="color:var(--bad)">${ICON("trash")}</button></div>`; }).join("")
    : `<p class="empty">${all.length ? "Sin aforos en este punto." : "Toca «Nuevo aforo» para registrar el primero."}</p>`;
  $("histMore").hidden = xs.length <= 6; $("histMore").textContent = histAll ? "Ver menos" : `Ver todos (${xs.length})`;
}
let histAll = false;
$("histMore").onclick = () => { histAll = !histAll; renderHist(); };
$("histFilter").onclick = e => { const b = e.target.closest("[data-hp]"); if (!b) return; UIS.histPt = b.dataset.hp; saveUI(); renderHist(); };
$("histNew").onclick = () => newAforo(UIS.histPt !== "all" ? UIS.histPt : undefined);
document.addEventListener("click", e => {
  const o = e.target.closest("[data-openaf2]"); if (o) { P().curAforo = o.dataset.openaf2; saveDB(); fullAforo(); setTimeout(() => $("edBar").scrollIntoView({behavior: "smooth", block: "start"}), 50); return; }
  const d = e.target.closest("[data-delaf]"); if (d) confirmDelAforo(d.dataset.delaf);
});
function confirmDelAforo(id) {
  const a = P().aforos[id]; if (!a || a.deleted) return;
  const q = qOf(a), msg = `¿Eliminar el aforo ${a.punto} · C${a.campana || "–"} del ${a.fecha ? fdate(tOf(a)) : "(sin fecha)"}? Tiene ${a.verts.length} vertical${a.verts.length === 1 ? "" : "es"}${q > 0 ? ` y ${fmt(q, 1)} L/s` : ""}${(a.photos || []).length ? ` y ${a.photos.length} foto${a.photos.length === 1 ? "" : "s"}` : ""}.${P().drive ? " También se elimina para quienes comparten el proyecto." : ""}`;
  ask(msg, () => removeAforo(id), {danger: true, ok: "Eliminar"});
}
$("edDel").onclick = () => { if (cur()) confirmDelAforo(cur().id); };
function newAforo(pt) {
  const p = P(), k = cur() && !cur().sample ? cur() : {}, id = uid();
  p.aforos[id] = {id, updatedAt: now(), by: userName(), campana: k.campana || "1", punto: pt || k.punto || (livePoints(p)[0] || {}).code || "P1", fecha: today(), hi: "", ht: "", ri: "", rf: "", ancho: "", bl: "0", dl: "0", br: "", dr: "0", inicio: k.inicio || "MI",
    aforador: k.aforador || UIS.name || "", anotador: k.anotador || "", este: "", norte: "", equipo: k.equipo || "", vmin: k.vmin || "", dur: k.dur || "40", metodo: k.metodo || "auto", nplan: "", obs: "", verts: []};
  p.curAforo = id; touch(); go("p/aforo"); fullAforo(); setTimeout(() => { $("edBar").scrollIntoView({behavior: "smooth", block: "start"}); $("f_punto").focus({preventScroll: true}); }, 80);
  toast("Aforo nuevo creado.", "ok");
}
$("btnNew").onclick = () => newAforo(); $("btnFirst").onclick = () => newAforo();
$("ptNew").onclick = () => newAforo(UIS.pt);
$("btnDelAforo").onclick = () => { if (cur()) confirmDelAforo(cur().id); };
$("btnDropSample").onclick = () => removeAforo("sample");
function removeAforo(id) {
  const p = P(), old = p.aforos[id], wasCur = p.curAforo === id;
  p.aforos[id] = {id, deleted: true, updatedAt: now()};
  if (wasCur) p.curAforo = (liveAforos(p).sort((a, b) => (tOf(b) || 0) - (tOf(a) || 0))[0] || {}).id || null;
  touch(); fullAforo();
  toast("Aforo eliminado.", "", {label: "Deshacer", fn: () => { const q = P(); if (!q || !old) return; q.aforos[id] = {...old, updatedAt: now()}; if (wasCur) q.curAforo = id; touch(); if (ROUTE.p === "aforo" || ROUTE.p === "resultados") fullAforo(); else route(); toast("Aforo recuperado.", "ok"); }});
}

/* ===== fotos y GPS: imágenes reducidas en IndexedDB (dispositivo) y en Drive ===== */
const IDB = (() => {
  let dbp = null;
  const open = () => dbp || (dbp = new Promise((ok, ko) => { try { const r = indexedDB.open("aforos-media", 1); r.onupgradeneeded = () => r.result.createObjectStore("files"); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); } catch (e) { ko(e); } }));
  const tx = (mode, fn) => open().then(db => new Promise((ok, ko) => { const t = db.transaction("files", mode), st = t.objectStore("files"), q = fn(st); t.oncomplete = () => ok(q && q.result); t.onerror = () => ko(t.error); }));
  return {get: k => tx("readonly", s => s.get(k)), put: (k, v) => tx("readwrite", s => s.put(v, k)), del: k => tx("readwrite", s => s.delete(k))};
})();
const PH_LABELS = ["Sección", "Regla", "Aguas arriba", "Aguas abajo", "Equipo", "Otra"];
async function shrink(file, max, q) {
  if (file.size > 40e6) throw new Error("La imagen supera 40 MB.");
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("No se pudo leer la imagen."); });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise(ok => c.toBlob(ok, "image/jpeg", q)); return {blob, w: c.width, h: c.height};
}
async function addPhotos(files) {
  const a = cur(); if (!a) return;
  a.photos = a.photos || [];
  let n = 0;
  for (const f of [...files].slice(0, 12)) {
    try {
      const big = await shrink(f, 1600, 0.82), th = await shrink(f, 360, 0.7), id = uid();
      await IDB.put("p_" + id, big.blob); await IDB.put("t_" + id, th.blob);
      a.photos.push({id, label: PH_LABELS[Math.min(a.photos.length, 3)], t: now(), w: big.w, h: big.h, by: userName(), ...(a.gps ? {lat: a.gps.lat, lon: a.gps.lon} : {})}); n++;
    } catch (e) { toast(e.message || "No se pudo guardar la foto en este dispositivo.", "bad"); }
  }
  if (n) { touch(); renderPhotos(); toast(`${n} foto${n === 1 ? "" : "s"} guardada${n === 1 ? "" : "s"}.`, "ok"); }
}
const urlCache = {};
async function photoURL(ph, thumb) {
  const k = (thumb ? "t_" : "p_") + ph.id; if (urlCache[k]) return urlCache[k];
  let b = await IDB.get(k).catch(() => null);
  if (!b && thumb) { const full = await IDB.get("p_" + ph.id).catch(() => null); if (full) { b = (await shrink(full, 360, 0.7)).blob; IDB.put(k, b).catch(() => {}); } }
  if (!b && ph.driveId && G.token) { try { const r = await api(`files/${ph.driveId}?alt=media`, {raw: true}); const full = await r.blob(); await IDB.put("p_" + ph.id, full); b = thumb ? (await shrink(full, 360, 0.7)).blob : full; if (thumb) IDB.put(k, b).catch(() => {}); } catch (e) {} }
  return b ? (urlCache[k] = URL.createObjectURL(b)) : null;
}
async function renderPhotos() {
  const a = cur(), g = $("photoGrid"); if (!a) { g.innerHTML = ""; return; }
  const ps = (a.photos || []).filter(p => !p.deleted);
  g.innerHTML = ps.map(p => `<button type="button" class="ph" data-ph="${esc(p.id)}" aria-label="Foto ${esc(p.label)}"><span>${esc(p.label)}</span></button>`).join("");
  for (const p of ps) { const el = g.querySelector(`[data-ph="${p.id}"]`), u = await photoURL(p, true); if (!el) continue; if (u) el.insertAdjacentHTML("afterbegin", `<img src="${u}" alt="">`); else { el.classList.add("miss"); el.insertAdjacentHTML("afterbegin", p.driveId ? "En Drive: conecta para ver" : "No está en este equipo"); } }
}
$("phCam").onchange = e => { addPhotos(e.target.files); e.target.value = ""; };
$("phGal").onchange = e => { addPhotos(e.target.files); e.target.value = ""; };
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-ph]"); if (!b) return;
  const a = cur(), ph = (a.photos || []).find(p => p.id === b.dataset.ph); if (!ph) return;
  const u = await photoURL(ph, false);
  $("phImg").src = u || ""; $("phImg").hidden = !u; $("phMiss").hidden = !!u;
  $("phLabel").innerHTML = PH_LABELS.map(l => `<option${l === ph.label ? " selected" : ""}>${l}</option>`).join("");
  $("phMeta").textContent = `${new Date(ph.t).toLocaleString("es-CL")}${ph.by ? " · " + ph.by : ""}${ph.w ? ` · ${ph.w}×${ph.h} px` : ""}${ph.lat ? ` · ${(+ph.lat).toFixed(5)}, ${(+ph.lon).toFixed(5)}` : ""}`;
  $("phView").dataset.id = ph.id; $("phView").showModal();
});
$("phLabel").onchange = e => { const ph = (cur().photos || []).find(p => p.id === $("phView").dataset.id); if (ph) { ph.label = e.target.value; touch(); renderPhotos(); } };
$("phClose").onclick = () => $("phView").close();
$("phDl").onclick = async () => { const a = cur(), ph = a.photos.find(p => p.id === $("phView").dataset.id), b = await IDB.get("p_" + ph.id).catch(() => null); if (!b) return toast("La foto no está en este equipo.", "bad"); saveFile(`foto_${a.punto}_${a.fecha}_${ph.label}.jpg`, b, "image/jpeg"); };
$("phDel").onclick = () => { const id = $("phView").dataset.id; $("phView").close(); ask("¿Borrar esta foto?", async () => { const a = cur(), ph = a.photos.find(p => p.id === id); a.photos = a.photos.filter(p => p.id !== id); IDB.del("p_" + id).catch(() => {}); IDB.del("t_" + id).catch(() => {}); if (ph && ph.driveId && G.token) api(`files/${ph.driveId}`, {method: "DELETE"}).catch(() => {}); touch(); renderPhotos(); }, {danger: true, ok: "Borrar"}); };
/* subir fotos pendientes a Drive (máx. 3 por ciclo) */
async function syncPhotos(p) {
  let n = 0;
  for (const a of liveAforos(p)) for (const ph of (a.photos || [])) {
    if (n >= 3 || ph.driveId) continue;
    const b = await IDB.get("p_" + ph.id).catch(() => null); if (!b) continue;
    const bd = "f" + Math.random().toString(36).slice(2), meta = {name: `${p.name}_${a.punto}_${a.fecha}_${ph.label}_${ph.id}.jpg`.replace(/[^\p{L}\p{N} ._-]/gu, ""), parents: [await ensureFolder()], mimeType: "image/jpeg"};
    const body = new Blob([`--${bd}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${bd}\r\nContent-Type: image/jpeg\r\n\r\n`, b, `\r\n--${bd}--`]);
    const r = await api("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {method: "POST", headers: {"Content-Type": `multipart/related; boundary=${bd}`}, body});
    ph.driveId = r.id; a.updatedAt = now(); p.drive.pending = true; n++;
  }
  return n;
}

/* ---------- GPS ---------- */
const getPos = () => new Promise((ok, ko) => {
  if (!navigator.geolocation) return ko(new Error("Este dispositivo no tiene GPS disponible."));
  navigator.geolocation.getCurrentPosition(ok, e => ko(new Error(e.code === 1 ? "Permiso de ubicación denegado. Actívalo en el navegador." : e.code === 3 ? "El GPS tardó demasiado. Intenta al aire libre." : "No se pudo obtener la ubicación.")), {enableHighAccuracy: true, timeout: 25000, maximumAge: 10000});
});
function gpsText(a) {
  if (!a || !a.gps) return "Toma la posición de la sección con el GPS del teléfono.";
  const z = P().crs.zone || 19, u = utm(a.gps.lat, a.gps.lon, z), x = ptBy(a.punto), d = hasCoords(x) ? haversine(a.gps, x) : NaN;
  return `${fmt(u.e, 0)} E · ${fmt(u.n, 0)} N (huso ${z} S) · ±${fmt(a.gps.acc, 0)} m${Number.isFinite(d) ? ` · a ${fmt(d, 0)} m de ${a.punto}` : ""}`;
}
$("btnGps").onclick = async () => {
  const a = cur(); if (!a) return; const b = $("btnGps"); b.disabled = true; $("gpsTxt").textContent = "Buscando señal GPS…";
  try {
    const p = await getPos(), c = p.coords, z = P().crs.zone || 19, u = utm(c.latitude, c.longitude, z);
    a.gps = {lat: c.latitude, lon: c.longitude, acc: c.accuracy, t: p.timestamp}; a.este = u.e.toFixed(0); a.norte = u.n.toFixed(0);
    $("f_este").value = a.este; $("f_norte").value = a.norte; touch();
    $("gpsTxt").textContent = gpsText(a); if (c.accuracy > 25) toast(`Precisión baja (±${fmt(c.accuracy, 0)} m). Espera unos segundos y repite.`);
  } catch (e) { $("gpsTxt").textContent = e.message; }
  b.disabled = false;
};

/* ===== ui 3: mapa (MapLibre sin conexión + esquema SVG) y panel del punto ===== */
const HAS_ML = typeof maplibregl !== "undefined" && !IS_ART;
const OFM_TJ = "https://tiles.openfreemap.org/planet", OFM_FONTS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const EOX = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg";
const EOX_ATTR = '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)';
const OSM_ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const TILE_CACHE = "aforos-tiles";
const atPt = code => liveAforos().filter(a => a.punto === code).sort((x, y) => (tOf(x) || 0) - (tOf(y) || 0));
const lastAt = code => { const xs = atPt(code).filter(a => qOf(a) > 0), real = xs.filter(a => !a.sample); return (real.length ? real : xs).slice(-1)[0] || null; };
const geoPts = () => livePoints().filter(hasCoords);

/* teselas: primero la copia guardada; si no hay, la red (y se guarda) */
async function cachedFetch(url) {
  let c = null; try { c = window.caches ? await caches.open(TILE_CACHE) : null; } catch (e) {}
  if (c) { const r = await c.match(url); if (r) return r.arrayBuffer(); }
  if (!navigator.onLine) throw new Error("offline");
  const r = await fetch(url); if (!r.ok) throw new Error(r.status);
  const b = await r.arrayBuffer(); if (c) c.put(url, new Response(b, {headers: {"Content-Type": r.headers.get("Content-Type") || ""}})).catch(() => {});
  return b;
}
let osmTpl = null;
async function osmTemplate() {
  const p = P(); if (p && p.map.offline.osm && p.map.offline.osm.tpl) return p.map.offline.osm.tpl;
  if (osmTpl) return osmTpl;
  const tj = JSON.parse(new TextDecoder().decode(await cachedFetch(OFM_TJ)));
  osmTpl = tj.tiles[0]; return osmTpl;
}
if (HAS_ML) maplibregl.addProtocol("off", async params => {
  const [, kind, ...rest] = params.url.replace("off://", "/").split("/");
  let url;
  if (kind === "osm") { const [z, x, y] = rest; url = (await osmTemplate()).replace("{z}", z).replace("{x}", x).replace("{y}", y); }
  else if (kind === "sat") { const [z, x, y] = rest; url = EOX.replace("{z}", z).replace("{y}", y).replace("{x}", x); }
  else if (kind === "glyphs") url = OFM_FONTS.replace("{fontstack}", rest[0]).replace("{range}", rest[1]);
  try { return {data: await cachedFetch(url)}; } catch (e) { if (kind === "glyphs") return {data: new ArrayBuffer(0)}; throw e; }
});
function mapStyle() {
  const t = themeColors(), w = UIS.base;
  const land = t.dark ? mixHex(t.bg, "#ffffff", 0.05) : "#F2F3F0", water = t.dark ? mixHex(t.bg, t.dat, 0.45) : mixHex("#ffffff", t.dat, 0.38), road = t.dark ? mixHex(t.bg, "#ffffff", 0.22) : "#ffffff", casing = t.dark ? t.bg : "#D5D9DC", txt = t.dark ? "#C9D4DA" : "#3E4A52";
  const st = {version: 8, glyphs: "off://glyphs/{fontstack}/{range}", sources: {}, layers: [{id: "bg", type: "background", paint: {"background-color": w === "none" ? t.tile : land}}]};
  if (w === "osm") {
    st.sources.osm = {type: "vector", tiles: ["off://osm/{z}/{x}/{y}"], maxzoom: 14, attribution: OSM_ATTR};
    const L = (id, layer, type, paint, filter, extra) => st.layers.push({id, type, source: "osm", "source-layer": layer, paint, ...(filter ? {filter} : {}), ...(extra || {})});
    L("landcover", "landcover", "fill", {"fill-color": t.dark ? mixHex(t.bg, "#6c9a7c", 0.18) : "#E3EDDD", "fill-opacity": 0.8}, ["in", ["get", "class"], ["literal", ["grass", "wood", "farmland", "wetland"]]]);
    L("landuse", "landuse", "fill", {"fill-color": t.dark ? mixHex(t.bg, "#ffffff", 0.07) : "#ECECEA"}, ["in", ["get", "class"], ["literal", ["residential", "industrial", "commercial"]]]);
    L("water", "water", "fill", {"fill-color": water});
    L("waterway", "waterway", "line", {"line-color": water, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 16, 4]});
    L("bld", "building", "fill", {"fill-color": t.dark ? mixHex(t.bg, "#ffffff", 0.12) : "#DEDCD8"}, null, {minzoom: 14});
    L("road-c", "transportation", "line", {"line-color": casing, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.5, 16, 9]}, ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary"]]]);
    L("road", "transportation", "line", {"line-color": road, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.8, 16, 7]}, ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"]]]);
    L("track", "transportation", "line", {"line-color": t.dark ? "#6E7F89" : "#B9A98E", "line-width": 1.2, "line-dasharray": [2, 2]}, ["in", ["get", "class"], ["literal", ["track", "path"]]]);
    L("rail", "transportation", "line", {"line-color": t.dark ? "#7A8790" : "#A0A6AA", "line-width": 1.5, "line-dasharray": [3, 2]}, ["==", ["get", "class"], "rail"]);
    L("waterway-name", "waterway", "symbol", {"text-color": t.dark ? "#9FC4D4" : mixHex(t.dat, "#000000", 0.25), "text-halo-color": land, "text-halo-width": 1.5}, null, {layout: {"symbol-placement": "line", "text-field": ["coalesce", ["get", "name:es"], ["get", "name"]], "text-font": ["Noto Sans Italic"], "text-size": 12}});
    L("road-name", "transportation_name", "symbol", {"text-color": txt, "text-halo-color": land, "text-halo-width": 1.5}, null, {minzoom: 14, layout: {"symbol-placement": "line", "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11}});
    L("place", "place", "symbol", {"text-color": txt, "text-halo-color": land, "text-halo-width": 1.5}, ["in", ["get", "class"], ["literal", ["city", "town", "village", "hamlet", "suburb", "neighbourhood"]]], {layout: {"text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": ["match", ["get", "class"], "city", 16, "town", 14, 12]}});
  }
  if (w === "sat") { st.sources.sat = {type: "raster", tiles: ["off://sat/{z}/{x}/{y}"], tileSize: 256, maxzoom: 15, attribution: EOX_ATTR}; st.layers.push({id: "sat", type: "raster", source: "sat"}); }
  return st;
}
let MAP = null, mapMarkers = [], mapReady = false;
function projFeatures() {
  const p = P(), d = themeColors();
  const pts = geoPts(), links = (p.chain || []).map(c => [ptBy(c.from), ptBy(c.to)]).filter(([a, b]) => hasCoords(a) && hasCoords(b));
  return {
    geom: {type: "FeatureCollection", features: [...p.geom.polys.map(g => ({type: "Feature", properties: {name: g.name, k: "poly"}, geometry: {type: "Polygon", coordinates: [g.coords]}})), ...p.geom.lines.map(g => ({type: "Feature", properties: {name: g.name, k: "line"}, geometry: {type: "LineString", coordinates: g.coords}}))]},
    links: {type: "FeatureCollection", features: links.map(([a, b]) => ({type: "Feature", properties: {}, geometry: {type: "LineString", coordinates: [[a.lon, a.lat], [b.lon, b.lat]]}}))},
    pts, linkPairs: links, d
  };
}
function addProjLayers() {
  if (!MAP) return;
  const F = projFeatures(), d = F.d, p = P();
  const up = (id, data) => { const s = MAP.getSource(id); if (s) s.setData(data); else MAP.addSource(id, {type: "geojson", data}); };
  up("geom", F.geom); up("links", F.links);
  const add = l => { if (!MAP.getLayer(l.id)) MAP.addLayer(l); };
  add({id: "g-fill", type: "fill", source: "geom", filter: ["==", ["get", "k"], "poly"], paint: {"fill-color": d.dat, "fill-opacity": 0.22}});
  add({id: "g-poly", type: "line", source: "geom", filter: ["==", ["get", "k"], "poly"], paint: {"line-color": d.dat, "line-width": 1.5}});
  add({id: "g-line", type: "line", source: "geom", filter: ["==", ["get", "k"], "line"], paint: {"line-color": d.dat, "line-width": 2.5}});
  add({id: "links", type: "line", source: "links", paint: {"line-color": d.pri === "#0B151C" ? d.dat : d.sec, "line-width": 2, "line-dasharray": [3, 2]}});
  ["g-fill", "g-poly", "g-line"].forEach(id => MAP.setLayoutProperty(id, "visibility", UIS.kmz ? "visible" : "none"));
  (p.overlays || []).forEach(async o => {
    if (MAP.getSource("ov-" + o.id)) return;
    try { const c = await caches.open("aforos-img"), r = await c.match(`https://local.invalid/ov/${o.id}`); if (!r) return;
      const url = URL.createObjectURL(await r.blob());
      MAP.addSource("ov-" + o.id, {type: "image", url, coordinates: [[o.w, o.n], [o.e, o.n], [o.e, o.s], [o.w, o.s]]});
      MAP.addLayer({id: "ov-" + o.id, type: "raster", source: "ov-" + o.id, paint: {"raster-opacity": 0.85}, layout: {visibility: UIS.kmz ? "visible" : "none"}}, "g-fill");
    } catch (e) {}
  });
  drawMarkers(F);
}
function drawMarkers(F) {
  mapMarkers.forEach(m => m.remove()); mapMarkers = [];
  F = F || projFeatures();
  F.pts.forEach(x => {
    const has = atPt(x.code).some(a => qOf(a) > 0), el = document.createElement("div");
    el.className = "mk" + (has ? "" : " empty") + (x.code === UIS.pt ? " sel" : ""); el.dataset.pt = x.code; el.tabIndex = 0; el.setAttribute("role", "button"); el.setAttribute("aria-label", `${x.code} ${x.name}`);
    el.innerHTML = `<i></i><b>${esc(x.code)}</b>`;
    mapMarkers.push(new maplibregl.Marker({element: el}).setLngLat([x.lon, x.lat]).addTo(MAP));
  });
  F.linkPairs.forEach(([a, b]) => {
    const el = document.createElement("div"); el.className = "mk dist"; el.innerHTML = `<b>${fmt(haversine(a, b) / 1000, 1)} km</b>`;
    mapMarkers.push(new maplibregl.Marker({element: el}).setLngLat([(a.lon + b.lon) / 2, (a.lat + b.lat) / 2]).addTo(MAP));
  });
  liveAforos().forEach(a => { const ll = aforoLL(a); if (!ll) return; const el = document.createElement("div"); el.className = "mk af"; el.textContent = "✕"; el.title = `Aforo ${a.punto} ${a.fecha}`; mapMarkers.push(new maplibregl.Marker({element: el}).setLngLat([ll.lon, ll.lat]).addTo(MAP)); });
}
function aforoLL(a) { const e = num(a.este), n = num(a.norte), z = P().crs.zone || 19; return e > 100000 && n > 1e6 ? utmInv(e, n, z, true) : null; }
function projBounds(padM = 300) {
  const p = P(), lls = [...geoPts(), ...p.geom.polys.flatMap(g => g.coords), ...p.geom.lines.flatMap(g => g.coords)].map(q => Array.isArray(q) ? {lon: q[0], lat: q[1]} : q);
  return bboxOf(lls, padM);
}
function fitMap() { const b = projBounds(400); if (MAP && b) MAP.fitBounds([[b[0], b[1]], [b[2], b[3]]], {padding: 30, duration: 0, maxZoom: 15}); }
function initMap() {
  const useML = HAS_ML && (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch (e) { return false; } })();
  $("mapTools").hidden = !useML; $("mlMap").hidden = !useML; $("mapSvgBox").hidden = useML; $("offCard").hidden = !useML;
  if (!useML) return false;
  if (MAP) { MAP.setStyle(mapStyle()); return true; }
  MAP = new maplibregl.Map({container: "mlMap", style: mapStyle(), attributionControl: {compact: true}, preserveDrawingBuffer: true, center: [-70.8, -33.2], zoom: 11, maxZoom: 18, cooperativeGestures: false});
  MAP.addControl(new maplibregl.NavigationControl({showCompass: true}), "top-right");
  MAP.addControl(new maplibregl.ScaleControl({unit: "metric"}), "bottom-left");
  MAP.on("style.load", () => { mapReady = true; addProjLayers(); });
  MAP.on("error", () => {});
  MAP.once("load", fitMap);
  return true;
}
function renderMap() {
  const p = P(), ok = initMap();
  document.querySelectorAll("#mapBase button").forEach(b => b.setAttribute("aria-pressed", b.dataset.b === UIS.base));
  $("mapKmz").setAttribute("aria-pressed", UIS.kmz);
  $("mapSub").textContent = geoPts().length ? `${geoPts().length} puntos con coordenadas · ${p.crs.datum === "SIRGAS" ? "SIRGAS-Chile" : "WGS84"}, UTM huso ${p.crs.zone} S.` : "Los puntos no tienen coordenadas. Agrégalas en Editar proyecto.";
  if (ok) { if (mapReady) { addProjLayers(); } setTimeout(() => { MAP.resize(); if (!renderMap.fitted) { fitMap(); renderMap.fitted = true; } }, 30); offInfo(); }
  else drawSvgMap();
  $("mapLeg").innerHTML = [`<li><i style="background:var(--dat);border-radius:50%;width:12px;height:12px"></i>Punto con aforos</li>`, `<li><i style="border:2px solid var(--dat);border-radius:50%;width:12px;height:12px"></i>Sin aforos</li>`,
    `<li><i style="background:none;border-top:2px dashed var(--sec);height:0;border-radius:0"></i>Tramo en línea recta (no es el cauce)</li>`, p.geom.polys.length || p.geom.lines.length ? `<li><i style="background:var(--dat);opacity:.35"></i>Geometrías del KMZ o de la plantilla</li>` : "", `<li><span style="color:var(--warn);font-weight:700;margin-right:6px">✕</span>Posición UTM anotada en un aforo</li>`].join("");
  renderChips(); renderPoint();
}
$("mapBase").onclick = e => { const b = e.target.closest("[data-b]"); if (!b) return; UIS.base = b.dataset.b; saveUI(); mapReady = false; MAP.setStyle(mapStyle()); renderMap(); };
$("mapKmz").onclick = () => { UIS.kmz = !UIS.kmz; saveUI(); if (MAP) MAP.getStyle().layers.filter(l => /^(g-|ov-)/.test(l.id)).forEach(l => MAP.setLayoutProperty(l.id, "visibility", UIS.kmz ? "visible" : "none")); $("mapKmz").setAttribute("aria-pressed", UIS.kmz); };
$("mapFit").onclick = fitMap;
let meWatch = null, meMk = null, meFirst = true;
$("mapGps").hidden = IS_ART;
$("mapGps").onclick = () => {
  if (meWatch !== null) { navigator.geolocation.clearWatch(meWatch); meWatch = null; if (meMk) { meMk.remove(); meMk = null; } $("mapGps").classList.remove("on"); return; }
  if (!navigator.geolocation) return toast("Este dispositivo no tiene GPS disponible.", "bad");
  $("mapGps").classList.add("on"); meFirst = true;
  meWatch = navigator.geolocation.watchPosition(p => {
    const c = p.coords, ll = {lat: c.latitude, lon: c.longitude}, near = geoPts().map(x => ({x, d: haversine(ll, x)})).sort((a, b) => a.d - b.d)[0];
    $("msTxt").textContent = `Estás a ${near ? `${fmt(near.d, 0)} m de ${near.x.code}` : "—"} · GPS ±${fmt(c.accuracy, 0)} m`;
    if (MAP) { if (!meMk) { const el = document.createElement("div"); el.className = "me-dot"; meMk = new maplibregl.Marker({element: el}).setLngLat([ll.lon, ll.lat]).addTo(MAP); } meMk.setLngLat([ll.lon, ll.lat]); if (meFirst) MAP.flyTo({center: [ll.lon, ll.lat], zoom: Math.max(MAP.getZoom(), 15)}); }
    else if (meFirst) toast(`Tu posición: ${ll.lat.toFixed(5)}, ${ll.lon.toFixed(5)} (±${fmt(c.accuracy, 0)} m)`);
    meFirst = false;
  }, e => { toast(e.code === 1 ? "Permiso de ubicación denegado." : "No se pudo obtener la ubicación.", "bad"); $("mapGps").classList.remove("on"); meWatch = null; }, {enableHighAccuracy: true, maximumAge: 5000, timeout: 30000});
};
$("msGo").onclick = () => newAforo(UIS.pt);
document.addEventListener("click", e => { const g = e.target.closest("[data-pt]"); if (g && ROUTE.p === "mapa") { selectPt(g.dataset.pt); } });
document.addEventListener("keydown", e => { const g = e.target.closest && e.target.closest("[data-pt]"); if (g && (e.key === "Enter" || e.key === " ") && ROUTE.p === "mapa") { e.preventDefault(); selectPt(g.dataset.pt); } });
function selectPt(code) {
  UIS.pt = code; saveUI(); renderChips(); renderPoint();
  if (MAP) { document.querySelectorAll(".mk[data-pt]").forEach(m => m.classList.toggle("sel", m.dataset.pt === code)); const x = ptBy(code); if (hasCoords(x)) MAP.easeTo({center: [x.lon, x.lat], duration: 500}); }
  else drawSvgMap();
}
function renderChips() {
  const pts = livePoints(); if (!pts.find(x => x.code === UIS.pt)) UIS.pt = pts[0] ? pts[0].code : null;
  $("ptChips").innerHTML = pts.map(x => `<button type="button" class="chip" data-pt="${esc(x.code)}" aria-pressed="${x.code === UIS.pt}" style="--zc:var(--dat)">${esc(x.code)}</button>`).join("");
}

/* esquema SVG (sin WebGL, artefacto y miniatura del resumen) */
function svgMap(el, opt = {}) {
  const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
  const p = P(), zone = p.crs.zone || 19, pts = geoPts().map(x => ({...x, ...utm(x.lat, x.lon, zone)}));
  const polys = p.geom.polys.map(g => g.coords.map(c => utm(c[1], c[0], zone))), lines = p.geom.lines.map(g => g.coords.map(c => utm(c[1], c[0], zone)));
  const all = [...pts, ...polys.flat(), ...lines.flat()];
  if (!all.length) { el.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="14">Sin coordenadas</text>`; return; }
  const pad = Math.max(300, 0.08 * Math.max(Math.max(...all.map(q => q.e)) - Math.min(...all.map(q => q.e)), Math.max(...all.map(q => q.n)) - Math.min(...all.map(q => q.n))));
  const e0 = Math.min(...all.map(q => q.e)) - pad, e1 = Math.max(...all.map(q => q.e)) + pad, n0 = Math.min(...all.map(q => q.n)) - pad, n1 = Math.max(...all.map(q => q.n)) + pad;
  const lab = opt.mini ? 30 : (W < 520 ? 40 : 120), aw = W - 24 - lab, k = Math.min(aw / (e1 - e0), (H - 24) / (n1 - n0)), nc = (n0 + n1) / 2, x0 = 12 + (aw - (e1 - e0) * k) / 2;
  const X = e => x0 + (e - e0) * k, Y = n => H / 2 - (n - nc) * k;
  const eMin = e0 - x0 / k, eMax = eMin + W / k, nMin = nc - H / 2 / k, nMax = nc + H / 2 / k, step = [250, 500, 1000, 2000, 5000, 10000].find(s => (eMax - eMin) / s <= (opt.mini ? 5 : 9)) || 20000;
  let s = `<defs><marker id="arw${opt.mini ? "m" : ""}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M1,1L9,5L1,9z" fill="var(--sec)"/></marker></defs>`;
  for (let e = Math.ceil(eMin / step) * step; e <= eMax; e += step) s += `<line x1="${X(e)}" x2="${X(e)}" y1="0" y2="${H}" stroke="var(--line)"/>` + (opt.mini ? "" : `<text x="${X(e) + 3}" y="14" font-size="11" fill="var(--mute)">${fmt(e / 1000, step < 1000 ? 1 : 0)}</text>`);
  for (let n = Math.ceil(nMin / step) * step; n <= nMax; n += step) s += `<line x1="0" x2="${W}" y1="${Y(n)}" y2="${Y(n)}" stroke="var(--line)"/>` + (opt.mini ? "" : `<text x="4" y="${Y(n) - 3}" font-size="11" fill="var(--mute)">${fmt(n / 1000, step < 1000 ? 1 : 0)}</text>`);
  polys.forEach(pg => s += `<polygon points="${pg.map(q => `${X(q.e).toFixed(1)},${Y(q.n).toFixed(1)}`).join(" ")}" fill="var(--lake)" fill-opacity=".55" stroke="var(--dat)" stroke-opacity=".6"/>`);
  lines.forEach(ln => s += `<polyline points="${ln.map(q => `${X(q.e).toFixed(1)},${Y(q.n).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--dat)" stroke-width="2"/>`);
  (p.chain || []).forEach(c => {
    const A = pts.find(x => x.code === c.from), B = pts.find(x => x.code === c.to); if (!A || !B) return;
    const me = (A.e + B.e) / 2, mn = (A.n + B.n) / 2, dx = X(B.e) - X(A.e), dy = Y(B.n) - Y(A.n), L = Math.hypot(dx, dy) || 1;
    s += `<polyline points="${X(A.e)},${Y(A.n)} ${X(me)},${Y(mn)} ${X(B.e)},${Y(B.n)}" fill="none" stroke="var(--sec)" stroke-width="2" stroke-dasharray="7 5" marker-mid="url(#arw${opt.mini ? "m" : ""})"/>`;
    if (!opt.mini) s += `<text x="${X(me) - dy / L * 16}" y="${Y(mn) + dx / L * 16 + 4}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--sec)">${fmt(Math.hypot(A.e - B.e, A.n - B.n) / 1000, 1)} km</text>`;
  });
  pts.forEach(x => {
    const sel = x.code === UIS.pt && !opt.mini, has = atPt(x.code).some(a => qOf(a) > 0), px = X(x.e), py = Y(x.n);
    s += `<g ${opt.mini ? "" : `data-pt="${esc(x.code)}" tabindex="0" role="button" aria-label="${esc(x.code)}"`}><circle cx="${px}" cy="${py}" r="22" fill="transparent"/>`;
    if (sel) s += `<circle cx="${px}" cy="${py}" r="15" fill="none" stroke="var(--dat)" stroke-width="3"/>`;
    s += `<circle cx="${px}" cy="${py}" r="${opt.mini ? 6 : 8}" fill="${has ? "var(--dat)" : "var(--paper)"}" stroke="var(--dat)" stroke-width="3"/><text x="${px + 14}" y="${py + 5}" font-size="${opt.mini ? 12 : 16}" font-weight="700" fill="var(--ink)">${esc(x.code)}</text></g>`;
  });
  if (!opt.mini) {
    const nx = W - 26, ny = H - 44, target = W * 0.3 / k, sb = [100, 250, 500, 1000, 2000, 5000, 10000].reduce((b, v) => v <= target ? v : b, 100), L = sb * k, sx = 16, sy = H - 14;
    s += `<path d="M${nx},${ny - 16}L${nx + 8},${ny + 8}L${nx},${ny + 3}L${nx - 8},${ny + 8}Z" fill="var(--ink)"/><text x="${nx}" y="${ny + 24}" text-anchor="middle" font-size="13" font-weight="700" fill="var(--ink)">N</text>`;
    s += `<rect x="${sx}" y="${sy - 6}" width="${L / 2}" height="6" fill="var(--ink)"/><rect x="${sx + L / 2}" y="${sy - 6}" width="${L / 2}" height="6" fill="var(--paper)" stroke="var(--ink)"/><text x="${sx}" y="${sy - 11}" font-size="12" fill="var(--ink)">0</text><text x="${sx + L}" y="${sy - 11}" text-anchor="middle" font-size="12" fill="var(--ink)">${sb >= 1000 ? fmt(sb / 1000, 0) + " km" : sb + " m"}</text>`;
  }
  el.innerHTML = s;
}
const drawSvgMap = () => svgMap($("mapSvg"));
new ResizeObserver(() => { if (!$("mapSvgBox").hidden) drawSvgMap(); }).observe($("mapSvg"));

/* descargar el mapa: lienzo + puntos dibujados encima */
async function downloadMap(base) {
  if (!MAP) { const svg = $("mapSvg"), t = await svgBlob(svg, P().name); return saveFile(base + ".png", await svgToPng(t, svg.clientWidth, svg.clientHeight + 40), "image/png").then(ok => toast(ok ? "Mapa descargado." : "No se pudo descargar.", ok ? "ok" : "bad")); }
  const src = MAP.getCanvas(), r = devicePixelRatio || 1, c = document.createElement("canvas"); c.width = src.width; c.height = src.height;
  const g = c.getContext("2d"), t = themeColors(); g.drawImage(src, 0, 0); g.scale(r, r);
  g.font = `600 12px "${UIS.font}",sans-serif`;
  projFeatures().linkPairs.forEach(([a, b]) => { const m = MAP.project([(a.lon + b.lon) / 2, (a.lat + b.lat) / 2]); g.fillStyle = "#fff"; g.fillText(`${fmt(haversine(a, b) / 1000, 1)} km`, m.x - 14, m.y + 1); g.fillStyle = t.sec; g.fillText(`${fmt(haversine(a, b) / 1000, 1)} km`, m.x - 15, m.y); });
  geoPts().forEach(x => { const q = MAP.project([x.lon, x.lat]); g.beginPath(); g.arc(q.x, q.y, 8, 0, 7); g.fillStyle = t.dat; g.fill(); g.lineWidth = 3; g.strokeStyle = "#fff"; g.stroke();
    g.font = `700 15px "${UIS.font}",sans-serif`; g.lineWidth = 4; g.strokeText(x.code, q.x + 14, q.y + 5); g.fillStyle = "#14202A"; g.fillText(x.code, q.x + 14, q.y + 5); });
  g.font = `11px sans-serif`; g.fillStyle = "rgba(255,255,255,.85)"; const at = UIS.base === "sat" ? "Sentinel-2 cloudless 2024 · EOX (Copernicus)" : UIS.base === "osm" ? "© OpenStreetMap · OpenMapTiles · OpenFreeMap" : ""; if (at) { const w = g.measureText(at).width + 10; g.fillRect(src.width / r - w, src.height / r - 18, w, 18); g.fillStyle = "#333"; g.fillText(at, src.width / r - w + 5, src.height / r - 5); }
  const ok = await saveFile(base + ".png", await new Promise(o => c.toBlob(o, "image/png")), "image/png");
  toast(ok ? "Mapa descargado." : "No se pudo descargar.", ok ? "ok" : "bad");
}

/* descarga de mapas sin conexión */
let offAbort = null;
function offBox() {
  if ($("offArea").value === "view" && MAP) { const b = MAP.getBounds(); return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]; }
  return projBounds(1500);
}
function offInfo() {
  const p = P(), b = offBox(), o = p.map.offline || {};
  if (!b) { $("offInfo").innerHTML = qcLi({k: "info", t: "Sin área", s: "Agrega puntos con coordenadas o un KMZ."}); return; }
  const nO = tilesFor(b, 0, 14).length, nS = tilesFor(b, 8, +$("offSatZ").value).length;
  $("offInfo").innerHTML = [
    {k: o.osm ? "ok" : "info", t: `Mapa: ${nO} teselas (≈ ${fmt(nO * 0.03, 1)} MB)`, s: o.osm ? `Guardado el ${fdate(o.osm.date)} · ${o.osm.n} teselas.` : nO > 3000 ? "Supera 3.000 teselas: usa «Vista actual» con un área menor." : "Aún no descargado."},
    {k: o.sat ? "ok" : "info", t: `Satélite: ${nS} teselas (≈ ${fmt(nS * 0.025, 1)} MB)`, s: o.sat ? `Guardado el ${fdate(o.sat.date)} · ${o.sat.n} teselas.` : nS > 3000 ? "Área grande: baja el zoom máximo o usa la vista actual." : "Aún no descargado."}].map(qcLi).join("");
}
["offArea", "offSatZ"].forEach(id => $(id).addEventListener("change", offInfo));
async function offDownload(kind) {
  if (!navigator.onLine) return toast("Necesitas conexión para descargar el mapa.", "bad");
  const p = P(), b = offBox(); if (!b) return;
  const zmax = kind === "osm" ? 14 : +$("offSatZ").value, list = tilesFor(b, kind === "osm" ? 0 : 8, zmax);
  if (list.length > 3000) return toast("El área supera 3.000 teselas. Achica el área.", "bad");
  let urls;
  try {
    if (kind === "osm") { const tpl = await osmTemplate(); urls = list.map(([z, x, y]) => tpl.replace("{z}", z).replace("{x}", x).replace("{y}", y)); for (const f of ["Noto Sans Regular", "Noto Sans Italic"]) for (const r of ["0-255", "256-511", "8192-8447"]) urls.push(OFM_FONTS.replace("{fontstack}", f).replace("{range}", r)); }
    else urls = list.map(([z, x, y]) => EOX.replace("{z}", z).replace("{y}", y).replace("{x}", x));
  } catch (e) { return toast("No se pudo contactar el servidor de mapas.", "bad"); }
  const c = await caches.open(TILE_CACHE); offAbort = {stop: false}; const ab = offAbort;
  $("offProg").hidden = false; $("offStop").hidden = false; ["offOsm", "offSat"].forEach(i => $(i).disabled = true);
  let done = 0, bytes = 0, fail = 0, i = 0;
  const worker = async () => { while (i < urls.length && !ab.stop) { const u = urls[i++];
    try { const hit = await c.match(u); if (!hit) { const r = await fetch(u); if (!r.ok) throw 0; const buf = await r.arrayBuffer(); bytes += buf.byteLength; if (bytes > 50e6) { ab.stop = true; break; } await c.put(u, new Response(buf, {headers: {"Content-Type": r.headers.get("Content-Type") || ""}})); } } catch (e) { fail++; }
    done++; $("offProg").firstElementChild.style.width = (100 * done / urls.length) + "%"; $("offMsg").textContent = `${done} de ${urls.length} · ${fmt(bytes / 1e6, 1)} MB`; } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  ["offOsm", "offSat"].forEach(i2 => $(i2).disabled = false); $("offStop").hidden = true;
  if (!ab.stop || done === urls.length) { p.map.offline[kind] = {n: done - fail, date: now(), bbox: b, ...(kind === "osm" ? {tpl: await osmTemplate()} : {})}; saveDB(); }
  $("offMsg").textContent = ab.stop ? "Descarga detenida." : `Listo: ${done - fail} archivos guardados${fail ? `, ${fail} fallaron (reintenta)` : ""}. Ya puedes usar el mapa sin señal.`;
  offInfo();
}
$("offOsm").onclick = () => offDownload("osm"); $("offSat").onclick = () => offDownload("sat");
$("offStop").onclick = () => { if (offAbort) offAbort.stop = true; };
$("offClear").onclick = () => ask("¿Borrar los mapas guardados en este dispositivo (de todos los proyectos)?", async () => { await caches.delete(TILE_CACHE); Object.values(DB.projects).forEach(p => p.map.offline = {}); saveDB(); offInfo(); toast("Mapas borrados."); }, {danger: true, ok: "Borrar"});

/* ---------- panel del punto ---------- */
function refBands(code) {
  const r = (P().refs || {})[code]; if (!r) return {bands: [], txt: "Sin antecedente de referencia para este punto."};
  if (r.kind === "monthly") return {bands: r.monthly.map((q, i) => ({month: i, y0: q[1], y1: q[2], ym: q[0]})), txt: `Banda: rango mínimo–máximo y media del mismo mes. ${r.label}.`};
  const v = r.kind === "series" ? r.series.map(q => q[1]) : [r.min, r.max];
  return {bands: [{y0: Math.min(...v), y1: Math.max(...v)}], txt: `Banda: ${r.label} (${fmt(Math.min(...v), 0)}–${fmt(Math.max(...v), 0)} L/s).`};
}
function drawPtCharts() {
  const id = UIS.pt; if (!id) return;
  const xs = atPt(id), rb = refBands(id);
  tchart($("ptQ"), {pts: xs.map(a => ({t: tOf(a), y: qOf(a), hollow: a.sample})).filter(q => q.y > 0), bands: rb.bands, zero: true, line: true, color: "var(--dat)", ylab: "Caudal (L/s)", empty: "Sin aforos con caudal"});
  tchart($("ptH"), {pts: xs.map(a => ({t: tOf(a), y: hOf(a), hollow: a.sample})), zero: false, line: true, color: "var(--sec)", ylab: "Regla (cm)", empty: "Sin lecturas de regla en los aforos"});
}
const drawPtSec = () => { if (UIS.pt) drawSection($("ptSec"), lastAt(UIS.pt), {}); };
["ptQ", "ptH"].forEach(i => new ResizeObserver(drawPtCharts).observe($(i)));
new ResizeObserver(drawPtSec).observe($("ptSec"));
function renderPoint() {
  const id = UIS.pt, x = ptBy(id);
  if (!x) { $("ptName").textContent = "Sin puntos"; return; }
  const xs = atPt(id), ok = xs.filter(a => qOf(a) > 0), last = lastAt(id), qs = ok.map(qOf);
  $("ptName").textContent = `${x.code}${x.name ? " · " + x.name : ""}`;
  if (meWatch === null) $("msTxt").textContent = `En ${x.code}${x.name ? " · " + x.name : ""}`;
  $("ptDesc").textContent = ok.length ? `${ok.length} aforo${ok.length === 1 ? "" : "s"} con caudal calculado${ok.some(a => a.sample) ? ", incluido el de ejemplo (círculo vacío)" : ""}.` : "Aún no hay aforos con caudal calculado en este punto.";
  const lq = last ? qOf(last) : NaN, lh = last ? hOf(last) : NaN;
  $("ptKv").innerHTML = `<div class="kv q">Último caudal<b>${Number.isFinite(lq) ? esc(fmt(lq, 1)) + " L/s" : "–"}</b></div>
    <div class="kv">Fecha<b>${last ? esc(fdate(tOf(last))) : "–"}</b></div><div class="kv">Regla<b>${Number.isFinite(lh) ? esc(fmt(lh, 1)) + " cm" : "–"}</b></div>
    <div class="kv">Promedio<b>${qs.length > 1 ? esc(fmt(mean(qs), 1)) + " L/s" : "–"}</b></div><div class="kv">Aforos<b>${xs.length}</b></div>`;
  const z = P().crs.zone || 19, u = hasCoords(x) ? utm(x.lat, x.lon, z) : null;
  $("ptCoords").innerHTML = u ? `<dt>Latitud, longitud</dt><dd>${(+x.lat).toFixed(6)}, ${(+x.lon).toFixed(6)}</dd><dt>UTM Este</dt><dd>${esc(fmt(u.e, 0))} m</dd><dt>UTM Norte</dt><dd>${esc(fmt(u.n, 0))} m</dd><dt>Sistema</dt><dd>${P().crs.datum === "SIRGAS" ? "SIRGAS-Chile" : "WGS84"}, huso ${z} S</dd>` : `<dt>Coordenadas</dt><dd>Sin coordenadas</dd>`;
  $("ptGmaps").hidden = !u; if (u) $("ptGmaps").href = `https://www.google.com/maps/search/?api=1&query=${(+x.lat).toFixed(6)},${(+x.lon).toFixed(6)}`;
  const w = [], add = (k, t, s) => w.push({k, t, s: s || ""});
  if (last) {
    const ll = aforoLL(last);
    if (ll && u) { const d = haversine(ll, x); if (d > 50) add("warn", `Aforo a ${fmt(d, 0)} m del punto del proyecto`, "Si la sección se movió (acceso, remanso, obstrucción), justifícalo en el informe y mantén la misma sección en las campañas siguientes."); else add("ok", `Aforo a ${fmt(d, 0)} m del punto del proyecto`); }
    else if (!ll) add("info", "El último aforo no tiene UTM anotado", "Anótalo en Aforo › Equipo, personas y ubicación.");
    const bad = checks(last, compute(last)).filter(q => q.k === "bad");
    if (bad.length) add("warn", `${bad.length} revisión${bad.length === 1 ? "" : "es"} ISO sin cumplir en el último aforo`, bad.map(q => q.t).join(" · ")); else add("ok", "El último aforo no tiene revisiones ISO fallidas");
  } else add("info", "Sin aforos en este punto", "Usa «Aforo aquí».");
  $("ptWarn").innerHTML = w.map(qcLi).join("");
  $("ptQsub").textContent = refBands(id).txt;
  $("ptSecSub").textContent = last ? `${fdate(tOf(last))} · ${last.verts.length} verticales · ${fmt(compute(last).W)} m entre bordes${last.sample ? " · ejemplo" : ""}.` : "";
  $("ptTable").innerHTML = xs.length ? `<thead><tr><th>Fecha</th><th>Camp.</th><th>Q (L/s)</th><th>Regla (cm)</th><th>Vert.</th><th></th></tr></thead><tbody>` + xs.slice().reverse().map(a => `<tr><td>${esc(a.fecha)} ${esc(a.hi)}${a.sample ? ' <span class="tag">ejemplo</span>' : ""}</td><td>${esc(a.campana)}</td><td>${esc(fmt(qOf(a), 1))}</td><td>${esc(fmt(hOf(a), 1))}</td><td>${a.verts.length}</td><td><button type="button" data-openaf="${esc(a.id)}">Abrir</button></td></tr>`).join("") + "</tbody>" : `<tbody><tr><td>Sin aforos.</td></tr></tbody>`;
  drawPtCharts(); drawPtSec();
}

/* ===== ui 4: análisis, herramientas, edición del proyecto ===== */
const cfgN = (k, d) => { const v = num(P().lago.cfg[k]); return Number.isFinite(v) ? v : d; };
function compareRef(code, a) {
  const r = (P().refs || {})[code], q = qOf(a), mo = new Date(tOf(a)).getMonth();
  if (!r) return {ref: "Sin antecedente", val: "–", k: "info", cmp: "–"};
  if (r.kind === "monthly") { const m = r.monthly[mo]; if (!m) return {ref: r.label, val: "–", k: "info", cmp: "–"};
    return {ref: `${r.label}, ${MESC[mo]} (n = ${m[3]})`, val: `media ${fmt(m[0], 1)} · ${fmt(m[1], 1)}–${fmt(m[2], 1)}`, k: q < m[1] || q > m[2] ? "warn" : "ok", cmp: `${fmt(100 * q / m[0], 0)} % de la media; ${q < m[1] ? "bajo el mínimo del mes" : q > m[2] ? "sobre el máximo del mes" : "dentro del rango del mes"}`}; }
  const v = r.kind === "series" ? r.series.map(s => s[1]) : [r.min, r.max].filter(Number.isFinite); if (!v.length) return {ref: r.label, val: "–", k: "info", cmp: "–"};
  const lo = Math.min(...v), hi = Math.max(...v), same = r.kind === "series" ? r.series.filter(s => +s[0].slice(5, 7) - 1 === mo).map(s => `${fmt(s[1], 0)} (${s[0]})`) : [];
  return {ref: r.label, val: `${fmt(lo, 0)}–${fmt(hi, 0)}${same.length ? ` · mismo mes: ${same.join(", ")}` : ""}`, k: q < lo || q > hi ? "warn" : "ok", cmp: q < lo ? "bajo el mínimo registrado" : q > hi ? "sobre el máximo registrado" : "dentro del rango registrado"};
}
function balance() {
  const p = P(), E = cfgN("E", 6), A = cfgN("A", NaN), V = cfgN("V", NaN), ot = cfgN("otros", 0);
  const ins = p.balance.in.map(lastAt), outs = p.balance.out.map(lastAt);
  const qin = ins.every(Boolean) && ins.length ? ins.reduce((s, a) => s + qOf(a), 0) + ot : NaN, qout = outs.every(Boolean) && outs.length ? outs.reduce((s, a) => s + qOf(a), 0) : NaN;
  const ev = E * A * 1e6 / 86400, net = qin - qout - ev;
  return {E, A, V, ot, ins, outs, qin, qout, ev, net, dh: net * 86.4 / (A * 1e6) * 1000, tr: V / (qin * 86.4)};
}
const lvSel = () => liveNiveles().filter(x => x.regla === (P().lago.cfg.regla || "espejo")).map(x => ({...x, t: Date.parse(`${x.fecha}T${x.hora || "12:00"}`), y: num(x.cm)})).filter(x => Number.isFinite(x.t) && Number.isFinite(x.y)).sort((a, b) => a.t - b.t);
function drawLv() {
  if (!P()) return;
  const xs = lvSel(), tr = trendOf(xs), al = num(P().lago.cfg.alerta), cr = num(P().lago.cfg.critico), hl = [];
  if (Number.isFinite(al)) hl.push({y: al, color: "var(--warn)", label: "alerta"});
  if (Number.isFinite(cr)) hl.push({y: cr, color: "var(--bad)", label: "crítico"});
  tchart($("lvSvg"), {pts: xs, hl, trend: tr, zero: false, line: true, color: "var(--dat)", ylab: "Lectura de regla (cm)", empty: "Agrega lecturas de nivel"});
}
new ResizeObserver(drawLv).observe($("lvSvg"));
function renderAnalisis() {
  const p = P(), lk = p.lakeName || "cuerpo de agua";
  renderGraphs();
  ["E", "A", "V", "otros", "regla", "alerta", "critico", "fondo"].forEach(k => { const el = $("cfg_" + k); if (el && document.activeElement !== el) el.value = p.lago.cfg[k] ?? (k === "regla" ? "espejo" : ""); });
  if (!$("lv_f").value) $("lv_f").value = today();
  $("balT").textContent = `Balance instantáneo de la ${lk}`; $("lvT").textContent = `Niveles de la ${lk}`;
  $("balSub").textContent = p.balance.in.length && p.balance.out.length ? `Entradas ${p.balance.in.join(" + ")} (+ aportes no aforados) − salidas ${p.balance.out.join(" + ")} − evaporación. Sin lluvia: válido en estiaje.` : "Define las entradas y salidas en Editar proyecto › Balance.";
  const codes = livePoints().map(x => x.code);
  $("cxTable").innerHTML = `<thead><tr><th>Punto</th><th>Último aforo</th><th>Q (L/s)</th><th>Antecedente</th><th>Valor ref. (L/s)</th><th>Comparación</th></tr></thead><tbody>` + codes.map(id => {
    const a = lastAt(id), nm = (ptBy(id) || {}).name || "";
    const lab = `<b>${esc(id)}</b>${nm ? `<br><span class="src">${esc(nm.slice(0, 40))}</span>` : ""}`;
    if (!a) return `<tr><td>${lab}</td><td colspan="5" style="text-align:left;color:var(--mute)">Sin aforo</td></tr>`;
    const r = compareRef(id, a);
    return `<tr><td>${lab}</td><td>${esc(fdate(tOf(a)))}${a.sample ? ' <span class="tag">ejemplo</span>' : ""}</td><td><b>${esc(fmt(qOf(a), 1))}</b></td><td class="wrap">${esc(r.ref)}</td><td class="wrap">${esc(r.val)}</td><td style="white-space:normal;min-width:12em;text-align:left">${r.k === "info" ? "–" : `<span class="pill ${r.k}">${esc(r.cmp)}</span>`}</td></tr>`;
  }).join("") + "</tbody>";
  const n = [], q = id => { const a = lastAt(id); return a ? qOf(a) : NaN; }, gap = (x, y) => { const A = lastAt(x), B = lastAt(y); return A && B ? Math.abs(tOf(A) - tOf(B)) / DAY : NaN; };
  const same = (x, y) => gap(x, y) > 3 ? ` Ojo: los aforos están separados ${fmt(gap(x, y), 0)} días; para comparar, afora ambos puntos el mismo día.` : "";
  (p.chain || []).forEach(c => {
    const A = q(c.from), B = q(c.to);
    if (!Number.isFinite(A) || !Number.isFinite(B)) { n.push({k: "info", t: `Tramo ${c.from} → ${c.to}`, s: "Falta aforar " + [c.from, c.to].filter(x => !Number.isFinite(q(x))).join(" y ") + "."}); return; }
    const loss = 1 - B / A, exp = Number.isFinite(c.loss) ? c.loss : null, src = c.src ? ` supuesto por ${c.src}` : " esperado";
    if (loss < -0.05) n.push({k: "warn", t: `${c.to} lleva ${fmt(-100 * loss, 0)} % más caudal que ${c.from}`, s: `Entra agua en el tramo (descargas, retornos de riego).${exp !== null ? ` El ${fmt(100 * exp, 0)} %${src} como pérdida no se observa.` : ""}${same(c.from, c.to)}`});
    else if (exp !== null && Math.abs(loss - exp) > 0.1) n.push({k: "warn", t: `Pérdida de ${fmt(100 * loss, 0)} % entre ${c.from} y ${c.to}`, s: `Distinta del ${fmt(100 * exp, 0)} %${src}: infiltración, extracciones o error de aforo. Repite ambos aforos el mismo día.${same(c.from, c.to)}`});
    else n.push({k: loss > 0.2 ? "warn" : "ok", t: `${c.to} lleva el ${fmt(100 * B / A, 0)} % del caudal de ${c.from}`, s: `${loss > 0 ? `Pérdida de ${fmt(100 * loss, 0)} %` : "Sin pérdida"} en el tramo.${exp !== null ? ` Del orden del ${fmt(100 * exp, 0)} %${src}.` : ""}${same(c.from, c.to)}`});
  });
  if (!n.length) n.push({k: "info", t: "Sin tramos definidos", s: "Agrega tramos en Editar proyecto para comparar puntos aguas arriba y abajo."});
  $("cxNotes").innerHTML = n.map(qcLi).join("");
  const B = balance(), box = (l, x, d, u) => `<div class="cbox"><span>${l}</span><b>${Number.isFinite(x) ? esc(fmt(x, d)) + (u ? " " + u : "") : "–"}</b></div>`;
  $("balOut").innerHTML = box(`Entrada${B.ot ? " + otros" : ""}`, B.qin, 1, "L/s") + box("Salida", B.qout, 1, "L/s") + box(`Evaporación (${fmt(B.E, 1)} mm/d)`, B.ev, 1, "L/s") + box("Balance neto", B.net, 1, "L/s") + box("Cambio de nivel", B.dh, 2, "mm/día") + box("Tiempo de residencia", B.tr, 0, "días");
  $("balTxt").textContent = !Number.isFinite(B.qin) || !Number.isFinite(B.qout) ? "Necesitas al menos un aforo en cada entrada y salida." : !Number.isFinite(B.A) ? "Anota el área del espejo para calcular evaporación y cambio de nivel." : "El neto incluye la infiltración y todo lo no aforado; no es una pérdida medida.";
  const xs = lvSel(), tr = trendOf(xs), last = xs[xs.length - 1], al = num(p.lago.cfg.alerta), cr = num(p.lago.cfg.critico), fo = num(p.lago.cfg.fondo), rg = p.lago.cfg.regla || "espejo", E = B.E;
  const g = [], sg = (k, t, s) => g.push({k, t, s: s || ""});
  if (!xs.length) sg("info", `Aún no hay lecturas de la regla «${rg}»`, "Regístralas al menos una vez por semana, a la misma hora y sin viento fuerte; con dos o más se calcula la tendencia.");
  else if (!tr) sg("info", `${xs.length} lectura${xs.length === 1 ? "" : "s"}: falta una separada al menos un día`, "Con dos lecturas en días distintos se estima la tendencia del nivel.");
  if (tr) {
    const okE = -tr.b <= 1.25 * E / 10;
    sg(tr.b >= 0 || okE ? "ok" : "warn", tr.b >= 0 ? `Nivel estable o en alza: ${fmt(tr.b, 2)} cm/día` : okE ? `Baja de ${fmt(-tr.b, 2)} cm/día, del orden de la evaporación` : `Baja de ${fmt(-tr.b, 2)} cm/día, más rápida que la evaporación sola`,
      `${tr.n} lecturas en ${fmt(tr.span, 0)} días (${fmt(tr.b * 30, 1)} cm/mes${Number.isFinite(B.A) ? `, ≈ ${fmt(tr.b / 100 * B.A * 1e6, 0)} m³/día sobre ${fmt(B.A, 2)} km²` : ""}). La evaporación de ${fmt(E, 1)} mm/día sola bajaría ${fmt(E / 10, 2)} cm/día.` + (tr.b < 0 && !okE ? " Hay salidas adicionales: compuerta, infiltración o extracciones." : ""));
    if (Number.isFinite(B.dh)) { const qr = (tr.b - B.dh / 10) / 100 * B.A * 1e6 / 86.4; sg("info", `El balance con aforos predice ${fmt(B.dh / 10, 2)} cm/día; observado ${fmt(tr.b, 2)} cm/día`, `La diferencia equivale a ${fmt(qr, 0)} L/s sobre el espejo: ${qr < 0 ? "salidas no aforadas o infiltración" : "aportes no aforados"}. Solo es válido si los aforos caen dentro del periodo de las lecturas.`); }
  }
  if (last) {
    if (Number.isFinite(cr) && last.y <= cr) sg("bad", `Última lectura (${fmt(last.y, 1)} cm) en o bajo el nivel crítico (${fmt(cr, 1)} cm)`, "Informa a la inspección técnica y aumenta la frecuencia de lecturas y aforos.");
    else if (Number.isFinite(al) && last.y <= al) sg("warn", `Última lectura (${fmt(last.y, 1)} cm) en o bajo el nivel de alerta (${fmt(al, 1)} cm)`, tr && tr.b < 0 && Number.isFinite(cr) ? `A la tendencia actual llegaría al crítico en unos ${fmt((last.y - cr) / -tr.b, 0)} días.` : "Lee la regla con mayor frecuencia.");
    else if (Number.isFinite(al)) { const d = tr && tr.b < 0 ? (last.y - al) / -tr.b : NaN; sg("ok", `Última lectura (${fmt(last.y, 1)} cm) sobre el nivel de alerta (${fmt(al, 1)} cm)`, Number.isFinite(d) ? (d > 365 ? "A la tendencia actual no llegaría a la alerta en un año." : `A la tendencia actual llegaría a la alerta en unos ${fmt(d, 0)} días (${fdate(last.t + d * DAY)}).`) : ""); }
    else sg("info", "Sin umbrales definidos", "Mientras el balance hídrico no fije el nivel de referencia, acuerda umbrales provisorios con la inspección técnica y anótalos en «Umbrales de referencia».");
    if (Number.isFinite(fo)) { const dp = last.y - fo; sg(dp <= 0 ? "bad" : "info", dp <= 0 ? "La regla está en seco" : `Profundidad en la regla: ${fmt(dp, 1)} cm`, (p.lago.depthNote ? p.lago.depthNote + " " : "") + "La regla mide un punto, no la media del espejo."); }
    if (rg === "compuerta") sg("info", "Regla de la compuerta", "Refleja el nivel en la salida y cambia con la operación de la compuerta: anota si estaba abierta o cerrada.");
  }
  sg("info", "Estos umbrales no son normativos", "El caudal o volumen de referencia para mantener el espejo es un producto del estudio (balance y escenarios). Usa estas sugerencias para decidir cuándo intensificar lecturas y aforos.");
  $("sug").innerHTML = g.map(qcLi).join("");
  const all = liveNiveles().sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora)), RG = {espejo: "Espejo", compuerta: "Compuerta", otra: "Otra"};
  $("lvTable").innerHTML = all.length ? `<thead><tr><th>Fecha</th><th>Regla</th><th>cm</th><th>Nota</th><th></th></tr></thead><tbody>` + all.map(x => `<tr><td>${esc(x.fecha)} ${esc(x.hora)}${x.by ? ` <span class="tag">${esc(x.by.split(" ")[0])}</span>` : ""}</td><td>${esc(RG[x.regla] || x.regla)}</td><td>${esc(fmt(num(x.cm), 1))}</td><td style="white-space:normal">${esc(x.nota)}</td><td><button type="button" class="del" data-dellv="${esc(x.id)}">Quitar</button></td></tr>`).join("") + "</tbody>" : "";
  drawLv();
  $("refCard").hidden = !p.refRows.length;
  $("refTable").innerHTML = `<thead><tr><th>Variable</th><th>Valor</th><th>Periodo</th><th>Fuente</th></tr></thead><tbody>` + p.refRows.map(r => `<tr>${r.map(c => `<td class="wrap">${esc(c)}</td>`).join("")}</tr>`).join("") + "</tbody>";
}
$("lvAdd").onclick = () => {
  const cm = num($("lv_cm").value);
  if (!Number.isFinite(cm)) { $("lv_cm").setAttribute("aria-invalid", "true"); $("lv_cm").focus(); return; }
  $("lv_cm").removeAttribute("aria-invalid");
  P().lago.niveles.push({id: uid(), fecha: $("lv_f").value || today(), hora: $("lv_h").value || nowHM(), cm: $("lv_cm").value, regla: $("lv_r").value, nota: clip($("lv_n").value, 300), by: userName(), updatedAt: now()});
  $("lv_cm").value = ""; $("lv_n").value = ""; touchLago(); renderAnalisis(); toast("Lectura agregada.", "ok");
};
document.addEventListener("click", e => { const b = e.target.closest("[data-dellv]"); if (!b) return; ask("¿Quitar esta lectura de nivel?", () => { const x = P().lago.niveles.find(n => n.id === b.dataset.dellv); if (x) Object.assign(x, {deleted: true, updatedAt: now()}); touchLago(); renderAnalisis(); }, {danger: true, ok: "Quitar"}); });

/* ---------- herramientas: conversión ---------- */
$("cvMonth").innerHTML = MES.map((m, i) => `<option value="${i}">${m}</option>`).join("");
if (!UIS.cv) UIS.cv = {val: "", unit: "ls", year: String(new Date().getFullYear()), month: String(new Date().getMonth())};
$("cvVal").value = UIS.cv.val; $("cvUnit").value = UIS.cv.unit; $("cvYear").value = UIS.cv.year; $("cvMonth").value = UIS.cv.month;
function conv() {
  const v = num($("cvVal").value) * (TO_M3S[$("cvUnit").value] || 1), y = Math.round(num($("cvYear").value)) || new Date().getFullYear(), mo = +$("cvMonth").value;
  const days = dim(y, mo), dy = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
  const box = (l, x, d) => `<div class="cbox"><span>${l}</span><b>${esc(fmt(x, d))}</b></div>`;
  $("cvOut").innerHTML = box("L/s", v * 1e3, 2) + box("m³/s", v, 4) + box("L/min", v * 6e4, 1) + box("m³/h", v * 3600, 2) + box("m³/día", v * 86400, 1) +
    box(`m³/mes · ${MES[mo].toLowerCase()} ${y} (${days} días)`, v * 86400 * days, 0) + box(`m³/año · ${y} (${dy} días)`, v * 86400 * dy, 0) + box("hm³/año", v * 86400 * dy / 1e6, 3);
  $("cvYearT").textContent = `Volumen por mes con caudal constante, ${y}`;
  let tot = 0;
  $("cvTable").innerHTML = `<thead><tr><th>Mes</th><th>Días</th><th>Volumen (m³)</th></tr></thead><tbody>` + MES.map((m, i) => { const d = dim(y, i), vol = v * 86400 * d; tot += vol; return `<tr${i === mo ? ' style="font-weight:600"' : ""}><td>${m}</td><td>${d}</td><td>${fmt(vol, 0)}</td></tr>`; }).join("") + `<tr><td><b>Total</b></td><td>${dy}</td><td><b>${fmt(tot, 0)}</b></td></tr></tbody>`;
  UIS.cv = {val: $("cvVal").value, unit: $("cvUnit").value, year: $("cvYear").value, month: $("cvMonth").value}; saveUI();
}
["cvVal", "cvUnit", "cvYear", "cvMonth"].forEach(id => $(id).addEventListener("input", conv));
$("cvUse").onclick = () => { const a = cur(); if (!a) return toast("No hay aforo abierto."); $("cvVal").value = dec(qOf(a), 2); $("cvUnit").value = "ls"; conv(); };

/* CSV */
const listAf = () => { const as = liveAforos(); return as.filter(a => !a.sample || as.length === 1).sort((x, y) => (x.fecha + x.hi).localeCompare(y.fecha + y.hi)); };
async function exportCSV(kind) {
  const a = cur(), p = P(); let head, rows, name;
  if (kind === "one") { if (!a) return toast("No hay aforo abierto."); head = VH; rows = vertRows(a); name = `aforo_${a.punto}_C${a.campana}_${a.fecha}.csv`; }
  else if (kind === "all") { head = VH; rows = listAf().flatMap(vertRows); name = `verticales_${p.name}_${today()}.csv`; }
  else if (kind === "lv") { head = ["fecha", "hora", "regla", "lectura_cm", "nota", "registrado_por"]; rows = liveNiveles().sort((x, y) => (x.fecha + x.hora).localeCompare(y.fecha + y.hora)).map(x => [x.fecha, x.hora, x.regla, cnum(num(x.cm), 1), x.nota, x.by || ""]); name = `niveles_${p.name}_${today()}.csv`; }
  else { head = SH; rows = listAf().map(sumRow); name = `resumen_aforos_${p.name}_${today()}.csv`; }
  const txt = "﻿" + [head, ...rows].map(r => r.map(cell).join(";")).join("\r\n");
  $("csvOut").value = txt.slice(1); $("csvBox").hidden = false;
  const ok = await saveFile(name, txt, "text/csv;charset=utf-8");
  $("csvMsg").textContent = ok ? `Archivo ${name} listo.` : "Las descargas no están disponibles aquí. Copia el contenido y pégalo en un archivo .csv:";
}
$("btnCopy").onclick = async () => { try { await navigator.clipboard.writeText($("csvOut").value); $("btnCopy").textContent = "Copiado"; } catch (e) { $("csvOut").select(); $("btnCopy").textContent = "Selecciona y copia"; } setTimeout(() => $("btnCopy").textContent = "Copiar CSV", 1800); };

/* respaldo */
async function backup(projects, label) {
  const pass = await askP("¿Proteger el respaldo con contraseña? Déjala vacía para no cifrarlo. Si la olvidas, no se puede recuperar.", {input: "Contraseña (opcional, mínimo 8 caracteres)", type: "password", ok: "Descargar"});
  if (pass === null) return;
  if (pass && pass.length < 8) return toast("La contraseña debe tener al menos 8 caracteres.", "bad");
  const txt = await packBackup(projects.map(p => { const c = JSON.parse(JSON.stringify(p)); delete c.drive; delete c.curAforo; return c; }), pass || null);
  const ok = await saveFile(`${label}_${today()}${pass ? "_cifrado" : ""}.aforos.json`, txt, "application/json");
  toast(ok ? "Respaldo descargado." : "Este entorno no permite descargar archivos.", ok ? "ok" : "bad");
}
$("bkFile").onclick = () => backup([P()], "respaldo_" + P().name.replace(/\s+/g, "_"));
$("stBackupAll").onclick = () => backup(Object.values(DB.projects), "respaldo_libreta_aforos");
$("bkDrive").onclick = async () => { try { if (!G.token) await driveSignIn(); await backupToDrive(P()); $("bkMsg").textContent = `Copia guardada en Drive › ${FOLDER} (${new Date().toLocaleString("es-CL")}).`; toast("Copia guardada en Drive.", "ok"); } catch (e) { toast(e.message, "bad"); } };

/* compartir */
async function renderShare() {
  const p = P(), b = $("shBody");
  if (IS_ART) { b.innerHTML = `<p class="sub">En esta vista dentro de Claude, tus aforos se sincronizan entre tus dispositivos con tu cuenta de Claude. Para compartir con otros operadores en tiempo real, usa la versión instalable (GitHub Pages) con Google Drive.</p>`; return; }
  if (!DRIVE_OK) { b.innerHTML = `<p class="sub">Para compartir en tiempo real hay que activar Google Drive. ${window.Capacitor ? "En la app Android de Capacitor Google bloquea el inicio de sesión; usa la versión instalada desde Chrome." : "Falta configurar el ID de cliente de Google en <code>config.js</code> (ver la guía)."}</p><p class="sub">Mientras tanto, comparte el respaldo .json: el otro operador lo importa y luego intercambian respaldos.</p>`; return; }
  if (!G.token) { b.innerHTML = `<p class="sub">Conecta tu cuenta de Google para guardar el proyecto en tu Drive y compartirlo.</p><button type="button" class="pri" data-drv="in">${ICON("cloud")} Conectar Google Drive</button>`; return; }
  if (!p.drive) { b.innerHTML = `<p class="sub">El proyecto aún está solo en este dispositivo. Súbelo a tu Drive para sincronizarlo y compartirlo.</p><button type="button" class="pri" data-drv="link">${ICON("upload")} Guardar en mi Drive</button>`; return; }
  b.innerHTML = `<p class="sub">Archivo en Drive › ${esc(FOLDER)}. Los cambios se sincronizan cada 15 s mientras la app está abierta y con señal; sin señal se guardan y suben al volver la conexión.</p>
    <div class="grid" style="max-width:640px"><label class="wide">Correo del operador<input id="shMail" type="email" autocomplete="off" placeholder="nombre@correo.cl"></label><label>Permiso<select id="shRole"><option value="writer">Puede editar</option><option value="reader">Solo ver</option></select></label></div>
    <div class="btns" style="margin-top:10px"><button type="button" class="pri" data-drv="share">${ICON("share")} Compartir</button><button type="button" data-drv="link2">${ICON("file")} Copiar enlace de invitación</button><a class="btn ghost" href="https://drive.google.com/file/d/${esc(p.drive.fileId)}/view" target="_blank" rel="noopener noreferrer">Ver en Drive</a></div>
    <h3>Personas con acceso</h3><div id="shList" class="status">Cargando…</div>
    <p class="src" style="margin-top:10px">El operador invitado abre la app, toca «Abrir desde Google Drive» y elige el archivo. Google le pedirá permiso una vez.</p>`;
  try { const ls = await listShares(p); $("shList").innerHTML = `<table><tbody>${ls.map(x => `<tr><td>${esc(x.displayName || x.emailAddress || x.type)}<br><span class="src">${esc(x.emailAddress || "")}</span></td><td>${x.role === "owner" ? "Dueño" : x.role === "writer" ? "Edita" : "Ve"}</td><td>${x.role === "owner" ? "" : `<button type="button" class="del" data-unshare="${esc(x.id)}">Quitar</button>`}</td></tr>`).join("")}</tbody></table>`; }
  catch (e) { $("shList").textContent = e.message; }
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-drv],[data-unshare]"); if (!b) return;
  const p = P(), k = b.dataset.drv;
  try {
    if (k === "in") { await driveSignIn(); toast("Conectado a Google Drive.", "ok"); }
    if (k === "out") { driveSignOut(); toast("Sesión de Google cerrada y permiso revocado."); }
    if (k === "link") { b.disabled = true; await linkProject(p); toast("Proyecto guardado en tu Drive.", "ok"); startSync(); }
    if (k === "share") { const m = $("shMail").value.trim(); await shareWith(p, m, $("shRole").value); toast(`Compartido con ${m}.`, "ok"); }
    if (k === "link2") { const u = `${location.origin}${location.pathname}#/abrir/${p.drive.fileId}`; try { await navigator.clipboard.writeText(u); toast("Enlace copiado.", "ok"); } catch (er) { ask(u, null, {alert: true}); } }
    if (b.dataset.unshare) { await unshare(p, b.dataset.unshare); toast("Acceso quitado."); }
  } catch (err) { toast(err.message, "bad"); }
  if (ROUTE.p === "herramientas") renderShare(); else route();
});

/* ---------- edición del proyecto ---------- */
let pjMode = "utm";
function renderProyecto() {
  const p = P(), z = p.crs.zone || 19;
  $("pjName").value = p.name; $("pjDesc").value = p.desc; $("pjDatum").value = p.crs.datum; $("pjZone").value = z; $("pjLake").value = p.lakeName; $("pjNoMap").checked = p.noMap;
  document.querySelectorAll("#pjCoordMode button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === pjMode));
  const geo = pjMode === "geo";
  $("pjPts").innerHTML = `<thead><tr><th>Código</th><th>Nombre</th><th>${geo ? "Latitud" : "Este (m)"}</th><th>${geo ? "Longitud" : "Norte (m)"}</th><th></th></tr></thead><tbody>` + livePoints().map(x => {
    const u = hasCoords(x) ? utm(x.lat, x.lon, z) : null, a = geo ? (hasCoords(x) ? (+x.lat).toFixed(6) : "") : (u ? u.e.toFixed(0) : ""), b = geo ? (hasCoords(x) ? (+x.lon).toFixed(6) : "") : (u ? u.n.toFixed(0) : "");
    return `<tr><td><input data-pp="${esc(x.id)}" data-k="code" value="${esc(x.code)}" maxlength="20" style="width:5.5em" aria-label="Código"></td><td><input data-pp="${esc(x.id)}" data-k="name" value="${esc(x.name)}" maxlength="120" aria-label="Nombre"></td><td><input data-pp="${esc(x.id)}" data-k="x" value="${a}" inputmode="decimal" style="width:8.5em" aria-label="${geo ? "Latitud" : "Este"}"></td><td><input data-pp="${esc(x.id)}" data-k="y" value="${b}" inputmode="decimal" style="width:8.5em" aria-label="${geo ? "Longitud" : "Norte"}"></td><td><button type="button" class="mini-btn" data-ppdel="${esc(x.id)}" aria-label="Quitar punto">${ICON("trash")}</button></td></tr>`;
  }).join("") + "</tbody>";
  $("pjGeomTxt").textContent = `Geometrías: ${p.geom.lines.length} líneas, ${p.geom.polys.length} polígonos, ${p.overlays.length} imágenes${p.overlays.length ? " (las imágenes quedan solo en este dispositivo)" : ""}.`;
  const codes = livePoints().map(x => x.code), opts = sel => codes.map(c => `<option${c === sel ? " selected" : ""}>${esc(c)}</option>`).join("");
  $("pjRefs").innerHTML = `<thead><tr><th>Punto</th><th>Referencia</th><th>Mín. (L/s)</th><th>Máx. (L/s)</th></tr></thead><tbody>` + codes.map(c => {
    const r = p.refs[c];
    if (r && r.kind !== "range") return `<tr><td><b>${esc(c)}</b></td><td class="wrap">${esc(r.label)} <span class="tag">${r.kind === "monthly" ? "mensual" : "serie"}</span></td><td colspan="2" style="text-align:left"><button type="button" class="del" data-refdel="${esc(c)}">Quitar</button></td></tr>`;
    return `<tr><td><b>${esc(c)}</b></td><td><input data-ref="${esc(c)}" data-k="label" value="${esc(r ? r.label : "")}" maxlength="200" placeholder="Fuente y periodo"></td><td><input data-ref="${esc(c)}" data-k="min" value="${r && Number.isFinite(r.min) ? dec(r.min, 1) : ""}" inputmode="decimal" style="width:6em"></td><td><input data-ref="${esc(c)}" data-k="max" value="${r && Number.isFinite(r.max) ? dec(r.max, 1) : ""}" inputmode="decimal" style="width:6em"></td></tr>`;
  }).join("") + "</tbody>";
  $("pjChain").innerHTML = `<thead><tr><th>Desde</th><th>Hasta</th><th>Pérdida esperada (%)</th><th>Fuente</th><th></th></tr></thead><tbody>` + p.chain.map((c, i) => `<tr><td><select data-ch="${i}" data-k="from">${opts(c.from)}</select></td><td><select data-ch="${i}" data-k="to">${opts(c.to)}</select></td><td><input data-ch="${i}" data-k="loss" value="${Number.isFinite(c.loss) ? dec(100 * c.loss, 1) : ""}" inputmode="decimal" style="width:6em"></td><td><input data-ch="${i}" data-k="src" value="${esc(c.src || "")}" maxlength="120"></td><td><button type="button" class="mini-btn" data-chdel="${i}" aria-label="Quitar tramo">${ICON("trash")}</button></td></tr>`).join("") + "</tbody>";
  $("pjIn").innerHTML = codes.map(c => `<option${p.balance.in.includes(c) ? " selected" : ""}>${esc(c)}</option>`).join("");
  $("pjOut").innerHTML = codes.map(c => `<option${p.balance.out.includes(c) ? " selected" : ""}>${esc(c)}</option>`).join("");
}
$("pjCoordMode").onclick = e => { const b = e.target.closest("[data-m]"); if (b) { pjMode = b.dataset.m; renderProyecto(); } };
$("v-proyecto").addEventListener("change", e => {
  const t = e.target, p = P(), z = p.crs.zone || 19;
  if (t.id === "pjName") p.name = clip(t.value, 80) || p.name;
  else if (t.id === "pjDesc") p.desc = clip(t.value, 1000);
  else if (t.id === "pjDatum") p.crs.datum = t.value;
  else if (t.id === "pjZone") p.crs.zone = +t.value;
  else if (t.id === "pjLake") p.lakeName = clip(t.value, 40) || "cuerpo de agua";
  else if (t.id === "pjNoMap") p.noMap = t.checked;
  else if (t.id === "pjIn" || t.id === "pjOut") p.balance[t.id === "pjIn" ? "in" : "out"] = [...t.selectedOptions].map(o => o.value);
  else if (t.dataset.pp) {
    const x = p.points.find(q => q.id === t.dataset.pp), row = t.closest("tr"), k = t.dataset.k;
    if (k === "code") { const old = x.code, nw = clip(t.value, 20); if (nw && nw !== old) { liveAforos(p).forEach(a => { if (a.punto === old) { a.punto = nw; a.updatedAt = now(); } }); p.chain.forEach(c => { if (c.from === old) c.from = nw; if (c.to === old) c.to = nw; }); ["in", "out"].forEach(s => p.balance[s] = p.balance[s].map(c => c === old ? nw : c)); if (p.refs[old]) { p.refs[nw] = p.refs[old]; delete p.refs[old]; } x.code = nw; } }
    else if (k === "name") x.name = clip(t.value, 120);
    else {
      const a = num(row.querySelector('[data-k="x"]').value), b = num(row.querySelector('[data-k="y"]').value);
      if (!Number.isFinite(a) && !Number.isFinite(b)) { x.lat = null; x.lon = null; }
      else { const ll = pjMode === "geo" ? (validLL(a, b) ? {lat: a, lon: b} : null) : (a > 100000 && b > 1e6 ? utmInv(a, b, z, true) : null); if (!ll) { t.setAttribute("aria-invalid", "true"); return toast("Coordenada fuera de rango.", "bad"); } t.removeAttribute("aria-invalid"); x.lat = ll.lat; x.lon = ll.lon; }
    }
    x.updatedAt = now();
  } else if (t.dataset.ref) {
    const c = t.dataset.ref, r = p.refs[c] && p.refs[c].kind === "range" ? p.refs[c] : (p.refs[c] = {kind: "range", label: "", min: NaN, max: NaN});
    if (t.dataset.k === "label") r.label = clip(t.value, 200); else r[t.dataset.k] = num(t.value);
    if (!r.label && !Number.isFinite(r.min) && !Number.isFinite(r.max)) delete p.refs[c];
  } else if (t.dataset.ch !== undefined) { const c = p.chain[+t.dataset.ch], k = t.dataset.k; c[k] = k === "loss" ? (Number.isFinite(num(t.value)) ? num(t.value) / 100 : undefined) : k === "src" ? clip(t.value, 120) : t.value; }
  else return;
  touchMeta(); renderProyecto(); route.header && route.header();
});
document.addEventListener("click", e => {
  const b = e.target.closest("[data-ppdel],[data-chdel],[data-refdel]"); if (!b) return;
  const p = P();
  if (b.dataset.ppdel) return ask("¿Quitar este punto? Sus aforos se conservan.", () => { const x = p.points.find(q => q.id === b.dataset.ppdel); Object.assign(x, {deleted: true, updatedAt: now()}); touchMeta(); renderProyecto(); }, {danger: true, ok: "Quitar"});
  if (b.dataset.chdel) { p.chain.splice(+b.dataset.chdel, 1); touchMeta(); renderProyecto(); }
  if (b.dataset.refdel) { delete p.refs[b.dataset.refdel]; touchMeta(); renderProyecto(); }
});
$("pjAddPt").onclick = () => { const p = P(), n = livePoints(p).length + 1; let code = "P" + n; while (ptBy(code)) code += "b"; p.points.push({id: pid(), code, name: "", desc: "", lat: null, lon: null, updatedAt: now()}); touchMeta(); renderProyecto(); };
$("pjAddLink").onclick = () => { const p = P(), c = livePoints().map(x => x.code); if (c.length < 2) return toast("Necesitas al menos dos puntos."); p.chain.push({from: c[0], to: c[1]}); touchMeta(); renderProyecto(); };
$("pjKmz").onclick = () => $("pjKmzIn").click();
$("pjKmzIn").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const g = await readGeoFile(f), p = P(), t = now();
    g.points.forEach(q => { const code = /^[A-Z]{0,3}\d{1,3}$/i.test(q.name) ? q.name.toUpperCase() : null, ex = code && p.points.find(x => x.code === code && !x.deleted);
      if (ex) Object.assign(ex, {lat: q.lat, lon: q.lon, updatedAt: t}); else p.points.push({id: pid(), code: code || "K" + (p.points.length + 1), name: q.name, desc: q.desc, lat: q.lat, lon: q.lon, updatedAt: t}); });
    p.geom.lines.push(...g.lines); p.geom.polys.push(...g.polys);
    for (const o of g.overlays) await addOverlay(p, o);
    p.noMap = false; touchMeta(); renderProyecto(); renderMap.fitted = false;
    toast(`KMZ importado: ${g.points.length} puntos, ${g.lines.length} líneas, ${g.polys.length} polígonos, ${g.overlays.length} imágenes.`, "ok");
  } catch (err) { toast(err.message, "bad"); }
};
$("pjClrGeom").onclick = () => ask("¿Quitar líneas, polígonos e imágenes importados?", () => { const p = P(); p.geom = {lines: [], polys: []}; p.overlays = []; touchMeta(); renderProyecto(); }, {danger: true, ok: "Quitar"});
$("pjDelete").onclick = () => ask(`¿Borrar «${P().name}» de este dispositivo? Si no tiene respaldo ni está en Drive, se pierde.`, () => { delete DB.projects[DB.current]; DB.recent = DB.recent.filter(x => x !== DB.current); DB.current = null; saveDB(true); go("inicio"); toast("Proyecto borrado."); }, {danger: true, ok: "Borrar"});

/* ---------- análisis: gráficos con pestañas (serie, sección, distribución) ---------- */
if (!UIS.gr) UIS.gr = {tab: "serie", pt: "all", per: "all"};
function distBins(vals) {
  const v = vals.filter(x => x > 0).sort((a, b) => a - b); if (!v.length) return [];
  const t = nice(v[0], v[v.length - 1], 3).t.filter(x => x > v[0] && x < v[v.length - 1]).slice(0, 3);
  const edges = [-Infinity, ...t, Infinity], out = [];
  for (let i = 0; i < edges.length - 1; i++) { const n = v.filter(x => x >= edges[i] && x < edges[i + 1]).length; out.push({lab: i === 0 ? `< ${fmt(edges[1], 0)}` : i === edges.length - 2 ? `≥ ${fmt(edges[i], 0)}` : `${fmt(edges[i], 0)} – ${fmt(edges[i + 1], 0)}`, n}); }
  return out.filter(b => b.n);
}
function donut(el, bins, colors) {
  const W = el.clientWidth, H = el.clientHeight; if (!W) return;
  const tot = bins.reduce((s, b) => s + b.n, 0);
  if (!tot) { el.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="14">Sin caudales</text>`; return; }
  const cx = W / 2, cy = H / 2, R0 = Math.min(W, H) / 2 - 14, r0 = R0 * 0.58;
  let a = -Math.PI / 2, s = "";
  bins.forEach((b, i) => {
    const da = 2 * Math.PI * b.n / tot - (bins.length > 1 ? 0.025 : 0), a1 = a + da, big = da > Math.PI ? 1 : 0;
    const P = (r, t) => `${(cx + r * Math.cos(t)).toFixed(2)} ${(cy + r * Math.sin(t)).toFixed(2)}`;
    s += da >= 2 * Math.PI - 0.01 ? `<circle cx="${cx}" cy="${cy}" r="${(R0 + r0) / 2}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="${R0 - r0}"/>` :
      `<path d="M${P(R0, a)}A${R0} ${R0} 0 ${big} 1 ${P(R0, a1)}L${P(r0, a1)}A${r0} ${r0} 0 ${big} 0 ${P(r0, a)}Z" fill="${colors[i % colors.length]}"><title>${esc(b.lab)} L/s: ${b.n}</title></path>`;
    a += 2 * Math.PI * b.n / tot;
  });
  s += `<text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="26" font-weight="700" fill="var(--ink)">${tot}</text><text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="12" fill="var(--mute)">aforos</text>`;
  el.innerHTML = s;
}
const DCOL = () => { const t = themeColors(); return [t.dat, "#C18B3C", "#36836A", t.zMI, "#B95757"]; };
function renderGraphs() {
  const p = P(), codes = livePoints(p).map(x => x.code), g = UIS.gr;
  if (g.tab === "sec" && (g.pt === "all" || !codes.includes(g.pt))) g.pt = codes[0] || "all";
  $("grPt").innerHTML = (g.tab === "sec" ? "" : `<option value="all">Todos</option>`) + codes.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
  $("grPt").value = g.pt; $("grPer").value = g.per; $("grPer").disabled = g.tab === "sec";
  document.querySelectorAll("#grTabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.g === g.tab));
  const t0 = g.per === "all" ? -Infinity : now() - +g.per * DAY, real = liveAforos().filter(a => !a.sample), use = (real.length ? real : liveAforos()).filter(a => (g.pt === "all" || a.punto === g.pt) && (tOf(a) || 0) >= t0);
  const ser = SER(), el = $("grSvg"), sel = g.pt === "all" ? codes : [g.pt];
  $("grBox").style.height = g.tab === "dist" ? "260px" : "";
  if (g.tab === "serie") {
    $("grT").textContent = "Serie de caudales"; $("grSub").textContent = `${use.length} aforo${use.length === 1 ? "" : "s"}${g.pt === "all" ? ", un color por punto" : ` en ${g.pt}`}.`;
    mchart(el, sel.map(c => ({color: ser[codes.indexOf(c) % ser.length], pts: use.filter(a => a.punto === c).map(a => ({t: tOf(a), y: qOf(a)})).filter(q => q.y > 0 && Number.isFinite(q.t)).sort((a, b) => a.t - b.t)})), "Caudal (L/s)");
    $("grLeg").innerHTML = sel.map(c => `<li><i style="background:${ser[codes.indexOf(c) % ser.length]};height:4px"></i>${esc(c)}</li>`).join("");
  } else if (g.tab === "sec") {
    const a = lastAt(g.pt); $("grT").textContent = `Sección aforada · ${g.pt}`; $("grSub").textContent = a ? `${fdate(tOf(a))} · ${a.verts.length} verticales · Q = ${fmt(qOf(a), 1)} L/s` : "Sin aforos en este punto.";
    drawSection(el, a, {}); $("grLeg").innerHTML = "";
  } else {
    const bins = distBins(use.map(qOf)), col = DCOL(), tot = bins.reduce((s, b) => s + b.n, 0);
    $("grT").textContent = "Distribución de caudales"; $("grSub").textContent = `Aforos por rango de caudal (L/s)${g.pt === "all" ? ", todos los puntos" : ` en ${g.pt}`}.`;
    donut(el, bins, col); $("grLeg").innerHTML = bins.map((b, i) => `<li><i style="background:${col[i % col.length]};border-radius:50%;width:12px;height:12px"></i>${esc(b.lab)} L/s · ${b.n} (${fmt(100 * b.n / tot, 0)} %)</li>`).join("");
  }
}
$("grTabs").onclick = e => { const b = e.target.closest("[data-g]"); if (!b) return; UIS.gr.tab = b.dataset.g; saveUI(); renderGraphs(); };
$("grPt").onchange = e => { UIS.gr.pt = e.target.value; saveUI(); renderGraphs(); };
$("grPer").onchange = e => { UIS.gr.per = e.target.value; saveUI(); renderGraphs(); };
new ResizeObserver(() => { if (ROUTE.p === "analisis") renderGraphs(); }).observe($("grSvg"));

/* ===== ui 5: panel de resumen editable, ajustes, Drive, sincronización del artefacto, arranque ===== */
const BLOCKS = [
  {id: "kpi", t: "Indicadores", size: "l"}, {id: "estado", t: "Estado del proyecto", size: "m"}, {id: "map", t: "Ubicación", size: "m"}, {id: "qpts", t: "Caudal por punto", size: "m"}, {id: "dist", t: "Distribución de caudales", size: "m"},
  {id: "qtime", t: "Caudal en el tiempo", size: "l"}, {id: "camp", t: "Campañas", size: "m"}, {id: "iso", t: "Calidad de los aforos", size: "m"},
  {id: "lvl", t: "Niveles", size: "m"}, {id: "last", t: "Últimos aforos", size: "m"}];
const layout = () => { const L = (UIS.layout || []).filter(x => BLOCKS.find(b => b.id === x.id)); BLOCKS.forEach(b => { if (!L.find(x => x.id === b.id)) L.splice(BLOCKS.indexOf(b), 0, {id: b.id, size: b.id === "kpi" ? "l" : (UIS.blk || b.size), off: false}); }); return L; };
const SER = () => { const t = themeColors(); return [t.zMI, t.dat, "#C18B3C", "#36836A", "#B95757", t.sec, "#8A6FB3", "#5E9C9A"]; };
function renderDash() {
  const p = P(), L = layout(), d = $("dash"), editing = d.classList.contains("editing");
  $("rsName").textContent = p.name; $("rsDesc").textContent = p.desc || "";
  const cs = [...new Set(liveAforos(p).filter(a => !a.sample).map(a => a.campana).filter(Boolean))].sort((a, b) => (num(b) || 0) - (num(a) || 0));
  $("rsCamp").textContent = cs.length ? `Campaña ${cs[0]} · ${new Date().getFullYear()}` : "Sin campañas aún";
  renderCover(p);
  d.innerHTML = L.map(x => { const b = BLOCKS.find(q => q.id === x.id);
    return `<div class="card blk${x.off ? " off" : ""}" data-blk="${x.id}" data-size="${x.size}">
      <div class="edit"><button type="button" class="mini-btn handle" aria-label="Mover">${ICON("grip")}</button><button type="button" class="mini-btn" data-bk="size" aria-label="Cambiar tamaño" title="Tamaño">${ICON("size")}</button><button type="button" class="mini-btn" data-bk="up" aria-label="Subir">${ICON("up")}</button><button type="button" class="mini-btn" data-bk="down" aria-label="Bajar">${ICON("down")}</button><button type="button" class="mini-btn" data-bk="off" aria-label="${x.off ? "Mostrar" : "Ocultar"}">${ICON(x.off ? "eyeoff" : "eye")}</button></div>
      <div class="cardhead"><div><h2>${esc(b.t)}</h2><p class="sub" id="bs_${x.id}"></p></div>${["map", "qpts", "qtime", "lvl", "dist"].includes(x.id) ? `<button type="button" class="mini-btn" data-dl="bv_${x.id}" data-name="${x.id}" aria-label="Descargar gráfico">${ICON("download")}</button>` : ""}</div>
      <div id="bb_${x.id}"></div></div>`; }).join("");
  if (editing) d.classList.add("editing");
  fillBlocks();
}
function fillBlocks() {
  const p = P(), as = liveAforos(p), real = as.filter(a => !a.sample), use = real.length ? real : as, st = projStats(p), pts = livePoints(p), ser = SER();
  const B = id => $("bb_" + id), S = (id, t) => { const e = $("bs_" + id); if (e) e.textContent = t; };
  const qs = use.map(qOf).filter(q => q > 0);
  const gp0 = geoPts(), cen = gp0.length ? `${mean(gp0.map(x => +x.lat)).toFixed(4)}, ${mean(gp0.map(x => +x.lon)).toFixed(4)}` : "Sin mapa";
  if (B("kpi")) B("kpi").innerHTML = `<div class="ktiles">${[["drop", "Caudal prom.", qs.length ? fmt(mean(qs), 1) + " L/s" : "–"], ["chart", "Campañas", st.camp], ["pin", "Ubicación", cen], ["calendar", "Última medición", st.last ? fdate(st.last) : "–"], ["clip", "Aforos", st.n || use.length], ["wave", "Lecturas de nivel", liveNiveles(p).length]].map(([ic, k, v]) => `<div class="ktile"><span class="ki">${ICON(ic)}</span><span>${k}</span><b${String(v).length > 12 ? ' class="sm"' : ""}>${esc(String(v))}</b></div>`).join("")}</div>` + (!real.length && as.length ? `<p class="src" style="margin-top:8px">Incluye el aforo de ejemplo; desaparece al registrar el primero real.</p>` : "");
  if (B("estado")) { const act = st.last && now() - st.last < 60 * DAY, pts2 = use.map(a => ({t: tOf(a), y: qOf(a)})).filter(q => q.y > 0 && Number.isFinite(q.t)).sort((a, b) => a.t - b.t);
    S("estado", st.last ? `Último aforo hace ${fmt((now() - st.last) / DAY, 0)} días.` : "Aún no hay aforos reales.");
    B("estado").innerHTML = `<span class="badge${act ? "" : " off"}">${act ? "Activo" : "Sin actividad reciente"}</span><div class="mini" style="height:110px;margin-top:6px"><svg id="bv_estado" role="img" aria-label="Tendencia de caudales"></svg></div><button type="button" class="soft" data-goto="analisis" style="width:100%;margin-top:8px">Ver detalles ${ICON("arrow")}</button>`;
    spark($("bv_estado"), pts2); }
  if (B("dist")) { const bins = distBins(use.map(qOf)), col = DCOL(), tot = bins.reduce((s, b) => s + b.n, 0); S("dist", "Aforos por rango de caudal (L/s).");
    B("dist").innerHTML = `<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap"><div class="mini" style="height:170px;width:170px;flex:none"><svg id="bv_dist" role="img" aria-label="Distribución de caudales"></svg></div><ul class="legend" style="flex-direction:column;margin:0">${bins.map((b, i) => `<li><i style="background:${col[i % col.length]};border-radius:50%;width:12px;height:12px"></i>${esc(b.lab)} · ${b.n} (${fmt(100 * b.n / tot, 0)} %)</li>`).join("")}</ul></div>`;
    donut($("bv_dist"), bins, col); }
  if (B("map")) { const gp = geoPts(); S("map", p.noMap ? "Proyecto sin mapa." : gp.length ? (() => { const c = {lat: mean(gp.map(x => +x.lat)), lon: mean(gp.map(x => +x.lon))}, u = utm(c.lat, c.lon, p.crs.zone); return `Centro: ${fmt(u.e, 0)} E, ${fmt(u.n, 0)} N (huso ${u.zone} S) · ${c.lat.toFixed(4)}, ${c.lon.toFixed(4)}`; })() : "Sin coordenadas.");
    B("map").innerHTML = p.noMap ? "" : `<div class="mini" style="height:240px;cursor:pointer" data-goto="mapa"><svg id="bv_map" role="img" aria-label="Esquema de ubicación"></svg></div>`; if ($("bv_map")) svgMap($("bv_map"), {mini: true}); }
  if (B("qpts")) { S("qpts", "Último caudal y promedio de todos los aforos de cada punto."); B("qpts").innerHTML = `<div class="mini" style="height:240px"><svg id="bv_qpts" role="img" aria-label="Caudal por punto"></svg></div>`; barChart($("bv_qpts"), pts.map(x => { const xs = use.filter(a => a.punto === x.code).map(qOf).filter(q => q > 0), l = lastAt(x.code); return {k: x.code, last: l ? qOf(l) : NaN, mean: mean(xs)}; })); }
  if (B("qtime")) { S("qtime", "Cada punto en su color."); B("qtime").innerHTML = `<div class="mini" style="height:260px"><svg id="bv_qtime" role="img" aria-label="Caudal en el tiempo por punto"></svg></div><ul class="legend">${pts.map((x, i) => `<li><i style="background:${ser[i % ser.length]};height:4px"></i>${esc(x.code)}</li>`).join("")}</ul>`;
    mchart($("bv_qtime"), pts.map((x, i) => ({color: ser[i % ser.length], pts: use.filter(a => a.punto === x.code).map(a => ({t: tOf(a), y: qOf(a)})).filter(q => q.y > 0 && Number.isFinite(q.t)).sort((a, b) => a.t - b.t)})), "Caudal (L/s)"); }
  if (B("camp")) { const cs = [...new Set(use.map(a => a.campana))].sort((a, b) => (num(a) || 0) - (num(b) || 0)); S("camp", cs.length ? `${cs.length} campaña${cs.length === 1 ? "" : "s"}. Caudal medio por punto (L/s).` : "Sin campañas.");
    B("camp").innerHTML = cs.length ? `<div class="scroll"><table><thead><tr><th>Campaña</th>${pts.map(x => `<th>${esc(x.code)}</th>`).join("")}<th>Fechas</th></tr></thead><tbody>${cs.map(c => { const ac = use.filter(a => a.campana === c), ds = ac.map(tOf).filter(Number.isFinite);
      return `<tr><td><b>C${esc(c)}</b></td>${pts.map(x => { const q = ac.filter(a => a.punto === x.code).map(qOf).filter(v => v > 0); return `<td>${q.length ? fmt(mean(q), 1) : "–"}</td>`; }).join("")}<td>${ds.length ? fdate(Math.min(...ds)) + (Math.max(...ds) - Math.min(...ds) > DAY ? " – " + fdate(Math.max(...ds)) : "") : ""}</td></tr>`; }).join("")}</tbody></table></div>` : ""; }
  if (B("iso")) { const rows = use.slice().sort((a, b) => (tOf(b) || 0) - (tOf(a) || 0)).slice(0, 8).map(a => { const q = checks(a, compute(a)); return {a, bad: q.filter(x => x.k === "bad").length, warn: q.filter(x => x.k === "warn").length}; });
    const okN = rows.filter(r => !r.bad).length; S("iso", rows.length ? `${okN} de ${rows.length} aforos recientes sin fallas ISO 748.` : "Sin aforos.");
    B("iso").innerHTML = rows.length ? `<div class="scroll"><table><tbody>${rows.map(r => `<tr><td>${esc(r.a.punto)} · ${esc(fdate(tOf(r.a)))}</td><td style="text-align:left">${r.bad ? `<span class="pill bad">${r.bad} falla${r.bad === 1 ? "" : "s"}</span>` : `<span class="pill ok">cumple</span>`} ${r.warn ? `<span class="pill warn">${r.warn} aviso${r.warn === 1 ? "" : "s"}</span>` : ""}</td><td><button type="button" data-openaf="${esc(r.a.id)}">Ver</button></td></tr>`).join("")}</tbody></table></div>` : ""; }
  if (B("lvl")) { const xs = lvSel(); S("lvl", xs.length ? `${xs.length} lecturas de la regla «${p.lago.cfg.regla || "espejo"}».` : `Sin lecturas. Regístralas en Análisis.`); B("lvl").innerHTML = `<div class="mini" style="height:220px"><svg id="bv_lvl" role="img" aria-label="Niveles"></svg></div>`;
    const al = num(p.lago.cfg.alerta), cr = num(p.lago.cfg.critico), hl = []; if (Number.isFinite(al)) hl.push({y: al, color: "var(--warn)", label: "alerta"}); if (Number.isFinite(cr)) hl.push({y: cr, color: "var(--bad)", label: "crítico"});
    tchart($("bv_lvl"), {pts: xs, hl, trend: trendOf(xs), line: true, color: "var(--dat)", ylab: "Regla (cm)", empty: "Sin lecturas"}); }
  if (B("last")) { const xs = as.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 6); S("last", "Lo último que se editó, de todo el equipo.");
    B("last").innerHTML = xs.length ? `<div class="scroll"><table><tbody>${xs.map(a => `<tr><td><b>${esc(a.punto)}</b> · C${esc(a.campana)} · ${esc(a.fecha)}${a.by ? `<br><span class="src">por ${esc(a.by)}</span>` : ""}</td><td>${esc(fmt(qOf(a), 1))} L/s</td><td><button type="button" data-openaf="${esc(a.id)}">Abrir</button></td></tr>`).join("")}</tbody></table></div><div class="btns" style="margin-top:10px"><button type="button" class="pri" data-newaf="1">${ICON("plus")} Nuevo aforo</button></div>` : `<button type="button" class="pri" data-newaf="1">${ICON("plus")} Primer aforo</button>`; }
}
document.addEventListener("click", e => { const g = e.target.closest("[data-goto]"); if (g && !$("dash").classList.contains("editing")) go("p/" + g.dataset.goto); const n = e.target.closest("[data-newaf]"); if (n) newAforo(); });
function spark(el, pts) {
  const W = el.clientWidth, H = el.clientHeight; if (!W) return;
  if (pts.length < 2) { el.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="13">Se dibuja con 2 o más aforos</text>`; return; }
  const t0 = pts[0].t, t1 = pts[pts.length - 1].t || t0 + 1, ys = pts.map(p => p.y), y0 = Math.min(...ys), y1 = Math.max(...ys) || 1;
  const X = t => 8 + (t - t0) / ((t1 - t0) || 1) * (W - 16), Y = y => H - 10 - (y - y0) / ((y1 - y0) || 1) * (H - 26);
  const d = pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(1) + " " + Y(p.y).toFixed(1)).join("");
  el.innerHTML = `<path d="${d}L${X(t1)} ${H}L${X(t0)} ${H}Z" fill="var(--dat)" opacity=".12"/><path d="${d}" fill="none" stroke="var(--dat)" stroke-width="2.5" stroke-linejoin="round"/>` + pts.map(p => `<circle cx="${X(p.t)}" cy="${Y(p.y)}" r="3" fill="var(--dat)"/>`).join("") + `<text x="${W - 4}" y="12" text-anchor="end" font-size="11" fill="var(--mute)">máx. ${fmt(y1, 0)} L/s</text>`;
}
/* portada: foto propia (IndexedDB) o paisaje ilustrado */
async function renderCover(p) {
  const box = $("rsCoverImg"), b = await IDB.get("cover_" + p.id).catch(() => null);
  if (b) { if (box.dataset.k !== "c" + p.id) { box.innerHTML = `<img src="${URL.createObjectURL(b)}" alt="">`; box.dataset.k = "c" + p.id; } }
  else { const k = "l" + p.id + themeColors().pri; if (box.dataset.k !== k) { box.innerHTML = landscape(p.id, 1000, 320, true); box.dataset.k = k; } }
}
$("rsCoverBtn").onclick = () => sheet([{ic: "camera", t: "Poner foto de portada", f: () => $("rsCoverIn").click()}, {ic: "image", t: "Volver a la ilustración", f: async () => { await IDB.del("cover_" + DB.current).catch(() => {}); $("rsCoverImg").dataset.k = ""; renderCover(P()); }}]);
$("rsCoverIn").onchange = async e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; try { const r = await shrink(f, 1600, 0.82); await IDB.put("cover_" + DB.current, r.blob); $("rsCoverImg").dataset.k = ""; renderCover(P()); toast("Portada actualizada (solo en este dispositivo).", "ok"); } catch (err) { toast(err.message, "bad"); } };
function barChart(el, items) {
  const W = el.clientWidth, H = el.clientHeight; if (!W) return;
  const ok = items.filter(i => Number.isFinite(i.last) || Number.isFinite(i.mean));
  if (!ok.length) { el.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="14">Sin caudales</text>`; return; }
  const m = {l: 46, r: 10, t: 24, b: 28}, mx = Math.max(...ok.flatMap(i => [i.last, i.mean]).filter(Number.isFinite)), yt = nice(0, mx, 4), top = Math.max(yt.t[yt.t.length - 1], mx);
  const Y = v => H - m.b - v / top * (H - m.t - m.b), bw = (W - m.l - m.r) / items.length;
  let s = `<text x="${m.l}" y="14" font-size="12" fill="var(--mute)">Caudal (L/s)</text>`;
  yt.t.forEach(v => s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${tl(v, yt.step)}</text>`);
  items.forEach((i, k) => { const x = m.l + k * bw, w = Math.min(36, bw * 0.32);
    if (Number.isFinite(i.last)) s += `<rect x="${x + bw / 2 - w - 2}" y="${Y(i.last)}" width="${w}" height="${H - m.b - Y(i.last)}" rx="4" fill="var(--zMI)"><title>Último ${fmt(i.last, 1)} L/s</title></rect>`;
    if (Number.isFinite(i.mean)) s += `<rect x="${x + bw / 2 + 2}" y="${Y(i.mean)}" width="${w}" height="${H - m.b - Y(i.mean)}" rx="4" fill="var(--dat)" opacity=".75"><title>Promedio ${fmt(i.mean, 1)} L/s</title></rect>`;
    s += `<text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--ink)">${esc(i.k)}</text>`; });
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="var(--ink)"/><rect x="${W - 150}" y="6" width="10" height="10" rx="2" fill="var(--zMI)"/><text x="${W - 136}" y="15" font-size="11" fill="var(--mute)">último</text><rect x="${W - 88}" y="6" width="10" height="10" rx="2" fill="var(--dat)" opacity=".75"/><text x="${W - 74}" y="15" font-size="11" fill="var(--mute)">promedio</text>`;
  el.innerHTML = s;
}
function mchart(el, series, ylab) {
  const W = el.clientWidth, H = el.clientHeight; if (!W) return;
  const all = series.flatMap(s => s.pts);
  if (!all.length) { el.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="var(--mute)" font-size="14">Sin aforos con fecha y caudal</text>`; return; }
  let t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t)); if (t1 - t0 < 10 * DAY) { const c = (t0 + t1) / 2; t0 = c - 5 * DAY; t1 = c + 5 * DAY; } else { const pd = (t1 - t0) * 0.05; t0 -= pd; t1 += pd; }
  const mx = Math.max(...all.map(p => p.y)), yt = nice(0, mx, 4), top = Math.max(yt.t[yt.t.length - 1], mx), m = {l: 48, r: 12, t: 22, b: 26};
  const X = t => m.l + (t - t0) / (t1 - t0) * (W - m.l - m.r), Y = v => H - m.b - v / top * (H - m.t - m.b);
  let s = `<text x="${m.l}" y="14" font-size="12" fill="var(--mute)">${esc(ylab)}</text>`;
  yt.t.forEach(v => s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${m.l - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="12" fill="var(--mute)">${tl(v, yt.step)}</text>`);
  series.forEach(sr => { if (sr.pts.length > 1) s += `<polyline points="${sr.pts.map(p => `${X(p.t).toFixed(1)},${Y(p.y).toFixed(1)}`).join(" ")}" fill="none" stroke="${sr.color}" stroke-width="2"/>`; sr.pts.forEach(p => s += `<circle cx="${X(p.t)}" cy="${Y(p.y)}" r="4" fill="${sr.color}"><title>${esc(fdate(p.t))}: ${esc(fmt(p.y, 1))}</title></circle>`); });
  const span = (t1 - t0) / DAY, st = [1, 2, 7, 14, 30, 61, 91, 182, 365].find(x => span / x <= (W < 420 ? 3 : 6)) || 365;
  const tick = (t, lab) => { const x = X(t); if (x < m.l || x > W - m.r) return; s += `<line x1="${x}" x2="${x}" y1="${H - m.b}" y2="${H - m.b + 5}" stroke="var(--ink)"/><text x="${x}" y="${H - 6}" text-anchor="middle" font-size="12" fill="var(--mute)">${lab}</text>`; };
  if (st >= 30) { const d0 = new Date(t0); for (let d = new Date(d0.getFullYear(), d0.getMonth() + 1, 1); d.getTime() <= t1; d = new Date(d.getFullYear(), d.getMonth() + Math.round(st / 30), 1)) tick(d.getTime(), `${MESC[d.getMonth()]}-${String(d.getFullYear()).slice(2)}`); }
  else { const d0 = new Date(t0); for (let d = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1); d.getTime() <= t1; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + st)) tick(d.getTime(), `${d.getDate()}-${MESC[d.getMonth()]}`); }
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="var(--ink)"/>`;
  el.innerHTML = s;
}
new ResizeObserver(() => { if (ROUTE.p === "resumen") fillBlocks(); }).observe($("dash"));

/* edición del panel */
$("rsEdit").onclick = () => { $("dash").classList.add("editing"); $("rsEditNote").hidden = false; $("rsEdit").hidden = true; renderDash(); };
$("rsDone").onclick = () => { $("dash").classList.remove("editing"); $("rsEditNote").hidden = true; $("rsEdit").hidden = false; renderDash(); };
$("rsReset").onclick = () => { UIS.layout = null; saveUI(); renderDash(); };
function setLayout(L) { UIS.layout = L; saveUI(); }
$("dash").addEventListener("click", e => {
  const b = e.target.closest("[data-bk]"); if (!b) return;
  const id = b.closest("[data-blk]").dataset.blk, L = layout(), i = L.findIndex(x => x.id === id);
  if (b.dataset.bk === "size") L[i].size = {s: "m", m: "l", l: "s"}[L[i].size];
  if (b.dataset.bk === "off") L[i].off = !L[i].off;
  if (b.dataset.bk === "up" && i > 0) [L[i - 1], L[i]] = [L[i], L[i - 1]];
  if (b.dataset.bk === "down" && i < L.length - 1) [L[i + 1], L[i]] = [L[i], L[i + 1]];
  setLayout(L); renderDash();
});
let drag = null;
function dragMove(e) {
  if (!drag) return;
  const over = document.elementsFromPoint(e.clientX, e.clientY).map(n => n.closest && n.closest("[data-blk]")).find(n => n && n !== drag.el);
  if (over) { const r = over.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2 || (Math.abs(e.clientY - (r.top + r.height / 2)) < r.height / 4 && e.clientX > r.left + r.width / 2); const ref = after ? over.nextSibling : over; if (ref !== drag.el) over.parentNode.insertBefore(drag.el, ref); }
  if (e.clientY < 90) scrollBy(0, -12); else if (e.clientY > innerHeight - 90) scrollBy(0, 12);
}
function endDrag() {
  if (!drag) return; document.removeEventListener("pointermove", dragMove);
  drag.el.classList.remove("dragging"); const ids = [...$("dash").children].map(n => n.dataset.blk), L = layout(); setLayout(ids.map(id => L.find(x => x.id === id))); drag = null; fillBlocks();
}
$("dash").addEventListener("pointerdown", e => {
  const h = e.target.closest(".handle"); if (!h || !$("dash").classList.contains("editing")) return;
  const el = h.closest("[data-blk]"); drag = {el}; el.classList.add("dragging"); e.preventDefault();
  document.addEventListener("pointermove", dragMove);
  document.addEventListener("pointerup", endDrag, {once: true}); document.addEventListener("pointercancel", endDrag, {once: true});
});

/* ---------- ajustes ---------- */
function renderSettings() {
  const t = themeColors(), tab = UIS.stTab || "int";
  document.querySelectorAll("#stTabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.t === tab));
  document.querySelectorAll("[data-tp]").forEach(p => p.hidden = p.dataset.tp !== tab);
  $("stName").value = UIS.name || "";
  const custom = Object.keys(UIS.custom || {}).length;
  $("stThemes").innerHTML = Object.entries(THEMES).map(([k, v]) => `<button type="button" data-theme="${k}" aria-pressed="${UIS.theme === k && !custom}" title="${v.name}" aria-label="Tema ${v.name}" style="--c:linear-gradient(135deg,${v.pri} 50%,${v.dat} 50%)"></button>`).join("");
  document.querySelectorAll("#stMode button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === UIS.mode));
  ["pri", "sec", "dat", "bg"].forEach(k => $("stC_" + k).value = t[k]);
  $("stFont").value = UIS.font; $("stFs").value = UIS.fs; $("stFsV").textContent = UIS.fs + " %";
  document.querySelectorAll("#stBlk button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === UIS.blk));
  document.querySelectorAll("#stDens button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === UIS.dens));
  document.querySelectorAll("#stRad button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.v === UIS.rad));
  $("stAnim").checked = UIS.anim; $("stSplash").checked = UIS.splash;
  renderDriveCard($("stDrive"));
  const n = Object.keys(DB.projects).length, kb = (localStorage.getItem(DBK) || "").length / 1024;
  $("stLocal").textContent = `${n} proyecto${n === 1 ? "" : "s"} · ${fmt(kb, 0)} KB en el almacenamiento del navegador (más fotos y mapas guardados aparte).`;
}
$("stTabs").onclick = e => { const b = e.target.closest("[data-t]"); if (!b) return; UIS.stTab = b.dataset.t; saveUI(); renderSettings(); };
$("stName").oninput = e => { UIS.name = clip(e.target.value, 60); saveUI(); };
$("stThemes").onclick = e => { const b = e.target.closest("[data-theme]"); if (!b) return; UIS.theme = b.dataset.theme; UIS.custom = {}; if (THEMES[UIS.theme].dark) UIS.mode = "light"; saveUI(); applyUI(); renderSettings(); };
$("stMode").onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; UIS.mode = b.dataset.v; if (UIS.mode !== "light" && THEMES[UIS.theme].dark) UIS.theme = "navy"; saveUI(); applyUI(); renderSettings(); };
["pri", "sec", "dat", "bg"].forEach(k => $("stC_" + k).addEventListener("input", e => { UIS.custom = {...UIS.custom, [k]: e.target.value}; saveUI(); applyUI(); }));
$("stFont").onchange = e => { UIS.font = e.target.value; fontData = null; saveUI(); applyUI(); };
$("stFs").oninput = e => { UIS.fs = +e.target.value; $("stFsV").textContent = UIS.fs + " %"; saveUI(); applyUI(); };
$("stBlk").onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; UIS.blk = b.dataset.v; UIS.layout = layout().map(x => ({...x, size: x.id === "kpi" ? "l" : UIS.blk})); saveUI(); renderSettings(); };
$("stDens").onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; UIS.dens = b.dataset.v; saveUI(); applyUI(); renderSettings(); };
$("stRad").onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; UIS.rad = +b.dataset.v; saveUI(); applyUI(); renderSettings(); };
$("stAnim").onchange = e => { UIS.anim = e.target.checked; saveUI(); applyUI(); };
$("stSplash").onchange = e => { UIS.splash = e.target.checked; saveUI(); };
$("stSave").onclick = () => { saveUI(); toast("Cambios guardados en este dispositivo.", "ok"); };
$("stReset").onclick = () => ask("¿Volver al diseño original (tema Navy, modo claro, Inter, tamaños y panel)?", () => { ["theme", "custom", "font", "fs", "dens", "rad", "anim", "splash", "layout", "mode", "blk"].forEach(k => UIS[k] = JSON.parse(JSON.stringify(UI_DEF[k]))); saveUI(); applyUI(); renderSettings(); });
$("stWipe").onclick = () => ask("¿Borrar TODOS los proyectos, mapas y ajustes de este dispositivo? Lo que esté en Drive no se toca. Descarga antes un respaldo si lo necesitas.", async () => {
  driveSignOut(); localStorage.removeItem(DBK); localStorage.removeItem(UIK); localStorage.setItem(OLDK + "-borrado", "1"); localStorage.removeItem(OLDK);
  try { await caches.delete(TILE_CACHE); await caches.delete("aforos-img"); } catch (e) {}
  location.hash = ""; location.reload();
}, {danger: true, ok: "Borrar todo"});

/* ---------- Drive: tarjeta, indicador y sincronización ---------- */
function renderDriveCard(el) {
  if (IS_ART) { el.innerHTML = `<h2>${ICON("cloud")} Sincronización</h2><p class="sub" style="margin-top:6px">En esta vista dentro de Claude tus proyectos se sincronizan con tu cuenta de Claude entre tus dispositivos. Google Drive y el mapa sin conexión están en la versión instalable.</p>`; return; }
  if (!DRIVE_OK) {
    const why = window.Capacitor ? "En la app Android empaquetada, Google no permite iniciar sesión. Usa la app instalada desde Chrome." : location.protocol !== "https:" ? "Abre la app desde su dirección https (GitHub Pages) para usar Google Drive." : "Falta el ID de cliente de Google en config.js. Sigue la guía de configuración.";
    el.innerHTML = `<h2>${ICON("cloud")} Google Drive</h2><p class="sub" style="margin-top:6px">No disponible aquí. ${esc(why)}</p>`; return;
  }
  if (!G.token) { el.innerHTML = `<h2>${ICON("cloud")} Google Drive</h2><p class="sub" style="margin-top:6px">${UIS.driveLinked ? `La sesión expiró (${esc(UIS.driveHint)}). Vuelve a conectar para seguir sincronizando.` : "Guarda tus proyectos en tu propio Drive, respáldalos y compártelos con otros operadores."}</p><button type="button" class="pri" data-drv="in">${ICON("cloud")} ${UIS.driveLinked ? "Reconectar" : "Conectar Google Drive"}</button>`; return; }
  el.innerHTML = `<h2>${ICON("cloud")} Google Drive</h2><p class="sub" style="margin-top:6px">Conectado como <b>${esc(G.user.displayName)}</b> (${esc(G.user.emailAddress)}). La app solo ve los archivos que crea o que tú eliges.</p><button type="button" class="del" data-drv="out">Cerrar sesión y revocar permiso</button>`;
}
function setSync(s) { G.state = s; renderDriveBadges(); }
function renderDriveBadges() {
  const ch = $("hdSync"), p = P();
  if (IS_ART) { ch.hidden = !(ROUTE.p && ART.coll); ch.dataset.s = ART.state || "ok"; ch.querySelector("span").textContent = ART.state === "err" ? "Sin conexión" : "Sincronizado"; return; }
  ch.hidden = !(DRIVE_OK && ROUTE.p && p && (p.drive || UIS.driveLinked));
  if (ch.hidden) return;
  const s = !G.token ? "auth" : G.state || (p.drive ? "ok" : "off");
  ch.dataset.s = s;
  const ago = p.drive && p.drive.lastSync ? Math.round((now() - p.drive.lastSync) / 1000) : null;
  ch.querySelector("span").textContent = s === "auth" ? "Conectar Drive" : s === "sync" ? "Sincronizando…" : s === "err" ? "Error de Drive" : s === "off" ? (p.drive ? "Sin señal" : "Solo local") : ago !== null ? (ago < 60 ? "Sincronizado" : `Hace ${Math.round(ago / 60)} min`) : "Drive";
  ch.title = G.err || (p.drive && p.drive.by ? `Último cambio en Drive: ${p.drive.by}` : "");
}
$("hdSync").onclick = async () => {
  if (IS_ART) return;
  try { if (!G.token) { await driveSignIn(); toast("Drive conectado.", "ok"); } else if (!P().drive) { go("p/herramientas"); setTimeout(() => $("shCard").scrollIntoView({behavior: "smooth"}), 80); } else { await syncProject(P(), true); toast(G.err || "Sincronizado.", G.err ? "bad" : "ok"); } }
  catch (e) { toast(e.message, "bad"); }
};
setInterval(renderDriveBadges, 20000);
function onRemoteChange() {
  const f = document.activeElement, typing = f && f.closest && f.closest("#head, #vlist, #planCard, #v-proyecto, #v-analisis .grid");
  if (ROUTE.p && !typing) renderView(ROUTE.p); else if (ROUTE.p) { pickList(); }
  if (ROUTE.s === "inicio") renderHome();
}

/* ---------- artefacto de Claude: sincronización con la cuenta ---------- */
const ART = {coll: null, timer: null, state: "ok"};
function artQueue() { if (!ART.coll) return; clearTimeout(ART.timer); ART.timer = setTimeout(artPush, 1500); }
async function artPush() {
  const p = P(); if (!p || !ART.coll) return;
  try { const c = JSON.parse(JSON.stringify(p)); delete c.curAforo; delete c.map; delete c.drive; delete c.aforos.sample; await ART.coll.doc("p_" + p.id).set(c); ART.state = "ok"; }
  catch (e) { ART.state = "err"; }
  renderDriveBadges();
}
async function artInit() {
  if (!IS_ART) return;
  const [db, user] = await Promise.all([window.claude.use("db").catch(() => null), window.claude.use("user").catch(() => null)]);
  if (!db || !user) return;
  const me = await user.id().catch(() => null); if (!me) return;
  ART.coll = db.collection("data/users/" + me);
  let first = true;
  ART.coll.onSnapshot(snap => {
    if (snap.metadata && snap.metadata.fromCache && first) return;
    let changed = false; const old = [];
    snap.docs.forEach(d => {
      if (!d.exists) return;
      if (d.id.startsWith("p_")) { try { const r = cleanProject(d.data()), l = DB.projects[r.id]; if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) { DB.projects[r.id] = l ? mergeProject(l, r) : r; changed = true; } } catch (e) {} }
      else old.push(d);
    });
    if (first) {
      /* datos de la versión anterior (un documento por aforo): se suman al proyecto Batuco una sola vez */
      if (old.length && !DB.artMigrated) {
        let b = DB.projects.pbatuco || Object.values(DB.projects).find(p => p.template === "batuco");
        if (!b) { b = batucoProject(); b.id = "pbatuco"; DB.projects[b.id] = b; }
        old.forEach(d => { const x = d.data(); if (d.id === "_lago") { (x.niveles || []).forEach(n => { if (!b.lago.niveles.find(q => q.id === n.id)) b.lago.niveles.push({...n, updatedAt: n.updatedAt || now()}); }); Object.assign(b.lago.cfg, x.cfg || {}); } else { const c = cleanAforo({...x, id: d.id}); if (c && !b.aforos[c.id]) b.aforos[c.id] = normAforo(c); } });
        if (Object.keys(b.aforos).some(k => k !== "sample")) delete b.aforos.sample;
        DB.artMigrated = true; changed = true; b.updatedAt = now();
        setTimeout(() => { Object.values(DB.projects).forEach(p => { DB.current === p.id ? artPush() : ART.coll.doc("p_" + p.id).set((c => { delete c.curAforo; delete c.map; delete c.drive; delete c.aforos.sample; return c; })(JSON.parse(JSON.stringify(p)))).catch(() => {}); }); }, 500);
      } else Object.values(DB.projects).forEach(p => { if (!snap.docs.find(d => d.id === "p_" + p.id)) { const c = JSON.parse(JSON.stringify(p)); delete c.curAforo; delete c.map; delete c.drive; delete c.aforos.sample; ART.coll.doc("p_" + p.id).set(c).catch(() => {}); } });
      first = false;
    }
    if (changed) { saveDB(); onRemoteChange(); }
    ART.state = "ok"; renderDriveBadges();
  }, () => { ART.state = "err"; renderDriveBadges(); });
}

/* ---------- vistas y arranque ---------- */
function renderView(v) {
  if (v === "resumen") renderDash();
  if (v === "aforo" || v === "resultados") { fullAforo(); if (v === "aforo") drawPlan(); else draw(); }
  if (v === "mapa") renderMap();
  if (v === "analisis") renderAnalisis();
  if (v === "herramientas") { conv(); renderShare(); $("bkDrive").hidden = !DRIVE_OK; $("btnDelAforo").hidden = !cur();
    $("syncTxt").textContent = IS_ART ? "Guardado en este dispositivo y en tu cuenta de Claude." : P().drive ? `Guardado en este dispositivo y en Google Drive${P().drive.lastSync ? ` (última sincronización ${new Date(P().drive.lastSync).toLocaleTimeString("es-CL")})` : ""}.` : "Guardado solo en este dispositivo. Descarga un respaldo o guárdalo en Drive."; }
  if (v === "proyecto") renderProyecto();
}
window.redrawAll = () => { if (MAP) { mapReady = false; MAP.setStyle(mapStyle()); } if (ROUTE.p) renderView(ROUTE.p); else if (ROUTE.s === "inicio") renderHome(); };
(function openLink() {
  const m = /^#\/abrir\/([\w-]{10,80})$/.exec(location.hash); if (!m) return;
  const id = m[1]; history.replaceState(null, "", "#/empezar");
  setTimeout(() => ask("Te compartieron un proyecto en Google Drive. ¿Abrirlo ahora? Google te pedirá elegir el archivo una vez para dar acceso.", async () => {
    try { if (!G.token) await driveSignIn(); const f = await pickFromDrive([id]); if (!f) return; const p = await openFromDrive(f); openProject(p.id); } catch (e) { toast(e.message, "bad"); }
  }, {ok: "Abrir"}), 600);
})();
splash(); route(); artInit();
if (DRIVE_OK && UIS.driveLinked) setSync("auth");

}

if ("serviceWorker" in navigator && location.protocol === "https:" && !window.Capacitor) navigator.serviceWorker.register("sw.js").catch(() => {});
