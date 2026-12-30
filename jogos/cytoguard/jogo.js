/* =========================================
   CYTOGUARD
   Ismael Araújo. Versão web do jogo feito em Python (2025):
   https://github.com/ismael-DS/Cytoguard
   ========================================= */
(() => {
"use strict";

const $ = (id) => document.getElementById(id);
const tela = $("tela");
const ctx = tela.getContext("2d");
const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const inteiro = (a, b) => Math.floor(rnd(a, b + 1));
const sorteia = (lista) => lista[Math.floor(Math.random() * lista.length)];
const limita = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const calmo = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Memória do aparelho ---------- */
const memoria = {
  dados: { recorde: 0, maior: 1, musica: true, efeitos: true },
  le() { try { Object.assign(this.dados, JSON.parse(localStorage.getItem("cytoguard")) || {}); } catch (e) {} },
  grava() { try { localStorage.setItem("cytoguard", JSON.stringify(this.dados)); } catch (e) {} }
};
memoria.le();

/* ---------- Som ---------- */
const som = {
  ac: null, saida: null, amostras: {}, bruto: {},
  musica: Object.assign(new Audio(), { loop: true, preload: "auto", src: "som/music.mp3" }),
  carrega() {
    return Promise.all(["hit", "laser", "medicine"].map((n) =>
      fetch(`som/${n}.mp3`).then((r) => r.ok ? r.arrayBuffer() : null).then((b) => { this.bruto[n] = b; }).catch(() => {})));
  },
  // Navegadores só liberam áudio depois de um toque ou tecla.
  acorda() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ac = new AC();
      const comp = this.ac.createDynamicsCompressor();
      this.saida = this.ac.createGain();
      this.saida.gain.value = .8;
      this.saida.connect(comp).connect(this.ac.destination);
      for (const n in this.bruto) {
        if (this.bruto[n]) this.ac.decodeAudioData(this.bruto[n], (b) => { this.amostras[n] = b; }, () => {});
      }
    }
    if (this.ac.state !== "running") this.ac.resume();
  },
  tocaMusica() { if (memoria.dados.musica) this.musica.play().catch(() => {}); },
  paraMusica() { this.musica.pause(); },
  pronto() { return memoria.dados.efeitos && this.ac; },
  amostra(nome, vol = 1, ritmo = 1) {
    if (!this.pronto() || !this.amostras[nome]) return;
    const f = this.ac.createBufferSource(), g = this.ac.createGain();
    f.buffer = this.amostras[nome]; f.playbackRate.value = ritmo; g.gain.value = vol;
    f.connect(g).connect(this.saida); f.start();
  },
  nota(tipo, f0, f1, dur, vol = .2, atraso = 0) {
    if (!this.pronto()) return;
    const t = this.ac.currentTime + atraso, o = this.ac.createOscillator(), g = this.ac.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + .008);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(this.saida); o.start(t); o.stop(t + dur + .02);
  },
  ruido(dur, vol = .2, freq = 1200, atraso = 0) {
    if (!this.pronto()) return;
    const n = Math.floor(this.ac.sampleRate * dur), b = this.ac.createBuffer(1, n, this.ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const f = this.ac.createBufferSource(), q = this.ac.createBiquadFilter(), g = this.ac.createGain();
    f.buffer = b; q.type = "lowpass"; q.frequency.value = freq; g.gain.value = vol;
    f.connect(q).connect(g).connect(this.saida); f.start(this.ac.currentTime + atraso);
  },
  acorde(notas, passo, tipo = "triangle", vol = .2, dur = .22) {
    notas.forEach((n, i) => this.nota(tipo, n, n, dur, vol, i * passo));
  },
  passo() { this.nota("sine", 190, 130, .05, .05); },
  golpe() { this.amostra("hit", .5, rnd(1.05, 1.25)); this.ruido(.09, .16, 2600); },
  laser() { this.amostra("laser", .5); this.nota("sawtooth", 1300, 220, .16, .06); },
  vazio() { this.nota("square", 140, 100, .08, .06); },
  morre(combo) {
    const f = 230 * Math.pow(1.122, Math.min(combo, 12));
    this.nota("square", f, f * 2.3, .1, .1); this.nota("sine", f * 1.5, 70, .18, .22, .02); this.ruido(.13, .2, 1500);
  },
  remedio(combo) {
    this.amostra("medicine", 1.6);
    const f = 523 * Math.pow(1.0595, Math.min(combo, 12) * 2);
    this.acorde([f, f * 1.26, f * 1.5], .06, "triangle", .2, .16);
  },
  devolve() { this.nota("triangle", 1500, 2500, .12, .22); this.nota("square", 700, 1400, .07, .07); },
  aviso() { this.nota("sine", 420, 760, .32, .1); },
  cospe() { this.nota("sawtooth", 300, 90, .16, .11); this.ruido(.08, .1, 900); },
  dano() { this.nota("sawtooth", 330, 60, .38, .25); this.ruido(.25, .28, 700); },
  poder() { this.acorde([392, 523, 659, 1047], .06, "square", .08, .14); },
  febre() { this.nota("sawtooth", 70, 900, .55, .18); this.ruido(.8, .4, 2600, .12); },
  bate() { this.nota("square", 170, 80, .1, .2); this.ruido(.08, .2, 1800); },
  ruge() { this.nota("sawtooth", 62, 125, .5, .3); this.nota("sawtooth", 66, 40, .8, .3, .45); this.ruido(1, .2, 420); },
  faseLimpa() { this.acorde([523, 659, 784, 1047, 1319], .08, "triangle", .24, .3); },
  comeca() { this.acorde([262, 392, 523], .08, "square", .08, .16); },
  perde() { this.acorde([440, 370, 311, 220], .17, "triangle", .26, .36); },
  vence() { this.acorde([523, 523, 523, 698, 880, 784, 880, 1047], .13, "square", .1, .3); this.acorde([262, 349, 440, 523], .26, "triangle", .2, .5); },
  clique() { this.nota("triangle", 620, 880, .06, .14); }
};

/* ---------- Imagens ---------- */
const arte = {};
const NOMES = ["enemy", "medicine", "wall", ...[1, 2, 3, 4, 5].map((i) => "playeridle" + i), ...[1, 2, 3, 4].map((i) => "playerw" + i)];
const carregaImagens = () => Promise.all(NOMES.map((n) => new Promise((ok, erro) => {
  const i = new Image(); i.onload = () => { arte[n] = i; ok(); }; i.onerror = erro; i.src = `img/${n}.png`;
})));

// Pinta o vírus original de outras cores (gira o matiz pixel a pixel, funciona em qualquer navegador).
function pinta(img, graus, satura = 1, clareia = 1) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data, a = graus * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2], l = .213 * r + .715 * g + .072 * b;
    const R = l + co * (r - l) + si * (-.213 * r - .715 * g + .928 * b);
    const G = l + co * (g - l) + si * (.143 * r + .14 * g - .283 * b);
    const B = l + co * (b - l) + si * (-.787 * r + .715 * g + .072 * b);
    p[i] = (l + (R - l) * satura) * clareia; p[i + 1] = (l + (G - l) * satura) * clareia; p[i + 2] = (l + (B - l) * satura) * clareia;
  }
  x.putImageData(d, 0, 0);
  return c;
}
function silhueta(img) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  return c;
}

