import { PoseLandmarker, FilesetResolver, ImageEmbedder, ImageClassifier } from './mp/vision_bundle.mjs';

const M = window.FierroEngine, EX = M.EX;
const $ = s => document.querySelector(s);
const KEY = 'fierro.v1';
const DEF = { voz: true, descanso: 90, camara: 'user' };

/* ---------- Datos ---------- */
function cargar() {
  let d = {};
  try { d = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  return { entrenos: Array.isArray(d.entrenos) ? d.entrenos : [], maquinas: d.maquinas && typeof d.maquinas === 'object' ? d.maquinas : {}, ajustes: Object.assign({}, DEF, d.ajustes || {}) };
}
let db = cargar();
const DEMO = /[?&]demo/.test(location.search);
if (DEMO) { // datos de muestra para revisar pantallas; no se guardan
  const dia = n => Date.now() - n * 864e5, S = (ex, reps, kg, cal, f) => ({ ex, reps, seg: ex === 'plancha' ? reps : 0, kg, calidad: cal, fallas: f || {}, t0: 0, t1: 0, detalle: [] });
  db = { maquinas: {}, ajustes: Object.assign({}, DEF, { voz: false }), entrenos: [
    { id: 1, inicio: dia(8), fin: dia(8) + 2.7e6, origen: 'camara', series: [S('sentadilla', 10, 40, 72, { pecho: 3 }), S('sentadilla', 9, 40, 78, { profundidad: 2 }), S('curl', 12, 10, 82, { codo: 2 })] },
    { id: 2, inicio: dia(5), fin: dia(5) + 2.4e6, origen: 'camara', series: [S('flexiones', 15, null, 86), S('flexiones', 12, null, 80, { cadera_abajo: 2 }), S('plancha', 45, null, 91)] },
    { id: 3, inicio: dia(1), fin: dia(1) + 3e6, origen: 'camara', series: [S('sentadilla', 10, 45, 84, { pecho: 1 }), S('sentadilla', 10, 45, 88), S('sentadilla', 8, 50, 76, { profundidad: 2 }), S('curl', 12, 12, 90)] }] };
}
const guardar = () => { if (DEMO) return; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} };
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

const FALLAS = {};
for (const [k, d] of Object.entries(EX)) {
  FALLAS[k] = {};
  [...(d.cuadro || []), ...(d.fin || []), ...(d.bloqueo ? [d.bloqueo] : [])].forEach(q => FALLAS[k][q.k] = q.m);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const diaKey = ts => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fmtDia = ts => cap(new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }).format(ts));
const claro = hex => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6; };
const colorCal = c => c >= 85 ? '#EEEAE0' : c >= 60 ? '#F0B323' : '#D0342C';
const promedio = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const todasSeries = () => db.entrenos.flatMap(e => e.series.map(s => Object.assign({ dia: e.inicio }, s)));
function ultimoKg(ex) {
  for (let i = db.entrenos.length - 1; i >= 0; i--) {
    const s = db.entrenos[i].series.filter(x => x.ex === ex && x.kg != null);
    if (s.length) return s[s.length - 1].kg;
  }
  return null;
}

/* Palitos de tiza: grupos de cinco, el quinto cruzado */
function palitos(n, colores, alto) {
  alto = alto || 30;
  if (!n) return '';
  let x = 4, out = '', w = 0;
  for (let i = 0; i < n; i++) {
    const g = i % 5, c = (colores && colores[i]) || '#EEEAE0', j = ((i * 37) % 7 - 3) * 0.6;
    if (g === 4) {
      const x0 = x - 4 * 7 - 3;
      out += `<line x1="${x0}" y1="${alto - 6 + j}" x2="${x - 2}" y2="${6 - j}" stroke="${c}"/>`;
      x += 10;
    } else {
      out += `<line x1="${x + j * 0.5}" y1="4" x2="${x - j * 0.5}" y2="${alto - 3}" stroke="${c}"/>`;
      x += 7;
    }
    w = x;
  }
  return `<svg width="${w + 2}" height="${alto}" viewBox="0 0 ${w + 2} ${alto}" stroke-width="3" stroke-linecap="round" aria-hidden="true">${out}</svg>`;
}
const pantalla = id => { document.querySelectorAll('[data-p]').forEach(s => s.classList.toggle('on', s.dataset.p === id)); window.scrollTo(0, 0); };

