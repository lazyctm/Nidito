/* Fierro: motor que reconoce el ejercicio, cuenta repeticiones y revisa la técnica.
   Recibe los 33 puntos del cuerpo de MediaPipe Pose y devuelve eventos. */
(function (G) {
'use strict';
const D = 180 / Math.PI;
const cl = (x, a, b) => Math.max(a, Math.min(b, x));

function ang(a, b, c) {
  const ux = a.x - b.x, uy = a.y - b.y, uz = (a.z || 0) - (b.z || 0);
  const vx = c.x - b.x, vy = c.y - b.y, vz = (c.z || 0) - (b.z || 0);
  const d = Math.hypot(ux, uy, uz) * Math.hypot(vx, vy, vz);
  if (!d) return null;
  return Math.acos(cl((ux * vx + uy * vy + uz * vz) / d, -1, 1)) * D;
}
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2 });
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function wavg(a, va, b, vb) {
  if (a == null) return b; if (b == null) return a;
  const s = va + vb; return s > 0 ? (a * va + b * vb) / s : (a + b) / 2;
}

/* ---------- Medidas de cada cuadro ---------- */
function features(lm, wl, ar) {
  if (!lm || lm.length < 29) return null;
  const vis = i => (lm[i].visibility == null ? 1 : lm[i].visibility);
  const P = i => ({ x: lm[i].x * ar, y: lm[i].y, z: 0 });
  const W = wl && wl.length >= 29 ? (i => wl[i]) : P;
  const f = {};
  const v = {}; [['ls', 11], ['rs', 12], ['le', 13], ['re', 14], ['lw', 15], ['rw', 16], ['lh', 23], ['rh', 24], ['lk', 25], ['rk', 26], ['la', 27], ['ra', 28]].forEach(([k, i]) => v[k] = vis(i));
  f.kneeL = ang(W(23), W(25), W(27)); f.kneeR = ang(W(24), W(26), W(28));
  f.hipL = ang(W(11), W(23), W(25)); f.hipR = ang(W(12), W(24), W(26));
  f.elbL = ang(W(11), W(13), W(15)); f.elbR = ang(W(12), W(14), W(16));
  f.abdL = ang(W(23), W(11), W(13)); f.abdR = ang(W(24), W(12), W(14));
  const vl = (v.lh + v.lk + v.la) / 3, vr = (v.rh + v.rk + v.ra) / 3;
  const al = (v.ls + v.le + v.lw) / 3, ar2 = (v.rs + v.re + v.rw) / 3;
  f.vArmL = al; f.vArmR = ar2;
  f.knee = wavg(f.kneeL, vl, f.kneeR, vr); f.hip = wavg(f.hipL, vl, f.hipR, vr);
  f.elb = wavg(f.elbL, al, f.elbR, ar2); f.abd = wavg(f.abdL, al, f.abdR, ar2);
  f.kneeMin = Math.min(f.kneeL, f.kneeR);
  f.kneeAsym = Math.abs(f.kneeL - f.kneeR); f.hipAsym = Math.abs(f.hipL - f.hipR);
  f.elbAsym = Math.abs(f.elbL - f.elbR); f.abdAsym = Math.abs(f.abdL - f.abdR);
  f.bothArms = Math.min(al, ar2) > 0.5 ? 1 : 0;
  const S = mid(P(11), P(12)), H = mid(P(23), P(24)), A = mid(P(27), P(28));
  const tl = d2(S, H) || 1e-6;
  f.tilt = Math.acos(cl((H.y - S.y) / tl, -1, 1)) * D;
  f.line = ang(S, H, A);
  const dx = A.x - S.x;
  const ly = Math.abs(dx) > 1e-6 ? S.y + (A.y - S.y) * (H.x - S.x) / dx : H.y;
  f.sag = (H.y - ly) / tl; // positivo: cadera más abajo que la línea hombro-tobillo
  f.wristUpL = (lm[11].y - lm[15].y) / tl; f.wristUpR = (lm[12].y - lm[16].y) / tl;
  f.wristUp = wavg(f.wristUpL, al, f.wristUpR, ar2);
  f.shW = d2(P(11), P(12)) / tl;
  f.kneeSpread = Math.abs(lm[25].x - lm[26].x) / Math.max(Math.abs(lm[27].x - lm[28].x), 0.01);
  f.upperVis = Math.min(Math.max(v.ls, v.rs), Math.max(v.lh, v.rh));
  f.fullVis = Math.min(f.upperVis, Math.max(v.lk, v.rk), Math.max(v.la, v.ra));
  return f;
}
const SMOOTH = ['kneeL', 'kneeR', 'hipL', 'hipR', 'elbL', 'elbR', 'abdL', 'abdR', 'knee', 'hip', 'elb', 'abd', 'kneeMin', 'kneeAsym', 'hipAsym', 'elbAsym', 'abdAsym', 'tilt', 'line', 'sag', 'wristUpL', 'wristUpR', 'wristUp', 'shW', 'kneeSpread'];