/* ---------- Conteúdo ---------- */
const FASES = [
  { nome: "Capilar", cor: ["#a13a4c", "#7a2540"], dica: "Capilares são tão finos que as hemácias passam em fila." },
  { nome: "Veia", cor: ["#5a3f8f", "#3e2a6d"], dica: "As veias têm válvulas que impedem o sangue de voltar." },
  { nome: "Amígdala", cor: ["#b04a62", "#81304f"], dica: "As amígdalas vigiam o que entra pela boca e pelo nariz." },
  { nome: "Pulmão", cor: ["#3f6c96", "#2a4a72"], dica: "Macrófagos limpam os alvéolos o tempo todo." },
  { nome: "Estômago", cor: ["#7f7a2c", "#5a531f"], dica: "O ácido do estômago destrói muitos invasores." },
  { nome: "Fígado", cor: ["#8a3b2c", "#612620"], dica: "No fígado, as células de Kupffer filtram micróbios do sangue." },
  { nome: "Baço", cor: ["#6d3277", "#4a2158"], dica: "O baço filtra o sangue e guarda células de defesa." },
  { nome: "Medula", cor: ["#a0653b", "#73432b"], dica: "Suas colegas nascem aqui: a medula óssea produz as células de defesa." },
  { nome: "Coração", cor: ["#a8223c", "#74162f"], dica: "O coração bate cerca de 100 mil vezes por dia." },
  { nome: "Cérebro", cor: ["#7a4a78", "#4f2d58"], dica: "Uma barreira protege o cérebro. Este vírus passou por ela." }
];
const TIPOS = {
  comum:    { passo: .62, pts: 50, raio: .36, tam: 1 },
  cacador:  { passo: .60, pts: 80, raio: .36, tam: 1, cor: "#ff5a5a", nome: "Caçador", sobre: "vai atrás de você" },
  divisor:  { passo: .78, pts: 70, raio: .42, tam: 1.18, cor: "#c77dff", nome: "Divisor", sobre: "vira dois quando morre" },
  mini:     { passo: .44, pts: 30, raio: .26, tam: .62, cor: "#c77dff" },
  cuspidor: { passo: .95, pts: 90, raio: .36, tam: 1, cor: "#ffc94f", nome: "Cuspidor", sobre: "atira esporos. Dê um golpe para devolver" }
};
const ESTREIA = { 3: "cacador", 5: "divisor", 7: "cuspidor" };
const LISTAS = {
  1: "cc", 2: "ccc", 3: "cch", 4: "cchh", 5: "cchd", 6: "ccchdd", 7: "cchdds", 8: "cchhdss", 9: "cchhddss"
};
const LETRA = { c: "comum", h: "cacador", d: "divisor", s: "cuspidor" };

function receita(n) {
  if (n % 10 === 0) return { chefe: true, virus: [], remedios: 0, ritmo: 1 + n * .012 };
  let l = LISTAS[n];
  if (!l) { // modo infinito
    const extra = Math.min(5, Math.floor((n - 9) / 2));
    l = LISTAS[5 + (n % 5)] + "hdsch".slice(0, extra);
  }
  return { chefe: false, virus: [...l].map((x) => LETRA[x]), remedios: Math.min(4 + Math.floor(n * .6), 9), ritmo: Math.min(1.75, 1 + (n - 1) * .035) };
}
const local = (n) => FASES[(n - 1) % 10];

/* ---------- Estado ---------- */
let estado = "menu"; // menu | jogo | pausa | fim
let W = 9, H = 11, C = 40, dpr = 1;
let fase = 1, pontos = 0, combo = 0, comboT = 0, vidas = 3, danoNaFase = false;
let paredes = new Set(), virus = [], remedios = [], itens = [], lasers = [], esporos = [], parts = [], textos = [], chefe = null;
let faixa = null, faseT = 0, reforcoT = 0, saindo = 0, morrendo = 0, congela = 0, treme = 0, clarao = 0, corClarao = "#fff", relogio = 0;
let J = null, fundo = null, celulas = [];
const chave = (x, y) => x + "," + y;
const livre = (x, y) => x >= 0 && y >= 0 && x < W && y < H && !paredes.has(chave(x, y));

function novoJogador() {
  return { gx: 0, gy: 0, x: 0, y: 0, de: null, t: 0, dir: [0, 1], ang: 0, tiros: 3, golpeT: 0, golpeAnim: 0, invul: 0, turbo: 0, anda: 0, piscar: 0, passos: 0 };
}

/* ---------- Medidas ---------- */
function mede(novaGrade) {
  const p = $("palco"), s = getComputedStyle(p);
  const lw = p.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - 12, lh = p.clientHeight - 8;
  if (lw < 40 || lh < 40) return;
  if (novaGrade) {
    if (lh > lw) { W = 9; H = limita(Math.floor(lh / (lw / 9)), 9, 12); }
    else { H = 9; W = limita(Math.floor(lw / (lh / 9)), 9, 15); }
  }
  C = Math.floor(Math.min(lw / W, lh / H, 78));
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  tela.style.width = C * W + "px"; tela.style.height = C * H + "px";
  tela.width = C * W * dpr; tela.height = C * H * dpr;
  pintaFundo();
}
function pintaFundo() {
  const cor = local(fase).cor;
  fundo = document.createElement("canvas"); fundo.width = tela.width; fundo.height = tela.height;
  const f = fundo.getContext("2d"); f.scale(dpr, dpr);
  const g = f.createLinearGradient(0, 0, C * W * .4, C * H); g.addColorStop(0, cor[0]); g.addColorStop(1, cor[1]);
  f.fillStyle = g; f.fillRect(0, 0, C * W, C * H);
  f.fillStyle = "rgba(255,255,255,.045)";
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x + y) % 2) { f.beginPath(); f.arc((x + .5) * C, (y + .5) * C, C * .47, 0, TAU); f.fill(); }
}