/* ---------- Inicio ---------- */
function pintarInicio() {
  $('#fecha').textContent = fmtDia(Date.now());
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
  const porDia = {}; for (const e of db.entrenos) porDia[diaKey(e.inicio)] = (porDia[diaKey(e.inicio)] || 0) + e.series.length;
  let h = '';
  'LMMJVSD'.split('').forEach((l, i) => {
    const d = new Date(lunes); d.setDate(lunes.getDate() + i);
    const k = diaKey(d), n = porDia[k] || 0;
    h += `<div class="d${k === diaKey(hoy) ? ' hoy' : ''}" aria-label="${n} series"><b>${l}</b>${palitos(Math.min(n, 10), null, 26)}</div>`;
  });
  $('#semana').innerHTML = h;
  const u = db.entrenos[db.entrenos.length - 1];
  if (u) {
    const exs = [...new Set(u.series.map(s => EX[s.ex].nombre.toLowerCase()))];
    const cal = Math.round(promedio(u.series.map(s => s.calidad)));
    $('#ultimo').innerHTML = `<h2>Último entreno</h2><div class="tarjeta"><p><b>${esc(fmtDia(u.inicio))}</b></p><p class="sub">${u.series.length} ${u.series.length === 1 ? 'serie' : 'series'} con técnica ${cal}: ${esc(exs.join(', '))}.</p><p class="mt"><button class="btn" data-ver="${u.id}">Ver detalle</button></p></div>`;
  } else $('#ultimo').innerHTML = '';
  const a = db.ajustes;
  $('#ajVoz').setAttribute('aria-pressed', a.voz); $('#ajVoz').textContent = a.voz ? 'Activada' : 'Apagada';
  $('#ajDescanso').innerHTML = [60, 90, 120, 180].map(s => `<button class="chip" data-desc="${s}" aria-pressed="${a.descanso === s}">${s < 120 ? s + ' s' : (s / 60) + ' min'}</button>`).join('');
  $('#ajCamara').innerHTML = [['user', 'Frontal'], ['environment', 'Trasera']].map(([v, t]) => `<button class="chip" data-cam="${v}" aria-pressed="${a.camara === v}">${t}</button>`).join('');
}
$('#ajVoz').onclick = () => { db.ajustes.voz = !db.ajustes.voz; guardar(); pintarInicio(); };
$('#ajDescanso').onclick = e => { const b = e.target.closest('[data-desc]'); if (b) { db.ajustes.descanso = +b.dataset.desc; guardar(); pintarInicio(); } };
$('#ajCamara').onclick = e => { const b = e.target.closest('[data-cam]'); if (b) { db.ajustes.camara = b.dataset.cam; guardar(); pintarInicio(); } };
document.addEventListener('click', e => { const b = e.target.closest('[data-ver]'); if (b) verResumen(+b.dataset.ver, 'inicio'); });
$('#irAvance').onclick = () => { pintarAvance(); pantalla('avance'); };

/* ---------- Voz ---------- */
let voz = null;
function elegirVoz() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  voz = vs.find(v => /es[-_]CL/i.test(v.lang)) || vs.find(v => /es[-_](419|US|MX|AR|CO)/i.test(v.lang)) || vs.find(v => /^es/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { elegirVoz(); speechSynthesis.onvoiceschanged = elegirVoz; }
let vozSesion = true;
function decir(t) {
  if (!db.ajustes.voz || !vozSesion || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(t);
  u.lang = voz ? voz.lang : 'es-CL'; if (voz) u.voice = voz; u.rate = 1.08;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* ---------- Detector ---------- */
let lmk = null, fsRes = null, embedObj, clsObj;
async function detector() {
  if (lmk) return lmk;
  const fs = fsRes = await FilesetResolver.forVisionTasks(new URL('mp/wasm', location.href).href.replace(/\/$/, ''));
  const op = d => ({ baseOptions: { modelAssetPath: new URL('mp/pose_landmarker_lite.task', location.href).href, delegate: d }, runningMode: 'VIDEO', numPoses: 1 });
  try { lmk = await PoseLandmarker.createFromOptions(fs, op('GPU')); }
  catch (e) { lmk = await PoseLandmarker.createFromOptions(fs, op('CPU')); }
  return lmk;
}

async function embedder() {
  if (embedObj !== undefined) return embedObj;
  try { embedObj = await ImageEmbedder.createFromOptions(fsRes, { baseOptions: { modelAssetPath: new URL('mp/mobilenet_v3_small.tflite', location.href).href, delegate: 'CPU' }, runningMode: 'IMAGE', l2Normalize: true }); }
  catch (e) { embedObj = false; }
  return embedObj;
}

async function clasificador() {
  if (clsObj !== undefined) return clsObj;
  clsObj = null;
  try { clsObj = await ImageClassifier.createFromOptions(fsRes, { baseOptions: { modelAssetPath: new URL('mp/efficientnet_lite0_int8.tflite', location.href).href, delegate: 'CPU' }, runningMode: 'IMAGE', maxResults: 5 }); }
  catch (e) { clsObj = false; }
  return clsObj;
}
/* Objetos que el clasificador ya conoce sin enseñarle */
const OBJ = [['dumbbell', 'mancuernas'], ['barbell', 'barra'], ['horizontal bar', 'barra_fija'], ['parallel bars', 'paralelas']];

/* ---------- Entreno ---------- */
const video = $('#video'), lienzo = $('#lienzo'), ctx = lienzo.getContext('2d');
let stream = null, corriendo = false, eng = null, entreno = null, serie = null, ultimaAct = 0, deArchivo = false;
let modo = 'entreno', maqActual = null, wake = null, lastVT = -1, destello = { hasta: 0, color: '' }, avisoT = null, descansoHasta = 0, descansoDicho = true, tipsVistos = {};
const CON = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];

function ajustarLienzo() {
  const r = Math.min(window.devicePixelRatio || 1, 2);
  lienzo.width = Math.round(innerWidth * r); lienzo.height = Math.round(innerHeight * r);
}
addEventListener('resize', ajustarLienzo);

async function pedirWake() { try { if ('wakeLock' in navigator) wake = await navigator.wakeLock.request('screen'); } catch (e) {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && corriendo) pedirWake(); });

function pararCamara() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
async function abrirCamara() {
  pararCamara();
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: db.ajustes.camara, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  video.removeAttribute('src'); video.srcObject = stream; video.muted = true;
  await video.play();
}
function errorCarga(msg) { $('#cargaTxt').textContent = msg; $('#cargaVolver').hidden = false; $('#carga').hidden = false; }
$('#cargaVolver').onclick = () => { corriendo = false; pararCamara(); pintarInicio(); pantalla('inicio'); };

async function empezar(archivo) {
  pantalla('entreno'); ajustarLienzo();
  $('#carga').hidden = false; $('#cargaVolver').hidden = true; $('#cargaTxt').textContent = 'Preparando el detector de postura…';
  deArchivo = !!archivo; vozSesion = !archivo;
  if (!archivo) decir(' ');
  try { await detector(); }
  catch (e) { return errorCarga('No pude cargar el detector de postura. Revisa tu conexión a internet y vuelve a intentarlo.'); }
  try {
    if (archivo) { pararCamara(); video.srcObject = null; video.src = URL.createObjectURL(archivo); video.muted = true; await video.play(); }
    else await abrirCamara();
  } catch (e) {
    if (DEMO) { // muestra la pantalla de entreno sin cámara
      $('#carga').hidden = true; eng = M.create(); entreno = { id: 9, inicio: Date.now(), series: [] };
      pintarEjercicio('sentadilla', false); $('#espera').hidden = true;
      serie = { ex: 'sentadilla', t0: Date.now(), kg: 45, seg: 0, reps: [100, 100, 78, 100, 56, 100, 100].map((c, i) => ({ n: i + 1, calidad: c, fallas: [] })) };
      pintarSerie(); mostrarAviso('Pecho arriba, no te vayas tan adelante', 'mal', 60000);
      if (/maq/.test(location.search)) { serie = null; listaMaquinas([1], [['prensa', 0.8]]); $('#entreno').classList.add('modo-maq'); }
      return;
    }
    if (e && e.name === 'NotAllowedError') return errorCarga('Chrome no tiene permiso para usar la cámara. Toca el candado junto a la dirección, activa Cámara y vuelve a intentarlo.');
    if (e && e.name === 'NotFoundError') return errorCarga('No encontré una cámara en este equipo.');
    return errorCarga(archivo ? 'No pude abrir ese video. Prueba con otro grabado con la cámara del celular.' : 'No pude abrir la cámara. Cierra otras apps que la estén usando y vuelve a intentarlo.');
  }
  $('#carga').hidden = true;
  eng = M.create(); serie = null; tipsVistos = {}; lastVT = -1;
  entreno = { id: Date.now(), inicio: Date.now(), fin: null, origen: archivo ? 'video' : 'camara', series: [] };
  pintarEjercicio(null, false); pintarSerie(); mostrarVista('ok');
  $('#espera').hidden = false; $('#btnVoz').setAttribute('aria-pressed', db.ajustes.voz && vozSesion);
  corriendo = true; ultimaAct = performance.now(); pedirWake();
  if (!archivo) modoMaquina(); else { maqActual = null; modo = 'entreno'; $('#btnMaq').textContent = 'Sin máquina elegida'; }
  requestAnimationFrame(bucle);
}
$('#btnEntrenar').onclick = () => empezar(null);
$('#btnVideo').onclick = () => $('#archivo').click();
$('#archivo').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) empezar(f); };

