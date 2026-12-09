(() => {
  "use strict";

  // --- REFERENCE DATA (BEGANG.pdf Table 4.3 & ASTM A416) ---
  const AASHTO_PRESETS = {
    "Type 1": { h: 28, bf: 12, b2: 16, bw: 6, x1: 4, x2: 3, x3: 5, x4: 5, Ac: 276, Ic: 22750, St: 1476, Sb: 1807, ct: 15.41, cb: 12.59, r2: 82, wD: 287 },
    "Type 2": { h: 36, bf: 12, b2: 18, bw: 6, x1: 6, x2: 3, x3: 6, x4: 6, Ac: 369, Ic: 50979, St: 2527, Sb: 3320, ct: 20.17, cb: 15.83, r2: 132, wD: 384 },
    "Type 3": { h: 45, bf: 16, b2: 22, bw: 7, x1: 7, x2: 4.5, x3: 7.5, x4: 7, Ac: 560, Ic: 125390, St: 5070, Sb: 6186, ct: 24.73, cb: 20.27, r2: 224, wD: 583 },
    "Type 4": { h: 54, bf: 20, b2: 26, bw: 8, x1: 8, x2: 6, x3: 9, x4: 8, Ac: 789, Ic: 260741, St: 8908, Sb: 10544, ct: 29.27, cb: 24.73, r2: 330, wD: 822 },
    "Type 5": { h: 63, bf: 42, b2: 28, bw: 8, x1: 5, x2: 7, x3: 10, x4: 8, Ac: 1013, Ic: 521180, St: 16790, Sb: 16307, ct: 31.04, cb: 31.96, r2: 514, wD: 1055 },
    "Type 6": { h: 72, bf: 42, b2: 28, bw: 8, x1: 5, x2: 7, x3: 10, x4: 8, Ac: 1085, Ic: 733320, St: 20587, Sb: 20157, ct: 35.62, cb: 36.38, r2: 676, wD: 1130 }
  };

  const RECT_DEFAULT = { h: 40, bf: 20, b2: 20, bw: 20, x1: 0, x2: 0, x3: 0, x4: 0 };

  const STRANDS = {
    "3/8 in": { d: 0.375, area: 0.085 },
    "7/16 in": { d: 0.4375, area: 0.115 },
    "1/2 in": { d: 0.500, area: 0.153 },
    "0.6 in": { d: 0.600, area: 0.217 }
  };

  // --- DOM & MATH HTML HELPERS ---
  const $ = (id) => document.getElementById(id);
  const fmtInt = (v) => Number.isFinite(v) ? Math.round(v).toLocaleString("en-US") : "-";
  const fmtDec = (v, d = 2) => Number.isFinite(v) ? v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : "-";
  const v = (base, sub = "", sup = "") => `<var>${base}</var>${sub ? `<sub>${sub}</sub>` : ""}${sup ? `<sup>${sup}</sup>` : ""}`;
  const obar = (base, sub = "") => `<span class="overbar"><var>${base}</var></span>${sub ? `<sub>${sub}</sub>` : ""}`;
  const frac = (n, d) => `<span class="frac"><span class="num">${n}</span><span class="den">${d}</span></span>`;
  const rad = (x) => `<span class="rad"><span class="rad-sign">&radic;</span><span class="rad-body">${x}</span></span>`;
  const paren = (inner) => `<span class="paren"><span class="paren-l">(</span><span>${inner}</span><span class="paren-r">)</span></span>`;

  // --- APPLICATION STATE ---
  const state = {
    mode: "nonkomposit", // "nonkomposit" | "komposit"
    preset: "Type 6",
    dimsModified: false,
    dims: { ...AASHTO_PRESETS["Type 6"] },
    compMode: "shored",
    S: 9,
    hf: 7,
    fc_slab: 3000,
    gamma_c: 150,
    L: 150,
    x: 5,
    wSD: 500,
    wL: 1500,
    fc: 11000,
    rfci: 0.70,
    fpu: 280000,
    rfpi: 0.70,
    kft: 6,
    wD0: 1000,
    strand: "0.6 in",
    n: 60,
    ee: 0,
    ec: 30,
    dp: 6,
    aL: 0.35,
    cutRatio: 0,
    manualCut: false
  };

  // --- POLYGONAL SECTION PROPERTY ENGINE ---
  function validateDims(d) {
    if (!(d.h > 4 && d.bf > 0 && d.b2 > 0 && d.bw > 0)) {
      return "Semua dimensi lebar dan tinggi harus bernilai positif.";
    }
    if (d.x1 < 0 || d.x2 < 0 || d.x3 < 0 || d.x4 < 0) {
      return "Tebal segmen x1, x2, x3, x4 tidak boleh negatif.";
    }
    if (d.x1 + d.x2 + d.x3 + d.x4 >= d.h) {
      return "Jumlah x1 + x2 + x3 + x4 harus lebih kecil dari tinggi total h agar tinggi badan > 0.";
    }
    if (d.bw > d.bf || d.bw > d.b2) {
      return "Lebar badan (bw) tidak boleh melebihi lebar flens atas (bf) atau bawah (b2).";
    }
    return null;
  }

  function computeSectionProps(preset, dims, dimsModified, gamma_c) {
    if (!dimsModified && AASHTO_PRESETS[preset]) {
      const p = AASHTO_PRESETS[preset];
      return {
        source: `Tabel 4.3 Standar AASHTO (${preset})`,
        Ac: p.Ac,
        Ic: p.Ic,
        St: p.St,
        Sb: p.Sb,
        ct: p.ct,
        cb: p.cb,
        r2: p.r2,
        kt: p.r2 / p.cb,
        kb: p.r2 / p.ct,
        wD: p.wD,
        h: p.h,
        bf: p.bf,
        b2: p.b2,
        bw: p.bw
      };
    }

    // Exact Simpson integration on piecewise-linear symmetric I-section / rectangle
    const { h, bf, b2, bw, x1, x2, x3, x4 } = dims;
    const segs = [
      [0, x4, b2, b2],
      [x4, x4 + x3, b2, bw],
      [x4 + x3, h - x1 - x2, bw, bw],
      [h - x1 - x2, h - x1, bw, bf],
      [h - x1, h, bf, bf]
    ];
    let Ac = 0;
    let My = 0;
    let Ix0 = 0;
    for (const [y0, y1, w0, w1] of segs) {
      const dy = y1 - y0;
      if (dy <= 1e-9) continue;
      const a = dy * (w0 + w1) * 0.5;
      const my = dy * (w0 * (y0 / 2 + dy / 6) + w1 * (y0 / 2 + dy / 3));
      const ym = (y0 + y1) * 0.5;
      const wm = (w0 + w1) * 0.5;
      const ix0 = (dy / 6) * (w0 * y0 * y0 + 4 * wm * ym * ym + w1 * y1 * y1);
      Ac += a;
      My += my;
      Ix0 += ix0;
    }
    const cb = My / Ac;
    const ct = h - cb;
    const Ic = Ix0 - Ac * cb * cb;
    const St = Ic / ct;
    const Sb = Ic / cb;
    const r2 = Ic / Ac;
    const wD = (Ac / 144) * gamma_c;
    return {
      source: preset === "Rect" ? "Perhitungan Poligonal Persegi (Custom)" : "Perhitungan Poligonal Custom I-Girder",
      Ac, Ic, St, Sb, ct, cb, r2,
      kt: r2 / cb,
      kb: r2 / ct,
      wD, h, bf, b2, bw
    };
  }

  // --- CORE PRESTRESSED ENGINEERING ENGINE ---
  function evaluateDesign(s) {
    const geomErr = validateDims(s.dims);
    if (geomErr) return { error: geomErr };

    const sec = computeSectionProps(s.preset, s.dims, s.dimsModified, s.gamma_c);
    const L_in = s.L * 12;
    const lossPct = 20 + s.x;
    const gamma = (100 - lossPct) / 100;
    const fpi = s.rfpi * s.fpu;
    const fpe = gamma * fpi;

    const fcip = s.rfci * s.fc;
    const fci = -0.60 * fcip;
    const fti_mid = 3 * Math.sqrt(fcip);
    const fti_end = 6 * Math.sqrt(fcip);
    const fc_allow = -0.45 * s.fc;
    const ft_allow = s.kft * Math.sqrt(s.fc);
    const fc_slab_allow = -0.45 * s.fc_slab;

    const wSD_in = s.wSD / 12;
    const wL_in = s.wL / 12;
    const wSDL_in = wSD_in + wL_in;
    const wD0_in = s.wD0 / 12;
    const wD_in = sec.wD / 12;

    const MD0 = wD0_in * L_in * L_in / 8;
    const MSD = wSD_in * L_in * L_in / 8;
    const ML = wL_in * L_in * L_in / 8;
    const MSDL = MSD + ML;

    const MD = wD_in * L_in * L_in / 8;
    const MT = MD + MSDL;

    const St_min = ((1 - gamma) * MD0 + MSDL) / (gamma * fti_mid - fc_allow);
    const Sb_min = ((1 - gamma) * MD0 + MSDL) / (ft_allow - gamma * fci);

    const fbar_ci = fti_mid - (sec.ct / sec.h) * (fti_mid - fci);
    const Pi_est = Math.abs(fbar_ci) * sec.Ac;
    const ee_th = (fti_mid - fbar_ci) * (sec.St / Pi_est);
    const ec_th = ee_th + MD / Pi_est;

    const strandInfo = STRANDS[s.strand] || STRANDS["0.6 in"];
    const A1 = strandInfo.area;
    const n_min = Pi_est / (fpi * A1);
    const Aps = s.n * A1;
    const Pi = fpi * Aps;
    const Pe = fpe * Aps;
    const ec_max = sec.cb - s.dp;

    // Composite calculations
    let comp = null;
    if (s.mode === "komposit") {
      const S_in = s.S * 12;
      const w_slab = (s.hf / 12) * s.S * s.gamma_c; // plf
      const M_slab = (w_slab / 12) * L_in * L_in / 8;
      const b_eff = Math.min(sec.bw + 12 * s.hf, S_in, L_in / 4);
      const n_mod = Math.sqrt(s.fc_slab / s.fc);
      const b_tr = n_mod * b_eff;
      const A_slab_tr = b_tr * s.hf;
      const A_comp = sec.Ac + A_slab_tr;
      const y_bc = (sec.Ac * sec.cb + A_slab_tr * (sec.h + s.hf / 2)) / A_comp;
      const y_tc = (sec.h + s.hf) - y_bc;
      const I_comp = sec.Ic + sec.Ac * Math.pow(y_bc - sec.cb, 2) + (b_tr * Math.pow(s.hf, 3)) / 12 + A_slab_tr * Math.pow(sec.h + s.hf / 2 - y_bc, 2);
      const S_cb = I_comp / y_bc;
      const S_ct = I_comp / (sec.h - y_bc);
      const S_ts = I_comp / y_tc;
      const S_bs = I_comp / (y_tc - s.hf);
      const isShored = s.compMode === "shored";
      const M_pre = isShored ? MD : MD + M_slab;
      const M_comp = isShored ? M_slab + MSD + ML : MSD + ML;
      comp = { S_in, w_slab, M_slab, b_eff, n_mod, b_tr, A_slab_tr, A_comp, y_bc, y_tc, I_comp, S_cb, S_ct, S_ts, S_bs, M_pre, M_comp, isShored };
    }

    const mkCheck = (id, title, sym, sub, val, compLim, tensLim, compName, tensName) => {
      const isComp = val < 0;
      const label = isComp ? compName : tensName;
      const lim = isComp ? Math.abs(compLim) : (tensLim === 0 ? 0 : Math.abs(tensLim));
      const ok = isComp ? Math.abs(val) <= lim : (tensLim === 0 ? val <= 0 : val <= lim);
      return { id, title, sym, sub, val, absVal: Math.abs(val), lim, label, ok };
    };

    const checks = [];
    if (s.mode === "nonkomposit") {
      const ft_mt = -(Pi / sec.Ac) * (1 - (s.ec * sec.ct) / sec.r2) - MD / sec.St;
      const fb_mt = -(Pi / sec.Ac) * (1 + (s.ec * sec.cb) / sec.r2) + MD / sec.Sb;
      const ft_ms = -(Pe / sec.Ac) * (1 - (s.ec * sec.ct) / sec.r2) - MT / sec.St;
      const fb_ms = -(Pe / sec.Ac) * (1 + (s.ec * sec.cb) / sec.r2) + MT / sec.Sb;
      const ft_et = -(Pi / sec.Ac) * (1 - (s.ee * sec.ct) / sec.r2);
      const fb_et = -(Pi / sec.Ac) * (1 + (s.ee * sec.cb) / sec.r2);
      const ft_es = -(Pe / sec.Ac) * (1 - (s.ee * sec.ct) / sec.r2);
      const fb_es = -(Pe / sec.Ac) * (1 + (s.ee * sec.cb) / sec.r2);

      const symMidT = (Psub, Msub) => `&minus;${frac(v("P", Psub), v("A", "c"))} ${paren(`1 &minus; ${frac(`${v("e", "c")} &middot; ${v("c", "t")}`, v("r", "", "2"))}`)} &minus; ${frac(v("M", Msub), v("S", "t"))}`;
      const symMidB = (Psub, Msub) => `&minus;${frac(v("P", Psub), v("A", "c"))} ${paren(`1 + ${frac(`${v("e", "c")} &middot; ${v("c", "b")}`, v("r", "", "2"))}`)} + ${frac(v("M", Msub), v("S", "b"))}`;
      const symEndT = (Psub) => `&minus;${frac(v("P", Psub), v("A", "c"))} ${paren(`1 &minus; ${frac(`${v("e", "e")} &middot; ${v("c", "t")}`, v("r", "", "2"))}`)}`;
      const symEndB = (Psub) => `&minus;${frac(v("P", Psub), v("A", "c"))} ${paren(`1 + ${frac(`${v("e", "e")} &middot; ${v("c", "b")}`, v("r", "", "2"))}`)}`;
      const subMidT = (Pval, eVal, Mval) => `&minus;${frac(fmtInt(Pval), fmtDec(sec.Ac,1))} ${paren(`1 &minus; ${frac(`${eVal} &times; ${fmtDec(sec.ct)}`, fmtDec(sec.r2,1))}`)} &minus; ${frac(fmtInt(Mval), fmtDec(sec.St,0))}`;
      const subMidB = (Pval, eVal, Mval) => `&minus;${frac(fmtInt(Pval), fmtDec(sec.Ac,1))} ${paren(`1 + ${frac(`${eVal} &times; ${fmtDec(sec.cb)}`, fmtDec(sec.r2,1))}`)} + ${frac(fmtInt(Mval), fmtDec(sec.Sb,0))}`;
      const subEndT = (Pval, eVal) => `&minus;${frac(fmtInt(Pval), fmtDec(sec.Ac,1))} ${paren(`1 &minus; ${frac(`${eVal} &times; ${fmtDec(sec.ct)}`, fmtDec(sec.r2,1))}`)}`;
      const subEndB = (Pval, eVal) => `&minus;${frac(fmtInt(Pval), fmtDec(sec.Ac,1))} ${paren(`1 + ${frac(`${eVal} &times; ${fmtDec(sec.cb)}`, fmtDec(sec.r2,1))}`)}`;

      checks.push(
        mkCheck("6.1", "Tengah Bentang (Transfer, Serat Atas)", symMidT("i", "D"), subMidT(Pi, s.ec, MD), ft_mt, fci, fti_mid, "f<sub>ci</sub>", "f<sub>ti</sub>"),
        mkCheck("6.2", "Tengah Bentang (Transfer, Serat Bawah)", symMidB("i", "D"), subMidB(Pi, s.ec, MD), fb_mt, fci, fti_mid, "f<sub>ci</sub>", "f<sub>ti</sub>"),
        mkCheck("6.3", "Tengah Bentang (Layan, Serat Atas)", symMidT("e", "T"), subMidT(Pe, s.ec, MT), ft_ms, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>"),
        mkCheck("6.4", "Tengah Bentang (Layan, Serat Bawah)", symMidB("e", "T"), subMidB(Pe, s.ec, MT), fb_ms, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>"),
        mkCheck("6.5", "Tumpuan (Transfer, Serat Atas)", symEndT("i"), subEndT(Pi, s.ee), ft_et, fci, fti_end, "f<sub>ci</sub>", "f<sub>ti</sub>"),
        mkCheck("6.6", "Tumpuan (Transfer, Serat Bawah)", symEndB("i"), subEndB(Pi, s.ee), fb_et, fci, fti_end, "f<sub>ci</sub>", "f<sub>ti</sub>"),
        mkCheck("6.7", "Tumpuan (Layan, Serat Atas)", symEndT("e"), subEndT(Pe, s.ee), ft_es, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>"),
        mkCheck("6.8", "Tumpuan (Layan, Serat Bawah)", symEndB("e"), subEndB(Pe, s.ee), fb_es, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>")
      );
    } else {
      const ft_tr = -(Pi / sec.Ac) * (1 - (s.ec * sec.ct) / sec.r2) - MD / sec.St;
      const fb_tr = -(Pi / sec.Ac) * (1 + (s.ec * sec.cb) / sec.r2) + MD / sec.Sb;
      const ft_et = -(Pi / sec.Ac) * (1 - (s.ee * sec.ct) / sec.r2);
      const fb_et = -(Pi / sec.Ac) * (1 + (s.ee * sec.cb) / sec.r2);
      const ft_pre = -(Pe / sec.Ac) * (1 - (s.ec * sec.ct) / sec.r2) - comp.M_pre / sec.St;
      const fb_pre = -(Pe / sec.Ac) * (1 + (s.ec * sec.cb) / sec.r2) + comp.M_pre / sec.Sb;
      const ft_beam = ft_pre - comp.M_comp / comp.S_ct;
      const fb_beam = fb_pre + comp.M_comp / comp.S_cb;
      const ft_slab = -comp.n_mod * (comp.M_comp / comp.S_ts);
      const fb_slab = -comp.n_mod * (comp.M_comp / comp.S_bs);
      const ft_es = -(Pe / sec.Ac) * (1 - (s.ee * sec.ct) / sec.r2);
      const fb_es = -(Pe / sec.Ac) * (1 + (s.ee * sec.cb) / sec.r2);

      const symMidT = (Psub, Msub) => `&minus;${frac(v("P", Psub), v("A", "c"))} ${paren(`1 &minus; ${frac(`${v("e", "c")} &middot; ${v("c", "t")}`, v("r", "", "2"))}`)} &minus; ${frac(v("M", Msub), v("S", "t"))}`;
      const symMidB = (Psub, Msub) => `&minus;${frac(v("P", Psub), v("A", "c"))} ${paren(`1 + ${frac(`${v("e", "c")} &middot; ${v("c", "b")}`, v("r", "", "2"))}`)} + ${frac(v("M", Msub), v("S", "b"))}`;
      const symEndT = (Psub) => `&minus;${frac(v("P", Psub), v("A", "c"))} ${paren(`1 &minus; ${frac(`${v("e", "e")} &middot; ${v("c", "t")}`, v("r", "", "2"))}`)}`;
      const symEndB = (Psub) => `&minus;${frac(v("P", Psub), v("A", "c"))} ${paren(`1 + ${frac(`${v("e", "e")} &middot; ${v("c", "b")}`, v("r", "", "2"))}`)}`;
      const subMidT = (Pval, eVal, Mval) => `&minus;${frac(fmtInt(Pval), fmtDec(sec.Ac,1))} ${paren(`1 &minus; ${frac(`${eVal} &times; ${fmtDec(sec.ct)}`, fmtDec(sec.r2,1))}`)} &minus; ${frac(fmtInt(Mval), fmtDec(sec.St,0))}`;
      const subMidB = (Pval, eVal, Mval) => `&minus;${frac(fmtInt(Pval), fmtDec(sec.Ac,1))} ${paren(`1 + ${frac(`${eVal} &times; ${fmtDec(sec.cb)}`, fmtDec(sec.r2,1))}`)} + ${frac(fmtInt(Mval), fmtDec(sec.Sb,0))}`;
      const subEndT = (Pval, eVal) => `&minus;${frac(fmtInt(Pval), fmtDec(sec.Ac,1))} ${paren(`1 &minus; ${frac(`${eVal} &times; ${fmtDec(sec.ct)}`, fmtDec(sec.r2,1))}`)}`;
      const subEndB = (Pval, eVal) => `&minus;${frac(fmtInt(Pval), fmtDec(sec.Ac,1))} ${paren(`1 + ${frac(`${eVal} &times; ${fmtDec(sec.cb)}`, fmtDec(sec.r2,1))}`)}`;

      checks.push(
        mkCheck("6.1", "Tahap 1 Transfer Tengah (Atas Balok)", symMidT("i", "D"), subMidT(Pi, s.ec, MD), ft_tr, fci, fti_mid, "f<sub>ci</sub>", "f<sub>ti</sub>"),
        mkCheck("6.2", "Tahap 1 Transfer Tengah (Bawah Balok)", symMidB("i", "D"), subMidB(Pi, s.ec, MD), fb_tr, fci, fti_mid, "f<sub>ci</sub>", "f<sub>ti</sub>"),
        mkCheck("6.3", "Tahap 1 Transfer Tumpuan (Atas)", symEndT("i"), subEndT(Pi, s.ee), ft_et, fci, fti_end, "f<sub>ci</sub>", "f<sub>ti</sub>"),
        mkCheck("6.4", "Tahap 1 Transfer Tumpuan (Bawah)", symEndB("i"), subEndB(Pi, s.ee), fb_et, fci, fti_end, "f<sub>ci</sub>", "f<sub>ti</sub>"),
        mkCheck("6.5", "Tahap 2 Pra-Komposit (Atas Balok)", symMidT("e", "pre"), subMidT(Pe, s.ec, comp.M_pre), ft_pre, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>"),
        mkCheck("6.6", "Tahap 2 Pra-Komposit (Bawah Balok)", symMidB("e", "pre"), subMidB(Pe, s.ec, comp.M_pre), fb_pre, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>"),
        mkCheck("6.7", "Tahap 3 Layan Komposit (Atas Balok A-A)", `${v("f", "t,sblm")} &minus; ${frac(v("M", "comp"), v("S", "ct"))}`, `${fmtDec(ft_pre)} &minus; ${frac(fmtInt(comp.M_comp), fmtDec(comp.S_ct,1))}`, ft_beam, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>"),
        mkCheck("6.8", "Tahap 3 Layan Komposit (Bawah Balok)", `${v("f", "b,sblm")} + ${frac(v("M", "comp"), v("S", "cb"))}`, `${fmtDec(fb_pre)} + ${frac(fmtInt(comp.M_comp), fmtDec(comp.S_cb,1))}`, fb_beam, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>"),
        mkCheck("6.9", "Tahap 3 Layan Komposit (Puncak Pelat B-B)", `&minus;<var>n</var> &middot; ${frac(v("M", "comp"), v("S", "top,pelat"))}`, `&minus;${fmtDec(comp.n_mod,4)} &times; ${frac(fmtInt(comp.M_comp), fmtDec(comp.S_ts,1))}`, ft_slab, fc_slab_allow, 0, "f<sub>c,pelat</sub>", "Tarik Pelat"),
        mkCheck("6.10", "Tahap 3 Layan Komposit (Bawah Pelat A-A)", `&minus;<var>n</var> &middot; ${frac(v("M", "comp"), v("S", "bot,pelat"))}`, `&minus;${fmtDec(comp.n_mod,4)} &times; ${frac(fmtInt(comp.M_comp), fmtDec(comp.S_bs,1))}`, fb_slab, fc_slab_allow, 0, "f<sub>c,pelat</sub>", "Tarik Pelat"),
        mkCheck("6.11", "Tahap 3 Layan Tumpuan (Atas)", symEndT("e"), subEndT(Pe, s.ee), ft_es, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>"),
        mkCheck("6.12", "Tahap 3 Layan Tumpuan (Bawah)", symEndB("e"), subEndB(Pe, s.ee), fb_es, fc_allow, ft_allow, "f<sub>c</sub>", "f<sub>t</sub>")
      );
    }

    const passCount = checks.filter((c) => c.ok).length;
    const ecOk = s.ec <= ec_max && s.ec >= -sec.ct + s.dp;
    const modOk = sec.St >= St_min && sec.Sb >= Sb_min;

    return {
      sec, L_in, lossPct, gamma, fpi, fpe, fcip, fci, fti_mid, fti_end,
      fc_allow, ft_allow, fc_slab_allow, MD0, MSD, ML, MSDL, MD, MT,
      St_min, Sb_min, fbar_ci, Pi_est, ee_th, ec_th, A1, n_min, Aps, Pi, Pe, ec_max,
      comp, checks, passCount, totalChecks: checks.length, ecOk, modOk
    };
  }

  // --- AUTO-SOLVER: CARI KOMBINASI AMAN ---
  function runAutoSolver() {
    const msgEl = $("solverStatus");
    msgEl.classList.remove("hidden");

    const baseRes = evaluateDesign(state);
    if (baseRes.error) {
      msgEl.textContent = "Perbaiki geometri penampang terlebih dahulu: " + baseRes.error;
      return;
    }

    const ecLim = Math.floor(baseRes.sec.cb - state.dp);
    const nStart = Math.max(4, Math.floor(baseRes.n_min * 0.7));
    const nEnd = Math.min(120, Math.ceil(baseRes.n_min * 1.8) + 12);

    let best = null;
    for (let nTry = nStart; nTry <= nEnd; nTry++) {
      for (let ecTry = ecLim; ecTry >= Math.max(2, Math.floor(ecLim * 0.4)); ecTry -= 0.5) {
        for (const eeTry of [0, 4, 6, 8, 10, 12]) {
          if (eeTry > ecLim) continue;
          const trial = { ...state, n: nTry, ec: ecTry, ee: eeTry };
          const r = evaluateDesign(trial);
          if (r.passCount === r.totalChecks && r.ecOk) {
            best = { n: nTry, ec: ecTry, ee: eeTry, r };
            break;
          }
        }
        if (best) break;
      }
      if (best) break;
    }

    if (best) {
      state.n = best.n;
      state.ec = best.ec;
      state.ee = best.ee;
      syncInputsFromState();
      updateAll();
      msgEl.textContent = `Ditemukan kombinasi AMAN (${best.r.passCount}/${best.r.totalChecks}): n = ${best.n} strand (${state.strand}), ec = ${best.ec} in, ee = ${best.ee} in.`;
    } else {
      msgEl.textContent = `Tidak ditemukan (n, ec, ee) yang lolos semua kontrol pada profil ${state.preset} dan f'c = ${fmtInt(state.fc)} psi. Naikkan f'c atau pilih profil AASHTO lebih besar (lihat tabel Auto-Cek di bawah).`;
    }
  }

  // --- HARPED TENDON PROFILE HELPER ---
  function harpedEcc(frac, ee, ec, aL) {
    if (frac < aL) return ee + (ec - ee) * (frac / aL);
    if (frac > 1 - aL) return ee + (ec - ee) * ((1 - frac) / aL);
    return ec;
  }

  // --- SVG RENDERING HELPERS ---
  function buildGirderPolygonPoints(dims, mapX, mapY) {
    const { h, bf, b2, bw, x1, x2, x3, x4 } = dims;
    const pts = [
      [-b2 / 2, 0],
      [b2 / 2, 0],
      [b2 / 2, x4],
      [bw / 2, x4 + x3],
      [bw / 2, h - x1 - x2],
      [bf / 2, h - x1],
      [bf / 2, h],
      [-bf / 2, h],
      [-bf / 2, h - x1],
      [-bw / 2, h - x1 - x2],
      [-bw / 2, x4 + x3],
      [-b2 / 2, x4]
    ];
    return pts.map(([x, y]) => `${mapX(x).toFixed(1)},${mapY(y).toFixed(1)}`).join(" ");
  }

  function renderCrossSectionSVG(svgEl, res, ecc, titleTag) {
    if (res.error) {
      svgEl.innerHTML = `<text x="180" y="160" text-anchor="middle" fill="#B91C1C" font-size="13">${res.error}</text>`;
      return;
    }
    const { sec, comp } = res;
    const d = state.dims;
    const isComp = state.mode === "komposit" && comp;
    const totalH = isComp ? sec.h + state.hf : sec.h;
    const maxW = isComp ? Math.max(d.bf, d.b2, Math.min(comp.b_eff, d.bf * 1.9)) : Math.max(d.bf, d.b2);

    const W = 360, H = 320;
    const padL = 74, padR = 78, padT = 26, padB = 34;
    const scale = Math.min((W - padL - padR) / maxW, (H - padT - padB) / totalH);
    const cx = padL + (W - padL - padR) / 2;
    const baseY = H - padB;
    const mapX = (x) => cx + x * scale;
    const mapY = (y) => baseY - y * scale;

    const poly = buildGirderPolygonPoints(d, mapX, mapY);
    const yCgc = mapY(sec.cb);
    const yKernTop = mapY(sec.cb + sec.kt);
    const yKernBot = mapY(sec.cb - sec.kb);
    const yCgsVal = sec.cb - ecc;
    const yCgs = mapY(yCgsVal);
    const yCover = mapY(state.dp);

    let slabMarkup = "";
    let compLineMarkup = "";
    if (isComp) {
      const slabDrawW = Math.min(comp.b_eff, d.bf * 1.85);
      const sx = mapX(-slabDrawW / 2);
      const sy = mapY(sec.h + state.hf);
      const sw = slabDrawW * scale;
      const sh = state.hf * scale;
      slabMarkup = `<rect x="${sx.toFixed(1)}" y="${sy.toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" fill="var(--surface-alt)" stroke="var(--navy)" stroke-width="1.5"/>
        <text x="${cx.toFixed(1)}" y="${(sy + sh / 2 + 3).toFixed(1)}" text-anchor="middle" font-size="10" fill="var(--navy)" font-weight="600">Pelat hf=${state.hf} in</text>`;
      const yComp = mapY(comp.y_bc);
      compLineMarkup = `<line x1="${(cx - maxW * scale * 0.55).toFixed(1)}" y1="${yComp.toFixed(1)}" x2="${(cx + maxW * scale * 0.55).toFixed(1)}" y2="${yComp.toFixed(1)}" stroke="var(--navy)" stroke-width="1.2" stroke-dasharray="5,3"/>
        <text x="${(cx + maxW * scale * 0.57).toFixed(1)}" y="${(yComp + 3).toFixed(1)}" font-size="9.5" fill="var(--navy)" font-weight="700">c.g.comp (${fmtDec(comp.y_bc,1)}")</text>`;
    }

    const leftDimX = cx - (maxW * scale) / 2 - 14;
    const rightAnnX = cx + (maxW * scale) / 2 + 12;
    const labelOverlap = Math.abs(yCgs - yCgc) < 14;
    const labelMarkup = labelOverlap
      ? `<text x="${rightAnnX.toFixed(1)}" y="${(yCgc - 5).toFixed(1)}" font-size="9.5" fill="var(--ink-soft)" font-weight="600">c.g.c (cb=${fmtDec(sec.cb,1)}")</text>
         <text x="${rightAnnX.toFixed(1)}" y="${(yCgs + 9).toFixed(1)}" font-size="10" fill="var(--accent)" font-weight="700">c.g.s (y=${fmtDec(yCgsVal,1)}")</text>`
      : `<text x="${rightAnnX.toFixed(1)}" y="${(yCgc + 3).toFixed(1)}" font-size="9.5" fill="var(--ink-soft)" font-weight="600">c.g.c (cb=${fmtDec(sec.cb,1)}")</text>
         <text x="${rightAnnX.toFixed(1)}" y="${(yCgs + 3).toFixed(1)}" font-size="10" fill="var(--accent)" font-weight="700">c.g.s (y=${fmtDec(yCgsVal,1)}")</text>`;

    svgEl.innerHTML = `
      <rect x="0" y="0" width="${W}" height="${H}" fill="var(--surface)" rx="6"/>
      ${slabMarkup}
      <polygon points="${poly}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.8"/>
      <!-- Kern Band -->
      <rect x="${(cx - (d.bw * scale) / 2).toFixed(1)}" y="${yKernTop.toFixed(1)}" width="${(d.bw * scale).toFixed(1)}" height="${Math.max(1, yKernBot - yKernTop).toFixed(1)}" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1" stroke-dasharray="3,2" opacity="0.85"/>
      <!-- c.g.c line -->
      <line x1="${(cx - (maxW * scale) * 0.52).toFixed(1)}" y1="${yCgc.toFixed(1)}" x2="${(cx + (maxW * scale) * 0.52).toFixed(1)}" y2="${yCgc.toFixed(1)}" stroke="var(--ink-soft)" stroke-width="1.2" stroke-dasharray="5,3"/>
      ${compLineMarkup}
      <!-- d' cover limit -->
      <line x1="${(cx - (d.b2 * scale) / 2).toFixed(1)}" y1="${yCover.toFixed(1)}" x2="${(cx + (d.b2 * scale) / 2).toFixed(1)}" y2="${yCover.toFixed(1)}" stroke="var(--fail)" stroke-width="1" stroke-dasharray="2,2"/>
      <!-- Tendon dot (c.g.s) -->
      <circle cx="${cx.toFixed(1)}" cy="${yCgs.toFixed(1)}" r="5.5" fill="var(--accent)" stroke="#fff" stroke-width="1.5"/>
      <!-- Eccentricity dimension arrow -->
      <line x1="${(cx + 16).toFixed(1)}" y1="${yCgc.toFixed(1)}" x2="${(cx + 16).toFixed(1)}" y2="${yCgs.toFixed(1)}" stroke="var(--accent)" stroke-width="1.6"/>
      <!-- Total beam height dimension on left -->
      <line x1="${leftDimX.toFixed(1)}" y1="${mapY(0).toFixed(1)}" x2="${leftDimX.toFixed(1)}" y2="${mapY(sec.h).toFixed(1)}" stroke="var(--ink-soft)" stroke-width="1"/>
      <line x1="${(leftDimX - 4).toFixed(1)}" y1="${mapY(0).toFixed(1)}" x2="${(leftDimX + 4).toFixed(1)}" y2="${mapY(0).toFixed(1)}" stroke="var(--ink-soft)" stroke-width="1"/>
      <line x1="${(leftDimX - 4).toFixed(1)}" y1="${mapY(sec.h).toFixed(1)}" x2="${(leftDimX + 4).toFixed(1)}" y2="${mapY(sec.h).toFixed(1)}" stroke="var(--ink-soft)" stroke-width="1"/>
      <text x="${(leftDimX - 6).toFixed(1)}" y="${((mapY(0) + mapY(sec.h)) / 2 + 3).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--ink)" font-weight="700">h=${fmtDec(sec.h,1)}"</text>

      <!-- Labels on right -->
      ${labelMarkup}
      <text x="${cx.toFixed(1)}" y="${(H - 10).toFixed(1)}" text-anchor="middle" font-size="10.5" fill="var(--ink)" font-weight="700">${titleTag}: e = ${fmtDec(ecc,2)} in | b2 = ${d.b2} in | bf = ${d.bf} in</text>
    `;
  }

  function renderLongitudinalSVG(svgEl, res, cutFrac) {
    if (res.error) { svgEl.innerHTML = ""; return; }
    const { sec } = res;
    const W = 760, H = 250;
    const padL = 64, padR = 32, padT = 26, padB = 40;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const mapX = (frac) => padL + frac * plotW;
    const mapY = (yIn) => padT + plotH - (yIn / sec.h) * plotH;

    const yTop = mapY(sec.h);
    const yBot = mapY(0);
    const yCgc = mapY(sec.cb);
    const yKernT = mapY(sec.cb + sec.kt);
    const yKernB = mapY(sec.cb - sec.kb);

    const p0 = [mapX(0), mapY(sec.cb - state.ee)];
    const p1 = [mapX(state.aL), mapY(sec.cb - state.ec)];
    const p2 = [mapX(1 - state.aL), mapY(sec.cb - state.ec)];
    const p3 = [mapX(1), mapY(sec.cb - state.ee)];
    const cutX = mapX(cutFrac);
    const cutE = harpedEcc(cutFrac, state.ee, state.ec, state.aL);
    const cutY = mapY(sec.cb - cutE);

    svgEl.innerHTML = `
      <rect x="0" y="0" width="${W}" height="${H}" fill="var(--surface)" rx="6"/>
      <!-- Beam outline -->
      <rect x="${padL}" y="${yTop}" width="${plotW}" height="${yBot - yTop}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.6"/>
      <!-- Kern zone -->
      <rect x="${padL}" y="${yKernT}" width="${plotW}" height="${Math.max(1, yKernB - yKernT)}" fill="var(--warn-bg)" opacity="0.75"/>
      <line x1="${padL}" y1="${yKernT}" x2="${padL + plotW}" y2="${yKernT}" stroke="var(--warn)" stroke-width="1" stroke-dasharray="4,3"/>
      <line x1="${padL}" y1="${yKernB}" x2="${padL + plotW}" y2="${yKernB}" stroke="var(--warn)" stroke-width="1" stroke-dasharray="4,3"/>
      <!-- cgc -->
      <line x1="${padL}" y1="${yCgc}" x2="${padL + plotW}" y2="${yCgc}" stroke="var(--ink-soft)" stroke-width="1.2" stroke-dasharray="6,3"/>
      <!-- Harped tendon -->
      <polyline points="${p0[0].toFixed(1)},${p0[1].toFixed(1)} ${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p3[0].toFixed(1)},${p3[1].toFixed(1)}" fill="none" stroke="var(--accent)" stroke-width="3"/>
      <circle cx="${p0[0].toFixed(1)}" cy="${p0[1].toFixed(1)}" r="4" fill="var(--accent)"/>
      <circle cx="${p1[0].toFixed(1)}" cy="${p1[1].toFixed(1)}" r="4" fill="var(--accent)"/>
      <circle cx="${p2[0].toFixed(1)}" cy="${p2[1].toFixed(1)}" r="4" fill="var(--accent)"/>
      <circle cx="${p3[0].toFixed(1)}" cy="${p3[1].toFixed(1)}" r="4" fill="var(--accent)"/>
      <!-- Cut indicator -->
      <line x1="${cutX.toFixed(1)}" y1="${yTop - 8}" x2="${cutX.toFixed(1)}" y2="${yBot + 8}" stroke="var(--navy)" stroke-width="1.8" stroke-dasharray="4,2"/>
      <circle cx="${cutX.toFixed(1)}" cy="${cutY.toFixed(1)}" r="5.5" fill="var(--navy)" stroke="#fff" stroke-width="1.5"/>
      <!-- Supports -->
      <polygon points="${padL - 8},${yBot + 14} ${padL + 8},${yBot + 14} ${padL},${yBot}" fill="var(--ink)"/>
      <polygon points="${padL + plotW - 8},${yBot + 14} ${padL + plotW + 8},${yBot + 14} ${padL + plotW},${yBot}" fill="var(--ink)"/>
      <!-- Axis labels -->
      <text x="${padL - 8}" y="${yTop + 4}" text-anchor="end" font-size="10" fill="var(--ink)">${fmtDec(sec.h,0)}"</text>
      <text x="${padL - 8}" y="${yCgc + 4}" text-anchor="end" font-size="9.5" fill="var(--ink-soft)">cgc</text>
      <text x="${padL - 8}" y="${yBot + 4}" text-anchor="end" font-size="10" fill="var(--ink)">0"</text>
      <text x="${padL}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--ink-soft)">0 ft</text>
      <text x="${mapX(state.aL)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--ink-soft)">${fmtDec(state.aL * state.L, 1)} ft</text>
      <text x="${mapX(0.5)}" y="${H - 8}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--ink)">${fmtDec(0.5 * state.L, 1)} ft (Mid)</text>
      <text x="${mapX(1 - state.aL)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--ink-soft)">${fmtDec((1 - state.aL) * state.L, 1)} ft</text>
      <text x="${mapX(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--ink-soft)">${fmtDec(state.L, 1)} ft</text>
      <text x="${mapX(0.5)}" y="16" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--accent)">ee = ${state.ee} in | ec = ${state.ec} in | Titik Belok a/L = ${state.aL}</text>
    `;
  }

  function renderStressSVG(svgEl, res) {
    if (res.error) { svgEl.innerHTML = ""; return; }
    const W = 760, H = 230;
    const isComp = state.mode === "komposit";

    // Midspan Transfer & Service stresses
    let trTop, trBot, svTop, svBot, slabTop = null, slabBot = null;
    if (!isComp) {
      trTop = res.checks[0].val;
      trBot = res.checks[1].val;
      svTop = res.checks[2].val;
      svBot = res.checks[3].val;
    } else {
      trTop = res.checks[0].val;
      trBot = res.checks[1].val;
      svTop = res.checks[6].val;
      svBot = res.checks[7].val;
      slabTop = res.checks[8].val;
      slabBot = res.checks[9].val;
    }

    const maxMag = Math.max(500, Math.abs(trTop), Math.abs(trBot), Math.abs(svTop), Math.abs(svBot), Math.abs(slabTop || 0));
    const drawDiagram = (xCenter, title, topVal, botVal, sTop, sBot) => {
      const yT = 44, yB = 196, spanW = 120;
      const toX = (v) => xCenter + (v / maxMag) * spanW;
      const yIf = isComp ? 76 : yT;
      let slabPoly = "";
      if (isComp && sTop !== null) {
        slabPoly = `<polygon points="${xCenter},${yT} ${toX(sTop).toFixed(1)},${yT} ${toX(sBot).toFixed(1)},${yIf} ${xCenter},${yIf}" fill="var(--warn-bg)" stroke="var(--warn)" stroke-width="1.4" opacity="0.85"/>
          <text x="${(toX(sTop) - 5).toFixed(1)}" y="${yT + 11}" text-anchor="end" font-size="9.5" font-weight="700" fill="var(--warn)">Pelat: ${fmtDec(sTop,0)} psi</text>`;
      }
      const beamTopY = isComp ? yIf : yT;
      return `
        <text x="${xCenter}" y="22" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink)">${title}</text>
        <text x="${xCenter - 12}" y="36" text-anchor="end" font-size="9.5" fill="var(--navy)" font-weight="600">Tekan (-)</text>
        <text x="${xCenter + 12}" y="36" text-anchor="start" font-size="9.5" fill="var(--fail)" font-weight="600">Tarik (+)</text>
        ${slabPoly}
        <polygon points="${xCenter},${beamTopY} ${toX(topVal).toFixed(1)},${beamTopY} ${toX(botVal).toFixed(1)},${yB} ${xCenter},${yB}" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="1.6"/>
        <line x1="${xCenter}" y1="${yT - 4}" x2="${xCenter}" y2="${yB + 6}" stroke="var(--ink)" stroke-width="1.5"/>
        <text x="${(toX(topVal) + (topVal < 0 ? -6 : 6)).toFixed(1)}" y="${beamTopY + 14}" text-anchor="${topVal < 0 ? "end" : "start"}" font-size="10" font-weight="700" fill="var(--ink)">Atas: ${fmtDec(topVal,1)} psi</text>
        <text x="${(toX(botVal) + (botVal < 0 ? -6 : 6)).toFixed(1)}" y="${yB - 4}" text-anchor="${botVal < 0 ? "end" : "start"}" font-size="10" font-weight="700" fill="var(--ink)">Bawah: ${fmtDec(botVal,1)} psi</text>
      `;
    };

    svgEl.innerHTML = `
      <rect x="0" y="0" width="${W}" height="${H}" fill="var(--surface)" rx="6"/>
      ${drawDiagram(200, "Tahap Transfer (Pi + MD)", trTop, trBot, null, null)}
      <line x1="380" y1="18" x2="380" y2="212" stroke="var(--border)" stroke-dasharray="4,3"/>
      ${drawDiagram(560, isComp ? "Tahap Layan Komposit Akhir" : "Tahap Layan Total (Pe + MT)", svTop, svBot, slabTop, slabBot)}
    `;
  }

  function renderCutawayHero(res) {
    const svgEl = $("svgCutaway");
    if (res.error) return;
    const { sec } = res;
    const d = state.dims;
    const frac = state.cutRatio;
    const ecc = harpedEcc(frac, state.ee, state.ec, state.aL);
    const xFt = frac * state.L;
    const xIn = xFt * 12;
    const wTotIn = state.mode === "komposit"
      ? (sec.wD + res.comp.w_slab + state.wSD + state.wL) / 12
      : (sec.wD + state.wSD + state.wL) / 12;
    const Mx = (wTotIn / 2) * xIn * (res.L_in - xIn);

    $("cutPosVal").textContent = `x = ${fmtDec(xFt, 1)} ft (${Math.round(frac * 100)}%)`;
    $("cutEccVal").textContent = `${fmtDec(ecc, 2)} in`;
    $("cutMomVal").textContent = `${fmtInt(Mx)} lb.in`;
    $("cutSliderReadout").textContent = `${fmtDec(frac, 2)} L`;

    // Left: half-span to full-span beam elevation (0..380) | Right: live cut section (400..625)
    const W = 640, H = 330;
    const bx0 = 42, bx1 = 368, byTop = 70, byBot = 250;
    const mapBX = (f) => bx0 + f * (bx1 - bx0);
    const mapBY = (y) => byBot - (y / sec.h) * (byBot - byTop);
    const p0 = [mapBX(0), mapBY(sec.cb - state.ee)];
    const p1 = [mapBX(state.aL), mapBY(sec.cb - state.ec)];
    const p2 = [mapBX(1 - state.aL), mapBY(sec.cb - state.ec)];
    const p3 = [mapBX(1), mapBY(sec.cb - state.ee)];
    const cutBX = mapBX(frac);
    const cutBY = mapBY(sec.cb - ecc);
    const cutAnchor = frac < 0.16 ? "start" : (frac > 0.84 ? "end" : "middle");

    // Right live cross-section
    const maxW = Math.max(d.bf, d.b2);
    const secScale = Math.min(140 / maxW, 200 / sec.h);
    const scx = 515;
    const sBaseY = 265;
    const mapSX = (x) => scx + x * secScale;
    const mapSY = (y) => sBaseY - y * secScale;
    const poly = buildGirderPolygonPoints(d, mapSX, mapSY);
    const syCgc = mapSY(sec.cb);
    const syCgs = mapSY(sec.cb - ecc);
    const syKT = mapSY(sec.cb + sec.kt);
    const syKB = mapSY(sec.cb - sec.kb);

    svgEl.innerHTML = `
      <rect x="0" y="0" width="${W}" height="${H}" fill="var(--surface)" rx="6"/>
      <text x="200" y="28" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink)">Elevasi Memanjang (${state.preset}, L = ${state.L} ft)</text>
      <rect x="${bx0}" y="${byTop}" width="${bx1 - bx0}" height="${byBot - byTop}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.6"/>
      <line x1="${bx0}" y1="${mapBY(sec.cb).toFixed(1)}" x2="${bx1}" y2="${mapBY(sec.cb).toFixed(1)}" stroke="var(--ink-soft)" stroke-dasharray="5,3" stroke-width="1.1"/>
      <polyline points="${p0[0].toFixed(1)},${p0[1].toFixed(1)} ${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p3[0].toFixed(1)},${p3[1].toFixed(1)}" fill="none" stroke="var(--accent)" stroke-width="2.6"/>
      <!-- Moving section cut plane -->
      <line x1="${cutBX.toFixed(1)}" y1="${byTop - 16}" x2="${cutBX.toFixed(1)}" y2="${byBot + 16}" stroke="var(--navy)" stroke-width="2" stroke-dasharray="5,3"/>
      <circle cx="${cutBX.toFixed(1)}" cy="${cutBY.toFixed(1)}" r="5" fill="var(--navy)" stroke="#fff" stroke-width="1.5"/>
      <text x="${cutBX.toFixed(1)}" y="${byTop - 22}" text-anchor="${cutAnchor}" font-size="10" font-weight="700" fill="var(--navy)">Potongan x=${fmtDec(xFt,1)} ft</text>
      <text x="${bx0}" y="${byBot + 22}" text-anchor="middle" font-size="9.5" fill="var(--ink-soft)">Tumpuan</text>
      <text x="${mapBX(0.5)}" y="${byBot + 22}" text-anchor="middle" font-size="9.5" fill="var(--ink-soft)">Tengah (0.5 L)</text>
      <text x="${bx1}" y="${byBot + 22}" text-anchor="middle" font-size="9.5" fill="var(--ink-soft)">Tumpuan</text>

      <!-- Divider -->
      <line x1="398" y1="18" x2="398" y2="310" stroke="var(--border)" stroke-width="1"/>
      <text x="${scx}" y="28" text-anchor="middle" font-size="11.5" font-weight="700" fill="var(--ink)">Penampang pada Potongan</text>
      <polygon points="${poly}" fill="var(--bg)" stroke="var(--ink)" stroke-width="1.8"/>
      <rect x="${(scx - (d.bw * secScale) / 2).toFixed(1)}" y="${syKT.toFixed(1)}" width="${(d.bw * secScale).toFixed(1)}" height="${Math.max(1, syKB - syKT).toFixed(1)}" fill="var(--warn-bg)" stroke="var(--warn)" stroke-dasharray="2,2" opacity="0.8"/>
      <line x1="${(scx - maxW * secScale * 0.55).toFixed(1)}" y1="${syCgc.toFixed(1)}" x2="${(scx + maxW * secScale * 0.55).toFixed(1)}" y2="${syCgc.toFixed(1)}" stroke="var(--ink-soft)" stroke-dasharray="4,2"/>
      <circle cx="${scx}" cy="${syCgs.toFixed(1)}" r="5.5" fill="var(--accent)" stroke="#fff" stroke-width="1.5"/>
      <text x="${scx}" y="294" text-anchor="middle" font-size="10" font-weight="700" fill="var(--accent)">e(x) = ${fmtDec(ecc,2)} in | y(c.g.s) = ${fmtDec(sec.cb - ecc,2)} in</text>
      <text x="${scx}" y="310" text-anchor="middle" font-size="9.5" fill="var(--ink-soft)">Ac = ${fmtDec(sec.Ac,0)} in² | h = ${fmtDec(sec.h,1)} in</text>
    `;
  }

  // --- RENDER AASHTO TABLE, LEDGER & TENDON TABLE ---
  function renderAASHTOTable(res) {
    const tbody = $("aashtoTbody");
    if (res.error) { tbody.innerHTML = ""; return; }
    tbody.innerHTML = Object.entries(AASHTO_PRESETS).map(([name, p]) => {
      const okSt = p.St >= res.St_min;
      const okSb = p.Sb >= res.Sb_min;
      const okBoth = okSt && okSb;
      const sel = !state.dimsModified && state.preset === name ? "selected-row" : "";
      return `
        <tr class="clickable-row ${sel}" data-pick-profile="${name}" tabindex="0" aria-label="Pilih ${name}">
          <td><strong>${name}</strong></td>
          <td>${p.h}</td>
          <td>${fmtInt(p.Ac)}</td>
          <td>${fmtInt(p.Ic)}</td>
          <td>${fmtInt(p.St)}</td>
          <td>${fmtInt(p.Sb)}</td>
          <td>${fmtInt(p.wD)}</td>
          <td><span class="badge ${okSt ? "badge-pass" : "badge-fail"}">${okSt ? "OK" : "KURANG"}</span></td>
          <td><span class="badge ${okSb ? "badge-pass" : "badge-fail"}">${okSb ? "OK" : "KURANG"}</span></td>
          <td><span class="badge ${okBoth ? "badge-pass" : "badge-fail"}">${okBoth ? "LAYAK" : "TIDAK"}</span></td>
        </tr>
      `;
    }).join("");
  }

  function renderLedger(res) {
    const container = $("ledgerContainer");
    if (res.error) {
      container.innerHTML = `<div class="calc-step"><h3>Geometri Tidak Valid</h3><p>${res.error}</p></div>`;
      return;
    }
    const s = state;
    const { sec, comp } = res;
    const mkItem = (lbl, sym, sub, val, badgeHtml = "") => `
      <div class="calc-item">
        <div class="calc-lbl"><span>${lbl}</span>${badgeHtml}</div>
        <div class="calc-sym">${sym}</div>
        <div class="calc-sub">${sub}</div>
        <div class="calc-res">= ${val}</div>
      </div>`;

    const step1 = `
      <div class="calc-step">
        <h3>Langkah 1: Tegangan Baja &amp; Tegangan Izin Beton</h3>
        ${mkItem(`Tegangan awal baja (${v("f", "pi")})`, `rasio &times; ${v("f", "pu")}`, `${s.rfpi} &times; ${fmtInt(s.fpu)}`, `${fmtInt(res.fpi)} psi`)}
        ${mkItem(`Tegangan efektif (${v("f", "pe")})`, `&gamma; &times; ${v("f", "pi")}`, `${fmtDec(res.gamma, 2)} &times; ${fmtInt(res.fpi)}`, `${fmtInt(res.fpe)} psi (loss ${res.lossPct}%)`)}
        ${mkItem(`Tekan izin transfer (${v("f", "ci")})`, `&minus;0.60 &times; ${v("f'", "ci")}`, `&minus;0.60 &times; ${fmtInt(res.fcip)}`, `${fmtDec(res.fci)} psi`)}
        ${mkItem(`Tarik izin transfer (${v("f", "ti,mid")} / ${v("f", "ti,end")})`, `3${rad(v("f'", "ci"))} &nbsp;/&nbsp; 6${rad(v("f'", "ci"))}`, `3${rad(fmtInt(res.fcip))} &nbsp;/&nbsp; 6${rad(fmtInt(res.fcip))}`, `${fmtDec(res.fti_mid)} psi / ${fmtDec(res.fti_end)} psi`)}
        ${mkItem(`Tekan &amp; Tarik izin layan (${v("f", "c")} / ${v("f", "t")})`, `&minus;0.45 ${v("f'", "c")} &nbsp;/&nbsp; ${v("k", "ft")} ${rad(v("f'", "c"))}`, `&minus;0.45 &times; ${fmtInt(s.fc)} &nbsp;/&nbsp; ${s.kft}${rad(fmtInt(s.fc))}`, `${fmtDec(res.fc_allow)} psi / ${fmtDec(res.ft_allow)} psi`)}
      </div>`;

    const step2 = `
      <div class="calc-step">
        <h3>Langkah 2: Momen, Modulus Minimum &amp; Profil (${s.preset})</h3>
        ${mkItem(`Momen awal (${v("M", "D0")} &amp; ${v("M", "SD+L")})`, frac(`<var>w</var> &middot; ${v("L", "", "2")}`, "8"), `${v("w", "D0")} = ${s.wD0} plf, &nbsp;${v("w", "SD+L")} = ${s.wSD + s.wL} plf, &nbsp;<var>L</var> = ${fmtInt(res.L_in)} in`, `${v("M", "D0")} = ${fmtInt(res.MD0)} | ${v("M", "SD+L")} = ${fmtInt(res.MSDL)} lb&middot;in`)}
        ${mkItem(`Modulus atas minimum (${v("S", "t,min")})`, frac(`(1 &minus; &gamma;)${v("M", "D0")} + ${v("M", "SD+L")}`, `&gamma;${v("f", "ti,mid")} &minus; ${v("f", "c")}`), frac(`(1 &minus; ${fmtDec(res.gamma,2)}) &times; ${fmtInt(res.MD0)} + ${fmtInt(res.MSDL)}`, `${fmtDec(res.gamma,2)} &times; ${fmtDec(res.fti_mid,1)} &minus; (${fmtDec(res.fc_allow,0)})`), `${fmtDec(res.St_min)} in<sup>3</sup>`, `<span class="badge ${sec.St >= res.St_min ? "badge-pass" : "badge-fail"}">${v("S", "t")} = ${fmtInt(sec.St)}</span>`)}
        ${mkItem(`Modulus bawah minimum (${v("S", "b,min")})`, frac(`(1 &minus; &gamma;)${v("M", "D0")} + ${v("M", "SD+L")}`, `${v("f", "t")} &minus; &gamma;${v("f", "ci")}`), frac(`(1 &minus; ${fmtDec(res.gamma,2)}) &times; ${fmtInt(res.MD0)} + ${fmtInt(res.MSDL)}`, `${fmtDec(res.ft_allow,1)} &minus; ${fmtDec(res.gamma,2)} &times; (${fmtDec(res.fci,0)})`), `${fmtDec(res.Sb_min)} in<sup>3</sup>`, `<span class="badge ${sec.Sb >= res.Sb_min ? "badge-pass" : "badge-fail"}">${v("S", "b")} = ${fmtInt(sec.Sb)}</span>`)}
        ${mkItem(`Momen aktual (${v("M", "D")} &amp; ${v("M", "T")})`, `${frac(`${v("w", "D,aktual")} &middot; ${v("L", "", "2")}`, "8")}, &nbsp;${v("M", "D")} + ${v("M", "SD+L")}`, `${v("w", "D")} = ${fmtDec(sec.wD,1)} plf`, `${v("M", "D")} = ${fmtInt(res.MD)} | ${v("M", "T")} = ${fmtInt(res.MT)} lb&middot;in`)}
      </div>`;

    let stepComp = "";
    if (comp) {
      stepComp = `
      <div class="calc-step">
        <h3>Langkah 2B: Penampang Komposit (${comp.isShored ? "Shored" : "Unshored"})</h3>
        ${mkItem(`Berat &amp; Momen pelat (${v("w", "pelat")}, ${v("M", "pelat")})`, `${paren(frac(v("h", "f"), "12"))} &times; <var>S</var> &times; ${v("&gamma;", "c")}`, `(${s.hf}/12) &times; ${s.S} &times; ${s.gamma_c}`, `${fmtDec(comp.w_slab,1)} plf | ${v("M", "pelat")} = ${fmtInt(comp.M_slab)} lb&middot;in`)}
        ${mkItem(`Lebar efektif &amp; rasio modulus (${v("b", "eff")}, <var>n</var>)`, `min(${v("b", "w")} + 12${v("h", "f")}, <var>S</var>, <var>L</var>/4) ; ${rad(frac(v("f'", "c,pelat"), v("f'", "c")))}`, `min(${fmtDec(sec.bw+12*s.hf,1)}, ${fmtDec(comp.S_in,1)}, ${fmtDec(res.L_in/4,1)}) ; ${rad(frac(s.fc_slab, s.fc))}`, `${v("b", "eff")} = ${fmtDec(comp.b_eff)} in | <var>n</var> = ${fmtDec(comp.n_mod, 4)}`)}
        ${mkItem(`Titik berat &amp; Inersia komposit (${v("y", "bc")}, ${v("I", "comp")})`, frac(`${v("A", "c")}${v("c", "b")} + ${v("A", "pelat,tr")}(<var>h</var> + ${v("h", "f")}/2)`, v("A", "comp")), `${v("b", "tr")} = ${fmtDec(comp.b_tr)} in, &nbsp;${v("A", "comp")} = ${fmtDec(comp.A_comp,1)} in<sup>2</sup>`, `${v("y", "bc")} = ${fmtDec(comp.y_bc)} in | ${v("I", "comp")} = ${fmtInt(comp.I_comp)} in<sup>4</sup>`)}
        ${mkItem("4 Modulus Komposit", frac(v("I", "comp"), "<var>y</var>"), `${v("S", "cb")} = ${fmtDec(comp.S_cb,1)}, &nbsp;${v("S", "ct")} = ${fmtDec(comp.S_ct,1)}`, `${v("S", "top,pelat")} = ${fmtDec(comp.S_ts,1)} | ${v("S", "bot,pelat")} = ${fmtDec(comp.S_bs,1)} in<sup>3</sup>`)}
        ${mkItem("Pemisahan Momen", comp.isShored ? `Shored: ${v("M", "pre")} = ${v("M", "D")} | ${v("M", "comp")} = ${v("M", "pelat")} + ${v("M", "SD")} + ${v("M", "L")}` : `Unshored: ${v("M", "pre")} = ${v("M", "D")} + ${v("M", "pelat")} | ${v("M", "comp")} = ${v("M", "SD")} + ${v("M", "L")}`, `Berdasarkan mode ${comp.isShored ? "Shored" : "Unshored"}`, `${v("M", "pre")} = ${fmtInt(comp.M_pre)} | ${v("M", "comp")} = ${fmtInt(comp.M_comp)} lb&middot;in`)}
      </div>`;
    }

    const step3 = `
      <div class="calc-step">
        <h3>Langkah 3: Gaya Prategang, Strand &amp; Eksentrisitas</h3>
        ${mkItem(`Tegangan c.g.c (${obar("f", "ci")}) &amp; ${v("P", "i,est")}`, `${v("f", "ti,mid")} &minus; ${frac(v("c", "t"), "<var>h</var>")}${paren(`${v("f", "ti,mid")} &minus; ${v("f", "ci")}`)}`, `${fmtDec(res.fti_mid)} &minus; ${frac(fmtDec(sec.ct), fmtDec(sec.h))}(${fmtDec(res.fti_mid)} &minus; (${fmtDec(res.fci)}))`, `${fmtDec(res.fbar_ci)} psi | ${v("P", "i,est")} = ${fmtInt(res.Pi_est)} lb`)}
        ${mkItem(`Eksentrisitas teoritis (${v("e", "e,teor")} / ${v("e", "c,teor")})`, `${paren(`${v("f", "ti,mid")} &minus; ${obar("f", "ci")}`)} ${frac(v("S", "t"), v("P", "i,est"))} + ${frac(v("M", "D"), v("P", "i,est"))}`, `${v("e", "e,teor")} = ${fmtDec(res.ee_th)} in, &nbsp;${v("e", "c,teor")} = ${fmtDec(res.ec_th)} in`, `Batas fisik ${v("e", "c,max")} = ${fmtDec(res.ec_max)} in`)}
        ${mkItem(`Tendon dipakai (${s.n} &times; ${s.strand})`, `<var>n</var> &middot; ${v("A", "1")} ; &nbsp;${v("P", "i")} = ${v("f", "pi")}${v("A", "ps")} ; &nbsp;${v("P", "e")} = ${v("f", "pe")}${v("A", "ps")}`, `${s.n} &times; ${res.A1} = ${fmtDec(res.Aps, 3)} in<sup>2</sup> (${v("n", "min")} = ${fmtDec(res.n_min,1)})`, `${v("P", "i")} = ${fmtInt(res.Pi)} lb | ${v("P", "e")} = ${fmtInt(res.Pe)} lb`)}
      </div>`;

    const checksHtml = res.checks.map((c) => `
      <div class="calc-item">
        <div class="calc-lbl">
          <span>${c.id} ${c.title}</span>
          <span class="badge ${c.ok ? "badge-pass" : "badge-fail"}">${c.ok ? "AMAN" : "WARNING"}</span>
        </div>
        <div class="calc-sym">${c.sym}</div>
        <div class="calc-sub">${c.sub}</div>
        <div class="calc-res">= ${fmtDec(c.val)} psi (|<var>f</var>| = ${fmtDec(c.absVal)} ${c.ok ? "&le;" : "&gt;"} ${fmtDec(c.lim)} psi [${c.label}])</div>
      </div>`).join("");

    const step4 = `
      <div class="calc-step" style="grid-column: 1 / -1;">
        <h3>Langkah 4: Kontrol Tegangan (${res.passCount} / ${res.totalChecks} AMAN)</h3>
        ${checksHtml}
      </div>`;

    container.innerHTML = step1 + step2 + stepComp + step3 + step4;
  }

  function renderTendonTable(res) {
    const tbody = $("tendonTbody");
    if (res.error) { tbody.innerHTML = ""; return; }
    const { sec } = res;
    const rows = [];
    for (let i = 0; i <= 10; i++) {
      const frac = i / 10;
      const xFt = frac * state.L;
      const e = harpedEcc(frac, state.ee, state.ec, state.aL);
      const yT = sec.cb - e;
      rows.push(`
        <tr>
          <td>${Math.round(frac * 100)}%</td>
          <td>${fmtDec(xFt, 2)}</td>
          <td>0.00</td>
          <td>${fmtDec(sec.h, 2)}</td>
          <td>${fmtDec(sec.cb, 2)}</td>
          <td>${fmtDec(sec.cb + sec.kt, 2)}</td>
          <td>${fmtDec(sec.cb - sec.kb, 2)}</td>
          <td><strong>${fmtDec(e, 2)}</strong></td>
          <td><strong>${fmtDec(yT, 2)}</strong></td>
        </tr>`);
    }
    tbody.innerHTML = rows.join("");
  }

  function updateAll() {
    const res = evaluateDesign(state);
    const geomErrEl = $("geomError");
    if (res.error) {
      geomErrEl.textContent = res.error;
      geomErrEl.classList.remove("hidden");
      $("valOverall").textContent = "ERROR GEOMETRI";
      return;
    }
    geomErrEl.classList.add("hidden");

    const { sec } = res;
    $("geomSourceNote").textContent = `${sec.source}. Ubah angka dimensi di atas kapan saja untuk menghitung properti poligonal otomatis.`;

    // Status cards
    const allOk = res.passCount === res.totalChecks;
    $("valOverall").textContent = allOk ? `SEMUA AMAN (${res.passCount}/${res.totalChecks})` : `WARNING (${res.passCount}/${res.totalChecks})`;
    $("cardOverall").className = `stat-card ${allOk ? "stat-card--pass" : "stat-card--fail"}`;

    $("valLoss").textContent = `${res.lossPct}% (γ=${fmtDec(res.gamma, 2)})`;
    $("valMod").textContent = res.modOk ? "St & Sb AMAN" : "KURANG";
    $("cardMod").className = `stat-card ${res.modOk ? "stat-card--pass" : "stat-card--fail"}`;

    $("valEcMax").textContent = `${state.ec} / ${fmtDec(res.ec_max, 1)} in`;
    $("cardEc").className = `stat-card ${res.ecOk ? "stat-card--pass" : "stat-card--fail"}`;

    $("propStrip").innerHTML = `
      <span><strong>A<sub>c</sub>:</strong> ${fmtDec(sec.Ac, 1)} in<sup>2</sup></span>
      <span><strong>I<sub>c</sub>:</strong> ${fmtInt(sec.Ic)} in<sup>4</sup></span>
      <span><strong>S<sub>t</sub>:</strong> ${fmtInt(sec.St)} in<sup>3</sup></span>
      <span><strong>S<sub>b</sub>:</strong> ${fmtInt(sec.Sb)} in<sup>3</sup></span>
      <span><strong>c<sub>t</sub> / c<sub>b</sub>:</strong> ${fmtDec(sec.ct)} / ${fmtDec(sec.cb)} in</span>
      <span><strong>r<sup>2</sup>:</strong> ${fmtDec(sec.r2, 1)} in<sup>2</sup></span>
      <span><strong>k<sub>t</sub> / k<sub>b</sub>:</strong> ${fmtDec(sec.kt)} / ${fmtDec(sec.kb)} in</span>
      <span><strong>w<sub>D</sub>:</strong> ${fmtDec(sec.wD, 1)} plf</span>
    `;

    renderCutawayHero(res);
    renderCrossSectionSVG($("svgSupport"), res, state.ee, "Tumpuan");
    renderCrossSectionSVG($("svgMidspan"), res, state.ec, "Tengah Bentang");
    renderLongitudinalSVG($("svgLongitudinal"), res, state.cutRatio);
    renderStressSVG($("svgStress"), res);
    renderAASHTOTable(res);
    renderLedger(res);
    renderTendonTable(res);
  }

  // --- SYNC UI & STATE ---
  function syncInputsFromState() {
    $("tabNonKomposit").setAttribute("aria-selected", String(state.mode === "nonkomposit"));
    $("tabKomposit").setAttribute("aria-selected", String(state.mode === "komposit"));
    $("panelKomposit").classList.toggle("hidden", state.mode !== "komposit");

    $("profilePreset").value = state.preset;
    for (const k of ["h", "bf", "b2", "bw", "x1", "x2", "x3", "x4"]) {
      $("dim_" + k).value = state.dims[k];
    }

    $("compMode").value = state.compMode;
    $("inp_S").value = state.S;
    $("inp_hf").value = state.hf;
    $("inp_fc_slab").value = state.fc_slab;
    $("inp_gamma_c").value = state.gamma_c;

    $("inp_L").value = state.L;
    $("inp_x").value = state.x;
    $("inp_wSD").value = state.wSD;
    $("inp_wL").value = state.wL;
    $("inp_fc").value = state.fc;
    $("inp_rfci").value = state.rfci;
    $("inp_fpu").value = state.fpu;
    $("inp_rfpi").value = state.rfpi;
    $("inp_kft").value = String(state.kft);
    $("inp_wD0").value = state.wD0;

    $("inp_strand").value = state.strand;
    $("inp_n").value = state.n;
    $("inp_ee").value = state.ee;
    $("inp_ec").value = state.ec;
    $("inp_dp").value = state.dp;
    $("inp_aL").value = state.aL;
  }

  function applyPreset(kind) {
    $("solverStatus").classList.add("hidden");
    state.manualCut = false;
    if (kind === "uas2025") {
      Object.assign(state, {
        mode: "nonkomposit", preset: "Type 6", dimsModified: false,
        dims: { ...AASHTO_PRESETS["Type 6"] },
        L: 150, wSD: 500, wL: 1500, x: 5, fpu: 280000, rfpi: 0.70,
        fc: 11000, rfci: 0.70, kft: 6, wD0: 1000,
        strand: "0.6 in", n: 60, ee: 0, ec: 30, dp: 6, aL: 0.35
      });
    } else if (kind === "uas2024_shored" || kind === "uas2024_unshored") {
      Object.assign(state, {
        mode: "komposit", preset: "Type 4", dimsModified: false,
        dims: { ...AASHTO_PRESETS["Type 4"] },
        compMode: kind === "uas2024_shored" ? "shored" : "unshored",
        S: 9, hf: 7, fc_slab: 3000, gamma_c: 150,
        L: 70, wSD: 500, wL: 1500, x: 5, fpu: 270000, rfpi: 0.70,
        fc: 5000, rfci: 0.70, kft: 6, wD0: 822,
        strand: "1/2 in", n: 25, ee: 0, ec: 19, dp: 5, aL: 0.35
      });
    }
    syncInputsFromState();
    updateAll();
  }

  function bindEvents() {
    // Mode tabs
    $("tabNonKomposit").addEventListener("click", () => {
      state.mode = "nonkomposit";
      syncInputsFromState();
      updateAll();
    });
    $("tabKomposit").addEventListener("click", () => {
      state.mode = "komposit";
      syncInputsFromState();
      updateAll();
    });

    // Presets & Actions
    $("btnPreset2025").addEventListener("click", () => applyPreset("uas2025"));
    $("btnPreset2024Shored").addEventListener("click", () => applyPreset("uas2024_shored"));
    $("btnPreset2024Unshored").addEventListener("click", () => applyPreset("uas2024_unshored"));
    $("btnAutoSolve").addEventListener("click", runAutoSolver);
    $("heroAutoSolveBtn").addEventListener("click", () => {
      runAutoSolver();
      $("studio").scrollIntoView({ behavior: "smooth" });
    });
    $("btnPrint").addEventListener("click", () => window.print());

    // Profile dropdown
    $("profilePreset").addEventListener("change", (e) => {
      const val = e.target.value;
      state.preset = val;
      if (AASHTO_PRESETS[val]) {
        state.dims = { ...AASHTO_PRESETS[val] };
        state.dimsModified = false;
      } else if (val === "Rect") {
        state.dims = { ...RECT_DEFAULT };
        state.dimsModified = true;
      } else {
        state.dimsModified = true;
      }
      syncInputsFromState();
      updateAll();
    });

    // Dimension inputs (live polygonal recalculation)
    for (const k of ["h", "bf", "b2", "bw", "x1", "x2", "x3", "x4"]) {
      $("dim_" + k).addEventListener("input", (e) => {
        const v = parseFloat(e.target.value);
        if (Number.isFinite(v)) {
          state.dims[k] = v;
          state.dimsModified = true;
          if (AASHTO_PRESETS[state.preset]) {
            state.preset = "Custom";
            $("profilePreset").value = "Custom";
          }
          updateAll();
        }
      });
    }

    // Numeric / select engineering inputs
    const numBindings = [
      ["inp_S", "S"], ["inp_hf", "hf"], ["inp_fc_slab", "fc_slab"], ["inp_gamma_c", "gamma_c"],
      ["inp_L", "L"], ["inp_x", "x"], ["inp_wSD", "wSD"], ["inp_wL", "wL"],
      ["inp_fc", "fc"], ["inp_rfci", "rfci"], ["inp_fpu", "fpu"], ["inp_rfpi", "rfpi"],
      ["inp_wD0", "wD0"], ["inp_n", "n"], ["inp_ee", "ee"], ["inp_ec", "ec"],
      ["inp_dp", "dp"], ["inp_aL", "aL"]
    ];
    for (const [id, key] of numBindings) {
      $(id).addEventListener("input", (e) => {
        const v = parseFloat(e.target.value);
        if (Number.isFinite(v)) {
          state[key] = v;
          updateAll();
        }
      });
    }

    $("compMode").addEventListener("change", (e) => { state.compMode = e.target.value; updateAll(); });
    $("inp_kft").addEventListener("change", (e) => { state.kft = parseInt(e.target.value, 10); updateAll(); });
    $("inp_strand").addEventListener("change", (e) => { state.strand = e.target.value; updateAll(); });

    // Clickable AASHTO rows (mouse & keyboard Enter/Space)
    $("aashtoTbody").addEventListener("click", (e) => {
      const tr = e.target.closest("tr[data-pick-profile]");
      if (!tr) return;
      const name = tr.getAttribute("data-pick-profile");
      state.preset = name;
      state.dims = { ...AASHTO_PRESETS[name] };
      state.dimsModified = false;
      syncInputsFromState();
      updateAll();
    });
    $("aashtoTbody").addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const tr = e.target.closest("tr[data-pick-profile]");
        if (!tr) return;
        e.preventDefault();
        tr.click();
      }
    });

    // Cutaway slider
    $("cutSlider").addEventListener("input", (e) => {
      state.manualCut = true;
      state.cutRatio = parseFloat(e.target.value);
      const res = evaluateDesign(state);
      renderCutawayHero(res);
      renderLongitudinalSVG($("svgLongitudinal"), res, state.cutRatio);
    });

    // Scroll-craft --sc-p observer for Act 1 pinned cutaway
    const actEl = $("simulasi");
    let lastP = -1;
    let settleFrames = 0;
    let rafPending = false;
    const syncFromScrollCraft = () => {
      rafPending = false;
      if (state.manualCut) return;
      const pRaw = parseFloat(actEl.style.getPropertyValue("--sc-p"));
      const p = Number.isFinite(pRaw) ? Math.max(0, Math.min(1, pRaw)) : 0;
      if (Math.abs(p - lastP) > 0.001) {
        lastP = p;
        state.cutRatio = p * 0.5;
        $("cutSlider").value = state.cutRatio.toFixed(2);
        const res = evaluateDesign(state);
        renderCutawayHero(res);
        renderLongitudinalSVG($("svgLongitudinal"), res, state.cutRatio);
      }
      if (settleFrames > 0) {
        settleFrames -= 1;
        rafPending = true;
        requestAnimationFrame(syncFromScrollCraft);
      }
    };
    window.addEventListener("scroll", () => {
      state.manualCut = false;
      settleFrames = 30;
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(syncFromScrollCraft);
      }
    }, { passive: true });

    // SVG Download buttons
    document.querySelectorAll("[data-download-svg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const svgId = btn.getAttribute("data-download-svg");
        const svg = $(svgId);
        if (!svg) return;
        const clone = svg.cloneNode(true);
        // Resolve CSS variables into concrete computed colors for standalone SVG export
        const cs = getComputedStyle(document.documentElement);
        const map = {
          "var(--surface)": cs.getPropertyValue("--surface").trim(),
          "var(--surface-alt)": cs.getPropertyValue("--surface-alt").trim(),
          "var(--bg)": cs.getPropertyValue("--bg").trim(),
          "var(--ink)": cs.getPropertyValue("--ink").trim(),
          "var(--ink-soft)": cs.getPropertyValue("--ink-soft").trim(),
          "var(--accent)": cs.getPropertyValue("--accent").trim(),
          "var(--accent-soft)": cs.getPropertyValue("--accent-soft").trim(),
          "var(--navy)": cs.getPropertyValue("--navy").trim(),
          "var(--warn)": cs.getPropertyValue("--warn").trim(),
          "var(--warn-bg)": cs.getPropertyValue("--warn-bg").trim(),
          "var(--fail)": cs.getPropertyValue("--fail").trim(),
          "var(--border)": cs.getPropertyValue("--border").trim()
        };
        let xml = new XMLSerializer().serializeToString(clone);
        for (const [k, v] of Object.entries(map)) {
          xml = xml.split(k).join(v);
        }
        const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${svgId}_${state.preset.replace(/\s+/g, "_")}.svg`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
    });

    // Light / Dark Theme Toggle (R-21, R-34)
    $("themeToggle").addEventListener("click", () => {
      const root = document.documentElement;
      const isDark = root.getAttribute("data-theme") === "dark";
      if (isDark) {
        root.removeAttribute("data-theme");
        $("themeToggle").textContent = "Tema: Terang";
        $("themeToggle").setAttribute("aria-pressed", "false");
      } else {
        root.setAttribute("data-theme", "dark");
        $("themeToggle").textContent = "Tema: Gelap";
        $("themeToggle").setAttribute("aria-pressed", "true");
      }
      updateAll();
    });
  }

  // Initialize ScrollCraft & App
  if (window.ScrollCraft && typeof window.ScrollCraft.mount === "function") {
    window.ScrollCraft.mount();
  }
  bindEvents();
  syncInputsFromState();
  updateAll();
})();