/* ---------- Ejercicios ---------- */
const EX = {
  sentadilla: {
    nombre: 'Sentadilla', color: '#D0342C', piernas: true,
    tip: 'Pon el celular de lado, a la altura de la cadera y a unos 2 o 3 metros. Que se te vea de cabeza a pies.',
    cuenta: { sig: f => f.knee, rest: 155, act: 120, dir: -1 },
    cuadro: [
      { k: 'pecho', m: 'Pecho arriba, no te vayas tan adelante', t: f => f.tilt > 55 },
      { k: 'rodillas', m: 'Empuja las rodillas hacia afuera', t: f => f.shW > 0.45 && f.knee < 140 && f.kneeSpread < 0.75 },
      { k: 'parejo', m: 'Reparte el peso en las dos piernas', t: f => f.shW > 0.45 && f.knee < 140 && f.kneeAsym > 25 }
    ],
    fin: [
      { k: 'profundidad', m: 'Baja un poco más, hasta que el muslo quede paralelo al piso', t: r => r.ext > 105 },
      { k: 'rapido', m: 'Baja más controlado', t: r => r.dur < 0.9 }
    ],
    parcial: 'Baja más para que cuente la repetición'
  },
  estocada: {
    nombre: 'Estocada', color: '#D9822B', piernas: true,
    tip: 'Celular de lado, a la altura de la cadera. Que se vean las dos piernas completas.',
    cuenta: { sig: f => f.kneeMin, rest: 150, act: 118, dir: -1 },
    cuadro: [
      { k: 'torso', m: 'Mantén el torso derecho', t: f => f.tilt > 30 }
    ],
    fin: [
      { k: 'profundidad', m: 'Baja más, que la rodilla de atrás casi toque el piso', t: r => r.ext > 105 }
    ],
    parcial: 'Baja más para que cuente'
  },
  peso_muerto: {
    nombre: 'Peso muerto', color: '#2C5DA8', piernas: true,
    tip: 'Celular de lado, a la altura de la cadera. La espalda redonda no la alcanzo a ver bien con la cámara: cuídala tú.',
    cuenta: { sig: f => f.hip, rest: 158, act: 125, dir: -1 },
    acc: (f, r) => {
      const a = r.aux;
      if (a.hmin == null || f.hip < a.hmin) { a.hmin = f.hip; a.kb = f.knee; a.sube = false; a.tk = null; }
      else if (f.hip > a.hmin + 8) a.sube = true;
      if (a.sube && a.tk == null && f.knee > 155) a.tk = f.tilt;
    },
    cuadro: [],
    fin: [
      { k: 'cadera', m: 'Sube la cadera y los hombros al mismo tiempo', t: r => r.aux.kb < 140 && r.aux.tk != null && r.aux.tk > 55 }
    ],
    bloqueo: { min: 163, k: 'bloqueo', m: 'Termina bien derecho, aprieta los glúteos arriba' },
    parcial: 'Baja un poco más la barra'
  },
  flexiones: {
    nombre: 'Flexiones de brazos', color: '#F0B323', piernas: true,
    tip: 'Celular en el suelo, de lado, a unos 2 metros. Que se vea desde la cabeza hasta los pies.',
    cuenta: { sig: f => f.elb, rest: 145, act: 105, dir: -1 },
    cuadro: [
      { k: 'cadera_abajo', m: 'No hundas la cadera, aprieta el abdomen', t: f => f.line < 158 && f.sag > 0 },
      { k: 'cadera_arriba', m: 'Baja la cadera, cuerpo en línea recta', t: f => f.line < 158 && f.sag < 0 }
    ],
    fin: [
      { k: 'profundidad', m: 'Baja más el pecho', t: r => r.ext > 95 }
    ],
    bloqueo: { min: 152, k: 'bloqueo', m: 'Estira bien los brazos arriba' },
    parcial: 'Baja más el pecho para que cuente'
  },
  plancha: {
    nombre: 'Plancha', color: '#2F8F5B', piernas: true, tiempo: true,
    tip: 'Celular en el suelo, de lado. Cuento los segundos mientras mantienes la posición.',
    cuadro: [
      { k: 'cadera_abajo', m: 'No hundas la cadera', t: f => f.line < 160 && f.sag > 0 },
      { k: 'cadera_arriba', m: 'Baja la cadera, cuerpo en línea recta', t: f => f.line < 160 && f.sag < 0 }
    ]
  },
  curl: {
    nombre: 'Curl de bíceps', color: '#EEEAE0', piernas: false, brazos: true,
    tip: 'Celular de lado, a la altura del pecho. Basta que se vea de la cabeza a la cadera.',
    cuenta: { sig: (f, s) => f['elb' + s], rest: 135, act: 80, dir: -1 },
    cuadro: [
      { k: 'codo', m: 'Codo pegado al cuerpo', t: (f, r, s) => f['abd' + s] > 38 },
      { k: 'balanceo', m: 'No balancees el cuerpo, solo mueve el brazo', t: (f, r) => Math.abs(f.tilt - r.f0.tilt) > 12 }
    ],
    fin: [
      { k: 'completo', m: 'Sube completo, hasta el hombro', t: r => r.ext > 62 },
      { k: 'rapido', m: 'Más lento, sin impulso', t: r => r.dur < 0.8 }
    ],
    parcial: 'Sube completo para que cuente'
  },
  press: {
    nombre: 'Press de hombros', color: '#8E9196', piernas: false,
    tip: 'Celular de lado o de frente, a la altura del pecho. Que se vean tus brazos estirados arriba.',
    cuenta: { sig: f => f.wristUp, rest: 0.45, act: 0.85, dir: 1 },
    acc: (f, r) => { r.aux.em = Math.max(r.aux.em || 0, f.elb); },
    cuadro: [
      { k: 'espalda', m: 'Aprieta el abdomen, no te tires para atrás', t: f => f.tilt > 15 && f.wristUp > 0.5 },
      { k: 'parejo', m: 'Sube los dos brazos parejo', t: f => f.bothArms && f.wristUp > 0.5 && f.elbAsym > 30 }
    ],
    fin: [
      { k: 'bloqueo', m: 'Estira los brazos completos arriba', t: r => r.aux.em < 155 }
    ],
    parcial: 'Sube hasta estirar los brazos'
  },
  laterales: {
    nombre: 'Elevaciones laterales', color: '#6B4FA0', piernas: false,
    tip: 'Celular de frente, a la altura del pecho. Que se vean los dos brazos.',
    cuenta: { sig: f => f.abd, rest: 35, act: 65, dir: 1 },
    cuadro: [
      { k: 'codos', m: 'Brazos casi estirados, con el codo apenas doblado', t: f => f.elb < 120 },
      { k: 'balanceo', m: 'Sin impulso, no balancees el cuerpo', t: (f, r) => Math.abs(f.tilt - r.f0.tilt) > 10 },
      { k: 'parejo', m: 'Sube los dos brazos parejo', t: f => f.bothArms && f.abd > 45 && f.abdAsym > 25 }
    ],
    fin: [
      { k: 'alto', m: 'Sube solo hasta la altura de los hombros', t: r => r.ext > 110 },
      { k: 'rapido', m: 'Más lento, controla la bajada', t: r => r.dur < 0.8 }
    ],
    parcial: 'Sube hasta la altura de los hombros'
  }
};

