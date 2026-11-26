/*
 * Oceano em ASCII: o fundo animado do portfólio.
 *
 * - Peixes, cardumes, águas-vivas e caranguejos desenhados com caracteres.
 * - Ao rolar a página você "mergulha": a superfície sai de cena e o fundo do mar aparece no final.
 * - Os peixes fogem do cursor; um clique no fundo solta comida e bolhas, e os peixes vêm comer.
 * - Respeita "reduzir movimento" do sistema e pausa quando a aba não está visível.
 *
 * Uso: Oceano.iniciar(canvas, ativo); Oceano.ativar(true|false); Oceano.atualizarCores();
 *      Oceano.pausar(true|false); Oceano.bolhas(x, y, n)
 */
(() => {
  'use strict';

  // ---------- artes: todas viradas para a direita; @ marca o olho ----------
  const ARTES = {
    cardume: [['><>'], ['}<>']],
    lambari: [['><(((@>'], ['}<(((@>']],
    agulha: [['>=-~~~~~~~~=(@==--'], ['}=-~~~~~~~~=(@==--']],
    sargo: [[
      "  |\\    .--.",
      "  | \\.-'    `-.",
      "  |  >  )))   @ >",
      "  | /`-.    .-'",
      "  |/    `--'",
    ], [
      "   \\    .--.",
      "   |\\.-'    `-.",
      "   | >  )))   @ >",
      "   |/`-.    .-'",
      "   /    `--'",
    ]],
    baiacu: [[
      "      \\ | | /",
      "   .-'''''''''-.",
      "  <   ~   ~   @ >",
      "   '-.,,,,,,,.-'",
      "      / | | \\",
    ], [
      "      | \\ / |",
      "   .-'''''''''-.",
      "  }   ~   ~   @ >",
      "   '-.,,,,,,,.-'",
      "      | / \\ |",
    ]],
    escalar: [[
      "       .",
      "      /|",
      "  |\\ / |`.",
      "  | >  )) @>",
      "  |/ \\ |.'",
      "      \\|",
      "       '",
    ], [
      "       .",
      "      /|",
      "   \\ / |`.",
      "   |>  )) @>",
      "   / \\ |.'",
      "      \\|",
      "       '",
    ]],
    garoupa: [[
      "            .-''''''-.",
      "  |\\    _.-'  .::.    '-.",
      "  | \\.-'  ))  ::::  ))   `.",
      "  |  >   ))   ::::   )) @  >",
      "  | /'-.  ))  ::::  ))   .'",
      "  |/    '-._  '::'    _.-'",
      "            '-......-'",
    ], [
      "            .-''''''-.",
      "   \\    _.-'  .::.    '-.",
      "   |\\.-'  ))  ::::  ))   `.",
      "   | >   ))   ::::   )) @  >",
      "   |/'-.  ))  ::::  ))   .'",
      "   /    '-._  '::'    _.-'",
      "            '-......-'",
    ]],
    aguaviva: [[
      "   .-'''-.",
      "  /  . .  \\",
      "  '-.,.,.-'",
      "   ( ) ( )",
      "   ) ( ) (",
      "   ( ) ( )",
    ], [
      "  .-'''''-.",
      "  \\  . .  /",
      "   '-.,.-'",
      "   ) ( ) (",
      "   ( ) ( )",
      "    ) ( )",
    ]],
    caranguejo: [[
      " (\\/)   (\\/)",
      "   \\ (@@) /",
      "   /_/  \\_\\",
    ], [
      " (\\/)   (\\/)",
      "   \\ (@@) /",
      "   \\_\\  /_/",
    ]],
    coral: [[
      "  \\ | /  \\|/",
      "   \\|/ \\ | /",
      " \\  |   \\|/",
      "  \\_|_/  |",
      "    |    |",
    ]],
    pedra: [[
      "   .-'''-.__",
      " .'  .   .  `.",
      "(_____________)",
    ]],
  };

  // velocidade (px por quadro a 60fps, na profundidade 1)
  const VEL = { cardume: 1.1, lambari: 1.0, agulha: 1.4, sargo: 0.6, baiacu: 0.3, escalar: 0.45, garoupa: 0.35 };

  const ESPELHO = { '(': ')', ')': '(', '<': '>', '>': '<', '/': '\\', '\\': '/', '{': '}', '}': '{', '[': ']', ']': '[', '`': "'", "'": '`' };
  const espelhar = linhas => {
    const w = Math.max(...linhas.map(l => l.length));
    return linhas.map(l => l.padEnd(w).split('').reverse().map(c => ESPELHO[c] || c).join(''));
  };

  const FONTE = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
  const rnd = (a, b) => a + Math.random() * (b - a);
  const escolher = arr => arr[Math.floor(Math.random() * arr.length)];

  let canvas, ctx, root, reduzir;
  let W = 0, H = 0, dpr = 1, fs = 13, cw = 7.8, lh = 15;
  let cores = {};
  let sprites = {};
  let peixes = [], aguasvivas = [], caranguejos = [], bolhas = [], comida = [], algas = [], decoracao = [];
  let areia = null;
  let mouse = { x: -1e4, y: -1e4, ativo: false };
  let pausado = false, visivel = true, loop = false, ultimo = 0, ativo = true;
  let rolagem = 0, rolagemMax = 1;

  // ---------- cores e sprites ----------
  function lerCores() {
    const s = getComputedStyle(root);
    cores = {
      paper: s.getPropertyValue('--paper').trim(),
      glyph: s.getPropertyValue('--glyph').trim(),
      signal: s.getPropertyValue('--signal-rgb').trim(),
      escuro: root.dataset.theme === 'dark',
    };
  }

  function renderizar(linhas, corCorpo, corOlho) {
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
        g.fillStyle = ch === '@' ? corOlho : corCorpo;
        g.fillText(ch === '@' ? 'o' : ch, i * cw, r * lh + 1);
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
    for (const [nome, frames] of Object.entries(ARTES)) {
      sprites[nome] = {};
      for (const cor of ['tinta', 'sinal']) {
        const corpo = cor === 'sinal' ? sinal : tinta;
        const olho = cor === 'sinal' ? tinta : sinal;
        sprites[nome][cor] = {
          1: frames.map(f => renderizar(f, corpo, olho)),
          '-1': frames.map(f => renderizar(espelhar(f), corpo, olho)),
        };
      }
    }
    prepararAreia();
  }

  function prepararAreia() {
    const linhas = 3;
    areia = document.createElement('canvas');
    areia.width = Math.ceil(W * dpr);
    areia.height = Math.ceil(linhas * lh * dpr);
    const g = areia.getContext('2d');
    g.scale(dpr, dpr);
    g.font = `500 ${fs}px ${FONTE}`;
    g.textBaseline = 'top';
    const chars = ['.', ',', ':', "'", '_', '.', '`', ';'];
    for (let r = 0; r < linhas; r++) {
      for (let x = 0; x < W; x += cw) {
        const dens = 0.35 + r * 0.25;
        if (Math.random() > dens) continue;
        g.fillStyle = `rgba(${cores.glyph}, ${0.18 + r * 0.1})`;
        g.fillText(escolher(chars), x, r * lh);
      }
    }
    // linha do leito
    g.fillStyle = `rgba(${cores.glyph}, 0.3)`;
    let s = '';
    for (let x = 0; x < W; x += cw) s += Math.random() < 0.8 ? '_' : '.';
    g.fillText(s, 0, -lh * 0.45);
  }

  // ---------- geometria da cena ----------
  const superficieY = () => 8 - rolagem * 0.4;
  const fundoOffset = () => Math.min(H, Math.max(0, (rolagemMax - rolagem) * 0.45));
  const areiaTopo = () => H - lh * 3 + fundoOffset();
  const progresso = () => (rolagemMax > 0 ? Math.min(1, rolagem / rolagemMax) : 0);

  function limitesY(h) {
    const topo = Math.max(16, superficieY() + 34);
    const base = Math.min(H - 8, areiaTopo() - 6) - h;
    return [topo, Math.max(topo + 10, base)];
  }

  // ---------- população ----------
  function novoPeixe(tipo, espalhar) {
    const z = rnd(0.6, 1.15);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const cor = (tipo === 'cardume' || Math.random() < 0.3) ? 'sinal' : 'tinta';
    const p = {
      tipo, z, dir, cor,
      x: 0, y: 0, vy: 0,
      vel: VEL[tipo] * rnd(0.8, 1.2),
      fase: Math.random() * 1000,
      susto: 0, virar: 0,
      membros: tipo === 'cardume'
        ? Array.from({ length: 5 + Math.floor(Math.random() * 4) }, (_, i) => ({ dx: i * rnd(16, 26) - rnd(0, 8), dy: rnd(-26, 26), f: Math.random() * 6 }))
        : null,
    };
    posicionar(p, espalhar);
    return p;
  }

  function tamanho(p) {
    const s = sprites[p.tipo].tinta[1][0];
    let w = s.w * p.z, h = s.h * p.z;
    if (p.membros) { w += Math.max(...p.membros.map(m => m.dx)); h += 52; }
    return { w, h };
  }

  function posicionar(p, espalhar) {
    const { w, h } = tamanho(p);
    const [a, b] = limitesY(h);
    p.y = rnd(a, b);
    if (espalhar) p.x = rnd(-w * 0.2, W - w * 0.8);
    else p.x = p.dir > 0 ? -w - rnd(20, 200) : W + rnd(20, 200);
  }

  function popular() {
    const area = (W * H) / (1280 * 800);
    const n = k => Math.max(1, Math.round(k * Math.min(1.4, Math.max(0.45, area))));
    peixes = [];
    const lista = [
      ['garoupa', W > 760 ? 1 : 0], ['sargo', n(2)], ['baiacu', n(1)], ['escalar', n(2)],
      ['lambari', n(3)], ['agulha', n(1)], ['cardume', n(2)],
    ];
    for (const [tipo, q] of lista) for (let i = 0; i < q; i++) peixes.push(novoPeixe(tipo, true));
    aguasvivas = Array.from({ length: n(2) }, () => ({
      x: rnd(0, W - 80), y: rnd(H * 0.2, H * 0.8), z: rnd(0.7, 1.1), fase: Math.random() * 10,
      cor: Math.random() < 0.5 ? 'sinal' : 'tinta', vx: 0, vy: 0,
    }));
    caranguejos = Array.from({ length: W > 760 ? 2 : 1 }, () => ({
      x: rnd(0, W - 100), dir: Math.random() < 0.5 ? 1 : -1, andando: 0, fase: Math.random() * 10,
    }));
    algas = [];
    const passo = W > 760 ? 70 : 54;
    for (let x = rnd(10, 40); x < W; x += rnd(passo * 0.6, passo * 1.5)) {
      algas.push({ x, altura: Math.floor(rnd(5, 15)), fase: Math.random() * 10, sinal: Math.random() < 0.55 });
    }
    decoracao = [];
    const nDec = Math.max(2, Math.round(W / 420));
    for (let i = 0; i < nDec; i++) {
      decoracao.push({ tipo: Math.random() < 0.55 ? 'coral' : 'pedra', x: (i + rnd(0.1, 0.7)) * (W / nDec), cor: Math.random() < 0.5 ? 'sinal' : 'tinta' });
    }
    bolhas = []; comida = [];
  }

  // ---------- simulação ----------
  function soltarBolha(x, y, tam) {
    if (bolhas.length > 140) return;
    bolhas.push({ x, y, tam: tam ?? Math.random() * 0.6, vy: rnd(0.45, 0.9), fase: Math.random() * 10 });
  }

  function atualizarPeixe(p, dt, t) {
    const { w, h } = tamanho(p);
    const cx = p.x + w / 2, cy = p.y + h / 2;
    let v = p.vel * (0.55 + p.z * 0.5);
    p.virar = Math.max(0, p.virar - dt);

    // foge do cursor
    if (mouse.ativo) {
      const dx = cx - mouse.x, dy = cy - mouse.y;
      const d = Math.hypot(dx, dy), R = 120 + w * 0.5;
      if (d < R) {
        const forca = 1 - d / R;
        if (Math.sign(dx) !== p.dir && d < R * 0.75 && p.virar === 0) { p.dir = Math.sign(dx) || 1; p.virar = 50; }
        p.susto = Math.max(p.susto, forca);
        p.vy += (dy >= 0 ? 1 : -1) * forca * 0.5 * dt;
      }
    }

    // procura comida
    let alvo = null, melhor = 340;
    if (p.susto < 0.2) for (const c of comida) {
      const d = Math.hypot(c.x - cx, c.y - cy);
      if (d < melhor) { melhor = d; alvo = c; }
    }
    if (alvo) {
      const boca = p.dir > 0 ? p.x + w : p.x;
      if (Math.sign(alvo.x - cx) !== p.dir && p.virar === 0 && Math.abs(alvo.x - cx) > w * 0.3) { p.dir *= -1; p.virar = 30; }
      p.vy += Math.max(-0.12, Math.min(0.12, (alvo.y - cy) * 0.004)) * dt;
      v *= 1.7;
      if (Math.hypot(alvo.x - boca, alvo.y - cy) < 14 + h * 0.25) {
        comida.splice(comida.indexOf(alvo), 1);
        soltarBolha(boca, cy - 4, 0.1); soltarBolha(boca + rnd(-4, 4), cy - 10, 0.3);
      }
    }

    p.susto *= Math.pow(0.965, dt);
    v *= 1 + p.susto * 3.2;
    p.x += v * p.dir * dt;
    p.vy *= Math.pow(0.93, dt);
    p.y += (p.vy + Math.sin(t * 0.0011 + p.fase) * 0.12) * dt;
    const [a, b] = limitesY(h);
    if (p.y < a) { p.y += (a - p.y) * 0.05 * dt; p.vy = Math.abs(p.vy) * 0.5; }
    if (p.y > b) { p.y -= (p.y - b) * 0.05 * dt; p.vy = -Math.abs(p.vy) * 0.5; }

    if (Math.random() < 0.0025 * dt && p.tipo !== 'cardume') soltarBolha(p.dir > 0 ? p.x + w : p.x, p.y + h * 0.4);

    if ((p.dir > 0 && p.x > W + 60) || (p.dir < 0 && p.x + w < -60)) {
      p.z = rnd(0.6, 1.15);
      p.dir = Math.random() < 0.5 ? 1 : -1;
      p.susto = 0;
      posicionar(p, false);
    }
  }

  function atualizar(dt, t) {
    for (const p of peixes) atualizarPeixe(p, dt, t);
    peixes.sort((a, b) => a.z - b.z);

    for (const a of aguasvivas) {
      const pulso = Math.max(0, Math.sin(t * 0.0016 + a.fase));
      a.y -= pulso * 0.55 * a.z * dt;
      a.y += 0.14 * dt;
      a.x += Math.sin(t * 0.0003 + a.fase) * 0.12 * dt;
      if (mouse.ativo) {
        const dx = a.x + 40 - mouse.x, dy = a.y + 40 - mouse.y, d = Math.hypot(dx, dy);
        if (d < 130) { a.vx += (dx / d) * 0.08 * dt; a.vy += (dy / d) * 0.08 * dt; }
      }
      a.x += a.vx * dt; a.y += a.vy * dt;
      a.vx *= Math.pow(0.95, dt); a.vy *= Math.pow(0.95, dt);
      if (a.y < superficieY() - 120) { a.y = H + rnd(20, 120); a.x = rnd(0, W - 80); }
      if (a.y > H + 160) a.y = superficieY() - 100;
      if (a.x < -100) a.x = W; if (a.x > W + 100) a.x = -80;
    }

    for (const c of caranguejos) {
      if (c.andando <= 0 && Math.random() < 0.006 * dt) { c.andando = rnd(60, 200); if (Math.random() < 0.4) c.dir *= -1; }
      if (c.andando > 0) {
        c.x += 0.35 * c.dir * dt; c.andando -= dt;
        if (c.x < 0) c.dir = 1; if (c.x > W - 100) c.dir = -1;
      }
    }

    const sup = superficieY(), fundo = areiaTopo();
    for (let i = bolhas.length - 1; i >= 0; i--) {
      const b = bolhas[i];
      b.y -= b.vy * dt;
      b.x += Math.sin(t * 0.004 + b.fase) * 0.3 * dt;
      b.tam = Math.min(1, b.tam + 0.0025 * dt);
      if (b.y < Math.max(-10, sup + 6)) bolhas.splice(i, 1);
    }
    for (let i = comida.length - 1; i >= 0; i--) {
      const c = comida[i];
      c.y += c.vy * dt;
      c.x += Math.sin(t * 0.002 + c.fase) * 0.15 * dt;
      c.vida -= dt;
      if (c.y > fundo - 2 || c.vida <= 0) comida.splice(i, 1);
    }
    // algas e bolhas soltando do fundo
    if (fundo < H && Math.random() < 0.02 * dt && algas.length) {
      const a = escolher(algas);
      soltarBolha(a.x, fundo - a.altura * lh * 0.9, 0);
    }
  }

  // ---------- desenho ----------
  function desenharSprite(nome, cor, dir, frame, x, y, z, alpha) {
    const s = sprites[nome][cor][dir][frame % sprites[nome][cor][dir].length];
    ctx.globalAlpha = alpha;
    ctx.drawImage(s.img, x, y, s.img.width / dpr * z, s.img.height / dpr * z);
  }

  function alphaPorZ(z) { return (cores.escuro ? 0.32 : 0.3) + ((z - 0.6) / 0.55) * (cores.escuro ? 0.5 : 0.48); }

  function desenhar(t) {
    const p = progresso();
    ctx.globalAlpha = 1;
    ctx.fillStyle = cores.paper;
    ctx.fillRect(0, 0, W, H);

    // profundidade: quanto mais fundo, mais tingido
    const tinto = ctx.createLinearGradient(0, 0, 0, H);
    const base = cores.escuro ? 0.015 : 0.02, extra = cores.escuro ? 0.05 : 0.08;
    tinto.addColorStop(0, `rgba(${cores.signal}, ${base + p * extra * 0.5})`);
    tinto.addColorStop(1, `rgba(${cores.signal}, ${base + 0.02 + p * extra})`);
    ctx.fillStyle = tinto;
    ctx.fillRect(0, 0, W, H);

    const sup = superficieY();

    // raios de luz vindos da superfície
    const luz = (1 - p * 0.75) * (cores.escuro ? 0.028 : 0.032);
    if (luz > 0.004) {
      const corLuz = cores.escuro ? cores.glyph : cores.signal;
      const n = Math.max(3, Math.round(W / 320));
      for (let i = 0; i < n; i++) {
        const x0 = (W * (i + 0.5)) / n + Math.sin(t * 0.00018 + i * 1.7) * 50;
        const larg = 22 + (i % 3) * 16;
        const topo = Math.max(sup, -40);
        const g = ctx.createLinearGradient(0, topo, 0, topo + H * 0.85);
        g.addColorStop(0, `rgba(${corLuz}, ${luz})`);
        g.addColorStop(1, `rgba(${corLuz}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x0, topo);
        ctx.lineTo(x0 + larg, topo);
        ctx.lineTo(x0 + larg * 2.6 + H * 0.22, topo + H * 0.85);
        ctx.lineTo(x0 + H * 0.22 - larg * 0.6, topo + H * 0.85);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.font = `500 ${fs}px ${FONTE}`;
    ctx.textBaseline = 'top';

    // superfície: duas linhas de ondas
    if (sup > -2 * lh) {
      const desl = t * 0.0025;
      for (let r = 0; r < 2; r++) {
        let s = '';
        const n = Math.ceil(W / cw) + 1;
        for (let i = 0; i < n; i++) {
          const v = Math.sin(i * 0.35 + desl * (r ? -0.7 : 1) + r * 2);
          s += v > 0.6 ? '^' : v > 0.1 ? '~' : v > -0.5 ? '-' : r ? ' ' : '_';
        }
        ctx.globalAlpha = r ? 0.18 : 0.34;
        ctx.fillStyle = `rgb(${r ? cores.signal : cores.glyph})`;
        ctx.fillText(s, 0, sup + r * lh * 0.9);
      }
    }

    const fundo = areiaTopo();
    const fundoVisivel = fundo < H + 10;

    // algas atrás dos peixes
    if (fundoVisivel) {
      for (const a of algas) {
        ctx.fillStyle = `rgb(${a.sinal ? cores.signal : cores.glyph})`;
        for (let i = 0; i < a.altura; i++) {
          const ang = t * 0.0011 + a.fase + i * 0.42;
          const dx = Math.sin(ang) * i * 0.9;
          ctx.globalAlpha = 0.22 + (i / a.altura) * 0.2;
          ctx.fillText(Math.cos(ang) > 0 ? ')' : '(', a.x + dx, fundo - (i + 1) * lh * 0.85);
        }
      }
      for (const d of decoracao) {
        const s = sprites[d.tipo][d.cor][1][0];
        desenharSprite(d.tipo, d.cor, 1, 0, d.x, fundo - s.h + lh * 0.4, 1, 0.38);
      }
    }

    // águas-vivas
    for (const a of aguasvivas) {
      const frame = Math.sin(t * 0.0016 + a.fase) > 0 ? 1 : 0;
      desenharSprite('aguaviva', a.cor, 1, frame, a.x, a.y, a.z, alphaPorZ(a.z) * 0.9);
    }

    // peixes, do mais distante para o mais próximo
    for (const f of peixes) {
      const ritmo = 260 / (1 + f.susto * 2.5);
      if (f.membros) {
        for (const m of f.membros) {
          const frame = Math.floor((t + m.f * 100) / ritmo) % 2;
          const ox = f.dir > 0 ? -m.dx : m.dx;
          const oy = m.dy + Math.sin(t * 0.002 + m.f) * 3;
          desenharSprite('cardume', f.cor, f.dir, frame, f.x + ox + Math.max(...f.membros.map(q => q.dx)) * (f.dir > 0 ? 1 : 0), f.y + 26 + oy, f.z, alphaPorZ(f.z));
        }
      } else {
        const frame = Math.floor((t + f.fase) / ritmo) % 2;
        desenharSprite(f.tipo, f.cor, f.dir, frame, f.x, f.y, f.z, alphaPorZ(f.z));
      }
    }

    // caranguejos e areia na frente
    if (fundoVisivel) {
      for (const c of caranguejos) {
        const frame = c.andando > 0 ? Math.floor(t / 180) % 2 : 0;
        const s = sprites.caranguejo.tinta[1][0];
        desenharSprite('caranguejo', 'tinta', 1, frame, c.x, fundo - s.h + lh * 0.3, 1, 0.5);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(areia, 0, fundo, W, areia.height / dpr);
    }

    // comida
    ctx.fillStyle = `rgb(${cores.signal})`;
    for (const c of comida) { ctx.globalAlpha = 0.85; ctx.fillText('*', c.x, c.y); }

    // bolhas
    ctx.fillStyle = `rgb(${cores.glyph})`;
    for (const b of bolhas) {
      ctx.globalAlpha = 0.25 + b.tam * 0.25;
      ctx.fillText(b.tam < 0.33 ? '.' : b.tam < 0.7 ? '°' : 'o', b.x, b.y);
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
    if (rodando()) {
      if (!loop) { loop = true; requestAnimationFrame(quadro); }
    } else {
      redesenhar();
    }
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

  // ---------- API ----------
  function iniciar(el, comecarAtivo = true) {
    ativo = comecarAtivo;
    canvas = el;
    ctx = canvas.getContext('2d');
    root = document.documentElement;
    reduzir = matchMedia('(prefers-reduced-motion: reduce)');
    lerCores();
    medir();
    prepararSprites();
    popular();

    addEventListener('pointermove', e => {
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.ativo = e.pointerType !== 'touch';
    }, { passive: true });
    document.addEventListener('pointerleave', () => { mouse.ativo = false; });
    addEventListener('blur', () => { mouse.ativo = false; });

    // clique no fundo: solta comida e bolhas
    canvas.addEventListener('pointerdown', e => {
      if (!ativo) return;
      for (let i = 0; i < 4; i++) comida.push({ x: e.clientX + rnd(-18, 18), y: e.clientY + rnd(-8, 8), vy: rnd(0.25, 0.45), fase: Math.random() * 10, vida: 900 });
      soltarBolhas(e.clientX, e.clientY, 6);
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
    // a altura da página muda quando o perfil troca ou o mapa do GitHub carrega
    if ('ResizeObserver' in window) new ResizeObserver(() => { lerRolagem(); redesenhar(); }).observe(document.body);
    if (document.fonts) document.fonts.ready.then(() => { prepararSprites(); redesenhar(); });

    talvezIniciar();
  }

  function soltarBolhas(x, y, n) {
    for (let i = 0; i < n; i++) soltarBolha(x + rnd(-14, 14), y + rnd(-6, 10), Math.random() * 0.5);
  }

  window.Oceano = {
    iniciar,
    ativar(v) { ativo = v; if (v) { lerCores(); medir(); prepararSprites(); popular(); } talvezIniciar(); },
    atualizarCores() { lerCores(); prepararSprites(); redesenhar(); },
    pausar(v) { pausado = v; talvezIniciar(); },
    bolhas(x, y, n = 10) { soltarBolhas(x, y, n); redesenhar(); },
  };
})();