/* ---------- Montar fase ---------- */
function espalha(n, minDist, evita) {
  const saida = [];
  for (let tent = 0; saida.length < n && tent < 900; tent++) {
    const x = inteiro(0, W - 1), y = inteiro(0, H - 1), folga = minDist - tent / 300;
    if (!livre(x, y) || evita.some((e) => e.x === x && e.y === y) || saida.some((e) => Math.abs(e.x - x) + Math.abs(e.y - y) < Math.min(2, folga))) continue;
    if (Math.abs(x - J.gx) + Math.abs(y - J.gy) < folga) continue;
    saida.push({ x, y });
  }
  return saida;
}
function tudoLigado() {
  const vistos = new Set([chave(J.gx, J.gy)]), fila = [[J.gx, J.gy]];
  while (fila.length) {
    const [x, y] = fila.pop();
    for (const [a, b] of DIRS) if (livre(x + a, y + b) && !vistos.has(chave(x + a, y + b))) { vistos.add(chave(x + a, y + b)); fila.push([x + a, y + b]); }
  }
  return vistos.size === W * H - paredes.size;
}
function montaFase(n) {
  fase = n;
  const r = receita(n), tiros = J ? J.tiros : 3, turbo = J ? J.turbo : 0;
  mede(true);
  J = novoJogador(); J.tiros = Math.max(3, tiros); J.turbo = turbo;
  J.gx = J.x = Math.floor(W / 2); J.gy = J.y = r.chefe ? H - 2 : Math.floor(H / 2);
  virus = []; remedios = []; itens = []; lasers = []; esporos = []; parts = []; textos = []; chefe = null;
  paredes = new Set();
  const qtd = r.chefe ? 0 : Math.round(W * H * Math.min(.16, .08 + n * .008));
  for (let tent = 0; paredes.size < qtd && tent < 400; tent++) {
    const x = inteiro(0, W - 1), y = inteiro(0, H - 1), k = chave(x, y);
    if (paredes.has(k) || Math.abs(x - J.gx) + Math.abs(y - J.gy) < 2) continue;
    paredes.add(k);
    if (!tudoLigado()) paredes.delete(k);
  }
  remedios = espalha(r.remedios, 3, []).map((p) => ({ ...p, f: rnd(0, 6) }));
  const onde = espalha(r.virus.length, 4, []);
  r.virus.forEach((tipo, i) => { if (onde[i]) criaVirus(tipo, onde[i].x, onde[i].y); });
  if (r.chefe) {
    const hp = 18 + Math.floor(n / 10) * 5;
    chefe = { x: (W - 1) / 2, y: 1.6, vx: 1.6, vy: 1.1, hp, max: hp, raio: 1.05, t: 2.4, acao: null, aviso: 0, pisca: 0, bravo: false, ataque: 0, morto: 0 };
    J.tiros = Math.max(5, J.tiros); vidas = Math.max(3, vidas);
  }
  celulas = Array.from({ length: 9 }, () => ({ x: rnd(0, W), y: rnd(0, H), r: rnd(.25, .7), v: rnd(.12, .4) }));
  const novo = ESTREIA[n] && TIPOS[ESTREIA[n]];
  faixa = {
    t: 0, dur: n === 1 || novo || r.chefe ? 3.4 : 2.3, titulo: `Fase ${n}`, nome: local(n).nome,
    linha: r.chefe ? "Chefe: remédio enfraquece, golpe e laser machucam." : novo ? `Novo: ${novo.nome}, ${novo.sobre}.` : n === 1 ? "Pegue todos os remédios." : local(n).dica,
    tipo: ESTREIA[n]
  };
  faseT = 0; reforcoT = 24; saindo = 0; danoNaFase = false; combo = 0; comboT = 0;
  if (r.chefe) som.ruge(); else som.comeca();
  if (n > memoria.dados.maior) { memoria.dados.maior = n; memoria.grava(); }
  atualizaPlacar();
}
function criaVirus(tipo, x, y, nasce = .7) {
  const T = TIPOS[tipo];
  virus.push({ tipo, gx: x, gy: y, x, y, de: null, t: 0, espera: rnd(.1, .7), dir: sorteia(DIRS), nasce, nasceMax: nasce, raio: T.raio, mira: 0, recarga: rnd(1, 2.4), f: rnd(0, 6) });
}

/* ---------- Pontos ---------- */
const mult = () => 1 + Math.min(4, Math.floor(combo / 3));
function pontua(base, x, y, cor = "#fff") {
  const v = base * mult(); pontos += v;
  textos.push({ x, y, t: 0, txt: "+" + v, cor }); atualizaPlacar();
}
function somaCombo() { const antes = mult(); combo++; comboT = 3.2; if (mult() > antes) { textos.push({ x: J.x, y: J.y - .8, t: 0, txt: "COMBO x" + mult(), cor: "#ffd84f", g: 1 }); som.poder(); } }
function solta(x, y, cor, n = 12, forca = 5) {
  for (let i = 0; i < n && parts.length < 260; i++) { const a = rnd(0, TAU), v = rnd(.3, 1) * forca; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: rnd(.25, .6), m: .6, r: rnd(.05, .15), cor }); }
}
function tremor(v) { treme = Math.max(treme, calmo ? v * .2 : v); }
function vibra(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }

/* ---------- Combate ---------- */
function matou(v) {
  const i = virus.indexOf(v); if (i < 0) return;
  virus.splice(i, 1); somaCombo();
  const T = TIPOS[v.tipo];
  pontua(T.pts, v.x, v.y); solta(v.x, v.y, T.cor || "#48c2c2", 14); som.morre(combo); tremor(.12); congela = .035; vibra(12);
  if (J.tiros < 6) { J.tiros++; atualizaPlacar(); }
  if (v.tipo === "divisor") {
    const vagas = [[0, 0], ...DIRS].map(([a, b]) => [v.gx + a, v.gy + b]).filter(([a, b]) => livre(a, b) && !(a === J.gx && b === J.gy)).slice(0, 2);
    vagas.forEach(([a, b]) => criaVirus("mini", a, b, .45));
  } else if (v.tipo !== "mini" && !chefe && Math.random() < .13 && itens.length < 2) {
    itens.push({ x: v.gx, y: v.gy, tipo: vidas < 3 && Math.random() < .5 ? "vida" : sorteia(["turbo", "febre"]), t: 9 });
  }
}
function feriuChefe(d, x, y) {
  if (!chefe || chefe.morto) return;
  chefe.hp -= d; chefe.pisca = .12; pontua(20 * d, x, y); solta(x, y, "#ff7ab8", 8); som.bate(); tremor(.12); congela = .03;
  if (chefe.hp <= chefe.max / 2 && !chefe.bravo) { chefe.bravo = true; som.ruge(); tremor(.4); textos.push({ x: chefe.x, y: chefe.y - 1.2, t: 0, txt: "FICOU BRAVO!", cor: "#ff7a4f", g: 1 }); }
  if (chefe.hp <= 0) { chefe.hp = 0; chefe.morto = 1.8; esporos = []; som.ruge(); pontua(1500, chefe.x, chefe.y, "#ffd84f"); [...virus].forEach((v) => { solta(v.x, v.y, "#fff", 8); }); virus = []; }
}
function golpeia() {
  if (estado !== "jogo" || faixa || saindo || morrendo || J.golpeT > 0) return;
  J.golpeT = J.turbo > 0 ? .2 : .32; J.golpeAnim = .16; som.golpe();
  const alvo = { x: J.x + J.dir[0] * .85, y: J.y + J.dir[1] * .85 };
  for (const v of [...virus]) if (v.nasce <= 0 && dist(v, alvo) < .72 + v.raio) matou(v);
  if (chefe && dist(chefe, alvo) < chefe.raio + .75) feriuChefe(1, alvo.x, alvo.y);
  for (const e of [...esporos]) if (!e.meu && dist(e, alvo) < .95) {
    e.meu = true; e.vx = J.dir[0] * 11; e.vy = J.dir[1] * 11; som.devolve(); somaCombo(); pontua(40, e.x, e.y, "#ffe27a"); congela = .05;
  }
}
function atira() {
  if (estado !== "jogo" || faixa || saindo || morrendo) return;
  if (J.tiros <= 0) { som.vazio(); return; }
  J.tiros--; som.laser(); tremor(.08); atualizaPlacar();
  lasers.push({ x: J.x + J.dir[0] * .4, y: J.y + J.dir[1] * .4, dx: J.dir[0], dy: J.dir[1], feriu: false });
}
function levouDano(x, y) {
  if (J.invul > 0 || saindo || morrendo) return;
  vidas--; danoNaFase = true; combo = 0; J.invul = 1.8; som.dano(); tremor(.45); clarao = .3; corClarao = "#ff2d4f"; congela = .1; vibra(70);
  solta(J.x, J.y, "#5fdcff", 20); atualizaPlacar();
  if (vidas <= 0) { morrendo = 1.3; solta(J.x, J.y, "#5fdcff", 40, 8); som.paraMusica(); som.perde(); }
}
function pegaItem(it) {
  som.poder(); solta(it.x, it.y, "#fff", 14);
  if (it.tipo === "vida") { vidas = Math.min(4, vidas + 1); textos.push({ x: it.x, y: it.y, t: 0, txt: "+1 VIDA", cor: "#ff8fa3" }); }
  if (it.tipo === "turbo") { J.turbo = 7; textos.push({ x: it.x, y: it.y, t: 0, txt: "TURBO!", cor: "#ffe27a" }); }
  if (it.tipo === "febre") {
    textos.push({ x: it.x, y: it.y, t: 0, txt: "FEBRE!", cor: "#ff9d5c", g: 1 }); som.febre(); clarao = .5; corClarao = "#ff8a2b"; tremor(.4); esporos = [];
    [...virus].forEach((v) => { if (v.tipo === "divisor") v.tipo = "mini"; matou(v); });
  }
  atualizaPlacar();
}