/* ---------- Reconocer el ejercicio ---------- */
function stats(win, k) {
  const a = []; for (const f of win) { const x = f[k]; if (x != null && isFinite(x)) a.push(x); }
  if (!a.length) return { lo: 0, hi: 0, med: 0, range: 0, n: 0 };
  a.sort((x, y) => x - y);
  const q = p => a[Math.min(a.length - 1, Math.floor(p * (a.length - 1) + 0.5))];
  const lo = q(0.1), hi = q(0.9);
  return { lo, hi, med: q(0.5), range: hi - lo, n: a.length };
}
function classify(win) {
  if (win.length < 12) return null;
  const S = k => stats(win, k);
  const tilt = S('tilt'), knee = S('knee'), hip = S('hip'), elb = S('elb'), abd = S('abd'), wup = S('wristUp'), hasym = S('hipAsym');
  const full = S('fullVis').med > 0.5;
  const dur = (win[win.length - 1].t - win[0].t) / 1000;
  if (tilt.lo > 55 && tilt.hi < 125) {
    if (elb.range > 30) return 'flexiones';
    if (tilt.range < 12 && elb.range < 15 && knee.range < 15 && dur > 2) return 'plancha';
    return null;
  }
  if (full) {
    if (knee.range > 40 && knee.lo < 110) return hasym.hi > 45 ? 'estocada' : 'sentadilla';
    if (tilt.range > 30 && hip.range > 35 && knee.lo >= 105) return 'peso_muerto';
    if (knee.range > 30 && knee.lo < 130 && tilt.range < 30) return hasym.hi > 45 ? 'estocada' : 'sentadilla';
  }
  if (tilt.med < 40) {
    if (wup.hi > 0.75 && wup.range > 0.4 && elb.range > 40) return 'press';
    if (abd.range > 35 && abd.hi < 155 && elb.lo > 110) return 'laterales';
    const eL = S('elbL'), eR = S('elbR'), aL = S('abdL'), aR = S('abdR');
    if ((eL.range > 50 && aL.hi < 60) || (eR.range > 50 && aR.hi < 60)) return 'curl';
  }
  return null;
}

