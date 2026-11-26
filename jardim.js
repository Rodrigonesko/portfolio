/*
 * Jardim de matcha em ASCII: o fundo do tema Matcha.
 *
 * - Bambus balançando ao vento, com folhas presas aos nós.
 * - Folhas de bambu e pétalas caindo e girando; as que chegam ao chão ficam um tempo e somem.
 * - No fim da página aparece um jardim zen: areia rastelada, pedras, uma lanterna e uma tigela de chá fumegando.
 * - O cursor é vento: empurra as folhas e curva os bambus. Um clique sacode tudo e solta uma rajada de folhas.
 *
 * Uso: Jardim.iniciar(canvas, ativo); Jardim.ativar(true|false); Jardim.atualizarCores();
 *      Jardim.pausar(true|false); Jardim.bolhas(x, y, n)  // solta folhas a partir de um ponto
 */
(() => {
  'use strict';

  const ARTES = {
    pedra: [
      "      .-~~~~~-.",
      "   .-'  .---.  '-.",
      "  (   .'     `.   )",
      "   '-(_________)-'",
    ],
    pedrinha: [
      "   .-~~~-.",
      "  ( (___) )",
      "   '-----'",
    ],
    lanterna: [
      "    _/\\_",
      "   /____\\",
      "    |@@|",
      "   _|__|_",
      "    |  |",
      "   /____\\",
    ],
    tigela: [
      " ._________.",
      "  \\  ~~~  /",
      "   `-----'",
    ],
  };

  // a folha gira enquanto cai: cada quadro é um ângulo
  const FOLHA = ['<=-', '\\\\', '||', '//', '-=>', '//', '||', '\\\\'];
  const PETALA = ['*', '+', 'x', '+'];

  const FONTE = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const escolher = arr => arr[Math.floor(Math.random() * arr.length)];

  let canvas, ctx, root, reduzir;
  let W = 0, H = 0, dpr = 1, fs = 13, cw = 7.8, lh = 15;
  let cores = {}, sprites = {};
  let bambus = [], caindo = [], pousadas = [], vapor = [], copa = [], decoracao = [];
  let chao = null;
  let mouse = { x: -1e4, y: -1e4, ativo: false, vx: 0 };
  let pausado = false, visivel = true, loop = false, ultimo = 0, ativo = false;
  let rolagem = 0, rolagemMax = 1;

  function lerCores() {
    const s = getComputedStyle(root);
    cores = {
      paper: s.getPropertyValue('--paper').trim(),
      glyph: s.getPropertyValue('--glyph').trim(),
      signal: s.getPropertyValue('--signal-rgb').trim(),
      escuro: root.dataset.theme === 'dark',
    };
  }

  function renderizar(linhas, corCorpo, corDestaque) {
    const w = Math.max(...linhas.map(l => l.length));
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * cw * dpr) + 2;
    c.height = Math.ceil(linhas.length * lh * dpr) + 2;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.font = `500 ${fs}px ${FONTE}`;
    g.textBaseline = 'top';
    linhas.forEach((l, r) => {
      for (let i = 0; i < l.length; i++) {
        const ch = l[i];
        if (ch === ' ') continue;
        g.fillStyle = ch === '@' ? corDestaque : corCorpo;
        g.fillText(ch === '@' ? '#' : ch, i * cw, r * lh + 1);
      }
    });
    return { img: c, w: w * cw, h: linhas.length * lh };
  }

  function prepararSprites() {
    const m = document.createElement('canvas').getContext('2d');
    m.font = `500 ${fs}px ${FONTE}`;
    cw = m.measureText('M').width;
    lh = Math.round(fs * 1.12);
    const tinta = `rgb(${cores.glyph})`, sinal = `rgb(${cores.signal})`;
    sprites = {};
    for (const [nome, linhas] of Object.entries(ARTES)) sprites[nome] = renderizar(linhas, tinta, sinal);
    prepararChao();
  }

  // areia rastelada: linhas paralelas que contornam as pedras
  function prepararChao() {
    const linhas = 4;
    chao = document.createElement('canvas');
    chao.width = Math.ceil(W * dpr);
    chao.height = Math.ceil(linhas * lh * dpr);
    const g = chao.getContext('2d');
    g.scale(dpr, dpr);
    g.font = `500 ${fs}px ${FONTE}`;
    g.textBaseline = 'top';
    const n = Math.ceil(W / cw) + 1;
    for (let r = 0; r < linhas; r++) {
      let s = '';
      for (let i = 0; i < n; i++) {
        if (r === 0) s += Math.random() < 0.85 ? '_' : '.';
        else if (r % 2) s += Math.sin(i * 0.5 + r) > -0.7 ? '~' : ' ';
        else s += (i + r) % 3 === 0 ? ' ' : '-';
      }
      g.fillStyle = `rgba(${cores.glyph}, ${r === 0 ? 0.32 : 0.16 + r * 0.04})`;
      g.fillText(s, 0, r * lh - (r === 0 ? lh * 0.45 : 0));
    }
  }

  // ---------- geometria ----------
  const chaoOffset = () => Math.min(H, Math.max(0, (rolagemMax - rolagem) * 0.45));
  const chaoTopo = () => H - lh * 4 + chaoOffset();
  const copaY = () => -rolagem * 0.4;
  const progresso = () => (rolagemMax > 0 ? Math.min(1, rolagem / rolagemMax) : 0);

  // ---------- população ----------
  function popular() {
    bambus = [];
    // touceiras nas laterais, onde o conteúdo não cobre; alguns ao fundo, mais claros
    const lados = W > 760 ? [[0.0, 0.16], [0.84, 1.0]] : [[0.0, 0.2], [0.8, 1.0]];
    // espaçados de forma regular, com um pouco de variação, para não virarem um bloco
    for (const [a, b] of lados) {
      const q = W > 760 ? 3 : 2;
      const faixa = (b - a) / q;
      for (let i = 0; i < q; i++) bambus.push(novoBambu((a + faixa * (i + rnd(0.2, 0.8))) * W, rnd(0.85, 1.1)));
    }
    const fundo = W > 760 ? 4 : 2;
    for (let i = 0; i < fundo; i++) bambus.push(novoBambu(((i + rnd(0.25, 0.75)) / fundo) * W, rnd(0.45, 0.6)));
    bambus.sort((a, b) => a.z - b.z);

    copa = [];
    const n = Math.ceil(W / cw) + 4;
    const linhaDe = (dens, chars) => Array.from({ length: n }, () => (Math.random() < dens ? escolher(chars) : ' ')).join('');
    copa.push(linhaDe(0.75, ['=', '<', '>', '-', '~', '=']));
    copa.push(linhaDe(0.5, ['\\', '|', '/', '=', '<', '>']));
    copa.push(linhaDe(0.28, ['\\', '/', '|', "'", '`']));
    copa.push(linhaDe(0.12, ["'", '`', '.', ',']));

    decoracao = [];
    const zonas = W > 760 ? 4 : 2;
    const tipos = W > 760 ? ['pedra', 'lanterna', 'pedrinha', 'tigela'] : ['pedra', 'tigela'];
    tipos.sort(() => Math.random() - 0.5);
    tipos.forEach((tipo, i) => decoracao.push({ tipo, x: (i + rnd(0.15, 0.55)) * (W / zonas) }));

    caindo = []; pousadas = []; vapor = [];
    for (let i = 0; i < Math.round(W / 70); i++) caindo.push(novaFolha(rnd(0, W), rnd(0, H)));
  }

  function novoBambu(x, z) {
    const folhas = {};
    const nodo = Math.floor(rnd(5, 8));
    for (let i = nodo; i < 120; i += nodo) if (Math.random() < 0.3) folhas[i] = Math.random() < 0.5 ? 1 : -1;
    return { x, z, nodo, largura: z > 0.8 ? 4 : 2, fase: Math.random() * 10, folhas, empurrao: 0, sinal: z > 0.7 || Math.random() < 0.4 };
  }

  function novaFolha(x, y, vx = 0, vy = 0) {
    const petala = Math.random() < 0.3;
    return {
      x, y, vx, vy, petala,
      z: rnd(0.65, 1.1),
      giro: Math.random() * 8, vGiro: rnd(0.04, 0.12) * (Math.random() < 0.5 ? 1 : -1),
      fase: Math.random() * 10,
      sinal: !petala,
    };
  }

  // ---------- simulação ----------
  function brisa(t) { return Math.sin(t * 0.00021) * 0.35 + Math.sin(t * 0.00063 + 1.3) * 0.15; }

  function atualizar(dt, t) {
    const vento = brisa(t);
    const chaoY = chaoTopo();

    for (const b of bambus) {
      let alvo = 0;
      if (mouse.ativo) {
        const dx = b.x - mouse.x;
        if (Math.abs(dx) < 160) alvo = Math.sign(dx || 1) * (1 - Math.abs(dx) / 160) * 26;
      }
      b.empurrao += (alvo - b.empurrao) * 0.06 * dt;
    }

    for (let i = caindo.length - 1; i >= 0; i--) {
      const f = caindo[i];
      f.vy += (0.5 * f.z - f.vy) * 0.02 * dt;
      f.vx += ((vento + Math.sin(t * 0.0013 + f.fase) * 0.35) - f.vx) * 0.03 * dt;
      if (mouse.ativo) {
        const dx = f.x - mouse.x, dy = f.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < 110 && d > 0.1) {
          const k = (1 - d / 110) * 0.5;
          f.vx += (dx / d) * k * dt + mouse.vx * 0.02 * k;
          f.vy += (dy / d) * k * 0.6 * dt;
          f.vGiro += 0.01 * Math.sign(dx);
        }
      }
      f.vGiro = Math.max(-0.3, Math.min(0.3, f.vGiro));
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.giro += f.vGiro * dt;
      if (f.x < -40) f.x = W + 20; if (f.x > W + 40) f.x = -20;
      if (f.y > chaoY - 2) {
        if (chaoY < H) pousadas.push({ x: f.x, y: chaoY - lh * rnd(0.3, 0.9), petala: f.petala, sinal: f.sinal, giro: Math.floor(f.giro), vida: 900 });
        caindo.splice(i, 1);
      } else if (f.y > H + 30) caindo.splice(i, 1);
    }
    const alvoFolhas = Math.round(W / 55);
    if (caindo.length < alvoFolhas && Math.random() < 0.05 * dt) caindo.push(novaFolha(rnd(-20, W + 20), Math.min(-10, copaY() + lh * 2)));
    if (caindo.length < alvoFolhas && Math.random() < 0.03 * dt && bambus.length) {
      const b = escolher(bambus);
      caindo.push(novaFolha(b.x + rnd(-30, 30), rnd(0, H * 0.6)));
    }

    for (let i = pousadas.length - 1; i >= 0; i--) {
      const p = pousadas[i];
      p.vida -= dt;
      if (p.vida <= 0 || pousadas.length > 80) pousadas.splice(i, 1);
    }

    // vapor da tigela
    const tigela = decoracao.find(d => d.tipo === 'tigela');
    if (tigela && chaoY < H + 40 && Math.random() < 0.12 * dt) {
      const s = sprites.tigela;
      vapor.push({ x: tigela.x + s.w * 0.5 + rnd(-10, 10), y: chaoY - s.h + lh * 0.3, vida: 0, fase: Math.random() * 10 });
    }
    for (let i = vapor.length - 1; i >= 0; i--) {
      const v = vapor[i];
      v.vida += dt; v.y -= 0.35 * dt;
      v.x += Math.sin(t * 0.003 + v.fase + v.vida * 0.04) * 0.25 * dt;
      if (v.vida > 160) vapor.splice(i, 1);
    }
    mouse.vx *= Math.pow(0.9, dt);
  }

  // ---------- desenho ----------
  function desenharBambu(b, t, chaoY) {
    const alpha = cores.escuro ? 0.18 + (b.z - 0.45) * 0.55 : 0.16 + (b.z - 0.45) * 0.55;
    const cor = b.sinal ? cores.signal : cores.glyph;
    const tam = fs * b.z;
    ctx.font = `500 ${tam}px ${FONTE}`;
    const passoY = lh * 0.95 * b.z;
    const amp = 10 + b.z * 8;
    const altMax = Math.max(H, chaoY) + lh;
    const yMouse = mouse.ativo ? mouse.y : -1e4;
    for (let i = 0; ; i++) {
      const y = chaoY - (i + 1) * passoY;
      if (y < -passoY * 2) break;
      if (y > H + passoY) continue;
      const altura = (i * passoY) / altMax;
      const curva = Math.pow(altura, 1.4);
      const perto = Math.max(0, 1 - Math.abs(y - yMouse) / 220);
      const dx = Math.sin(t * 0.0007 + b.fase) * amp * curva + b.empurrao * (curva * 0.6 + perto * 0.4);
      const x = b.x + dx;
      const nodo = i % b.nodo === 0;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = `rgb(${cor})`;
      ctx.fillText(nodo ? (b.largura === 4 ? '[==]' : '][') : (b.largura === 4 ? '|  |' : '||'), x, y);
      const lado = b.folhas[i];
      if (lado) {
        const balanco = Math.sin(t * 0.0018 + b.fase + i) * 2;
        const larg = b.largura * tam * 0.6;
        ctx.globalAlpha = alpha * 0.95;
        if (lado > 0) {
          ctx.fillText('/', x + larg, y - passoY * 0.6);
          ctx.fillText('-==>', x + larg + tam * 0.6, y - passoY * 1.2 + balanco);
          ctx.fillText('`=-', x + larg + tam * 0.3, y - passoY * 0.1 - balanco * 0.5);
        } else {
          ctx.fillText('\\', x - tam * 0.6, y - passoY * 0.6);
          ctx.fillText('<==-', x - tam * 0.6 * 5, y - passoY * 1.2 + balanco);
          ctx.fillText("-='", x - tam * 0.6 * 4, y - passoY * 0.1 - balanco * 0.5);
        }
      }
    }
  }

  function desenhar(t) {
    const p = progresso();
    ctx.globalAlpha = 1;
    ctx.fillStyle = cores.paper;
    ctx.fillRect(0, 0, W, H);

    // névoa: faixas horizontais suaves que vão se adensando no fundo
    const nevoa = ctx.createLinearGradient(0, 0, 0, H);
    nevoa.addColorStop(0, `rgba(${cores.signal}, ${cores.escuro ? 0.02 : 0.025})`);
    nevoa.addColorStop(0.6, `rgba(${cores.signal}, 0)`);
    nevoa.addColorStop(1, `rgba(${cores.signal}, ${(cores.escuro ? 0.03 : 0.045) + p * 0.03})`);
    ctx.fillStyle = nevoa;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) {
      const y = ((t * 0.006 * (i + 1) + i * H * 0.37) % (H * 1.4)) - H * 0.2;
      const g = ctx.createLinearGradient(0, y - 60, 0, y + 60);
      g.addColorStop(0, `rgba(${cores.glyph}, 0)`);
      g.addColorStop(0.5, `rgba(${cores.glyph}, ${cores.escuro ? 0.018 : 0.022})`);
      g.addColorStop(1, `rgba(${cores.glyph}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, y - 60, W, 120);
    }

    ctx.textBaseline = 'top';
    const chaoY = chaoTopo();

    for (const b of bambus) desenharBambu(b, t, chaoY);

    ctx.font = `500 ${fs}px ${FONTE}`;

    // copa no topo, saindo de cena ao rolar
    const cy = copaY();
    if (cy > -lh * 5) {
      copa.forEach((linha, r) => {
        const dx = Math.sin(t * 0.0008 + r * 0.6) * (r + 1) * 1.8 - cw * 2;
        ctx.globalAlpha = (cores.escuro ? 0.36 : 0.34) - r * 0.06;
        ctx.fillStyle = `rgb(${r < 2 ? cores.signal : cores.glyph})`;
        ctx.fillText(linha, dx, cy + r * lh * 0.85);
      });
    }

    // jardim zen
    const chaoVisivel = chaoY < H + 10;
    if (chaoVisivel) {
      for (const d of decoracao) {
        const s = sprites[d.tipo];
        ctx.globalAlpha = 0.45;
        ctx.drawImage(s.img, d.x, chaoY - s.h + lh * 0.45, s.img.width / dpr, s.img.height / dpr);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(chao, 0, chaoY, W, chao.height / dpr);
      ctx.fillStyle = `rgb(${cores.glyph})`;
      for (const v of vapor) {
        ctx.globalAlpha = Math.max(0, 0.32 * (1 - v.vida / 160));
        ctx.fillText(Math.sin(v.vida * 0.08 + v.fase) > 0 ? ')' : '(', v.x, v.y);
      }
      for (const f of pousadas) {
        ctx.globalAlpha = Math.min(1, f.vida / 200) * 0.4;
        ctx.fillStyle = `rgb(${f.sinal ? cores.signal : cores.glyph})`;
        ctx.fillText(f.petala ? '.' : (f.giro % 2 ? '-=>' : '<=-'), f.x, f.y);
      }
    }

    // folhas e pétalas caindo
    for (const f of caindo) {
      const quadros = f.petala ? PETALA : FOLHA;
      const q = quadros[((Math.floor(f.giro) % quadros.length) + quadros.length) % quadros.length];
      ctx.font = `500 ${fs * f.z}px ${FONTE}`;
      ctx.globalAlpha = (cores.escuro ? 0.3 : 0.28) + (f.z - 0.65) * 0.6;
      ctx.fillStyle = `rgb(${f.sinal ? cores.signal : cores.glyph})`;
      ctx.fillText(q, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- laço ----------
  const rodando = () => ativo && !pausado && visivel && !reduzir.matches;
  const redesenhar = () => { if (ativo && !rodando()) desenhar(performance.now()); };

  function quadro(t) {
    if (!rodando()) { loop = false; ultimo = 0; return; }
    const dt = ultimo ? Math.min(3, (t - ultimo) / 16.67) : 1;
    ultimo = t;
    atualizar(dt, t);
    desenhar(t);
    requestAnimationFrame(quadro);
  }

  function talvezIniciar() {
    if (rodando()) { if (!loop) { loop = true; requestAnimationFrame(quadro); } }
    else redesenhar();
  }

  function medir() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    fs = W < 720 ? 11 : 14;
    // só a cena ativa mexe no canvas (as duas compartilham o mesmo elemento)
    if (ativo) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    lerRolagem();
  }

  function lerRolagem() {
    rolagem = scrollY;
    rolagemMax = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  }

  function rajada(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = rnd(1, 3.2);
      const f = novaFolha(x, y, Math.cos(a) * v, Math.sin(a) * v - 1);
      f.vGiro *= 2.5;
      caindo.push(f);
    }
    for (const b of bambus) {
      const d = b.x - x;
      if (Math.abs(d) < 260) b.empurrao += Math.sign(d || 1) * (1 - Math.abs(d) / 260) * 40;
    }
  }

  // ---------- API ----------
  function iniciar(el, comecarAtivo = false) {
    canvas = el;
    ctx = canvas.getContext('2d');
    root = document.documentElement;
    reduzir = matchMedia('(prefers-reduced-motion: reduce)');
    ativo = comecarAtivo;
    lerCores();
    medir();
    prepararSprites();
    popular();

    let ultimoX = null;
    addEventListener('pointermove', e => {
      if (ultimoX !== null) mouse.vx = e.clientX - ultimoX;
      ultimoX = e.clientX;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.ativo = e.pointerType !== 'touch';
    }, { passive: true });
    document.addEventListener('pointerleave', () => { mouse.ativo = false; ultimoX = null; });
    addEventListener('blur', () => { mouse.ativo = false; });

    canvas.addEventListener('pointerdown', e => {
      if (!ativo) return;
      rajada(e.clientX, e.clientY, 12);
      redesenhar();
    });

    addEventListener('scroll', () => { lerRolagem(); redesenhar(); }, { passive: true });
    let tm;
    addEventListener('resize', () => {
      clearTimeout(tm);
      tm = setTimeout(() => { medir(); prepararSprites(); popular(); talvezIniciar(); }, 150);
    });
    document.addEventListener('visibilitychange', () => { visivel = !document.hidden; talvezIniciar(); });
    reduzir.addEventListener('change', talvezIniciar);
    if ('ResizeObserver' in window) new ResizeObserver(() => { lerRolagem(); redesenhar(); }).observe(document.body);
    if (document.fonts) document.fonts.ready.then(() => { prepararSprites(); redesenhar(); });

    talvezIniciar();
  }

  window.Jardim = {
    iniciar,
    ativar(v) { ativo = v; if (v) { lerCores(); medir(); prepararSprites(); popular(); } talvezIniciar(); },
    atualizarCores() { lerCores(); prepararSprites(); redesenhar(); },
    pausar(v) { pausado = v; talvezIniciar(); },
    bolhas(x, y, n = 10) { rajada(x, y, n); redesenhar(); },
  };
})();