/* ---------- Movimento ---------- */
const teclas = []; // direções seguradas, a mais recente por último
let toqueDir = null, passoPedido = null, segurandoGolpe = false;
function desejada() {
  const ops = toqueDir ? [toqueDir] : [...teclas].reverse();
  if (passoPedido) ops.unshift(passoPedido);
  return ops;
}
function moveJogador(dt) {
  if (J.de) {
    J.t += dt / (J.turbo > 0 ? .085 : .125);
    if (J.t >= 1) { J.x = J.gx; J.y = J.gy; J.de = null; }
    else { J.x = J.de[0] + (J.gx - J.de[0]) * J.t; J.y = J.de[1] + (J.gy - J.de[1]) * J.t; }
  }
  if (!J.de) {
    const ops = desejada();
    for (const d of ops) {
      if (livre(J.gx + d[0], J.gy + d[1])) {
        J.dir = d; J.de = [J.gx, J.gy]; J.gx += d[0]; J.gy += d[1]; J.t = 0; J.anda = .2; passoPedido = null;
        if (++J.passos % 2) som.passo();
        break;
      }
    }
    if (!J.de && ops.length) { J.dir = ops[0]; passoPedido = null; }
  }
  const alvo = Math.atan2(-J.dir[0], J.dir[1]); // a arte aponta para baixo
  J.ang += Math.atan2(Math.sin(alvo - J.ang), Math.cos(alvo - J.ang)) * Math.min(1, dt * 24);
}
function rumo(v) { // busca em largura até o jogador
  const vistos = new Map([[chave(v.gx, v.gy), null]]), fila = [[v.gx, v.gy]];
  for (let i = 0; i < fila.length; i++) {
    const [x, y] = fila[i];
    if (x === J.gx && y === J.gy) {
      let k = [x, y], antes = vistos.get(chave(x, y));
      while (antes && !(antes[0] === v.gx && antes[1] === v.gy)) { k = antes; antes = vistos.get(chave(k[0], k[1])); }
      return antes ? [k[0] - v.gx, k[1] - v.gy] : null;
    }
    for (const [a, b] of DIRS) if (livre(x + a, y + b) && !vistos.has(chave(x + a, y + b))) { vistos.set(chave(x + a, y + b), [x, y]); fila.push([x + a, y + b]); }
  }
  return null;
}
function vejo(v) {
  if (v.gx !== J.gx && v.gy !== J.gy) return null;
  const d = [Math.sign(J.gx - v.gx), Math.sign(J.gy - v.gy)];
  if (!d[0] && !d[1]) return null;
  for (let x = v.gx + d[0], y = v.gy + d[1]; x !== J.gx || y !== J.gy; x += d[0], y += d[1]) if (!livre(x, y)) return null;
  return d;
}
function moveVirus(v, dt, ritmo) {
  if (v.nasce > 0) { v.nasce -= dt; return; }
  const T = TIPOS[v.tipo], dur = T.passo / ritmo;
  if (v.tipo === "cuspidor") {
    v.recarga -= dt;
    if (v.mira > 0) {
      v.mira -= dt;
      if (v.mira <= 0) { esporos.push({ x: v.x, y: v.y, vx: v.alvo[0] * 5.2, vy: v.alvo[1] * 5.2, t: 5 }); som.cospe(); v.recarga = 2.4 / ritmo; }
      return;
    }
    if (v.recarga <= 0 && !v.de) { const d = vejo(v); if (d) { v.mira = .55; v.alvo = d; som.aviso(); return; } }
  }
  if (v.de) {
    v.t += dt / (dur * .7);
    if (v.t >= 1) { v.x = v.gx; v.y = v.gy; v.de = null; v.espera = dur * .3; }
    else { const e = v.t * v.t * (3 - 2 * v.t); v.x = v.de[0] + (v.gx - v.de[0]) * e; v.y = v.de[1] + (v.gy - v.de[1]) * e; }
    return;
  }
  v.espera -= dt; if (v.espera > 0) return;
  const pode = (d) => livre(v.gx + d[0], v.gy + d[1]) && !virus.some((o) => o !== v && o.gx === v.gx + d[0] && o.gy === v.gy + d[1]);
  let d = v.dir;
  if (v.tipo === "cacador" && Math.random() < .8) d = rumo(v) || d;
  else if (v.tipo === "mini" && Math.random() < .5) d = sorteia(DIRS);
  if (!pode(d)) { const o = DIRS.filter(pode); if (!o.length) { v.espera = .2; return; } d = sorteia(o); }
  v.dir = d; v.de = [v.gx, v.gy]; v.gx += d[0]; v.gy += d[1]; v.t = 0;
}
function moveChefe(dt, ritmo) {
  const c = chefe;
  c.pisca -= dt;
  if (c.morto > 0) {
    c.morto -= dt; tremor(.25); if (Math.random() < .35) { solta(c.x + rnd(-1, 1), c.y + rnd(-1, 1), sorteia(["#ff7ab8", "#ffd84f", "#fff"]), 8, 6); som.ruido(.15, .25, 900); }
    if (c.morto <= 0) { solta(c.x, c.y, "#ff7ab8", 60, 11); clarao = .6; corClarao = "#fff"; chefe = null; terminaFase(); }
    return;
  }
  const v = (c.bravo ? 1.45 : 1) * ritmo;
  if (c.acao === "investe") {
    c.x += c.ix * dt * 9; c.y += c.iy * dt * 9; c.dura -= dt;
    if (c.dura <= 0) c.acao = null;
  } else if (c.aviso <= 0) { c.x += c.vx * dt * v; c.y += c.vy * dt * v; }
  if (c.x < .7) { c.x = .7; c.vx = Math.abs(c.vx); } if (c.x > W - 1.7) { c.x = W - 1.7; c.vx = -Math.abs(c.vx); }
  if (c.y < .7) { c.y = .7; c.vy = Math.abs(c.vy); } if (c.y > H - 1.7) { c.y = H - 1.7; c.vy = -Math.abs(c.vy); }
  if (c.aviso > 0) {
    c.aviso -= dt;
    if (c.aviso <= 0) {
      if (c.prox === "esporos") {
        const n = c.bravo ? 10 : 8, a0 = rnd(0, TAU);
        for (let i = 0; i < n; i++) esporos.push({ x: c.x, y: c.y, vx: Math.cos(a0 + i * TAU / n) * 3.3, vy: Math.sin(a0 + i * TAU / n) * 3.3, t: 6 });
        som.cospe(); som.cospe();
      } else if (c.prox === "crias") {
        espalha(2, 3, []).forEach((p) => criaVirus(c.bravo ? "cacador" : "comum", p.x, p.y, .9)); som.ruge();
      } else { const d = dist(J, c) || 1; c.ix = (J.x - c.x) / d; c.iy = (J.y - c.y) / d; c.dura = Math.min(.55, d / 9 + .1); c.acao = "investe"; som.ruido(.3, .3, 800); }
    }
  } else if (!c.acao && (c.t -= dt * v) <= 0) {
    c.t = 3; c.ataque++;
    const ordem = c.bravo ? ["investe", "esporos", "crias", "esporos"] : ["esporos", "esporos", "crias"];
    c.prox = ordem[c.ataque % ordem.length];
    if (c.prox === "crias" && virus.length > 3) c.prox = "esporos";
    c.aviso = .7; som.aviso();
  }
  if (!remedios.length && (c.remedioT = (c.remedioT === undefined ? 3 : c.remedioT) - dt) <= 0) { remedios = espalha(1, 3, []).map((p) => ({ ...p, f: 0 })); c.remedioT = 4.5; }
}