/* ---------- Contador de repeticiones ---------- */
function Counter(def, side) { this.def = def; this.c = def.cuenta; this.side = side || ''; this.phase = 'unk'; this.r = null; this.restExt = null; }
Counter.prototype.step = function (f, t, out) {
  const c = this.c, s = c.sig(f, this.side);
  if (s == null || !isFinite(s)) return;
  if (this.side && f['vArm' + this.side] < 0.35) return;
  const inRest = c.dir < 0 ? s >= c.rest : s <= c.rest;
  const inAct = c.dir < 0 ? s <= c.act : s >= c.act;
  if (this.phase === 'unk') { if (inRest) { this.phase = 'rest'; this.restExt = s; } return; }
  if (this.phase === 'rest') {
    if (inRest) { this.restExt = c.dir < 0 ? Math.max(this.restExt, s) : Math.min(this.restExt, s); return; }
    out.push({ k: 'start', restExt: this.restExt });
    this.phase = 'rep';
    this.r = { t0: t, ext: s, reached: false, frames: 0, fc: {}, dicho: {}, f0: f, aux: {}, side: this.side };
  }
  const r = this.r; r.frames++;
  r.ext = c.dir < 0 ? Math.min(r.ext, s) : Math.max(r.ext, s);
  if (inAct) r.reached = true;
  if (this.def.acc) this.def.acc(f, r, this.side);
  for (const q of this.def.cuadro) {
    if (q.t(f, r, this.side)) {
      r.fc[q.k] = (r.fc[q.k] || 0) + 1;
      if (r.fc[q.k] === 4) out.push({ k: 'aviso', key: q.k, m: q.m });
    }
  }
  if (inRest) {
    this.phase = 'rest'; this.restExt = s; r.dur = (t - r.t0) / 1000; r.t1 = t;
    if (r.reached) {
      const fallas = [];
      for (const q of this.def.cuadro) { const n = r.fc[q.k] || 0; if (n >= 4 && n >= 0.12 * r.frames) fallas.push({ k: q.k, m: q.m }); }
      for (const q of this.def.fin || []) if (q.t(r)) fallas.push({ k: q.k, m: q.m });
      out.push({ k: 'rep', r, fallas });
    } else {
      const prog = c.dir < 0 ? (c.rest - r.ext) / (c.rest - c.act) : (r.ext - c.rest) / (c.act - c.rest);
      if (prog >= 0.45 && r.frames >= 5) out.push({ k: 'parcial', m: this.def.parcial });
    }
    this.r = null;
  }
};