function bucle() {
  if (!corriendo) return;
  requestAnimationFrame(bucle);
  const ahora = performance.now();
  if (modo === 'maquina') { if (video.readyState >= 2) { dibujar(null); mirarObjeto(ahora); } return; }
  if (video.readyState >= 2 && video.currentTime !== lastVT) {
    lastVT = video.currentTime;
    let res = null;
    try { res = lmk.detectForVideo(video, ahora); } catch (e) {}
    const lm = res && res.landmarks && res.landmarks[0], wl = res && res.worldLandmarks && res.worldLandmarks[0];
    dibujar(lm);
    manejar(eng.push(lm || null, wl || null, video.videoWidth / video.videoHeight, ahora), ahora);
  }
  if (serie && ahora - ultimaAct > 9000) cerrarSerie(true);
  if (descansoHasta) tickDescanso();
  if (deArchivo && video.ended) terminar();
}

function dibujar(lm) {
  const cw = lienzo.width, ch = lienzo.height, vw = video.videoWidth, vh = video.videoHeight;
  if (!vw) return;
  const s = Math.max(cw / vw, ch / vh), dw = vw * s, dh = vh * s, ox = (cw - dw) / 2, oy = (ch - dh) / 2;
  ctx.save();
  if (!deArchivo && db.ajustes.camara === 'user') { ctx.translate(cw, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, ox, oy, dw, dh);
  if (lm) {
    const r = Math.max(2, Math.min(cw, ch) / 160);
    ctx.lineCap = 'round'; ctx.lineWidth = r * 1.6;
    ctx.strokeStyle = performance.now() < destello.hasta ? destello.color : 'rgba(238,234,224,.92)';
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = r * 2;
    ctx.beginPath();
    for (const [a, b] of CON) {
      const p = lm[a], q = lm[b];
      if (Math.min(p.visibility ?? 1, q.visibility ?? 1) < 0.3) continue;
      ctx.moveTo(ox + p.x * dw, oy + p.y * dh); ctx.lineTo(ox + q.x * dw, oy + q.y * dh);
    }
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
      const p = lm[i]; if ((p.visibility ?? 1) < 0.3) continue;
      ctx.beginPath(); ctx.arc(ox + p.x * dw, oy + p.y * dh, i === 0 ? r * 2.2 : r * 1.4, 0, 6.3); ctx.fill();
    }
  }
  ctx.restore();
}