/* ---------- Passo da simulação ---------- */
function terminaFase() {
  saindo = chefe === null && fase % 10 === 0 ? 1.6 : 1.1; som.faseLimpa(); lasers = [];
  const bonus = danoNaFase ? 0 : 200 + fase * 20;
  virus.forEach((v) => solta(v.x, v.y, TIPOS[v.tipo].cor || "#48c2c2", 10)); virus = []; esporos = [];
  textos.push({ x: (W - 1) / 2, y: (H - 1) / 2 - .5, t: -.4, txt: "LIMPO!", cor: "#fff", g: 2 });
  if (bonus) { pontos += bonus; textos.push({ x: (W - 1) / 2, y: (H - 1) / 2 + .7, t: -.4, txt: `SEM DANO +${bonus}`, cor: "#ffd84f", g: 1 }); }
  atualizaPlacar();
}
function passa(dt) {
  relogio += dt;
  if (faixa) { faixa.t += dt; if (faixa.t >= faixa.dur) { faixa = null; passoPedido = null; } }
  for (const p of parts) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 3 * dt; p.vy *= 1 - 3 * dt; }
  parts = parts.filter((p) => p.t > 0);
  for (const t of textos) t.t += dt; textos = textos.filter((t) => t.t < 1);
  for (const c of celulas) { c.x += c.v * dt; if (c.x - c.r > W) { c.x = -c.r * 2; c.y = rnd(0, H); } }
  treme = Math.max(0, treme - dt * 1.3); clarao = Math.max(0, clarao - dt * 1.4);
  if (faixa) return;
  if (morrendo > 0) { morrendo -= dt; if (morrendo <= 0) acabou(false); return; }
  J.golpeT -= dt; J.golpeAnim -= dt; J.anda -= dt; J.invul -= dt; J.turbo -= dt;
  moveJogador(dt);
  if (saindo > 0) { saindo -= dt; if (saindo <= 0) { if (fase === 10) acabou(true); else montaFase(fase + 1); } return; }
  if (segurandoGolpe) golpeia();
  if (combo && (comboT -= dt) <= 0) { combo = 0; atualizaPlacar(); }

  const ritmo = receita(fase).ritmo;
  faseT += dt;
  virus.forEach((v) => moveVirus(v, dt, ritmo));
  if (chefe) moveChefe(dt, ritmo);
  else if ((reforcoT -= dt) <= 0) { // quem demora recebe visita
    reforcoT = 9;
    if (virus.length < 9) { espalha(1, 4, []).forEach((p) => criaVirus(fase >= 3 ? "cacador" : "comum", p.x, p.y, 1.1)); som.aviso(); textos.push({ x: J.x, y: J.y - .9, t: 0, txt: "REFORÇOS!", cor: "#ff8f8f" }); }
  }

  for (const l of lasers) {
    for (let k = 0; k < 3 && !l.fim; k++) {
      l.x += l.dx * dt * 18 / 3; l.y += l.dy * dt * 18 / 3;
      if (!livre(Math.round(l.x), Math.round(l.y))) { l.fim = true; solta(l.x, l.y, "#ffe27a", 8); break; }
      for (const v of [...virus]) if (v.nasce <= 0 && dist(v, l) < v.raio + .3) matou(v);
      if (chefe && !l.feriu && dist(chefe, l) < chefe.raio) { l.feriu = l.fim = true; feriuChefe(2, l.x, l.y); }
    }
  }
  lasers = lasers.filter((l) => !l.fim);
  for (const e of esporos) {
    e.x += e.vx * dt; e.y += e.vy * dt; e.t -= dt;
    if (e.t <= 0 || !livre(Math.round(e.x), Math.round(e.y))) { e.fim = true; solta(e.x, e.y, "#ffc94f", 5, 3); continue; }
    if (e.meu) {
      for (const v of [...virus]) if (v.nasce <= 0 && dist(v, e) < v.raio + .3) { matou(v); e.fim = true; }
      if (chefe && dist(chefe, e) < chefe.raio) { e.fim = true; feriuChefe(3, e.x, e.y); }
    } else if (dist(e, J) < .42) { e.fim = true; levouDano(); }
  }
  esporos = esporos.filter((e) => !e.fim);

  for (const v of virus) if (v.nasce <= 0 && dist(v, J) < v.raio + .26) { levouDano(); break; }
  if (chefe && !chefe.morto && dist(chefe, J) < chefe.raio + .12) levouDano();
  if (morrendo) return;

  for (const it of itens) { it.t -= dt; if (dist(it, J) < .6) { it.t = 0; pegaItem(it); } }
  itens = itens.filter((i) => i.t > 0);
  for (const r of [...remedios]) if (dist(r, J) < .55) {
    remedios.splice(remedios.indexOf(r), 1); somaCombo(); pontua(100, r.x, r.y, "#ffb59b"); solta(r.x, r.y, "#ff7a4f", 14); som.remedio(combo); vibra(15);
    if (J.tiros < 6) J.tiros++;
    if (chefe) { feriuChefe(3, chefe.x, chefe.y); textos.push({ x: chefe.x, y: chefe.y - 1, t: 0, txt: "ENFRAQUECEU!", cor: "#a8ffd0" }); }
    else if (!remedios.length) terminaFase();
    atualizaPlacar();
  }
}

