// The Dawn Bakery v0.4.0 — 2D stack-flipping bakery puzzle.
// Vanilla Canvas 2D, no build step. Sim rules live in physics.js.
import {
  VERSION, LOAVES, LEVELS, DISTRICTS, districtFor, budgetFor, runForLevel, applyFlip, undo,
  rankFor, scoreFor, coinsFor, proofingFor, ovenFlips, PROOF_LIMIT, GLAZE_COST, PEEL_COST,
} from './physics.js?v=0.4.0';

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

// ---------- save ----------
const SAVE_KEY = 'dawn-bakery-save-v1';
let save = { unlocked: 1, best: {}, coins: 0, banked: [], purchases: {}, shake: false, flash: false, volume: 70, muted: false };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { /* fresh */ }
const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* private mode */ } };

// ---------- audio (synth, no assets) ----------
let audio = null;
function ensureAudio() {
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; } }
  if (audio && audio.state === 'suspended') audio.resume().catch(() => {});
}
function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null) {
  if (!audio || save.muted) return;
  try { toneInner(freq, dur, type, gain, slideTo); } catch { /* audio torn down */ }
}
function toneInner(freq, dur, type, gain, slideTo) {
  const t = audio.currentTime;
  const osc = audio.createOscillator(), g = audio.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain * (save.volume / 100), t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(audio.destination); osc.start(t); osc.stop(t + dur + 0.02);
}
function noiseBurst(dur = 0.18, gain = 0.1, freq = 900) {
  if (!audio || save.muted) return;
  try { noiseInner(dur, gain, freq); } catch { /* audio torn down */ }
}
function noiseInner(dur, gain, freq) {
  const t = audio.currentTime, len = Math.floor(audio.sampleRate * dur);
  const buf = audio.createBuffer(1, len, audio.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = audio.createBufferSource(); src.buffer = buf;
  const filter = audio.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = audio.createGain(); g.gain.value = gain * (save.volume / 100);
  src.connect(filter).connect(g).connect(audio.destination); src.start(t);
}
const sfx = {
  flip: () => { noiseBurst(0.22, 0.12, 700); tone(180, 0.16, 'triangle', 0.1, 90); },
  land: () => tone(95, 0.14, 'sine', 0.2, 60),
  deny: () => tone(140, 0.16, 'square', 0.05, 110),
  serve: () => { tone(880, 0.5, 'sine', 0.14); setTimeout(() => tone(1318, 0.6, 'sine', 0.12), 130); },
  coin: () => tone(1568, 0.18, 'triangle', 0.1),
  crack: () => { noiseBurst(0.3, 0.2, 2400); tone(320, 0.25, 'square', 0.06, 90); },
  oven: () => { noiseBurst(0.5, 0.14, 500); tone(130, 0.4, 'triangle', 0.1, 65); },
  glaze: () => { tone(1046, 0.2, 'sine', 0.1); setTimeout(() => tone(1568, 0.25, 'sine', 0.09), 90); },
};

// ---------- state ----------
let screen = 'menu';            // menu | play | served
let paused = false;
let levelIndex = 0;
let run = null;
let hover = -1;                 // hovered stack index
let selected = 0;               // keyboard-selected stack index
let anim = null;                // {t, dur, from:Map uid->{x,y}, to:Map, flipIndex}
let particles = [];
let shake = 0;
let toastTimer = 0;
let servedAt = 0;
let pendingEvents = [];         // sim events from the flip in flight
let glazeArmed = false;         // next loaf click glazes instead of flipping
let ovenFlashUntil = 0;         // oven door just opened (visual)
let crackTimer = 0;

function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

// ---------- layout ----------
function view() {
  const w = canvas.width, h = canvas.height;
  const s = Math.min(w / 1280, h / 720);
  return { w, h, s };
}
function stackLayout(n) {
  const { w, h, s } = view();
  const loafW = 330 * s, loafH = 56 * s;
  const cx = w * (w < 760 ? 0.56 : 0.60);
  const boardY = h * 0.80;
  const pos = [];
  for (let i = 0; i < n; i++) {
    pos.push({ x: cx, y: boardY - loafH * (i + 0.5), w: loafW, h: loafH });
  }
  return { pos, boardY, cx, loafW, loafH, s };
}
function currentPositions() {
  const n = run ? run.stack.length : LEVELS[0].stack.length;
  const { pos } = stackLayout(n);
  const stack = run ? run.stack : LEVELS[0].stack.map((type, uid) => ({ uid, type }));
  const map = new Map();
  stack.forEach((loaf, i) => map.set(loaf.uid, { ...pos[i], index: i }));
  if (anim) {
    const t = Math.min(1, anim.t / anim.dur);
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    for (const [uid, to] of map) {
      const from = anim.from.get(uid);
      if (from && (from.x !== to.x || from.y !== to.y)) {
        const arc = Math.sin(ease * Math.PI) * 90 * view().s;
        map.set(uid, {
          ...to,
          x: from.x + (to.x - from.x) * ease + Math.sin(ease * Math.PI) * 46 * view().s,
          y: from.y + (to.y - from.y) * ease - arc,
          tilt: Math.sin(ease * Math.PI) * 0.5,
        });
      }
    }
  }
  return map;
}

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function seededDots(seed, count, w, h) {
  let a = seed * 2654435761 >>> 0;
  const dots = [];
  for (let i = 0; i < count; i++) {
    a = (a * 1664525 + 1013904223) >>> 0;
    const x = ((a >>> 8) % 1000) / 1000 - 0.5;
    a = (a * 1664525 + 1013904223) >>> 0;
    const y = ((a >>> 8) % 1000) / 1000 - 0.5;
    dots.push([x * w * 0.82, y * h * 0.55]);
  }
  return dots;
}

function drawLoaf(loaf, p, opts = {}) {
  const def = LOAVES[loaf.type];
  const { x, y, w, h } = p;
  ctx.save();
  ctx.translate(x, y);
  if (p.tilt) ctx.rotate(p.tilt * 0.35);
  // shadow
  ctx.fillStyle = 'rgba(30,16,10,.35)';
  ctx.beginPath(); ctx.ellipse(0, h * 0.52, w * 0.48, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  // body: domed loaf
  const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  grad.addColorStop(0, def.crust);
  grad.addColorStop(0.55, def.crust);
  grad.addColorStop(1, def.dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-w / 2, h * 0.34);
  ctx.bezierCurveTo(-w / 2, -h * 0.42, -w * 0.28, -h * 0.58, 0, -h * 0.58);
  ctx.bezierCurveTo(w * 0.28, -h * 0.58, w / 2, -h * 0.42, w / 2, h * 0.34);
  ctx.quadraticCurveTo(0, h * 0.52, -w / 2, h * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,34,16,.55)'; ctx.lineWidth = Math.max(1, h * 0.035); ctx.stroke();
  // top highlight
  ctx.fillStyle = 'rgba(255,240,210,.28)';
  ctx.beginPath(); ctx.ellipse(-w * 0.12, -h * 0.38, w * 0.30, h * 0.16, -0.08, 0, Math.PI * 2); ctx.fill();
  // scoring pattern
  ctx.strokeStyle = 'rgba(255,238,205,.85)';
  ctx.fillStyle = 'rgba(255,238,205,.9)';
  ctx.lineWidth = Math.max(1.4, h * 0.06); ctx.lineCap = 'round';
  const s = h / 56;
  if (def.score === 'slash') {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.moveTo(i * w * 0.24 - 16 * s, -h * 0.34);
      ctx.quadraticCurveTo(i * w * 0.24, -h * 0.44, i * w * 0.24 + 16 * s, -h * 0.30); ctx.stroke();
    }
  } else if (def.score === 'cross') {
    ctx.beginPath();
    ctx.moveTo(-w * 0.30, -h * 0.36); ctx.lineTo(w * 0.30, -h * 0.36);
    ctx.moveTo(0, -h * 0.52); ctx.lineTo(0, -h * 0.18); ctx.stroke();
  } else if (def.score === 'seeds' || def.score === 'poppy' || def.score === 'oats') {
    const dots = seededDots(loaf.uid * 7 + loaf.type + 3, def.score === 'poppy' ? 42 : 26, w, h);
    ctx.fillStyle = def.score === 'poppy' ? 'rgba(40,30,40,.85)'
      : def.score === 'oats' ? 'rgba(246,226,180,.95)' : 'rgba(250,238,205,.95)';
    for (const [dx, dy] of dots) {
      ctx.beginPath();
      ctx.ellipse(dx, dy - h * 0.16, (def.score === 'oats' ? 5 : 3.2) * s, 2.2 * s, dx, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (def.score === 'knot') {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.arc(i * w * 0.26, -h * 0.34, 11 * s, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (def.score === 'petals') {
    ctx.strokeStyle = 'rgba(255,226,170,.9)';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(i * w * 0.17, -h * 0.34, 12 * s, 6 * s, i * 0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (def.score === 'star') {
    ctx.strokeStyle = 'rgba(90,52,66,.85)';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 4 / 5);
      const px = Math.cos(a) * 17 * s, py = -h * 0.34 + Math.sin(a) * 13 * s;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = 'rgba(90,52,66,.8)';
    for (const [dx, dy] of seededDots(loaf.uid * 5 + 11, 14, w, h)) {
      ctx.beginPath(); ctx.arc(dx, dy - h * 0.14, 2 * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (def.score === 'rings') {
    ctx.strokeStyle = 'rgba(232,201,160,.75)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.ellipse(i * w * 0.27, -h * 0.30, 17 * s, 7 * s, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // sesame glaze: golden sheen + sesame flecks
  if (opts.glazed) {
    ctx.fillStyle = 'rgba(255,196,84,.34)';
    ctx.beginPath();
    ctx.moveTo(-w / 2, h * 0.34);
    ctx.bezierCurveTo(-w / 2, -h * 0.42, -w * 0.28, -h * 0.58, 0, -h * 0.58);
    ctx.bezierCurveTo(w * 0.28, -h * 0.58, w / 2, -h * 0.42, w / 2, h * 0.34);
    ctx.quadraticCurveTo(0, h * 0.52, -w / 2, h * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,244,205,.95)';
    for (const [dx, dy] of seededDots(loaf.uid * 13 + 7, 30, w, h)) {
      ctx.beginPath(); ctx.ellipse(dx, dy - h * 0.14, 3.4 * s, 1.9 * s, dx, 0, Math.PI * 2); ctx.fill();
    }
  }
  // proof fissures: at the limit the crust is one proof from cracking
  if (opts.proof >= PROOF_LIMIT || opts.cracked) {
    ctx.strokeStyle = 'rgba(38,20,12,.9)'; ctx.lineWidth = Math.max(1.6, h * 0.045);
    ctx.beginPath();
    ctx.moveTo(-w * 0.30, -h * 0.40); ctx.lineTo(-w * 0.18, -h * 0.12); ctx.lineTo(-w * 0.27, h * 0.16);
    ctx.moveTo(w * 0.06, -h * 0.52); ctx.lineTo(w * 0.16, -h * 0.20); ctx.lineTo(w * 0.05, h * 0.10);
    ctx.moveTo(w * 0.34, -h * 0.36); ctx.lineTo(w * 0.26, -h * 0.08); ctx.lineTo(w * 0.36, h * 0.18);
    ctx.stroke();
  }
  // chalk initial, so every loaf reads at a glance
  ctx.fillStyle = 'rgba(255,246,224,.92)';
  ctx.font = `bold ${Math.round(h * 0.42)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(def.name[0], -w * 0.40, h * 0.10);
  ctx.restore();
  // proof pips on the right shoulder: filled = proofs taken
  if (opts.proofing) {
    ctx.save();
    for (let i = 0; i < PROOF_LIMIT; i++) {
      const px = x + w * 0.36 + i * h * 0.30, py = y + h * 0.30;
      ctx.beginPath(); ctx.arc(px, py, h * 0.105, 0, Math.PI * 2);
      if (opts.glazed) { ctx.fillStyle = '#e8b64c'; ctx.fill(); }
      else if (i < opts.proof) {
        ctx.fillStyle = opts.proof >= PROOF_LIMIT ? '#c14e3e' : '#e08a3c'; ctx.fill();
      } else { ctx.strokeStyle = 'rgba(255,246,224,.75)'; ctx.lineWidth = 1.6; ctx.stroke(); }
    }
    ctx.restore();
  }
  if (opts.ring) {
    ctx.save();
    ctx.strokeStyle = opts.ring; ctx.lineWidth = 2.4; ctx.setLineDash([7, 5]);
    rr(x - w / 2 - 7, y - h / 2 - 7, w + 14, h + 14, 16); ctx.stroke();
    ctx.restore();
  }
}

function activeDistrict() {
  // Menu previews the morning the player is up to; play shows its own.
  const idx = screen === 'menu'
    ? Math.min(Math.max(0, save.unlocked - 1), LEVELS.length - 1)
    : levelIndex;
  return districtFor(idx);
}
function drawScene(now) {
  const { w, h, s } = view();
  const district = activeDistrict();
  // wall (market morning warms it, festival dawn roses it)
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  const wallCols = [
    ['#3a2430', '#4a2e2c', '#33201f'],
    ['#42302a', '#54362a', '#38241f'],
    ['#462838', '#55303a', '#38222a'],
  ][district];
  wall.addColorStop(0, wallCols[0]); wall.addColorStop(0.62, wallCols[1]); wall.addColorStop(1, wallCols[2]);
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);
  // dawn window (lightens as orders are served)
  const servedCount = Object.keys(save.best).length;
  const dawn = Math.min(1, servedCount / LEVELS.length);
  const wx = w * 0.045, wy = h * 0.07, ww = 210 * s, wh = 250 * s;
  const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
  const skyCols = [
    [dawn > 0.5 ? '#7a6aa8' : '#2e2a55', dawn > 0.5 ? '#e08a5e' : '#8a4a5e', '#e8a34c'],
    ['#8a7ab0', '#e89a62', '#f2bc62'],
    ['#a87aa8', '#f09a72', '#ffc46a'],
  ][district];
  sky.addColorStop(0, skyCols[0]);
  sky.addColorStop(0.65, skyCols[1]);
  sky.addColorStop(1, skyCols[2]);
  ctx.fillStyle = sky; rr(wx, wy, ww, wh, 90 * s); ctx.fill();
  ctx.save(); rr(wx, wy, ww, wh, 90 * s); ctx.clip();
  ctx.fillStyle = 'rgba(255,230,180,.9)';
  ctx.beginPath(); ctx.arc(wx + ww * 0.68, wy + wh * (0.86 - dawn * 0.4 - district * 0.14), 24 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241820';
  ctx.beginPath();
  ctx.moveTo(wx, wy + wh);
  ctx.lineTo(wx, wy + wh * 0.78); ctx.lineTo(wx + ww * 0.3, wy + wh * 0.66);
  ctx.lineTo(wx + ww * 0.52, wy + wh * 0.80); ctx.lineTo(wx + ww * 0.78, wy + wh * 0.70);
  ctx.lineTo(wx + ww, wy + wh * 0.82); ctx.lineTo(wx + ww, wy + wh);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#6b4a3a'; ctx.lineWidth = 7 * s; rr(wx, wy, ww, wh, 90 * s); ctx.stroke();
  ctx.strokeStyle = 'rgba(107,74,58,.8)'; ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh * 0.52); ctx.lineTo(wx + ww, wy + wh * 0.52); ctx.stroke();

  // brick oven, right
  const ox = w * 0.845, oy = h * 0.30, ow = 300 * s, oh = 330 * s;
  ctx.fillStyle = '#5d3a30'; rr(ox - ow / 2, oy, ow, oh, 26 * s); ctx.fill();
  ctx.strokeStyle = 'rgba(30,16,12,.35)'; ctx.lineWidth = 2;
  for (let row = 0; row < 9; row++) {
    ctx.beginPath(); ctx.moveTo(ox - ow / 2 + 8, oy + 18 * s + row * 36 * s);
    ctx.lineTo(ox + ow / 2 - 8, oy + 18 * s + row * 36 * s); ctx.stroke();
  }
  const flicker = save.flash ? 0.85 : 0.82 + Math.sin(now / 130) * 0.08 + Math.sin(now / 47) * 0.05;
  const mouth = ctx.createRadialGradient(ox, oy + oh * 0.62, 8, ox, oy + oh * 0.62, 120 * s);
  mouth.addColorStop(0, `rgba(255,196,96,${flicker})`);
  mouth.addColorStop(0.55, 'rgba(214,106,42,.95)');
  mouth.addColorStop(1, '#3a1c12');
  ctx.fillStyle = mouth;
  ctx.beginPath();
  ctx.moveTo(ox - 95 * s, oy + oh * 0.82);
  ctx.quadraticCurveTo(ox - 95 * s, oy + oh * 0.34, ox, oy + oh * 0.34);
  ctx.quadraticCurveTo(ox + 95 * s, oy + oh * 0.34, ox + 95 * s, oy + oh * 0.82);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2e1a14'; ctx.lineWidth = 8 * s; ctx.stroke();
  // flames
  if (!save.flash) {
    for (let i = -2; i <= 2; i++) {
      const fh = (44 + Math.sin(now / 110 + i * 1.7) * 13) * s;
      ctx.fillStyle = i % 2 ? 'rgba(255,170,70,.85)' : 'rgba(255,214,120,.9)';
      ctx.beginPath();
      ctx.moveTo(ox + i * 34 * s - 13 * s, oy + oh * 0.82);
      ctx.quadraticCurveTo(ox + i * 34 * s, oy + oh * 0.82 - fh, ox + i * 34 * s + 13 * s, oy + oh * 0.82);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.fillStyle = '#2e1a14';
  rr(ox - 105 * s, oy + oh * 0.82, 210 * s, 16 * s, 5 * s); ctx.fill();
  // oven schedule telegraph: the door cracks open the flip before
  // it fires, and swings wide with a heat spill when it does
  const ovenNext = run && screen !== 'menu' && run.ovenAt.includes(run.flips + 1) && !run.served;
  const ovenFired = now < ovenFlashUntil;
  if (ovenNext || ovenFired) {
    const spill = ctx.createRadialGradient(ox, oy + oh * 0.62, 10, ox, oy + oh * 0.62, (ovenFired ? 300 : 190) * s);
    spill.addColorStop(0, ovenFired ? 'rgba(255,170,70,.5)' : 'rgba(255,170,70,.28)');
    spill.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = spill;
    ctx.fillRect(ox - 310 * s, oy, 620 * s, oh + 60 * s);
    ctx.save();
    ctx.translate(ox - 100 * s, oy + oh * 0.82);
    ctx.rotate(ovenFired ? -0.62 : -0.18);
    ctx.fillStyle = '#3a241c';
    rr(0, -oh * 0.48, 26 * s, oh * 0.48, 8 * s); ctx.fill();
    ctx.strokeStyle = '#c98f4e'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#ffd98c';
    ctx.font = `bold ${Math.round(17 * s)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.fillText(ovenFired ? 'the oven door!' : 'oven opens next flip', ox, oy - 14 * s);
  }

  // district props: market awning + crates, festival bunting + lanterns
  if (district === 1) {
    // striped stall awning over the window
    ctx.save();
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#f3e2c2' : '#b4563a';
      const ax = wx - 14 * s + i * (ww + 28 * s) / 6;
      ctx.beginPath();
      ctx.moveTo(ax, wy - 34 * s); ctx.lineTo(ax + (ww + 28 * s) / 6, wy - 34 * s);
      ctx.lineTo(ax + (ww + 28 * s) / 6 - 6 * s, wy + 2 * s); ctx.lineTo(ax - 6 * s, wy + 2 * s);
      ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(ax + (ww + 28 * s) / 12 - 3 * s, wy + 2 * s, (ww + 28 * s) / 12, 0, Math.PI); ctx.fill();
    }
    ctx.restore();
    // market crates of marigolds, stacked clear of the flour sacks
    for (let c = 0; c < 2; c++) {
      const cx2 = w * 0.235, cy2 = h * 0.80 - c * 42 * s;
      ctx.fillStyle = '#8a6242'; rr(cx2 - 44 * s, cy2 - 40 * s, 88 * s, 40 * s, 4 * s); ctx.fill();
      ctx.strokeStyle = 'rgba(50,30,16,.6)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx2 - 44 * s, cy2 - 20 * s); ctx.lineTo(cx2 + 44 * s, cy2 - 20 * s); ctx.stroke();
      for (let i = 0; i < (c === 1 ? 7 : 0); i++) {
        const fx = cx2 - 32 * s + i * 11 * s, fy = cy2 - 44 * s - (i % 2) * 7 * s;
        ctx.fillStyle = i % 2 ? '#e09a3a' : '#c96f3a';
        ctx.beginPath(); ctx.arc(fx, fy, 7 * s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#7a5a1e';
        ctx.beginPath(); ctx.arc(fx, fy, 2.6 * s, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (district === 2) {
    // bunting garlands across the top of the bakery
    const flagCols = ['#c96f3a', '#e8b64c', '#8a9a6a', '#c9a0b0', '#b4563a'];
    for (let g = 0; g < 2; g++) {
      const y0 = h * (0.035 + g * 0.055), sag = 44 * s;
      ctx.strokeStyle = 'rgba(243,230,207,.55)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(w * 0.02, y0);
      ctx.quadraticCurveTo(w * 0.5, y0 + sag * 2, w * 0.98, y0); ctx.stroke();
      for (let i = 0; i < 15; i++) {
        const t = (i + 0.5) / 15;
        const fx = w * (0.02 + 0.96 * t);
        const fy = y0 + sag * 2 * 2 * t * (1 - t);
        const sway = save.flash ? 0 : Math.sin(now / 700 + i * 1.3 + g) * 2.4 * s;
        ctx.fillStyle = flagCols[(i + g * 2) % flagCols.length];
        ctx.beginPath();
        ctx.moveTo(fx - 13 * s, fy); ctx.lineTo(fx + 13 * s, fy);
        ctx.lineTo(fx + sway, fy + 30 * s); ctx.closePath(); ctx.fill();
      }
    }
    // paper lanterns flanking the oven
    for (const lx2 of [w * 0.70, w * 0.965]) {
      const ly = h * 0.20 + (save.flash ? 0 : Math.sin(now / 900 + lx2) * 3 * s);
      ctx.strokeStyle = '#241820'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(lx2, 0); ctx.lineTo(lx2, ly - 30 * s); ctx.stroke();
      const lg = ctx.createRadialGradient(lx2, ly, 2, lx2, ly, 52 * s);
      lg.addColorStop(0, 'rgba(255,214,140,.5)'); lg.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = lg; ctx.fillRect(lx2 - 52 * s, ly - 52 * s, 104 * s, 104 * s);
      ctx.fillStyle = '#e8a34c';
      ctx.beginPath(); ctx.ellipse(lx2, ly, 26 * s, 31 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(140,74,34,.65)'; ctx.lineWidth = 1.6;
      for (const k of [-0.55, 0, 0.55]) {
        ctx.beginPath(); ctx.ellipse(lx2, ly, Math.max(3, 26 * Math.abs(k)) * s, 31 * s, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#8c4a22'; ctx.fillRect(lx2 - 9 * s, ly - 36 * s, 18 * s, 6 * s);
      ctx.fillRect(lx2 - 9 * s, ly + 30 * s, 18 * s, 6 * s);
    }
  }

  // shelves with jars, top centre-right
  ctx.fillStyle = '#54382a';
  ctx.fillRect(w * 0.40, h * 0.16, 300 * s, 10 * s);
  const jarCols = ['#c9a86a', '#8a9a6a', '#b46a4a', '#d9c9a8', '#7a6a9a'];
  jarCols.forEach((col, i) => {
    const jx = w * 0.415 + i * 58 * s, jy = h * 0.16;
    ctx.fillStyle = col; rr(jx, jy - 44 * s, 36 * s, 44 * s, 7 * s); ctx.fill();
    ctx.fillStyle = 'rgba(40,24,16,.7)'; ctx.fillRect(jx + 4 * s, jy - 50 * s, 28 * s, 8 * s);
  });

  // hanging lamp over the bench
  const lx = w * 0.60;
  ctx.strokeStyle = '#241820'; ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, h * 0.13); ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lx, h * 0.17, 4, lx, h * 0.17, 260 * s);
  lampGlow.addColorStop(0, 'rgba(255,206,120,.34)'); lampGlow.addColorStop(1, 'rgba(255,206,120,0)');
  ctx.fillStyle = lampGlow; ctx.fillRect(lx - 260 * s, 0, 520 * s, h * 0.55);
  ctx.fillStyle = '#8c4a2e';
  ctx.beginPath(); ctx.moveTo(lx - 52 * s, h * 0.17); ctx.lineTo(lx + 52 * s, h * 0.17);
  ctx.lineTo(lx + 20 * s, h * 0.115); ctx.lineTo(lx - 20 * s, h * 0.115); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98c';
  ctx.beginPath(); ctx.arc(lx, h * 0.175, 11 * s, 0, Math.PI * 2); ctx.fill();

  // counter
  const counterY = h * 0.80;
  const wood = ctx.createLinearGradient(0, counterY, 0, h);
  wood.addColorStop(0, '#7a5236'); wood.addColorStop(1, '#4e3423');
  ctx.fillStyle = wood; ctx.fillRect(0, counterY, w, h - counterY);
  ctx.strokeStyle = 'rgba(40,24,14,.45)'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(0, counterY + (i + 1) * (h - counterY) / 5);
    ctx.lineTo(w, counterY + (i + 1) * (h - counterY) / 5); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,220,170,.16)'; ctx.fillRect(0, counterY, w, 5 * s);
  // flour dust on the counter
  ctx.fillStyle = 'rgba(250,240,220,.20)';
  for (const [dx, dy, r] of seededDots(99, 26, w * 0.7, 60 * s)) {
    ctx.beginPath(); ctx.ellipse(w * 0.6 + dx, counterY + 26 * s + Math.abs(dy), r * 0 + 14 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
  }

  // flour sacks, left of bench
  for (let i = 0; i < 2; i++) {
    const sx = w * 0.30 + i * 86 * s, sy = counterY;
    ctx.fillStyle = i ? '#bfa87e' : '#cbb590';
    ctx.beginPath();
    ctx.moveTo(sx - 42 * s, sy);
    ctx.bezierCurveTo(sx - 48 * s, sy - 74 * s, sx - 20 * s, sy - 92 * s, sx, sy - 92 * s);
    ctx.bezierCurveTo(sx + 22 * s, sy - 92 * s, sx + 48 * s, sy - 74 * s, sx + 42 * s, sy);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,36,.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#7a5a38'; ctx.font = `${Math.round(15 * s)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.fillText('FLOUR', sx, sy - 44 * s);
  }

  // coin jar on the counter
  const jx = w * 0.80, jy = counterY;
  ctx.fillStyle = 'rgba(196,216,208,.34)';
  rr(jx - 34 * s, jy - 92 * s, 68 * s, 92 * s, 12 * s); ctx.fill();
  ctx.strokeStyle = 'rgba(246,238,220,.75)'; ctx.lineWidth = 2.4; ctx.stroke();
  // cork lid, glass highlight and a paper label so the empty jar
  // still reads as a jar, not a stray box
  ctx.fillStyle = '#b98a52';
  rr(jx - 27 * s, jy - 104 * s, 54 * s, 15 * s, 5 * s); ctx.fill();
  ctx.strokeStyle = 'rgba(90,58,28,.7)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = 'rgba(255,252,240,.5)';
  rr(jx - 26 * s, jy - 84 * s, 9 * s, 70 * s, 4 * s); ctx.fill();
  const coinRows = Math.min(6, Math.floor(save.coins / 2));
  for (let i = 0; i < coinRows * 3; i++) {
    ctx.fillStyle = '#e8b64c';
    ctx.beginPath();
    ctx.ellipse(jx + ((i % 3) - 1) * 17 * s, jy - 12 * s - Math.floor(i / 3) * 11 * s, 10 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // paper label on the glass, over the coins
  ctx.fillStyle = 'rgba(247,236,210,.92)';
  rr(jx - 23 * s, jy - 52 * s, 46 * s, 24 * s, 3 * s); ctx.fill();
  ctx.fillStyle = '#7a5a38'; ctx.font = `italic ${Math.round(13 * s)}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.fillText('coins', jx, jy - 36 * s);
  ctx.fillStyle = '#f3e2c2'; ctx.font = `${Math.round(14 * s)}px Georgia, serif`; ctx.textAlign = 'center';
  ctx.fillText(`🪙 ${save.coins}`, jx, jy + 24 * s);

  // bench board under the stack
  const { cx, loafW } = stackLayout(run ? run.stack.length : 6);
  ctx.fillStyle = '#8a6242';
  rr(cx - loafW * 0.66, counterY - 10 * s, loafW * 1.32, 16 * s, 6 * s); ctx.fill();
  ctx.strokeStyle = 'rgba(50,30,16,.6)'; ctx.lineWidth = 2; ctx.stroke();
}

function drawStack(now) {
  const stack = run ? run.stack : LEVELS[0].stack.map((type, uid) => ({ uid, type }));
  const positions = currentPositions();
  const { s } = view();
  // peel-line preview (where the flip would cut — never the result)
  const preview = screen === 'play' && !anim ? (hover >= 0 ? hover : selected) : -1;
  if (preview >= 0 && preview < stack.length) {
    const p = positions.get(stack[preview].uid);
    if (p) {
      ctx.save();
      ctx.strokeStyle = 'rgba(232,163,76,.95)'; ctx.lineWidth = 3; ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.moveTo(p.x - p.w * 0.72, p.y + p.h * 0.52);
      ctx.lineTo(p.x + p.w * 0.72, p.y + p.h * 0.52);
      ctx.stroke(); ctx.setLineDash([]);
      // the peel, slid in from the right
      ctx.fillStyle = '#a87c4e';
      rr(p.x + p.w * 0.30, p.y + p.h * 0.46, p.w * 0.62, 9 * s, 4 * s); ctx.fill();
      ctx.fillStyle = '#7a5636';
      rr(p.x + p.w * 0.88, p.y + p.h * 0.44, p.w * 0.30, 12 * s, 6 * s); ctx.fill();
      ctx.restore();
    }
  }
  // draw bottom-to-top so upper loaves overlap naturally
  stack.forEach((loaf, i) => {
    const p = positions.get(loaf.uid);
    if (!p) return;
    const bob = screen === 'menu' ? Math.sin(now / 900 + i * 0.7) * 2.2 * s : 0;
    drawLoaf(loaf, { ...p, y: p.y + bob }, {
      ring: screen === 'play' && i === selected && hover < 0 ? 'rgba(246,232,200,.75)'
        : glazeArmed && screen === 'play' ? 'rgba(232,182,76,.9)' : null,
      proofing: !!(run && run.proofing),
      proof: run ? (run.proof[loaf.uid] || 0) : 0,
      glazed: !!(run && run.glazedUid === loaf.uid),
      cracked: !!(run && run.cracked === loaf.uid),
    });
  });
  // steam from the top loaf
  if (!save.flash) {
    const top = positions.get(stack[stack.length - 1].uid);
    if (top) {
      ctx.save();
      ctx.strokeStyle = 'rgba(250,242,226,.4)'; ctx.lineWidth = 3 * s; ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        const phase = (now / 1400 + i * 0.33) % 1;
        const sx = top.x + i * 52 * s + Math.sin(now / 500 + i) * 6 * s;
        const sy = top.y - top.h * 0.62 - phase * 52 * s;
        ctx.globalAlpha = 0.45 * (1 - phase);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + 9 * s, sy - 16 * s, sx, sy - 32 * s);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function drawParticles(dt) {
  particles = particles.filter((p) => (p.life -= dt) > 0);
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}
function burst(x, y, col, count = 22, speed = 130) {
  const { s } = view();
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * speed * s;
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * s,
      grav: 240 * s, r: (2 + Math.random() * 3.4) * s,
      col, life: 0.7 + Math.random() * 0.5, maxLife: 1.1,
    });
  }
}

// ---------- HUD / ticket / menu ----------
function refreshHUD() {
  if (!run) return;
  const level = LEVELS[levelIndex];
  $('hud-title').textContent = `Order ${levelIndex + 1} — ${level.name} · ${DISTRICTS[districtFor(levelIndex)].name}`;
  $('hud-flips').textContent =
    `${run.flips} flip${run.flips === 1 ? '' : 's'} · par ${level.par} · budget ${run.budget}`;
  refreshSystems();
  $('hud-coins').textContent = `🪙 ${save.coins}`;
  $('ticket-customer').textContent = level.customer;
  $('ticket-hint').textContent = level.hint;
  const list = $('ticket-list');
  list.innerHTML = '';
  // ticket reads bottom-to-top; show top loaf first so it mirrors the stack
  [...level.target].reverse().forEach((type, revIdx) => {
    const idx = level.target.length - 1 - revIdx;
    const li = document.createElement('li');
    if (run.stack[idx] && run.stack[idx].type === type) li.className = 'done';
    const sw = document.createElement('span');
    sw.className = 'swatch';
    sw.style.background = `linear-gradient(${LOAVES[type].crust}, ${LOAVES[type].dark})`;
    const pos = document.createElement('span');
    pos.className = 'pos';
    pos.textContent = idx + 1;
    li.append(pos, sw, document.createTextNode(`${LOAVES[type].name}${idx === 0 ? ' (bottom)' : idx === level.target.length - 1 ? ' (top)' : ''}`));
    list.append(li);
  });
}
function refreshSystems() {
  const box = $('ticket-systems');
  if (!run) { box.innerHTML = ''; return; }
  if (!proofingFor(levelIndex)) {
    box.innerHTML = '<span class="chip sealed" title="Sealed until order 4">Proofing ?</span>'
      + '<span class="chip sealed" title="Sealed until order 4">Glaze ?</span>'
      + '<span class="chip sealed" title="Sealed until order 7">Oven ?</span>';
    return;
  }
  const bought = save.purchases[levelIndex] || {};
  const ovenIn = run.ovenAt.filter((f) => f > run.flips);
  const ovenChip = run.ovenAt.length
    ? `<span class="chip oven">${ovenIn.length ? `🔥 oven door at flip ${ovenIn[0]}` : '🔥 oven door spent'}</span>`
    : '<span class="chip">no oven schedule</span>';
  box.innerHTML = '<span class="chip proof">proof pips: 4th proof cracks</span>' + ovenChip
    + `<button id="btn-glaze" class="buy${glazeArmed ? ' armed' : ''}" ${bought.glazedUid != null ? 'disabled' : ''}>`
    + `${bought.glazedUid != null ? '✦ sesame glaze on' : glazeArmed ? 'click a loaf to glaze…' : `Sesame glaze 🪙${GLAZE_COST}`}</button>`
    + `<button id="btn-peel" class="buy" ${bought.secondPeel ? 'disabled' : ''}>`
    + `${bought.secondPeel ? (run.peelUsed ? 'second peel spent' : '✦ second peel ready') : `Second peel 🪙${PEEL_COST}`}</button>`;
  const g = $('btn-glaze'), pl = $('btn-peel');
  if (g) g.addEventListener('click', armGlaze);
  if (pl) pl.addEventListener('click', buyPeel);
}
function armGlaze() {
  ensureAudio();
  if (!run || run.served) return;
  const bought = save.purchases[levelIndex] || {};
  if (bought.glazedUid != null) { toast('That order already wears its sesame glaze.'); return; }
  if (save.coins < GLAZE_COST) {
    sfx.deny();
    toast(`Sesame glaze costs 🪙${GLAZE_COST} — the jar holds 🪙${save.coins}. Serve orders under budget to bank more.`);
    return;
  }
  glazeArmed = !glazeArmed;
  toast(glazeArmed ? 'Sesame glaze ready — click the loaf that must never crack.' : 'Glaze put back in the pot.');
  refreshHUD();
}
function applyGlaze(index) {
  const loaf = run.stack[index];
  if (!loaf) return { ok: false, reason: 'no-loaf' };
  if (save.coins < GLAZE_COST) { sfx.deny(); toast(`Not enough coins for the glaze (🪙${GLAZE_COST}).`); return { ok: false, reason: 'coins' }; }
  save.coins -= GLAZE_COST;
  save.purchases[levelIndex] = { ...(save.purchases[levelIndex] || {}), glazedUid: loaf.uid };
  run.glazedUid = loaf.uid;
  glazeArmed = false;
  persist(); sfx.glaze(); refreshHUD();
  toast(`${LOAVES[loaf.type].name} glazed — it will never crack, this order, restarts included.`);
  return { ok: true };
}
function buyPeel() {
  ensureAudio();
  if (!run || run.served) return { ok: false, reason: 'busy' };
  const bought = save.purchases[levelIndex] || {};
  if (bought.secondPeel) { toast('The second peel is already by the bench.'); return { ok: false, reason: 'owned' }; }
  if (!proofingFor(levelIndex)) { toast('No proofing on this order — the second peel stays hung up.'); return { ok: false, reason: 'sealed' }; }
  if (save.coins < PEEL_COST) {
    sfx.deny();
    toast(`A second peel costs 🪙${PEEL_COST} — the jar holds 🪙${save.coins}.`);
    return { ok: false, reason: 'coins' };
  }
  save.coins -= PEEL_COST;
  save.purchases[levelIndex] = { ...bought, secondPeel: true };
  run.secondPeel = true;
  persist(); sfx.coin(); refreshHUD();
  toast('Second peel ready — your next flip proofs nothing. It survives restarts of this order.');
  return { ok: true };
}
function refreshMenu() {
  const cards = $('menu-cards');
  cards.innerHTML = '';
  LEVELS.forEach((level, i) => {
    const d = districtFor(i);
    if (DISTRICTS[d].first === i) {
      const head = document.createElement('div');
      head.className = 'district-head';
      head.textContent = `— ${DISTRICTS[d].name} —`;
      cards.append(head);
    }
    const btn = document.createElement('button');
    btn.className = 'card';
    const locked = i >= save.unlocked && params.get('unlock') !== '1';
    btn.disabled = locked;
    const best = save.best[i];
    btn.innerHTML = `<b>${i + 1}. ${locked ? 'Pinned shut' : level.name}</b>`
      + `<small>${locked ? 'serve the previous order first' : `par ${level.par} flips · ${level.stack.length} loaves`}</small>`
      + (best ? `<span class="stamp">${best.rank}</span>` : '');
    btn.addEventListener('click', () => { ensureAudio(); startLevel(i); });
    cards.append(btn);
  });
  const served = Object.keys(save.best).length;
  $('menu-foot').textContent = served === 0
    ? 'No order served yet. The oven is lit and waiting.'
    : `${served} of ${LEVELS.length} orders served · 🪙 ${save.coins} in the jar. Dawn is coming.`;
  $('set-shake').checked = save.shake;
  $('set-flash').checked = save.flash;
  $('set-volume').value = save.volume;
}

// ---------- flow ----------
function showScreen(name) {
  screen = name;
  $('menu').style.display = name === 'menu' ? 'flex' : 'none';
  $('hud').hidden = name === 'menu';
  $('ticket').hidden = name === 'menu';
  $('controls-bar').hidden = name === 'menu';
  $('served').hidden = name !== 'served';
  if (name === 'menu') refreshMenu();
}
function startLevel(i) {
  levelIndex = i;
  const bought = save.purchases[i] || {};
  run = runForLevel(i, { glazedUid: bought.glazedUid ?? null, secondPeel: !!bought.secondPeel });
  hover = -1; selected = 0; anim = null; particles = [];
  pendingEvents = []; glazeArmed = false; clearTimeout(crackTimer);
  paused = false; $('paused').hidden = true;
  showScreen('play');
  refreshHUD();
  toast(`${LEVELS[i].customer}’s ticket: match the stack, bottom to top.`);
}
const DENIALS = {
  'top-loaf': 'That’s the top loaf — flipping it alone changes nothing.',
  'no-loaf': 'No loaf there to flip.',
  'already-served': 'That order is already served.',
  'over-budget': 'Out of flips — Backspace restarts the order, free.',
  'cracked': 'A loaf cracked — the order is starting over.',
};
function doFlip(index) {
  if (screen !== 'play' || paused || anim || !run) return { ok: false, reason: 'busy' };
  ensureAudio();
  const from = currentPositions();
  const result = applyFlip(run, index);
  if (!result.ok) {
    sfx.deny();
    toast(DENIALS[result.reason] || 'The peel refuses.');
    return result;
  }
  pendingEvents = result.events;
  anim = { t: 0, dur: 0.42, from, flipIndex: index };
  sfx.flip();
  selected = Math.min(selected, run.stack.length - 1);
  refreshHUD();
  return result;
}
function onFlipLanded() {
  sfx.land();
  handleEvents(pendingEvents);
  pendingEvents = [];
  if (!save.shake) shake = Math.max(shake, 0.16);
  const positions = currentPositions();
  const bottom = positions.get(run.stack[0].uid);
  if (bottom) burst(bottom.x, bottom.y + bottom.h * 0.5, 'rgba(250,240,220,.9)', 16, 110);
  refreshHUD();
  if (run.served) onServed();
  else if (run.flips >= run.budget) {
    toast('Out of flips — the ticket doesn’t match yet. Backspace restarts, free.');
  }
}
function handleEvents(events) {
  const positions = currentPositions();
  const burstAt = (uid, col, n = 18) => {
    const p = positions.get(uid);
    if (p) burst(p.x, p.y - p.h * 0.3, col, n, 120);
  };
  let msg = null;
  for (const e of events) {
    if (e.type === 'proof' && e.count >= PROOF_LIMIT) {
      const loaf = run.stack.find((l) => l.uid === e.uid);
      msg = `${LOAVES[loaf.type].name} is proofed to the limit — one more proof cracks it!`;
      burstAt(e.uid, 'rgba(224,138,60,.95)');
    } else if (e.type === 'proof' && e.why === 'oven') {
      burstAt(e.uid, 'rgba(255,170,70,.95)', 24);
    } else if (e.type === 'glaze-saved') {
      const loaf = run.stack.find((l) => l.uid === e.uid);
      msg = `The sesame glaze holds — ${LOAVES[loaf.type].name} shrugs off the proof.`;
      burstAt(e.uid, 'rgba(232,182,76,.95)');
    } else if (e.type === 'second-peel') {
      msg = 'The second peel takes the weight — that flip proofed nothing.';
    } else if (e.type === 'oven-door') {
      ovenFlashUntil = performance.now() + 1600;
      sfx.oven();
      msg = `The oven door opens on flip ${e.flip} — the heat proofs the top loaf!`;
    } else if (e.type === 'cracked') {
      const loaf = run.stack.find((l) => l.uid === e.uid);
      sfx.crack();
      if (!save.shake) shake = Math.max(shake, 0.5);
      burstAt(e.uid, 'rgba(193,78,62,.95)', 30);
      msg = `The ${LOAVES[loaf.type].name} cracked! The order starts over — purchases stay.`;
      const thisRun = run;
      clearTimeout(crackTimer);
      crackTimer = setTimeout(() => {
        if (run === thisRun && screen === 'play' && !run.served) startLevel(levelIndex);
      }, 1700);
    }
  }
  if (msg) toast(msg);
}
function onServed() {
  const level = LEVELS[levelIndex];
  const rank = rankFor(level, run.flips);
  const score = scoreFor(level, run.flips);
  let coins = 0;
  if (!save.banked.includes(levelIndex)) {
    coins = coinsFor(level, run.flips);
    save.coins += coins;
    save.banked.push(levelIndex);
  }
  const prev = save.best[levelIndex];
  if (!prev || run.flips < prev.flips) save.best[levelIndex] = { flips: run.flips, rank, score };
  save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, levelIndex + 2));
  persist();
  servedAt = performance.now();
  sfx.serve(); if (coins) setTimeout(() => sfx.coin(), 260);
  const positions = currentPositions();
  const top = positions.get(run.stack[run.stack.length - 1].uid);
  if (top) burst(top.x, top.y - top.h * 0.6, 'rgba(232,182,76,.95)', 34, 170);
  $('served-title').textContent = `${level.customer} is served`;
  $('served-line').innerHTML =
    `Rank <b>${rank}</b> · ${run.flips} flips (par ${level.par}) · ${score} pts`
    + (coins ? `<br>🪙 +${coins} coins in the jar` : '<br>Coins for this order already banked');
  $('btn-next').style.display = levelIndex + 1 < LEVELS.length ? '' : 'none';
  setTimeout(() => { if (screen === 'play') showScreen('served'); }, 650);
  refreshHUD();
}
function doUndo() {
  if (screen !== 'play' || paused || anim || !run) return;
  const result = undo(run);
  if (!result.ok) { sfx.deny(); toast('Nothing to undo — the stack is as it came off the peel.'); return; }
  sfx.flip(); refreshHUD(); toast('Flip undone.');
}
function doRestart() {
  if (!run) return;
  startLevel(levelIndex);
}

// ---------- input ----------
function loafAt(px, py) {
  if (!run) return -1;
  const positions = currentPositions();
  for (let i = run.stack.length - 1; i >= 0; i--) {
    const p = positions.get(run.stack[i].uid);
    if (p && Math.abs(px - p.x) <= p.w / 2 && Math.abs(py - p.y) <= p.h / 2 + 4) return i;
  }
  return -1;
}
canvas.addEventListener('pointermove', (e) => {
  hover = screen === 'play' ? loafAt(e.clientX, e.clientY) : -1;
  canvas.style.cursor = hover >= 0 ? 'pointer' : 'default';
  if (hover >= 0) selected = hover;
});
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (screen !== 'play' || paused) return;
  const i = loafAt(e.clientX, e.clientY);
  if (i >= 0 && glazeArmed) applyGlaze(i);
  else if (i >= 0) doFlip(i);
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') { toggleMute(); return; }
  if (screen === 'menu') {
    if (e.key === 'Enter' || e.key === ' ') { ensureAudio(); startLevel(Math.min(save.unlocked - 1, LEVELS.length - 1)); }
    return;
  }
  if (e.key === 'Escape' && glazeArmed) { glazeArmed = false; refreshHUD(); return; }
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { togglePause(); return; }
  if (paused) return;
  if (e.key === 'Backspace') { e.preventDefault(); doRestart(); }
  else if (e.key === 'u' || e.key === 'U') doUndo();
  else if (e.key === 'g' || e.key === 'G') armGlaze();
  else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
    selected = Math.min(run.stack.length - 1, selected + 1); hover = -1;
  } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
    selected = Math.max(0, selected - 1); hover = -1;
  } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); doFlip(selected); }
  else if (/^[1-9]$/.test(e.key)) {
    const i = Number(e.key) - 1;
    if (i < run.stack.length) { selected = i; if (glazeArmed) applyGlaze(i); else doFlip(i); }
  }
});
function togglePause() {
  if (screen === 'menu') return;
  paused = !paused;
  $('paused').hidden = !paused;
}
function toggleMute() {
  save.muted = !save.muted; persist();
  $('btn-mute').textContent = save.muted ? 'Muted ✕' : 'Sound ♪';
  toast(save.muted ? 'Muted.' : 'Sound on.');
}
$('btn-start').addEventListener('click', () => {
  ensureAudio();
  startLevel(Math.min(Math.max(0, save.unlocked - 1), LEVELS.length - 1));
});
$('btn-undo').addEventListener('click', doUndo);
$('btn-restart').addEventListener('click', doRestart);
$('btn-mute').addEventListener('click', toggleMute);
$('btn-pause').addEventListener('click', togglePause);
$('btn-resume').addEventListener('click', togglePause);
$('btn-menu').addEventListener('click', () => showScreen('menu'));
$('btn-next').addEventListener('click', () => startLevel(levelIndex + 1));
$('btn-replay').addEventListener('click', () => startLevel(levelIndex));
$('btn-served-menu').addEventListener('click', () => showScreen('menu'));
$('set-shake').addEventListener('change', (e) => { save.shake = e.target.checked; persist(); });
$('set-flash').addEventListener('change', (e) => { save.flash = e.target.checked; persist(); });
$('set-volume').addEventListener('input', (e) => { save.volume = Number(e.target.value); persist(); });

// ---------- main loop ----------
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (anim && !paused) {
    anim.t += dt;
    if (anim.t >= anim.dur) { anim = null; onFlipLanded(); }
  }
  ctx.save();
  if (shake > 0.003 && !save.shake) {
    const mag = shake * shake * 26;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    shake *= Math.pow(0.0018, dt);
  } else shake = 0;
  drawScene(now);
  drawStack(now);
  drawParticles(paused ? 0 : dt);
  ctx.restore();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------- boot ----------
$('btn-mute').textContent = save.muted ? 'Muted ✕' : 'Sound ♪';
const deepLevel = Number(params.get('level'));
if (deepLevel >= 1 && deepLevel <= LEVELS.length) {
  startLevel(deepLevel - 1);
} else {
  showScreen('menu');
}

// playtest hook (not in the player UI)
window.__bakery = {
  version: VERSION,
  get screen() { return screen; },
  get levelIndex() { return levelIndex; },
  get flips() { return run ? run.flips : 0; },
  get served() { return run ? run.served : false; },
  get stack() { return run ? run.stack.map((l) => l.type) : []; },
  get target() { return LEVELS[levelIndex].target.slice(); },
  get par() { return LEVELS[levelIndex].par; },
  get district() { return districtFor(levelIndex); },
  get budget() { return run ? run.budget : budgetFor(LEVELS[levelIndex]); },
  get coins() { return save.coins; },
  get proof() { return run ? { ...run.proof } : {}; },
  get cracked() { return run ? run.cracked : null; },
  get glazedUid() { return run ? run.glazedUid : null; },
  get secondPeel() { return run ? run.secondPeel : false; },
  get peelUsed() { return run ? run.peelUsed : false; },
  get ovenAt() { return run ? run.ovenAt.slice() : []; },
  buyGlazeAt: (i) => { glazeArmed = true; return applyGlaze(i); },
  buyPeel,
  get animating() { return !!anim; },
  startLevel,
  flip: (i) => doFlip(i),
  undo: doUndo,
  restart: doRestart,
};