function manejar(evs, ahora) {
  for (const e of evs) {
    if (e.type === 'ejercicio') {
      if (serie) cerrarSerie(false);
      pintarEjercicio(e.ex, !!eng.manual);
      $('#espera').hidden = true;
      if (!tipsVistos[e.ex]) { tipsVistos[e.ex] = 1; mostrarAviso(EX[e.ex].tip, 'info', 6500); }
      if (!eng.manual) decir(EX[e.ex].nombre);
    } else if (e.type === 'rep') {
      asegurarSerie(e.ex);
      serie.reps.push({ n: e.n, calidad: e.calidad, fallas: e.fallas.map(f => f.k) });
      ultimaAct = ahora; cerrarHoja('#hojaSerie'); pintarSerie();
      chispa(e.fallas.length ? '#D0342C' : '#4FC383');
      if (!e.retro) decir(e.n + (e.fallas[0] ? '. ' + e.fallas[0].m : ''));
      if (e.fallas[0]) mostrarAviso(e.fallas[0].m, 'mal');
    } else if (e.type === 'correccion') {
      if (serie) { const r = serie.reps.find(x => x.n === e.n); if (r) { r.calidad = e.calidad; r.fallas = e.fallas.map(f => f.k); } pintarSerie(); }
    } else if (e.type === 'aviso') {
      mostrarAviso(e.m, 'aviso'); decir(e.m); chispa('#D0342C');
    } else if (e.type === 'plancha') {
      asegurarSerie(e.ex); serie.seg = e.seg; serie.calPlancha = e.calidad;
      ultimaAct = ahora; cerrarHoja('#hojaSerie'); pintarSerie();
      if (e.seg > 0 && e.seg % 10 === 0) decir(e.seg + ' segundos');
    } else if (e.type === 'vista') mostrarVista(e.estado, e.m);
  }
}
function chispa(c) { destello = { hasta: performance.now() + 350, color: c }; }
function mostrarAviso(m, tipo, ms) {
  const a = $('#aviso'); a.textContent = m; a.className = 'aviso on ' + (tipo || '');
  clearTimeout(avisoT); avisoT = setTimeout(() => a.classList.remove('on'), ms || 3200);
}
function mostrarVista(estado, m) { const v = $('#vista'); v.textContent = m || ''; v.classList.toggle('on', estado !== 'ok'); }
function pintarEjercicio(ex, manual) {
  const d = ex && EX[ex];
  $('#ejPunto').style.background = d ? d.color : 'var(--goma3)';
  $('#ejNombre').textContent = d ? d.nombre : 'Esperando movimiento';
  const unica = maqActual && M.MAQ[maqActual].ej.length === 1;
  $('#ejModo').textContent = d ? (manual ? (unica ? 'Por la máquina' : 'Elegido por ti') : 'Detectado solo') : 'Toca para elegir el ejercicio';
}
function asegurarSerie(ex) {
  if (serie && serie.ex === ex) return;
  if (serie) cerrarSerie(false);
  serie = { ex, t0: Date.now(), reps: [], seg: 0, kg: ultimoKg(ex) };
}
function pintarSerie() {
  const d = serie && EX[serie.ex];
  const placa = $('#placa');
  placa.style.background = d ? d.color : 'var(--goma3)';
  placa.style.color = d && claro(d.color) ? 'var(--goma)' : 'var(--tiza)';
  const tiempo = d && d.tiempo;
  $('#num').textContent = !serie ? 0 : tiempo ? serie.seg : serie.reps.length;
  $('#unidad').textContent = tiempo ? 'segundos' : 'reps';
  if (!serie) { $('#tec').textContent = ''; $('#palitos').innerHTML = ''; return; }
  const cal = tiempo ? serie.calPlancha : Math.round(promedio(serie.reps.map(r => r.calidad)));
  $('#tec').textContent = (tiempo ? serie.seg : serie.reps.length) ? 'Técnica ' + cal : '';
  $('#palitos').innerHTML = tiempo ? '' : palitos(serie.reps.length, serie.reps.map(r => colorCal(r.calidad)), 38);
}

function cerrarSerie(reiniciarMotor) {
  if (!serie) return;
  const s = serie; serie = null;
  if (reiniciarMotor && eng) eng.endSet();
  pintarSerie();
  if (!(s.reps.length || s.seg >= 5)) return;
  const fc = {}; s.reps.forEach(r => r.fallas.forEach(k => fc[k] = (fc[k] || 0) + 1));
  const reg = { maq: maqActual, ex: s.ex, reps: s.reps.length, seg: s.seg, calidad: s.seg ? s.calPlancha : Math.round(promedio(s.reps.map(r => r.calidad))), fallas: fc, kg: s.kg, t0: s.t0, t1: Date.now(), detalle: s.reps.map(r => r.calidad) };
  entreno.series.push(reg); guardarEntreno();
  hojaSerie(reg);
}
$('#btnSerie').onclick = () => cerrarSerie(true);