const calidad = fallas => Math.max(30, 100 - 22 * fallas.length);

/* ---------- Motor ---------- */
function Engine() { this.buf = []; this.ex = null; this.manual = null; this.cand = null; this.candT = 0; this.sm = null; this.lastT = null; this.noPoseT = null; this.vista = 'ok'; this.cool = {}; this.lastCue = 0; this._reset(); }
Engine.prototype._reset = function () {
  this.reps = []; this.plank = 0; this.plankBuena = 0; this.plankLast = null; this.plankSeg = 0;
  const def = this.ex && EX[this.ex];
  this.counters = !def || def.tiempo ? [] : def.brazos ? [new Counter(def, 'L'), new Counter(def, 'R')] : [new Counter(def)];
};
Engine.prototype.setManual = function (ex, t) {
  this.manual = ex || null; const out = [];
  if (ex && ex !== this.ex) this._switch(ex, t || this.lastT || 0, out, false);
  return out;
};
Engine.prototype.endSet = function () { this._reset(); };
Engine.prototype._vista = function (s, out, m) { if (s !== this.vista) { this.vista = s; out.push({ type: 'vista', estado: s, m: m || '' }); } };
Engine.prototype._cue = function (key, m, t, out) {
  if (t - (this.cool[key] || -1e9) < 3500 || t - this.lastCue < 1200) return;
  this.cool[key] = t; this.lastCue = t; out.push({ type: 'aviso', k: key, m });
};
Engine.prototype._smooth = function (f, t) {
  if (!this.sm || this.lastT == null || t - this.lastT > 500) { this.sm = Object.assign({}, f); return this.sm; }
  const a = 1 - Math.exp(-(t - this.lastT) / 50), o = Object.assign({}, f);
  for (const k of SMOOTH) { const p = this.sm[k], x = f[k]; o[k] = p == null || x == null ? x : p + a * (x - p); }
  this.sm = o; return o;
};
Engine.prototype.push = function (lm, wl, ar, t) {
  const out = [];
  let f = lm ? features(lm, wl, ar || 1) : null;
  if (!f || f.upperVis < 0.4) {
    if (this.noPoseT == null) this.noPoseT = t;
    if (t - this.noPoseT > 1200) this._vista('nadie', out, 'No te veo. Ponte frente a la cámara.');
    this.lastT = null; this.plankLast = null; return out;
  }
  this.noPoseT = null;
  f = this._smooth(f, t); f.t = t; this.lastT = t;
  this.buf.push(f); while (this.buf.length && t - this.buf[0].t > 4500) this.buf.shift();
  if (this.ex && EX[this.ex].piernas && f.fullVis < 0.45) this._vista('lejos', out, 'Aléjate un poco: necesito verte de cabeza a pies.');
  else this._vista('ok', out);
  if (!this.manual) {
    const c = classify(this.buf.filter(x => t - x.t <= 2600));
    if (c !== this.cand) { this.cand = c; this.candT = t; }
    const need = this.reps.length || this.plankSeg ? 1500 : 900;
    if (c && c !== this.ex && t - this.candT >= need) this._switch(c, t, out, true);
  }
  if (this.ex) this._step(f, t, out, false);
  return out;
};
Engine.prototype._switch = function (ex, t, out, retro) {
  this.ex = ex; this._reset();
  out.push({ type: 'ejercicio', ex });
  if (retro) {
    const desde = this.candT - 2600;
    const prev = this.buf.filter(x => x.t >= desde && x.t < t);
    for (const x of prev) this._step(x, x.t, out, true);
  }
};
Engine.prototype._step = function (f, t, out, quiet) {
  const ex = this.ex, def = EX[ex];
  if (def.tiempo) {
    const horiz = f.tilt > 55 && f.tilt < 125;
    if (horiz) {
      const dt = this.plankLast == null ? 0 : Math.min(250, t - this.plankLast);
      this.plank += dt;
      const mala = def.cuadro.find(q => q.t(f));
      if (mala) { if (!quiet) this._cue(mala.k, mala.m, t, out); } else this.plankBuena += dt;
      this.plankLast = t;
      const s = Math.floor(this.plank / 1000);
      if (s !== this.plankSeg) { this.plankSeg = s; out.push({ type: 'plancha', ex, seg: s, calidad: Math.round(Math.max(30, 100 * this.plankBuena / Math.max(1, this.plank))) }); }
    } else this.plankLast = null;
    return;
  }
  const ev = [];
  for (const c of this.counters) c.step(f, t, ev);
  for (const e of ev) {
    if (e.k === 'aviso') { if (!quiet) this._cue(e.key, e.m, t, out); }
    else if (e.k === 'parcial') { if (!quiet) this._cue('parcial', e.m, t, out); }
    else if (e.k === 'start') {
      const b = def.bloqueo, last = this.reps[this.reps.length - 1];
      if (b && last && e.restExt != null && e.restExt < b.min && !last.fallas.some(x => x.k === b.k)) {
        last.fallas.push({ k: b.k, m: b.m }); last.calidad = calidad(last.fallas);
        out.push({ type: 'correccion', ex, n: last.n, calidad: last.calidad, fallas: last.fallas.slice() });
        if (!quiet) this._cue(b.k, b.m, t, out);
      }
    } else if (e.k === 'rep') {
      const last = this.reps[this.reps.length - 1];
      if (def.brazos && last && last.side !== e.r.side && e.r.t1 - last.t1 < 600 && !last.merged) {
        last.merged = true;
        for (const x of e.fallas) if (!last.fallas.some(y => y.k === x.k)) last.fallas.push(x);
        last.calidad = calidad(last.fallas);
        out.push({ type: 'correccion', ex, n: last.n, calidad: last.calidad, fallas: last.fallas.slice() });
        continue;
      }
      const rep = { n: this.reps.length + 1, calidad: calidad(e.fallas), fallas: e.fallas.slice(), dur: e.r.dur, side: e.r.side, t1: e.r.t1 };
      this.reps.push(rep);
      out.push({ type: 'rep', ex, n: rep.n, calidad: rep.calidad, fallas: rep.fallas.slice(), dur: rep.dur, retro: quiet });
    }
  }
};

const api = { create: () => new Engine(), EX, features, classify, calidad };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.FierroEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