/* ---------- Desenho ---------- */
const VARIANTES = {};
function preparaArte() {
  VARIANTES.comum = arte.enemy; VARIANTES.cacador = pinta(arte.enemy, 178, 1.9, 1.15); VARIANTES.divisor = pinta(arte.enemy, 100, 1.6, 1.1);
  VARIANTES.mini = VARIANTES.divisor; VARIANTES.cuspidor = pinta(arte.enemy, -128, 1.9, 1.3); VARIANTES.chefe = pinta(arte.enemy, 145, 1.8, 1.05);
  VARIANTES.branco = silhueta(arte.enemy);
}
function sprite(img, x, y, tam, ang = 0, sx = 1, sy = 1) {
  ctx.save(); ctx.translate((x + .5) * C, (y + .5) * C); if (ang) ctx.rotate(ang); ctx.scale(sx, sy);
  ctx.drawImage(img, -tam * C / 2, -tam * C / 2, tam * C, tam * C); ctx.restore();
}
function sombra(x, y, r) { ctx.fillStyle = "rgba(20,4,16,.28)"; ctx.beginPath(); ctx.ellipse((x + .5) * C, (y + .5 + r * .95) * C, r * C, r * C * .35, 0, 0, TAU); ctx.fill(); }
function desenhaItem(c, tipo, x, y, r) {
  c.save(); c.translate(x, y); c.scale(r, r);
  c.fillStyle = { vida: "#ff4f6d", turbo: "#ffd84f", febre: "#ff7a1f" }[tipo]; c.strokeStyle = "#fff"; c.lineWidth = .14; c.lineJoin = "round";
  c.beginPath();
  if (tipo === "vida") { c.moveTo(0, .85); c.bezierCurveTo(-1.5, -.1, -.8, -1.2, 0, -.4); c.bezierCurveTo(.8, -1.2, 1.5, -.1, 0, .85); }
  if (tipo === "turbo") { [[.25, -1], [-.65, .15], [-.05, .15], [-.25, 1], [.65, -.2], [.05, -.2]].forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); }
  if (tipo === "febre") { c.moveTo(0, -1); c.bezierCurveTo(.2, -.4, .85, -.1, .75, .4); c.bezierCurveTo(.65, 1.1, -.65, 1.1, -.75, .4); c.bezierCurveTo(-.8, 0, -.4, -.1, -.35, -.5); c.bezierCurveTo(-.1, -.4, 0, -.7, 0, -1); }
  c.fill(); c.stroke();
  if (tipo === "febre") { c.fillStyle = "#ffe27a"; c.beginPath(); c.ellipse(0, .5, .28, .36, 0, 0, TAU); c.fill(); }
  c.restore();
}
function escreve(txt, x, y, tam, cor, peso = 700) {
  ctx.font = `${peso} ${tam}px "Space Grotesk", Arial, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = tam * .2; ctx.lineJoin = "round"; ctx.strokeStyle = "rgba(30,6,24,.85)"; ctx.strokeText(txt, x, y); ctx.fillStyle = cor; ctx.fillText(txt, x, y);
}
function quebra(txt, larg) {
  const linhas = []; let l = "";
  for (const p of txt.split(" ")) { if (l && ctx.measureText(l + " " + p).width > larg) { linhas.push(l); l = p; } else l = l ? l + " " + p : p; }
  return linhas.concat(l);
}
function desenha() {
  if (!fundo) return;
  const lw = C * W, lh = C * H;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.drawImage(fundo, 0, 0, lw, lh);
  ctx.fillStyle = "rgba(255,255,255,.05)";
  for (const c of celulas) { ctx.beginPath(); ctx.ellipse(c.x * C, c.y * C, c.r * C, c.r * C * .8, .4, 0, TAU); ctx.fill(); }
  if (!J) return;
  ctx.save();
  if (treme > 0) ctx.translate(rnd(-1, 1) * treme * C * .35, rnd(-1, 1) * treme * C * .35);

  for (const k of paredes) { const [x, y] = k.split(",").map(Number); sprite(arte.wall, x, y, 1.02 + Math.sin(relogio * 1.6 + x * 2 + y) * .015); }

  for (const r of remedios) {
    const b = Math.sin(relogio * 3.5 + r.f);
    ctx.fillStyle = "rgba(255,225,205,.2)"; ctx.beginPath(); ctx.arc((r.x + .5) * C, (r.y + .5) * C, C * (.46 + b * .04), 0, TAU); ctx.fill();
    sprite(arte.medicine, r.x, r.y + b * .05, .95, b * .12);
  }
  for (const it of itens) if (it.t > 2.5 || Math.floor(it.t * 7) % 2) {
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.beginPath(); ctx.arc((it.x + .5) * C, (it.y + .5) * C, C * .46, 0, TAU); ctx.fill();
    desenhaItem(ctx, it.tipo, (it.x + .5) * C, (it.y + .5 + Math.sin(relogio * 4) * .04) * C, C * .27);
  }
  for (const v of virus) {
    const T = TIPOS[v.tipo], n = v.nasce > 0 ? 1 - v.nasce / v.nasceMax : 1, p = Math.sin(relogio * 6 + v.f) * .05;
    if (v.nasce > 0) { ctx.strokeStyle = "rgba(255,120,120,.8)"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc((v.x + .5) * C, (v.y + .5) * C, C * (.2 + .4 * (1 - n)), 0, TAU); ctx.stroke(); ctx.globalAlpha = .55; }
    else sombra(v.x, v.y, .3 * T.tam);
    if (v.mira > 0) {
      ctx.strokeStyle = "rgba(255,201,79,.55)"; ctx.lineWidth = 3; ctx.setLineDash([C * .15, C * .15]); ctx.beginPath(); ctx.moveTo((v.x + .5) * C, (v.y + .5) * C);
      ctx.lineTo((v.x + .5 + v.alvo[0] * 20) * C, (v.y + .5 + v.alvo[1] * 20) * C); ctx.stroke(); ctx.setLineDash([]);
    }
    const inchado = v.mira > 0 ? 1.2 : 1;
    sprite(v.mira > 0 && Math.floor(v.mira * 14) % 2 ? VARIANTES.branco : VARIANTES[v.tipo], v.x, v.y, T.tam * n * inchado, v.tipo === "mini" ? relogio * 3 : Math.sin(relogio * 2 + v.f) * .15, 1 + p, 1 - p);
    ctx.globalAlpha = 1;
  }
  if (chefe) {
    const c = chefe, p = Math.sin(relogio * (c.bravo ? 9 : 4)) * .05, a = c.aviso > 0;
    sombra(c.x, c.y, 1);
    if (a) { ctx.strokeStyle = c.prox === "investe" ? "#ff5a5a" : "#ffc94f"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc((c.x + .5) * C, (c.y + .5) * C, C * (1.2 + c.aviso * 1.4), 0, TAU); ctx.stroke(); }
    sprite(c.pisca > 0 || c.morto && Math.floor(c.morto * 16) % 2 || a && Math.floor(c.aviso * 12) % 2 ? VARIANTES.branco : VARIANTES.chefe, c.x, c.y, 2.7 * (a ? 1.08 : 1), Math.sin(relogio * 1.5) * .12, 1 + p, 1 - p);
  }
  for (const e of esporos) {
    ctx.fillStyle = e.meu ? "#8df0ff" : "#ffc94f"; ctx.beginPath(); ctx.arc((e.x + .5) * C, (e.y + .5) * C, C * .19, 0, TAU); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc((e.x + .5) * C, (e.y + .5) * C, C * .08, 0, TAU); ctx.fill();
  }
  ctx.lineCap = "round";
  for (const l of lasers) for (const [cor, g] of [["rgba(255,216,79,.45)", .3], ["#fffbe0", .12]]) {
    ctx.strokeStyle = cor; ctx.lineWidth = C * g; ctx.beginPath(); ctx.moveTo((l.x + .5 - l.dx * .9) * C, (l.y + .5 - l.dy * .9) * C); ctx.lineTo((l.x + .5) * C, (l.y + .5) * C); ctx.stroke();
  }

  if (!morrendo && (J.invul <= 0 || Math.floor(J.invul * 11) % 2)) {
    sombra(J.x, J.y, .3);
    if (J.turbo > 0) { ctx.fillStyle = "rgba(255,216,79,.35)"; ctx.beginPath(); ctx.arc((J.x + .5) * C, (J.y + .5) * C, C * (.55 + Math.sin(relogio * 14) * .05), 0, TAU); ctx.fill(); }
    const pisca = relogio % 2.6, img = J.anda > 0 ? arte["playerw" + (1 + Math.floor(relogio * 16) % 4)] : arte["playeridle" + (pisca < .5 ? 1 + Math.floor(pisca * 10) : 1)];
    const estica = J.de ? .1 * Math.sin(J.t * Math.PI) : 0, b = J.golpeAnim > 0 ? J.golpeAnim * 1.6 : 0;
    sprite(img, J.x + J.dir[0] * b, J.y + J.dir[1] * b, 1.08, J.ang, 1 - estica, 1 + estica);
  }
  if (J.golpeAnim > 0) {
    const k = 1 - J.golpeAnim / .16, a = Math.atan2(J.dir[1], J.dir[0]);
    ctx.strokeStyle = `rgba(225,250,255,${1 - k * .8})`; ctx.lineWidth = C * .2 * (1 - k * .6);
    ctx.beginPath(); ctx.arc((J.x + .5) * C, (J.y + .5) * C, C * (.85 + k * .3), a - 1.15, a - 1.15 + 2.3 * Math.min(1, k * 1.7 + .2)); ctx.stroke();
  }
  for (const p of parts) { ctx.globalAlpha = limita(p.t / p.m * 1.6, 0, 1); ctx.fillStyle = p.cor; ctx.beginPath(); ctx.arc((p.x + .5) * C, (p.y + .5) * C, p.r * C, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const t of textos) if (t.t >= 0) {
    ctx.globalAlpha = limita((1 - t.t) * 2.5, 0, 1); const tam = Math.max(14, C * (t.g === 2 ? .95 : t.g ? .55 : .4));
    ctx.font = `700 ${tam}px "Space Grotesk", Arial, sans-serif`; const m = ctx.measureText(t.txt).width / 2 + 6;
    escreve(t.txt, limita((t.x + .5) * C, m, lw - m), Math.max(tam, (t.y + .2 - t.t * .7) * C), tam, t.cor);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (chefe && !faixa) {
    const m = lw * .12, l = lw - m * 2, y = 12;
    ctx.fillStyle = "rgba(20,4,16,.7)"; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(m - 3, y - 3, l + 6, 16, 8) : ctx.rect(m - 3, y - 3, l + 6, 16); ctx.fill();
    ctx.fillStyle = chefe.bravo ? "#ff7a4f" : "#ff7ab8"; ctx.fillRect(m, y, l * chefe.hp / chefe.max, 10);
  }
  if (clarao > 0) { ctx.globalAlpha = Math.min(.6, clarao); ctx.fillStyle = corClarao; ctx.fillRect(0, 0, lw, lh); ctx.globalAlpha = 1; }
  if (faixa) {
    const e = limita(faixa.t * 5, 0, 1), s = limita((faixa.dur - faixa.t) * 5, 0, 1), k = Math.min(e, s), u = Math.min(C, 58);
    ctx.globalAlpha = k * .8; ctx.fillStyle = "#1a0818"; ctx.fillRect(0, 0, lw, lh); ctx.globalAlpha = k;
    const meio = lh / 2 + (1 - e) * 30;
    if (faixa.tipo || chefe) sprite(VARIANTES[chefe ? "chefe" : faixa.tipo], W / 2 - .5, (meio - u * 2.6) / C - .5, u * (chefe ? 2.6 : 1.8) / C, Math.sin(relogio * 3) * .15);
    escreve(faixa.titulo, lw / 2, meio - u * .85, u * .45, "#ffd84f", 600);
    escreve(faixa.nome, lw / 2, meio, u * 1.05, "#fff");
    ctx.font = `500 ${Math.max(15, u * .36)}px "Space Grotesk", Arial, sans-serif`;
    quebra(faixa.linha, lw * .82).forEach((l, i) => { const t = Math.max(15, u * .36); ctx.font = `500 ${t}px "Space Grotesk", Arial, sans-serif`; ctx.fillStyle = "#f2cbd6"; ctx.fillText(l, lw / 2, meio + u + i * t * 1.35); });
    ctx.globalAlpha = 1;
  }
}

/* ---------- Placar e telas ---------- */
const CORACAO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C3 14 2.5 9 4.5 6.3 6.6 3.5 10.2 4 12 7c1.800-3 5.400-3.500 7.500-.7C21.500 9 21 14 12 20.500z"/></svg>';
function atualizaPlacar() {
  const total = Math.max(3, vidas);
  $("vidas").innerHTML = Array.from({ length: total }, (_, i) => i < vidas ? CORACAO : CORACAO.replace("<svg", '<svg class="vazia"')).join("");
  $("vidas").setAttribute("aria-label", vidas === 1 ? "1 vida" : vidas + " vidas");
  $("fase").textContent = `${fase} · ${local(fase).nome}`;
  $("pontos").textContent = pontos.toLocaleString("pt-BR");
  $("combo").textContent = mult() > 1 ? "x" + mult() : "";
  const t = J ? J.tiros : 3;
  $("tiros").textContent = "●".repeat(t) + "○".repeat(Math.max(0, 6 - t)); $("tiros-toque").textContent = t;
  $("bt-laser").classList.toggle("sem", t === 0);
}
function mostra(qual) {
  for (const id of ["menu", "ajuda", "pausa", "fim"]) $(id).hidden = id !== qual;
  const jogando = !["menu", "ajuda"].includes(qual), toque = document.body.classList.contains("toque");
  $("placar").hidden = !jogando; $("controles").hidden = !(jogando && toque); $("tiros-pc").hidden = !jogando || toque;
  if (qual) { const b = $(qual).querySelector(".principal"); if (b && !toque) b.focus({ preventScroll: true }); }
  else if (document.activeElement) document.activeElement.blur();
}
function mostraMenu() {
  estado = "menu"; som.paraMusica(); J = null; mostra("menu");
  const d = memoria.dados;
  $("recorde").textContent = d.recorde ? `RECORDE ${d.recorde.toLocaleString("pt-BR")}` : "";
  $("bt-continuar").hidden = d.maior < 2; $("bt-continuar").textContent = `COMEÇAR NA FASE ${d.maior}`;
}
function comeca(n) {
  som.acorda(); pontos = 0; vidas = 3; J = null; morrendo = 0; soltaTudo();
  estado = "jogo"; mostra(null); montaFase(n); som.musica.currentTime = 0; som.tocaMusica();
}
let venceu = false;
function acabou(ganhou) {
  estado = "fim"; venceu = ganhou; soltaTudo();
  const novo = pontos > memoria.dados.recorde; if (novo) memoria.dados.recorde = pontos;
  if (ganhou) { memoria.dados.maior = Math.max(memoria.dados.maior, 11); som.vence(); }
  memoria.grava();
  $("fim-titulo").textContent = ganhou ? "Corpo salvo!" : "O corpo caiu";
  $("fim-pontos").textContent = pontos.toLocaleString("pt-BR");
  $("fim-texto").textContent = (novo && pontos ? "Novo recorde! " : "") + (ganhou ? "O chefe já era. Mas sempre aparece mais um vírus." : `Você chegou à fase ${fase}, ${local(fase).nome}.`);
  $("bt-denovo").textContent = ganhou ? "SEGUIR NO MODO INFINITO" : fase > 1 ? `TENTAR DE NOVO A FASE ${fase}` : "TENTAR DE NOVO";
  $("bt-fase").textContent = "COMEÇAR DA FASE 1"; $("bt-fase").hidden = !ganhou && fase === 1;
  mostra("fim");
}
function pausa() { if (estado !== "jogo") return; estado = "pausa"; soltaTudo(); som.paraMusica(); mostra("pausa"); }
function segue() { if (estado !== "pausa") return; som.acorda(); estado = "jogo"; mostra(null); if (!morrendo) som.tocaMusica(); }
function soltaTudo() { teclas.length = 0; toqueDir = null; passoPedido = null; segurandoGolpe = false; dedo = null; $("manche").classList.remove("ativo"); $("manche").firstElementChild.style.transform = ""; }

const liga = (id, f) => $(id).addEventListener("click", () => { som.acorda(); som.clique(); f(); });
liga("bt-jogar", () => comeca(1));
liga("bt-continuar", () => comeca(memoria.dados.maior));
liga("bt-ajuda", () => mostra("ajuda"));
liga("bt-voltar", mostraMenu);
liga("bt-seguir", segue);
liga("bt-desistir", () => { if (pontos > memoria.dados.recorde) { memoria.dados.recorde = pontos; memoria.grava(); } mostraMenu(); });
liga("bt-menu", mostraMenu);
liga("bt-fase", () => comeca(1));
liga("bt-denovo", () => {
  if (venceu) { estado = "jogo"; vidas = Math.max(3, vidas); mostra(null); montaFase(11); som.tocaMusica(); }
  else comeca(fase);
});
$("bt-pausa").addEventListener("click", pausa);
function pintaChaves() { document.querySelectorAll("[data-som]").forEach((b) => { const l = memoria.dados[b.dataset.som]; b.setAttribute("aria-pressed", l); b.textContent = (b.dataset.som === "musica" ? "MÚSICA" : "EFEITOS"); }); }
document.querySelectorAll("[data-som]").forEach((b) => b.addEventListener("click", () => {
  som.acorda(); const k = b.dataset.som; memoria.dados[k] = !memoria.dados[k]; memoria.grava(); pintaChaves(); som.clique();
}));
pintaChaves();

/* ---------- Teclado ---------- */
const SETAS = { ArrowRight: 0, KeyD: 0, ArrowLeft: 1, KeyA: 1, ArrowDown: 2, KeyS: 2, ArrowUp: 3, KeyW: 3 };
const GOLPE = ["KeyZ", "KeyJ", "KeyX"], LASER = ["Space", "KeyK", "KeyC"];
addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (estado === "pausa" && (e.code === "Escape" || e.code === "KeyP")) { e.preventDefault(); segue(); return; }
  if (estado !== "jogo") return;
  const usa = e.code in SETAS || GOLPE.includes(e.code) || LASER.includes(e.code);
  if (usa) { e.preventDefault(); if (document.body.classList.contains("toque")) usaToque(false); }
  if (e.repeat) return;
  if (faixa && usa) { if (faixa.t > .5) faixa.t = Math.max(faixa.t, faixa.dur - .2); }
  if (e.code in SETAS) { const d = DIRS[SETAS[e.code]]; if (!teclas.includes(d)) teclas.push(d); passoPedido = d; }
  else if (GOLPE.includes(e.code)) { golpeia(); segurandoGolpe = true; }
  else if (LASER.includes(e.code)) atira();
  else if (e.code === "KeyP" || e.code === "Escape") pausa();
});
addEventListener("keyup", (e) => {
  if (e.code in SETAS) { const i = teclas.indexOf(DIRS[SETAS[e.code]]); if (i >= 0) teclas.splice(i, 1); }
  if (GOLPE.includes(e.code)) segurandoGolpe = false;
});

/* ---------- Toque: arrastar em qualquer lugar ---------- */
let dedo = null;
function usaToque(sim) {
  if (document.body.classList.contains("toque") === sim) return;
  document.body.classList.toggle("toque", sim);
  if (estado !== "menu") { $("controles").hidden = !sim; $("tiros-pc").hidden = sim; mede(false); }
}
addEventListener("pointerdown", (e) => {
  if (e.pointerType === "touch") usaToque(true);
  if (estado !== "jogo" || e.target.closest("button")) return;
  if (faixa && faixa.t > .5) faixa.t = Math.max(faixa.t, faixa.dur - .2);
  if (e.pointerType === "mouse" || dedo) return;
  dedo = { id: e.pointerId, x: e.clientX, y: e.clientY }; $("manche").classList.add("ativo");
});
addEventListener("pointermove", (e) => {
  if (!dedo || e.pointerId !== dedo.id) return;
  const dx = e.clientX - dedo.x, dy = e.clientY - dedo.y, d = Math.hypot(dx, dy);
  if (d > 12) {
    const nova = Math.abs(dx) > Math.abs(dy) ? DIRS[dx > 0 ? 0 : 1] : DIRS[dy > 0 ? 2 : 3];
    if (nova !== toqueDir) { toqueDir = nova; passoPedido = nova; }
    // O ponto de apoio acompanha o dedo, para virar rápido sem voltar ao centro.
    if (d > 34) { dedo.x += dx * (1 - 34 / d); dedo.y += dy * (1 - 34 / d); }
  }
  const k = Math.min(1, 32 / (d || 1)); $("manche").firstElementChild.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
});
const soltaDedo = (e) => { if (dedo && e.pointerId === dedo.id) { dedo = null; toqueDir = null; $("manche").classList.remove("ativo"); $("manche").firstElementChild.style.transform = ""; } };
addEventListener("pointerup", soltaDedo); addEventListener("pointercancel", soltaDedo);
function botao(id, desce, sobe) {
  const b = $(id);
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.classList.add("apertado"); som.acorda(); desce(); });
  for (const n of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(n, () => { b.classList.remove("apertado"); if (sobe) sobe(); });
}
botao("bt-golpe", () => { golpeia(); segurandoGolpe = true; }, () => { segurandoGolpe = false; });
botao("bt-laser", atira);
addEventListener("contextmenu", (e) => { if (estado === "jogo") e.preventDefault(); });
document.addEventListener("touchmove", (e) => { if (estado === "jogo") e.preventDefault(); }, { passive: false });
document.addEventListener("dblclick", (e) => e.preventDefault());

/* ---------- Janela ---------- */
addEventListener("resize", () => mede(false));
if (window.ResizeObserver) new ResizeObserver(() => { if (estado !== "menu") mede(false); }).observe($("palco"));
document.addEventListener("visibilitychange", () => { if (document.hidden) pausa(); });
addEventListener("blur", pausa);

/* ---------- Laço ---------- */
let antes = 0;
function quadro(agora) {
  let dt = Math.min(.05, (agora - antes) / 1000 || 0); antes = agora;
  if (estado === "jogo") {
    if (congela > 0) congela -= dt;
    else { if (morrendo) dt *= .45; const n = Math.ceil(dt / .017) || 1; for (let i = 0; i < n && estado === "jogo"; i++) passa(dt / n); }
  }
  if (estado !== "menu") desenha();
  requestAnimationFrame(quadro);
}

if (matchMedia("(pointer: coarse)").matches) usaToque(true);
document.querySelectorAll("canvas[data-item]").forEach((c) => desenhaItem(c.getContext("2d"), c.dataset.item, 40, 40, 28));
som.carrega();
carregaImagens().then(() => {
  preparaArte(); mostraMenu();
  $("bt-jogar").disabled = false; $("bt-jogar").textContent = "JOGAR"; if (!document.body.classList.contains("toque")) $("bt-jogar").focus({ preventScroll: true });
  requestAnimationFrame(quadro);
}).catch(() => { $("bt-jogar").textContent = "ERRO AO CARREGAR. RECARREGUE A PÁGINA"; });

// Só para testes automáticos: abrir a página com #teste.
if (location.hash === "#teste") {
  window.cyto = {
    comeca, passa, golpeia, atira, rumo, desenha, montaFase,
    get e() { return { estado, fase, pontos, vidas, W, H, C, J, virus, remedios, itens, esporos, chefe, faixa, paredes, faseT, combo }; },
    dir(d) { toqueDir = d; }, livre, congelaZero() { congela = 0; }, para() { estado = "teste"; }, volta() { estado = "jogo"; }
  };
}
})();