function guardarEntreno() {
  const i = db.entrenos.findIndex(e => e.id === entreno.id);
  if (i < 0) db.entrenos.push(entreno); else db.entrenos[i] = entreno;
  guardar();
}
function fallaTop(reg) {
  const k = Object.entries(reg.fallas || {}).sort((a, b) => b[1] - a[1])[0];
  return k ? FALLAS[reg.ex][k[0]] : '';
}
function hojaSerie(reg) {
  const d = EX[reg.ex], n = entreno.series.filter(s => s.ex === reg.ex).length, top = fallaTop(reg);
  const h = $('#hojaSerie');
  h.innerHTML = `<p class="sub">Serie ${n} de ${esc(d.nombre.toLowerCase())}</p>
   <p class="grande">${d.tiempo ? reg.seg + ' segundos' : reg.reps + (reg.reps === 1 ? ' repetición' : ' repeticiones')}</p>
   <p class="mt">Técnica ${reg.calidad}${top ? '. Lo que más se repitió: ' + esc(top.charAt(0).toLowerCase() + top.slice(1)) + '.' : '. Bien hecho.'}</p>
   ${d.tiempo || reg.ex === 'flexiones' ? '' : `<div class="peso"><button data-kg="-2.5" aria-label="Menos peso">−</button><input id="kg" inputmode="decimal" placeholder="—" value="${reg.kg ?? ''}" aria-label="Peso en kilos"><span>kg</span><button data-kg="2.5" aria-label="Más peso">+</button></div>`}
   <p class="mt sub" id="descanso"></p>
   <div class="acciones"><button class="btn claro" id="hSeguir">Seguir</button><button class="btn" id="hFin">Terminar entreno</button></div>`;
  const kg = h.querySelector('#kg');
  const setKg = v => { reg.kg = v === '' || isNaN(v) ? null : Math.max(0, Math.round(v * 4) / 4); if (kg) kg.value = reg.kg ?? ''; guardarEntreno(); };
  h.querySelectorAll('[data-kg]').forEach(b => b.onclick = () => setKg((reg.kg || 0) + +b.dataset.kg));
  if (kg) kg.onchange = () => setKg(parseFloat(kg.value.replace(',', '.')));
  h.querySelector('#hSeguir').onclick = () => cerrarHoja('#hojaSerie');
  h.querySelector('#hFin').onclick = terminar;
  h.classList.add('on');
  descansoHasta = deArchivo ? 0 : performance.now() + db.ajustes.descanso * 1000; descansoDicho = false; tickDescanso();
}
function tickDescanso() {
  const el = $('#descanso'); if (!descansoHasta) { if (el) el.textContent = ''; return; }
  const r = Math.ceil((descansoHasta - performance.now()) / 1000);
  if (r <= 0) {
    if (el) el.textContent = 'Descanso listo.';
    if (!descansoDicho) { descansoDicho = true; decir('Descanso listo. Vamos con la siguiente serie.'); }
    descansoHasta = 0; return;
  }
  if (el) el.textContent = `Descanso ${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`;
}
function cerrarHoja(sel) { $(sel).classList.remove('on'); if (sel === '#hojaSerie') descansoHasta = 0; }

/* Elegir ejercicio a mano */
$('#btnEj').onclick = () => {
  const h = $('#hojaEj');
  h.innerHTML = `<h3>¿Qué ejercicio vas a hacer?</h3><p class="sub mt">Si lo eliges, dejo de adivinar.</p><div class="lista mt">
   <button data-ej=""><span class="punto" style="background:var(--goma3)"></span>Que lo detecte solo</button>
   ${(maqActual ? M.MAQ[maqActual].ej : Object.keys(EX)).map(k => `<button data-ej="${k}"><span class="punto" style="background:${EX[k].color}"></span>${esc(EX[k].nombre)}</button>`).join('')}</div>
   <div class="acciones"><button class="btn" id="ejMaq">Cambiar máquina</button><button class="btn" id="ejCerrar">Cerrar</button></div>`;
  h.classList.add('on');
  h.querySelector('#ejCerrar').onclick = () => cerrarHoja('#hojaEj');
  h.querySelector('#ejMaq').onclick = modoMaquina;
  h.querySelectorAll('[data-ej]').forEach(b => b.onclick = () => {
    const ex = b.dataset.ej || null;
    cerrarHoja('#hojaEj');
    if (!eng) return;
    if (ex && serie && serie.ex !== ex) cerrarSerie(false);
    manejar(eng.setManual(ex, performance.now()), performance.now());
    pintarEjercicio(eng.ex, !!ex);
  });
};
$('#btnVoz').onclick = () => { db.ajustes.voz = !db.ajustes.voz; guardar(); $('#btnVoz').setAttribute('aria-pressed', db.ajustes.voz && vozSesion); if (!db.ajustes.voz && 'speechSynthesis' in window) speechSynthesis.cancel(); };
$('#btnGirar').onclick = async () => { if (deArchivo) return; db.ajustes.camara = db.ajustes.camara === 'user' ? 'environment' : 'user'; guardar(); try { await abrirCamara(); } catch (e) { mostrarAviso('No pude cambiar de cámara.', 'mal'); } };
$('#btnFin').onclick = terminar;
$('#btnMaq').onclick = modoMaquina;

/* ---------- Mostrar la máquina ---------- */
const capt = document.createElement('canvas'); capt.width = capt.height = 256;
function recorte() {
  const vw = video.videoWidth, vh = video.videoHeight, m = Math.min(vw, vh) * 0.8;
  capt.getContext('2d').drawImage(video, (vw - m) / 2, (vh - m) / 2, m, m, 0, 0, 256, 256);
}
function huella() {
  recorte();
  return Array.from(embedObj.embed(capt).embeddings[0].floatEmbedding, x => Math.round(x * 1000) / 1000);
}
function coseno(a, b) { let s = 0, na = 0, nb = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; } return s / Math.sqrt(na * nb || 1); }
function objetoVisto() {
  if (!clsObj || !video.videoWidth) return null;
  try {
    recorte();
    const cats = clsObj.classify(capt).classifications[0].categories;
    for (const c of cats) { const o = OBJ.find(([n]) => (c.categoryName || '').toLowerCase() === n); if (o && c.score >= 0.12) return [o[1], c.score]; }
  } catch (e) {}
  return null;
}
let vistoT = 0, vistoK = null, vistoN = 0;
function mirarObjeto(ahora) { // en modo máquina, cada 0,6 s: si ve mancuernas (u otro objeto conocido) dos veces seguidas, la elige sola
  if (ahora - vistoT < 600 || !clsObj) return;
  vistoT = ahora;
  const o = objetoVisto();
  if (o && o[1] >= 0.25) { vistoN = o[0] === vistoK ? vistoN + 1 : 1; vistoK = o[0]; } else { vistoN = 0; vistoK = null; }
  if (vistoN >= 2 && $('#mListo')) { const k = vistoK; vistoN = 0; vistoK = null; usarMaquina(k, null); mostrarAviso('Reconocí ' + M.MAQ[k].nombre.toLowerCase() + '. Si no es, toca su nombre arriba.', 'info', 4000); }
}
const parecidas = v => Object.entries(db.maquinas).filter(([k, l]) => M.MAQ[k] && l.length).map(([k, l]) => [k, Math.max(...l.map(e => coseno(v, e)))]).sort((a, b) => b[1] - a[1]);
function modoMaquina() {
  if (!eng) return;
  if (serie) cerrarSerie(true);
  modo = 'maquina'; $('#entreno').classList.add('modo-maq');
  ['#hojaSerie', '#hojaEj'].forEach(cerrarHoja);
  const h = $('#hojaMaq');
  h.innerHTML = `<h3>Muéstrame la máquina</h3><p class="sub mt">Apunta la cámara a la máquina o a las pesas que vas a usar, dentro del cuadro. Las mancuernas, la barra y la barra de dominadas las reconozco solas; para lo demás toca Listo.</p>
   <div class="acciones"><button class="btn claro" id="mListo">Listo</button><button class="btn" id="mLista">Elegir de la lista</button><button class="btn" id="mSin">Sin máquina</button></div>`;
  h.classList.add('on');
  h.querySelector('#mListo').onclick = capturarMaquina;
  h.querySelector('#mLista').onclick = () => listaMaquinas(null, []);
  h.querySelector('#mSin').onclick = () => usarMaquina(null, null);
  vistoN = 0; vistoK = null; clasificador();
  decir('Muéstrame la máquina');
}
async function capturarMaquina() {
  const b = $('#mListo'); if (b) { b.disabled = true; b.textContent = 'Mirando…'; }
  const e = await embedder(); let v = null, sug = [];
  if (e && video.videoWidth) { try { v = huella(); sug = parecidas(v).filter(x => x[1] >= 0.6).slice(0, 3); } catch (err) { v = null; } }
  await clasificador(); const o = objetoVisto();
  if (o) sug = [[o[0], 1], ...sug.filter(x => x[0] !== o[0])].slice(0, 3);
  listaMaquinas(v, sug);
}
function listaMaquinas(v, sug) {
  const h = $('#hojaMaq'), Q = M.MAQ;
  const fila = k => `<button data-maq="${k}"><span class="punto" style="background:${EX[Q[k].ej[0]].color}"></span><span>${esc(Q[k].nombre)}<small>${esc(Q[k].ej.map(x => EX[x].nombre).join(', '))}</small></span></button>`;
  const resto = Object.keys(Q).filter(k => !sug.some(x => x[0] === k));
  h.innerHTML = `<h3>${sug.length ? (sug.length === 1 ? 'Creo que es esta' : 'Creo que es una de estas') : '¿Qué máquina es?'}</h3>
   ${sug.length ? `<div class="lista mt">${sug.map(([k]) => fila(k)).join('')}</div><p class="sub mt">Si no es ninguna, elígela abajo.</p>`
     : `<p class="sub mt">${v ? 'Todavía no conozco esta máquina. Dime cuál es y la próxima vez la reconozco sola.' : 'Elige la máquina que vas a usar.'}</p>`}
   <div class="lista mt">${resto.map(fila).join('')}</div>
   <div class="acciones"><button class="btn" id="mOtra">Volver a mostrarla</button><button class="btn" id="mSin2">Sin máquina</button></div>`;
  h.classList.add('on'); h.scrollTop = 0;
  h.querySelectorAll('[data-maq]').forEach(b => b.onclick = () => usarMaquina(b.dataset.maq, v));
  h.querySelector('#mOtra').onclick = modoMaquina;
  h.querySelector('#mSin2').onclick = () => usarMaquina(null, null);
}
function usarMaquina(k, v) {
  if (k && v) { const l = db.maquinas[k] = db.maquinas[k] || []; l.push(v); if (l.length > 8) l.shift(); guardar(); }
  maqActual = k; modo = 'entreno'; lastVT = -1;
  $('#entreno').classList.remove('modo-maq'); cerrarHoja('#hojaMaq');
  const ahora = performance.now();
  manejar(eng.setPermitidos(k ? M.MAQ[k].ej : null, ahora), ahora);
  pintarEjercicio(eng.ex, !!eng.manual);
  $('#btnMaq').textContent = k ? M.MAQ[k].nombre : 'Sin máquina elegida';
  const ej = k ? M.MAQ[k].ej : null;
  $('#espera').textContent = ej && ej.length > 1 ? 'Empieza. Busco entre: ' + ej.map(x => EX[x].nombre.toLowerCase()).join(', ') + '.' : 'Empieza el ejercicio y lo reconozco solo.';
  $('#espera').hidden = !!eng.ex;
  if (k && ej.length > 1) decir(M.MAQ[k].nombre + '. Empieza cuando quieras.');
  else if (!k) decir('Empieza cuando quieras.');
  ultimaAct = ahora;
}

function terminar() {
  if (!corriendo && !entreno) return;
  if (serie) cerrarSerie(true);
  corriendo = false; pararCamara(); video.pause();
  if (wake) { wake.release().catch(() => {}); wake = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  ['#hojaSerie', '#hojaEj'].forEach(cerrarHoja);
  const e = entreno; entreno = null;
  if (!e || !e.series.length) { if (e) db.entrenos = db.entrenos.filter(x => x.id !== e.id); guardar(); pintarInicio(); pantalla('inicio'); return; }
  e.fin = Date.now(); entreno = e; guardarEntreno(); entreno = null;
  verResumen(e.id, 'inicio', true);
}

/* ---------- Resumen de un entreno ---------- */
function verResumen(id, volver, recien) {
  const e = db.entrenos.find(x => x.id === id);
  if (!e) { pintarInicio(); return pantalla('inicio'); }
  const grupos = {}; e.series.forEach((s, i) => (grupos[s.ex] = grupos[s.ex] || []).push([s, i]));
  const min = e.fin ? Math.max(1, Math.round((e.fin - e.inicio) / 60000)) : null;
  let h = `<div class="top"><div><h1 class="marca" style="font-size:44px">${recien ? 'Entreno guardado' : esc(fmtDia(e.inicio))}</h1>
   <p class="fecha">${recien ? esc(fmtDia(e.inicio)) + '. ' : ''}${e.series.length} ${e.series.length === 1 ? 'serie' : 'series'}${min ? ' en ' + min + ' min' : ''}${e.origen === 'video' ? ', desde un video' : ''}.</p></div></div>`;
  for (const [ex, ss] of Object.entries(grupos)) {
    const d = EX[ex], fc = {};
    ss.forEach(([s]) => Object.entries(s.fallas || {}).forEach(([k, n]) => fc[k] = (fc[k] || 0) + n));
    const top = Object.entries(fc).sort((a, b) => b[1] - a[1])[0];
    h += `<h2 style="display:flex;gap:10px;align-items:center"><span class="punto" style="background:${d.color}"></span>${esc(d.nombre)}</h2>`;
    ss.forEach(([s, i], j) => {
      h += `<div class="serie-f"><span>Serie ${j + 1}: ${d.tiempo ? s.seg + ' s' : s.reps + ' reps'}${s.kg != null ? ', ' + s.kg + ' kg' : ''}, técnica ${s.calidad}</span><button class="borrar" data-borrar="${i}">Borrar</button></div>`;
    });
    if (top) h += `<p class="sub mt">Para la próxima: ${esc(FALLAS[ex][top[0]].charAt(0).toLowerCase() + FALLAS[ex][top[0]].slice(1))}.</p>`;
  }
  h += `<div class="acciones"><button class="btn claro" id="rListo">Listo</button></div>`;
  const r = $('#resumen'); r.innerHTML = h; pantalla('resumen');
  r.querySelector('#rListo').onclick = () => { if (volver === 'avance') { pintarAvance(); pantalla('avance'); } else { pintarInicio(); pantalla('inicio'); } };
  r.querySelectorAll('[data-borrar]').forEach(b => b.onclick = () => {
    if (!b.classList.contains('seguro')) { b.classList.add('seguro'); b.textContent = 'Toca otra vez para borrar'; return; }
    e.series.splice(+b.dataset.borrar, 1);
    if (!e.series.length) db.entrenos = db.entrenos.filter(x => x.id !== e.id);
    guardar();
    if (e.series.length) verResumen(e.id, volver); else { pintarInicio(); pantalla('inicio'); }
  });
}

/* ---------- Avance ---------- */
function linea(vals, color) {
  if (vals.length < 2) return '';
  const w = 120, h = 34, n = vals.length;
  const pts = vals.map((v, i) => [(i / (n - 1)) * (w - 6) + 3, h - 3 - ((Math.max(30, v) - 30) / 70) * (h - 6)]);
  const last = pts[n - 1];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#EEEAE0" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" opacity=".8"/><circle cx="${last[0]}" cy="${last[1]}" r="4" fill="${color}" stroke="#1E2022" stroke-width="1.5"/></svg>`;
}
function pintarAvance() {
  const ss = todasSeries();
  let h = `<div class="top"><h1 class="marca" style="font-size:48px">Tu avance</h1><button class="btn" id="aVolver">Volver</button></div>`;
  if (!ss.length) {
    h += `<p class="mt sub">Todavía no hay series guardadas. Haz tu primer entreno y aquí vas a ver tus repeticiones, pesos y cómo mejora tu técnica.</p>`;
  } else {
    // últimos 28 días
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const lunes = new Date(hoy); lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7) - 21);
    const porDia = {}; ss.forEach(s => porDia[diaKey(s.dia)] = (porDia[diaKey(s.dia)] || 0) + 1);
    let dias = 0, cal = '';
    for (let i = 0; i < 28; i++) {
      const d = new Date(lunes); d.setDate(lunes.getDate() + i);
      const n = porDia[diaKey(d)] || 0; if (n) dias++;
      cal += d > hoy ? '<div class="vacio"></div>' : `<div aria-label="${d.getDate()}: ${n} series">${d.getDate()}${palitos(Math.min(n, 5), null, 20)}</div>`;
    }
    h += `<h2>Últimas cuatro semanas</h2><p class="sub">Entrenaste ${dias} ${dias === 1 ? 'día' : 'días'}. Cada palito es una serie.</p><div class="mes mt">${'LMMJVSD'.split('').map(l => `<b class="centro sub" style="font:700 15px var(--display)">${l}</b>`).join('')}${cal}</div>`;
    h += `<h2>Por ejercicio</h2>`;
    for (const [ex, d] of Object.entries(EX)) {
      const de = ss.filter(s => s.ex === ex); if (!de.length) continue;
      const ult = de[de.length - 1], diaUlt = diaKey(ult.dia), hoyUlt = de.filter(s => diaKey(s.dia) === diaUlt);
      let mejor;
      if (d.tiempo) mejor = 'Mejor plancha: ' + Math.max(...de.map(s => s.seg)) + ' s';
      else {
        const conKg = de.filter(s => s.kg);
        if (conKg.length) { const m = conKg.reduce((a, b) => b.kg > a.kg || (b.kg === a.kg && b.reps > a.reps) ? b : a); mejor = `Más peso: ${m.kg} kg por ${m.reps}`; }
        else mejor = 'Más repeticiones en una serie: ' + Math.max(...de.map(s => s.reps));
      }
      const resumen = d.tiempo ? hoyUlt.map(s => s.seg + ' s').join(', ') : hoyUlt.map(s => s.reps + (s.kg ? '×' + s.kg + ' kg' : '')).join(', ');
      h += `<div class="tarjeta mt"><div class="fila" style="padding:0;border:0"><h3 style="display:flex;gap:10px;align-items:center"><span class="punto" style="background:${d.color}"></span>${esc(d.nombre)}</h3>${linea(de.slice(-12).map(s => s.calidad), d.color)}</div>
       <p class="mt">Última vez, ${esc(fmtDia(ult.dia).toLowerCase())}: ${esc(resumen)}.</p><p class="sub">${esc(mejor)}. Técnica promedio de las últimas series: ${Math.round(promedio(de.slice(-5).map(s => s.calidad)))}.</p></div>`;
    }
    h += `<h2>Entrenos</h2><div class="tarjeta">${db.entrenos.slice().reverse().slice(0, 30).map(e => `<div class="serie-f"><span>${esc(fmtDia(e.inicio))}: ${e.series.length} series</span><button class="enlace" data-ver2="${e.id}">Ver</button></div>`).join('')}</div>`;
  }
  h += `<h2>Respaldo</h2><p class="sub">Tus datos quedan guardados solo en este celular. Descarga un respaldo de vez en cuando.</p>
   <div class="acciones"><button class="btn" id="aExp">Descargar respaldo</button><button class="btn" id="aImp">Cargar respaldo</button><input type="file" id="aArch" accept="application/json,.json" hidden></div><p class="sub mt" id="aMsg"></p>`;
  const a = $('#avance'); a.innerHTML = h;
  a.querySelector('#aVolver').onclick = () => { pintarInicio(); pantalla('inicio'); };
  a.querySelectorAll('[data-ver2]').forEach(b => b.onclick = () => verResumen(+b.dataset.ver2, 'avance'));
  a.querySelector('#aExp').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
    const l = document.createElement('a'); l.href = url; l.download = 'fierro-respaldo-' + diaKey(Date.now()) + '.json'; l.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  a.querySelector('#aImp').onclick = () => a.querySelector('#aArch').click();
  a.querySelector('#aArch').onchange = async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!Array.isArray(d.entrenos)) throw 0;
      const ids = new Set(db.entrenos.map(e => e.id));
      d.entrenos.forEach(e => { if (e && e.id && Array.isArray(e.series) && !ids.has(e.id)) db.entrenos.push(e); });
      db.entrenos.sort((x, y) => x.inicio - y.inicio); guardar(); pintarAvance();
      $('#aMsg').textContent = 'Respaldo cargado.';
    } catch (e) { $('#aMsg').textContent = 'Ese archivo no es un respaldo de Fierro.'; }
  };
}

pintarInicio();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
