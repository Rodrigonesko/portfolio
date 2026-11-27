/*
 * Dossel visto de cima, em ASCII: o fundo do tema Dossel.
 *
 * Usa a mesma linguagem do Oceano (oceano.js):
 *   1. uma grade de células, como papel quadriculado visto do alto;
 *   2. um rastro de vento que se espalha pelas células por onde algo voa, acendendo-as na cor do tema;
 *   3. aves grandes rasterizadas célula a célula: blocos sombreados pela luz e caracteres mais densos
 *      na sombra. As asas encurtam quando sobem ou descem (escorço) e escurecem do lado da curva;
 *   4. bandos de aves pequenas, uma por célula, que viram juntos.
 *
 * Espécies:
 *   - gavião: plana em círculos nas térmicas, bate as asas de vez em quando e caça andorinhas num
 *     mergulho de asas recolhidas;
 *   - garças: voo lento de batidas fundas, pescoço recolhido, bico amarelo e pernas esticadas para trás;
 *   - casal de araras: batidas rápidas e rasas, cauda longa e colorida, voando lado a lado;
 *   - andorinhas e periquitos: bandos que fogem do gavião e do cursor.
 * Cada ave projeta uma sombra no chão, mais afastada quanto mais alto ela voa; a altura muda com o voo
 * (o gavião sobe na térmica e desce no mergulho). A batida de asa desce rápido e sobe com a mão dobrada,
 * a cauda acompanha as curvas e a cabeça olha em volta. Sombras de nuvens passam levadas pelo vento.
 *
 * Um clique faz uma rajada de vento, um anel que se abre e espalha os bandos por onde passa,
 * assusta garças e araras e chama o gavião.
 *
 * Uso: Dossel.iniciar(canvas, ativo); Dossel.ativar(true|false); Dossel.atualizarCores();
 *      Dossel.pausar(true|false); Dossel.bolhas(x, y)  // rajada
 */
(() => {
  'use strict';

  const FONTE = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const difAng = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const hash = (a, b, c) => {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  // traço na direção de um ângulo, como os peixes do Oceano
  const traco = ang => {
    let a = ang % Math.PI; if (a < 0) a += Math.PI;
    return a < Math.PI / 8 || a > (Math.PI * 7) / 8 ? '-' : a < (Math.PI * 3) / 8 ? '\\' : a < (Math.PI * 5) / 8 ? '|' : '/';
  };
  // seta apontando para onde a ave pequena voa
  const seta = ang => {
    let a = ang % TAU; if (a < 0) a += TAU;
    return a < Math.PI / 4 || a >= (Math.PI * 7) / 4 ? '>' : a < (Math.PI * 3) / 4 ? 'v' : a < (Math.PI * 5) / 4 ? '<' : '^';
  };

  // penas: caracteres esparsos na luz, densos na sombra
  const PENA = ':;t%SX8#@';
  const BORDA = ".',`";
  // luz vindo de cima e da esquerda, igual à do Oceano
  const LX = -0.45, LY = -0.55, LZ = 0.7;

  let canvas, ctx, root, reduzir;
  let W = 0, H = 0, dpr = 1, C = 12, fs = 11, cols = 0, rows = 0;
  let cores = {};
  let grade = null;
  let rastro = null, rastroTmp = null;
  let pequenas = [], bandos = [], gavioes = [], garcas = [], casais = [], penas = [];
  // vento que empurra as nuvens e as penas; rajadas do clique que se espalham em anel
  let vento = { x: 0.16, y: 0.05 }, ventoBase = rnd(0, TAU), nuvens = [], rajadas = [];
  // sombra das nuvens: o nível de cada célula vira um caminho por nível, recalculado a cada poucos quadros
  let ceu = null, ceuCaminhos = [], ceuPronto = false;
  let mouse = { x: -1e4, y: -1e4, ativo: false, px: null, py: null };
  let pausado = false, visivel = true, loop = false, ultimo = 0, ativo = false, quadroN = 0;
  // células de pena já desenhadas, guardadas numa folha só: copiar é bem mais barato que escrever o texto de novo
  const LADO_FOLHA = 1024;
  let folha = null, folhaCtx = null, selos = new Map(), ladoSelo = 0;

  // ---------- cores, grade e rastro ----------
  function hexParaRgb(h) {
    const m = h.replace('#', '');
    const n = parseInt(m.length === 3 ? m.split('').map(c => c + c).join('') : m, 16);
    return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
  }
  function lerCores() {
    const s = getComputedStyle(root);
    cores = {
      paper: s.getPropertyValue('--paper').trim(),
      glyph: s.getPropertyValue('--glyph').trim(),
      signal: s.getPropertyValue('--signal-rgb').trim(),
      escuro: root.dataset.theme === 'dark',
    };
    cores.paperRgb = hexParaRgb(cores.paper);
  }

  function prepararGrade() {
    limparSelos();
    grade = document.createElement('canvas');
    grade.width = Math.ceil(W * dpr); grade.height = Math.ceil(H * dpr);
    const g = grade.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = cores.paper;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = `rgba(${cores.glyph}, ${cores.escuro ? 0.05 : 0.055})`;
    g.lineWidth = 1;
    g.beginPath();
    for (let x = 0; x <= W; x += C) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, H); }
    for (let y = 0; y <= H; y += C) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(W, Math.round(y) + 0.5); }
    g.stroke();
    g.fillStyle = `rgba(${cores.glyph}, ${cores.escuro ? 0.13 : 0.14})`;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (hash(c, r, 7) < 0.55) g.fillRect(c * C + C / 2 - 0.5, r * C + C / 2 - 0.5, 1, 1);
    }
    ceu = new Uint8Array(cols * rows);
    ceuPronto = false;
  }

  // ---------- nuvens e vento ----------
  function novasNuvens() {
    nuvens = [];
    const n = W < 720 ? 2 : W < 1100 ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const R = rnd(130, 230) * (W < 720 ? 0.7 : 1);
      const bolos = [];
      const m = 5 + Math.floor(Math.random() * 4);
      for (let j = 0; j < m; j++) bolos.push({ dx: rnd(-1, 1) * R * 0.95, dy: rnd(-0.45, 0.45) * R * 0.7, r: rnd(0.45, 0.8) * R });
      nuvens.push({ x: (W * (i + rnd(0.15, 0.85))) / n, y: rnd(0, H), R, bolos });
    }
  }

  function atualizarNuvens(dt, t) {
    const ang = ventoBase + Math.sin(t * 0.00004) * 0.6;
    vento.x = Math.cos(ang) * 0.16; vento.y = Math.sin(ang) * 0.16;
    for (const n of nuvens) {
      n.x += vento.x * dt; n.y += vento.y * dt;
      const mx = n.R * 2, my = n.R * 1.4;
      if (n.x > W + mx) n.x = -mx; else if (n.x < -mx) n.x = W + mx;
      if (n.y > H + my) n.y = -my; else if (n.y < -my) n.y = H + my;
    }
  }

  function desenharNuvens() {
    if (!ceu || ceu.length !== cols * rows) return;
    if (!ceuPronto || quadroN % 3 === 0) {
      ceuPronto = true;
      ceu.fill(0);
      for (const n of nuvens) {
        const c0 = Math.max(0, Math.floor((n.x - n.R * 1.8) / C)), c1 = Math.min(cols - 1, Math.ceil((n.x + n.R * 1.8) / C));
        const r0 = Math.max(0, Math.floor((n.y - n.R * 1.2) / C)), r1 = Math.min(rows - 1, Math.ceil((n.y + n.R * 1.2) / C));
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const px = c * C + C / 2 - n.x, py = r * C + C / 2 - n.y;
            let v = 0;
            for (const b of n.bolos) {
              const dx = px - b.dx, dy = py - b.dy, q = (dx * dx + dy * dy) / (b.r * b.r);
              if (q < 1) v += (1 - q) * (1 - q);
            }
            if (v <= 0) continue;
            // borda pontilhada, como meio-tom
            v += (hash(c, r, 13) - 0.5) * 0.3;
            const nivel = v > 0.95 ? 3 : v > 0.5 ? 2 : v > 0.18 ? 1 : 0;
            const i = r * cols + c;
            if (nivel > ceu[i]) ceu[i] = nivel;
          }
        }
      }
      ceuCaminhos = [new Path2D(), new Path2D(), new Path2D()];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const nv = ceu[r * cols + c];
          if (nv) ceuCaminhos[nv - 1].rect(c * C + 1, r * C + 1, C - 1, C - 1);
        }
      }
    }
    const niveis = cores.escuro ? [0.07, 0.11, 0.15] : [0.03, 0.05, 0.07];
    const cor = cores.escuro ? '0, 0, 0' : cores.glyph;
    for (let i = 0; i < ceuCaminhos.length; i++) {
      ctx.fillStyle = `rgba(${cor}, ${niveis[i]})`;
      ctx.fill(ceuCaminhos[i]);
    }
  }

  function depositar(x, y, v) {
    const c = Math.floor(x / C), r = Math.floor(y / C);
    if (c < 0 || r < 0 || c >= cols || r >= rows) return;
    const i = r * cols + c;
    rastro[i] = Math.min(1.4, rastro[i] + v);
  }

  function atualizarRastro(dt) {
    const dec = Math.pow(0.955, dt);
    if (quadroN % 2 === 0) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const viz = (c > 0 ? rastro[i - 1] : 0) + (c < cols - 1 ? rastro[i + 1] : 0)
            + (r > 0 ? rastro[i - cols] : 0) + (r < rows - 1 ? rastro[i + cols] : 0);
          rastroTmp[i] = (rastro[i] * 0.6 + viz * 0.1) * dec;
        }
      }
      const t = rastro; rastro = rastroTmp; rastroTmp = t;
    } else {
      for (let i = 0; i < rastro.length; i++) rastro[i] *= dec;
    }
  }

  // ---------- espaço: cada ave tem seu canto do céu ----------
  let casas = [], corpos = [];

  function pontoLivre(R, ignorar) {
    const mx = Math.min(W * 0.14, 170), my = Math.min(H * 0.16, 150);
    let melhor = { x: W / 2, y: H / 2 }, nota = -Infinity;
    for (let i = 0; i < 48; i++) {
      const x = rnd(mx, W - mx), y = rnd(my, H - my);
      let folga = Infinity;
      for (const c of casas) if (c !== ignorar) folga = Math.min(folga, Math.hypot(c.x - x, c.y - y) - c.R - R);
      for (const c of corpos) if (!ignorar || c.dono !== ignorar.dono) folga = Math.min(folga, Math.hypot(c.x - x, c.y - y) - c.R - R * 0.5);
      if (folga > nota) { nota = folga; melhor = { x, y }; }
    }
    return melhor;
  }

  function reservar(R, dono) {
    const p = pontoLivre(R);
    const casa = { x: p.x, y: p.y, R, dono, troca: performance.now() + rnd(18000, 40000) };
    casas.push(casa);
    return casa;
  }

  function mudarCasa(casa, t, forcar) {
    if (!casa || (!forcar && t < casa.troca)) return;
    const p = pontoLivre(casa.R, casa);
    casa.x = p.x; casa.y = p.y;
    casa.troca = t + rnd(25000, 45000);
  }

  // direção a seguir: a que a ave quer, corrigida pelas bordas, pelos vizinhos e pela casa
  function rumo(dono, casa, x, y, quer, alcance, raio, opc = {}) {
    const peso = opc.peso ?? 1;
    let vx = Math.cos(quer), vy = Math.sin(quer);
    const ax = x + Math.cos(quer) * alcance, ay = y + Math.sin(quer) * alcance;
    const m = raio * 0.8;
    const parede = p => (p < m ? Math.min(3, (m - p) / m) : 0);
    vx += (parede(ax) - parede(W - ax)) * 2.2 + (parede(x) - parede(W - x)) * 1.5;
    vy += (parede(ay) - parede(H - ay)) * 2.2 + (parede(y) - parede(H - y)) * 1.5;
    for (const c of corpos) {
      if (c.dono === dono) continue;
      const lim = c.R + raio;
      let dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy);
      if (d < lim && d > 0.1) { const f = (1 - d / lim) * 2.2 * peso; vx += (dx / d) * f; vy += (dy / d) * f; }
      dx = ax - c.x; dy = ay - c.y; d = Math.hypot(dx, dy);
      if (d < lim && d > 0.1) { const f = (1 - d / lim) * 1.4 * peso; vx += (dx / d) * f; vy += (dy / d) * f; }
    }
    if (casa) {
      const dx = casa.x - x, dy = casa.y - y, d = Math.hypot(dx, dy);
      const zona = Math.min(W, H) * 0.18 + casa.R * 0.5;
      if (d > zona) { const f = Math.min(1.2, (d - zona) / zona); vx += (dx / d) * f; vy += (dy / d) * f; }
    }
    return Math.atan2(vy, vx);
  }

  const grandes = () => {
    const lista = [...garcas];
    for (const k of casais) lista.push(k.lider, k.par);
    return lista.concat(gavioes);
  };

  function juntarCorpos() {
    corpos = [];
    for (const k of grandes()) corpos.push({ dono: k.dono || k, x: k.x, y: k.y, R: k.S * 0.75 });
  }

  // ---------- formas das aves grandes (vistas de cima) ----------
  // Coordenadas em fração da meia-envergadura S: a ao longo do corpo (positivo para a cabeça),
  // b para o lado, a partir do meio do corpo.
  const GAVIAO = {
    raio: 1.2, inclina: 70, freq: 0.13, claro: 0, alt: 78, olho: { a: 0.31, lat: 0.05 }, pescoco: 0.24, quadril: -0.28,
    corpo(a) {
      if (a > 0.42 || a < -0.34) return 0;
      if (a > 0.24) return 0.075 * Math.sqrt(Math.max(0, 1 - ((a - 0.24) / 0.18) ** 2));
      if (a > 0.12) return 0.075 + (0.035 * (0.24 - a)) / 0.12;
      if (a > -0.12) return 0.11;
      return 0.11 - (0.05 * (-0.12 - a)) / 0.22;
    },
    // cauda em leque: abre toda na térmica e fecha no mergulho
    extra(a, b, side, k, g, o) {
      if (a > -0.3 || a < -0.86) return false;
      const leque = (1 - k.recolhe * 0.6) * (k.circulando ? 1 : 0.75) * (1 + Math.abs(k.cauda) * 0.8);
      const s = (-0.3 - a) / 0.46;
      const hw = Math.max((0.07 + 0.13 * Math.min(s, 1)) * leque, g.meiaCel);
      if (b > hw) return false;
      if (a < -0.76 - 0.07 * (1 - (b / hw) ** 2)) return false;
      const faixa = Math.floor(s * 5) % 2;
      o.tipo = 3;
      o.luz = luzPlana(g, 0) - faixa * 0.22;
      o.ch = faixa ? g.tracoX : g.traco;
      return true;
    },
    asa: {
      raiz: 0.08, diedro: 0.12, amp: 0.8, dobra: 0.32, dedos: 5,
      meio: u => -0.05 + 0.04 * Math.sin(Math.PI * u) - 0.1 * u * u,
      corda: u => 0.52 * (1 - 0.35 * u) * Math.sqrt(Math.max(0, 1 - u ** 4)),
    },
    // bordo de ataque mais claro
    marcaAsa(u, p, side, k, o) { if (p < 0.14 && u < 0.7) o.luz += 0.14; },
  };

  const GARCA = {
    raio: 1.15, inclina: 40, freq: 0.09, claro: 0.2, alt: 34, olho: { a: 0.29, lat: 0.035 }, pescoco: 0.2, quadril: -0.36,
    corpo(a) {
      if (a > 0.22 || a < -0.44) return 0;
      if (a > 0.08) return 0.1 * Math.sqrt(Math.max(0, 1 - ((a - 0.08) / 0.14) ** 2));
      if (a > -0.16) return 0.1;
      return 0.1 * Math.max(0, 1 - ((-0.16 - a) / 0.28) ** 1.6);
    },
    extra(a, b, side, k, g, o) {
      // cabeça, logo à frente do pescoço recolhido
      const ha = (a - 0.28) / 0.07, hb = b / Math.max(0.055, g.meiaCel);
      if (ha * ha + hb * hb <= 1) {
        o.tipo = 1; o.luz = luzCorpo(g, clamp(hb, 0, 1) * side) + 0.2;
        return true;
      }
      // bico amarelo, comprido e fino
      if (a > 0.34 && a < 0.62 && b < g.meiaCel * 0.9) {
        o.tipo = 2; o.luz = 0.6; o.ch = g.traco; o.cor = 1;
        return true;
      }
      // pernas esticadas para trás, com os pés no fim
      if (a < -0.42 && a > -1.05 && b < g.meiaCel * (a < -0.97 ? 1.6 : 0.9)) {
        o.tipo = 2; o.luz = 0.4; o.ch = a < -0.97 ? g.tracoX : g.traco;
        return true;
      }
      return false;
    },
    asa: {
      raiz: 0.09, diedro: 0.08, amp: 1.05, dobra: 0.4,
      meio: u => 0.03 + 0.07 * Math.sin(Math.PI * u * 0.8) - 0.14 * u * u,
      corda: u => 0.5 * (1 - 0.15 * u) * Math.sqrt(Math.max(0, 1 - u ** 3)),
    },
  };

  const ARARA = {
    raio: 1.4, inclina: 35, freq: 0.3, claro: 0.04, alt: 50, quadril: -0.24, caudaCurva: true,
    corpo(a) {
      if (a > 0.36 || a < -0.3) return 0;
      if (a > 0.18) return 0.085 * Math.sqrt(Math.max(0, 1 - ((a - 0.18) / 0.18) ** 2));
      if (a > -0.1) return 0.095;
      return 0.095 - (0.04 * (-0.1 - a)) / 0.2;
    },
    // bico grande e escuro; cabeça colorida
    marcaCorpo(a, b, hw, k, g, o) {
      if (a > 0.28 && b < hw * 0.75) { o.tipo = 1; o.luz = 0.05; o.ch = '@'; }
      else if (a > 0.1) o.cor = 1;
    },
    // cauda longa e pontuda, com a ponta colorida
    extra(a, b, side, k, g, o) {
      if (a > -0.26 || a < -1.32) return false;
      const s = (-0.26 - a) / 1.06;
      if (s >= 1 || b > Math.max(0.085 * Math.pow(1 - s, 0.85), g.meiaCel * 0.8)) return false;
      o.tipo = 3; o.luz = luzPlana(g, 0) - s * 0.1; o.ch = g.traco; o.cor = s > 0.45 ? 1 : 0;
      return true;
    },
    asa: {
      raiz: 0.08, diedro: 0.05, amp: 0.55, dobra: 0.22,
      meio: u => 0.02 - 0.24 * u,
      corda: u => 0.52 * (1 - 0.75 * u) + 0.06,
    },
    // coberteiras coloridas
    marcaAsa(u, p, side, k, o) { if (p < 0.5 && u < 0.65) o.cor = 1; },
  };

  // luz de uma superfície que é seção de cilindro (corpo), inclinada pela curva
  function luzCorpo(g, nn) {
    const z = Math.sqrt(Math.max(0, 1 - nn * nn));
    const s = nn * g.cb + z * g.sb, zz = z * g.cb - nn * g.sb;
    return clamp((g.lx * LX + g.ly * LY) * s + zz * LZ, 0, 1);
  }
  // luz de uma superfície plana girada phi em volta do eixo do corpo (asas e cauda)
  function luzPlana(g, phi) {
    const s = Math.sin(phi + g.bank), z = Math.cos(phi + g.bank);
    return clamp((g.lx * LX + g.ly * LY) * s + z * LZ, 0, 1);
  }

  // amostra uma célula: corpo, partes extras (cabeça, bico, cauda, pernas) e asas
  const amostra = { tipo: 0, luz: 0, ch: undefined, cor: 0 };
  function amostrar(F, k, a0, y0, g) {
    const o = amostra;
    let a = a0, y = y0;
    // a cabeça vira para olhar em volta
    if (F.pescoco && a > F.pescoco && Math.abs(y) < 0.2) {
      const da = a - F.pescoco;
      a = F.pescoco + da * g.co + y * g.so; y = -da * g.so + y * g.co;
    } else if (F.quadril && a < F.quadril && Math.abs(y) < 0.32) {
      // a cauda (e as pernas da garça) acompanha a curva; a da arara, comprida, entorta aos poucos
      const da = a - F.quadril;
      let cc = g.cc, sc = g.sc;
      if (F.caudaCurva) { const ang = g.cauda * clamp(-da / 0.55, 0, 1.8); cc = Math.cos(ang); sc = Math.sin(ang); }
      a = F.quadril + da * cc - y * sc; y = da * sc + y * cc;
    }
    let b = Math.abs(y), side = y >= 0 ? 1 : -1;
    const hw = F.corpo(a);
    if (hw > 0 && b <= Math.max(hw, g.meiaCel) * 1.1) {
      const n = b / Math.max(hw, g.meiaCel);
      o.tipo = n <= 0.85 ? 1 : 2;
      o.luz = luzCorpo(g, clamp(n, 0, 1) * side) + F.claro;
      if (F.marcaCorpo) F.marcaCorpo(a, b, hw, k, g, o);
      return true;
    }
    if (F.extra && F.extra(a, b, side, k, g, o)) return true;

    // as asas usam a posição original, sem a cabeça e a cauda giradas
    a = a0; b = Math.abs(y0); side = y0 >= 0 ? 1 : -1;
    const A = F.asa;
    const u = (b - A.raiz) / g.env;
    if (u < -0.05 || u > (A.dedos ? 1.12 : 1)) return false;
    // gavião: as rêmiges da ponta se abrem como dedos, de comprimentos diferentes
    const dedo = A.dedos && u > 0.7;
    const uc = dedo ? 0.7 : clamp(u, 0, 1);
    const corda = A.corda(uc) * (1 - k.recolhe * 0.3);
    if (corda <= 0.004) return false;
    // no mergulho as asas vão para trás; na subida da batida, só a mão dobra para trás
    const centro = A.meio(uc) - k.recolhe * 0.45 * Math.max(0, b - A.raiz) - g.dobra * 0.45 * Math.max(0, uc - 0.45);
    const p = (centro + corda * 0.4 - a) / corda; // 0 bordo de ataque → 1 bordo de fuga
    if (p < 0 || p > 1) return false;
    if (dedo) {
      const i = Math.floor(p * A.dedos);
      if ((p * A.dedos) % 1 > 0.55 || u > 1.1 - Math.abs(i - 1.3) * 0.07) return false;
    }
    // a asa sobe e desce: vista de cima, ela inclina em direção ao corpo
    const theta = A.diedro + g.e * 0.7;
    o.tipo = 3;
    o.luz = luzPlana(g, -side * theta) + (1 - p) * 0.08 + F.claro;
    if (p > 0.74 || dedo) o.ch = dedo ? traco(Math.atan2(g.ly * side, g.lx * side) - side * (p - 0.5) * 0.9) : g.traco;
    if (F.marcaAsa) F.marcaAsa(u, p, side, k, o);
    return true;
  }

  // calcula as células que a ave ocupa neste quadro (usadas pela sombra e pelo desenho)
  function rasterizar(k) {
    const F = k.F, S = k.S * k.escala, cel = k.cel;
    cel.length = 0;
    const fx = Math.cos(k.dir), fy = Math.sin(k.dir);
    const e = k.e, dobra = k.dobra;
    const bank = clamp(k.giro * F.inclina, -0.6, 0.6);
    const g = {
      lx: -fy, ly: fx, e, dobra, bank, cb: Math.cos(bank), sb: Math.sin(bank),
      env: (1 - F.asa.raiz) * Math.cos(e * F.asa.amp) * (1 - dobra * F.asa.dobra) * Math.cos(bank * 0.7) * (1 - k.recolhe * 0.5),
      traco: traco(k.dir), tracoX: traco(k.dir + Math.PI / 2), meiaCel: (C * 0.55) / S,
      co: Math.cos(k.olhar), so: Math.sin(k.olhar), cauda: k.cauda, cc: Math.cos(k.cauda), sc: Math.sin(k.cauda),
    };
    k.g = g;
    const R = S * F.raio * (1 + Math.abs(k.cauda) * 0.3), meio = C / 2;
    const c0 = Math.max(0, Math.floor((k.x - R) / C)), c1 = Math.min(cols - 1, Math.ceil((k.x + R) / C));
    const r0 = Math.max(0, Math.floor((k.y - R) / C)), r1 = Math.min(rows - 1, Math.ceil((k.y + R) / C));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const px = c * C + meio - k.x, py = r * C + meio - k.y;
        const a = (px * fx + py * fy) / S, y = (px * g.lx + py * g.ly) / S;
        amostra.ch = undefined; amostra.cor = 0;
        if (!amostrar(F, k, a, y, g)) continue;
        cel.push(c, r, amostra.tipo, amostra.luz, amostra.ch, amostra.cor);
      }
    }
  }

  // ---------- população ----------
  const ESPECIES = {
    andorinha: { vel: 1.7, alinha: [1.4, 2.6], coesao: [0.7, 1.2], tam: [10, 18], bate: 0.5, sinal: false },
    periquito: { vel: 1.35, alinha: [2.0, 3.0], coesao: [1.3, 1.9], tam: [7, 12], bate: 0.85, sinal: true },
  };

  function novoBando(nome, entrandoPelaBorda) {
    const esp = ESPECIES[nome];
    const tam = Math.round(rnd(esp.tam[0], esp.tam[1]) * (W < 720 ? 0.65 : 1));
    const e = {
      esp, nome, id: Math.floor(Math.random() * 1000), vel: esp.vel * rnd(0.9, 1.1),
      alinha: rnd(esp.alinha[0], esp.alinha[1]), coesao: rnd(esp.coesao[0], esp.coesao[1]),
      giro: nome === 'andorinha' && Math.random() < 0.3 ? (Math.random() < 0.5 ? 1 : -1) : 0,
    };
    e.casa = reservar(W < 720 ? 50 : 80, e);
    let x, y, ang;
    if (entrandoPelaBorda) {
      const bordas = [[-30, e.casa.y, e.casa.x], [W + 30, e.casa.y, W - e.casa.x], [e.casa.x, -30, e.casa.y], [e.casa.x, H + 30, H - e.casa.y]];
      bordas.sort((a, b) => a[2] - b[2]);
      [x, y] = bordas[0];
      ang = Math.atan2(e.casa.y - y, e.casa.x - x) + rnd(-0.3, 0.3);
    } else {
      x = e.casa.x; y = e.casa.y; ang = rnd(0, TAU);
    }
    bandos.push(e);
    for (let i = 0; i < tam; i++) {
      pequenas.push({
        x: x + rnd(-40, 40), y: y + rnd(-30, 30),
        vx: Math.cos(ang) * e.vel, vy: Math.sin(ang) * e.vel,
        escola: e, alarme: 0, curva: 0, ang, vivo: true, volta: 0,
        tom: rnd(0.55, 1), fase: rnd(0, TAU),
      });
    }
  }

  function novaGrande(F, S, R, dono, extra) {
    const casa = reservar(R);
    const k = Object.assign({
      F, S, casa, dono, x: casa.x, y: casa.y, dir: rnd(0, TAU), vel: 0.6, giro: 0,
      fase: rnd(0, TAU), bater: 1, batendo: 1, recolhe: 0, recolheAlvo: 0,
      vagar: rnd(0, 100), ritmo: rnd(60, 240), susto: 0, fuga: 0, cel: [],
      e: 0, dobra: 0, cauda: 0, olhar: 0, olharAlvo: 0, proxOlhar: 0,
      altura: F.alt, altAlvo: F.alt, altVel: 0.01, escala: 1,
    }, extra);
    casa.dono = dono || k;
    return k;
  }

  function popular() {
    pequenas = []; bandos = []; gavioes = []; garcas = []; casais = []; penas = []; casas = []; corpos = [];
    const estreito = W < 720;
    // as maiores escolhem o lugar primeiro
    gavioes = [novaGrande(GAVIAO, estreito ? 110 : clamp(W * 0.14, 150, 215), estreito ? 100 : 180, null, {
      fome: rnd(0.1, 0.4), descanso: 0, curioso: null, sentido: Math.random() < 0.5 ? 1 : -1, circulando: false, bater: 0, batendo: 0,
    })];
    const Sg = estreito ? 80 : clamp(W * 0.1, 110, 150);
    for (let i = 0; i < (estreito ? 1 : 2); i++) garcas.push(novaGrande(GARCA, Sg, Sg * 1.1));
    const Sa = estreito ? 62 : clamp(W * 0.08, 85, 120);
    const casal = { lado: Math.random() < 0.5 ? 1 : -1 };
    casal.lider = novaGrande(ARARA, Sa, Sa * 2.2, casal);
    casal.casa = casal.lider.casa;
    const L = casal.lider;
    casal.par = Object.assign({}, L, {
      casa: null, cel: [], fase: L.fase + 0.6,
      x: L.x - Math.sin(L.dir) * casal.lado * Sa * 2, y: L.y + Math.cos(L.dir) * casal.lado * Sa * 2,
    });
    casais = [casal];
    const n = estreito ? 2 : W < 1100 ? 2 : 3;
    for (let i = 0; i < n; i++) novoBando('andorinha', false);
    novoBando('periquito', false);
    novasNuvens();
    rajadas = [];
    rastro = new Float32Array(cols * rows);
    rastroTmp = new Float32Array(cols * rows);
  }

  // ---------- voo das aves grandes ----------
  function voar(k, alvo, vel, giroMax, dt, t, casa, peso) {
    const livre = rumo(k.dono || k, casa, k.x, k.y, alvo, k.S * 1.4, k.S * 0.95, { peso });
    const quer = clamp(difAng(k.dir, livre) * 0.06, -giroMax, giroMax);
    k.giro += (quer - k.giro) * Math.min(1, 0.07 * dt);
    k.dir += k.giro * dt;
    k.vel += (vel - k.vel) * 0.03 * dt;
    k.x += Math.cos(k.dir) * k.vel * dt;
    k.y += Math.sin(k.dir) * k.vel * dt;
    // asas: batendo vai a 0 no planeio e elas param niveladas
    k.batendo += (k.bater - k.batendo) * Math.min(1, 0.06 * dt);
    k.fase += k.F.freq * (1 + k.susto * 0.6) * dt;
    k.recolhe += (k.recolheAlvo - k.recolhe) * Math.min(1, 0.06 * dt);
    // ciclo da batida: descida rápida e forte, subida mais lenta com a mão dobrada
    const ciclo = ((k.fase / TAU) % 1 + 1) % 1, D = 0.42;
    let e, dobra = 0;
    if (ciclo < D) e = Math.cos((Math.PI * ciclo) / D);
    else { const s = (ciclo - D) / (1 - D); e = -Math.cos(Math.PI * s); dobra = Math.sin(Math.PI * s); }
    k.e = e * k.batendo; k.dobra = dobra * k.batendo;
    // a cauda acompanha a curva
    k.cauda += (clamp(k.giro * 18, -0.45, 0.45) - k.cauda) * Math.min(1, 0.08 * dt);
    // a cabeça olha em volta
    if (k.F.pescoco) {
      if (t > k.proxOlhar) { k.olharAlvo = Math.random() < 0.35 ? 0 : rnd(-0.45, 0.45); k.proxOlhar = t + rnd(900, 2800); }
      k.olhar += (k.olharAlvo - k.olhar) * Math.min(1, 0.1 * dt);
    }
    // altura: quanto mais alto, mais perto de quem olha de cima (maior) e mais longe da sombra
    k.altura += (k.altAlvo - k.altura) * Math.min(1, k.altVel * dt);
    k.escala = clamp(0.8 + 0.2 * (k.altura / k.F.alt), 0.78, 1.15);
    // vento nas pontas das asas, mais forte na descida da batida
    if (quadroN % 2 === 0) {
      const fx = Math.cos(k.dir), fy = Math.sin(k.dir), S = k.S * k.escala;
      const env = S * (1 - k.recolhe * 0.5) * Math.cos(k.e * k.F.asa.amp) * (1 - k.dobra * k.F.asa.dobra);
      const v = 0.03 + (ciclo < D ? 0.08 * k.batendo : 0.01);
      for (const lado of [1, -1]) depositar(k.x - fy * env * lado - fx * S * 0.15, k.y + fx * env * lado - fy * S * 0.15, v);
    }
  }

  function fogeDoCursor(k, raio) {
    if (!mouse.ativo || Math.hypot(mouse.x - k.x, mouse.y - k.y) > raio) return false;
    k.susto = 1; k.fuga = Math.atan2(k.y - mouse.y, k.x - mouse.x);
    return true;
  }

  function atualizarGaviao(k, dt, t) {
    mudarCasa(k.casa, t);
    k.fome = Math.min(1, k.fome + 0.0005 * dt);
    if (k.descanso > 0) k.descanso -= dt;
    const esc = W < 720 ? 0.8 : 1;
    let alvo = k.dir, vel = 1.0 * esc, giroMax = 0.022, peso = 1;
    k.recolheAlvo = 0; k.circulando = false;
    k.altAlvo = k.F.alt * 0.85; k.altVel = 0.003;
    // rajadas curtas de batidas entre planeios longos
    k.ritmo -= dt;
    if (k.ritmo <= 0) { k.bater = k.bater ? 0 : 1; k.ritmo = k.bater ? rnd(40, 80) : rnd(220, 420); }
    const cx = Math.cos(k.dir) * k.S * 0.3 + k.x, cy = Math.sin(k.dir) * k.S * 0.3 + k.y;
    const dx = k.casa.x - k.x, dy = k.casa.y - k.y, d = Math.hypot(dx, dy), R = k.S * 1.25;

    let presa = null;
    if (k.fome > 0.6 && k.descanso <= 0 && !(k.curioso && t < k.curioso.ate)) {
      let nota = Infinity;
      for (const p of pequenas) {
        if (!p.vivo) continue;
        const dp = Math.hypot(p.x - cx, p.y - cy);
        if (dp > k.S * 4.5) continue;
        let viz = 0;
        for (const q of pequenas) if (q !== p && q.vivo && Math.abs(q.x - p.x) < 40 && Math.abs(q.y - p.y) < 40) viz++;
        const n = dp + viz * 18;
        if (n < nota) { nota = n; presa = p; }
      }
    }

    if (k.curioso && t < k.curioso.ate) {
      // curiosidade: vai até o ponto da rajada
      alvo = Math.atan2(k.curioso.y - k.y, k.curioso.x - k.x);
      vel *= 1.4; giroMax = 0.035; k.bater = 1; k.altAlvo = k.F.alt * 0.7; k.altVel = 0.01;
      k.olharAlvo = clamp(difAng(k.dir, alvo), -0.6, 0.6); k.proxOlhar = t + 300;
      if (Math.hypot(k.curioso.x - k.x, k.curioso.y - k.y) < k.S * 0.5) k.curioso = null;
    } else if (presa) {
      // aproxima batendo as asas e, perto, mergulha com elas recolhidas
      const dp = Math.hypot(presa.x - cx, presa.y - cy);
      const bote = dp < k.S * 1.6;
      alvo = Math.atan2(presa.y + presa.vy * 20 - cy, presa.x + presa.vx * 20 - cx);
      vel = esc * (bote ? 2.7 : 1.5); giroMax = bote ? 0.05 : 0.03; peso = 0.5;
      k.bater = bote ? 0 : 1; k.recolheAlvo = bote ? 1 : 0;
      // de olho na presa; no mergulho desce rápido, e a sombra encontra a ave
      k.olharAlvo = clamp(difAng(k.dir, Math.atan2(presa.y - cy, presa.x - cx)), -0.6, 0.6); k.proxOlhar = t + 300;
      if (bote) { k.altAlvo = k.F.alt * 0.3; k.altVel = 0.04; }
      if (dp < k.S * 0.18 + 6) {
        presa.vivo = false; presa.volta = t + rnd(6000, 12000);
        k.fome = 0; k.descanso = rnd(260, 380);
        for (let i = 0; i < 10; i++) depositar(cx + rnd(-C * 1.5, C * 1.5), cy + rnd(-C * 1.5, C * 1.5), 0.55);
        for (let i = 0; i < 9; i++) {
          const a = rnd(0, TAU), v = rnd(0.2, 0.9);
          penas.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, idade: 0, vida: rnd(140, 240), giro: rnd(0, TAU), alt: k.altura * rnd(0.6, 1) });
        }
      }
    } else if (d < R * 2) {
      // térmica: plana em círculos em volta dela
      k.circulando = true;
      const ang = Math.atan2(k.y - k.casa.y, k.x - k.casa.x);
      alvo = ang + k.sentido * (Math.PI / 2 + clamp((d - R) / R, -0.5, 0.9));
      vel = 0.85 * esc; giroMax = 0.03; k.bater = 0;
      // a térmica leva o gavião para cima devagar
      k.altAlvo = k.F.alt * 1.45; k.altVel = 0.0035;
    } else {
      // vai para a próxima térmica
      k.vagar += 0.005 * dt;
      alvo = Math.atan2(dy, dx) + Math.sin(k.vagar) * 0.3;
    }
    // depois de comer, sobe de novo batendo as asas com força
    if (k.descanso > 160) { k.bater = 1; k.altAlvo = k.F.alt; k.altVel = 0.012; }
    if (mouse.ativo && Math.hypot(mouse.x - k.x, mouse.y - k.y) < k.S * 0.9) {
      alvo = Math.atan2(k.y - mouse.y, k.x - mouse.x); k.bater = 1; giroMax = 0.035;
    }
    voar(k, alvo, vel, giroMax, dt, t, null, peso);
  }

  function atualizarGarca(k, dt, t) {
    mudarCasa(k.casa, t);
    const esc = W < 720 ? 0.8 : 1;
    k.vagar += 0.004 * dt;
    let alvo = k.dir + Math.sin(k.vagar) * 0.35 + Math.sin(k.vagar * 0.41 + 2) * 0.2;
    // batidas lentas e longas, com planeios curtos
    k.ritmo -= dt;
    if (k.ritmo <= 0) { k.bater = k.bater ? 0 : 1; k.ritmo = k.bater ? rnd(320, 600) : rnd(70, 140); }
    fogeDoCursor(k, k.S * 1.1);
    k.susto *= Math.pow(0.985, dt);
    k.altAlvo = k.F.alt * (1 + 0.18 * Math.sin(k.vagar * 1.3)); k.altVel = 0.008;
    if (k.susto > 0.3) { alvo = k.fuga; k.bater = 1; k.altAlvo = k.F.alt * 1.7; k.altVel = 0.02; k.olharAlvo = 0; }
    voar(k, alvo, 0.7 * esc * (1 + k.susto * 0.7), 0.012 + k.susto * 0.02, dt, t, k.susto > 0.3 ? null : k.casa, 1);
  }

  function atualizarCasal(casal, dt, t) {
    const L = casal.lider, P = casal.par;
    mudarCasa(L.casa, t);
    const esc = W < 720 ? 0.8 : 1;
    L.vagar += 0.008 * dt;
    let alvo = L.dir + Math.sin(L.vagar) * 0.55;
    L.ritmo -= dt;
    if (L.ritmo <= 0) { L.bater = L.bater ? 0 : 1; L.ritmo = L.bater ? rnd(200, 400) : rnd(30, 60); }
    if (fogeDoCursor(L, L.S * 1.3) || fogeDoCursor(P, P.S * 1.3)) { L.susto = 1; L.fuga = P.susto > L.susto ? P.fuga : L.fuga; }
    L.susto *= Math.pow(0.985, dt); P.susto = L.susto;
    // voo ondulado: sobe nas batidas, desce um pouco nos planeios
    L.altAlvo = L.F.alt * (L.bater ? 1.12 : 0.9) * (1 + 0.1 * Math.sin(L.vagar * 2.3)); L.altVel = 0.01;
    if (L.susto > 0.3) { alvo = L.fuga; L.bater = 1; L.altAlvo = L.F.alt * 1.5; L.altVel = 0.02; }
    voar(L, alvo, 1.2 * esc * (1 + L.susto * 0.5), 0.022 + L.susto * 0.02, dt, t, L.susto > 0.3 ? null : L.casa, 1);

    // o par voa ao lado, um pouco atrás
    const fx = Math.cos(L.dir), fy = Math.sin(L.dir);
    const tx = L.x - fy * casal.lado * L.S * 2 - fx * L.S * 0.4;
    const ty = L.y + fx * casal.lado * L.S * 2 - fy * L.S * 0.4;
    const frente = (tx - P.x) * fx + (ty - P.y) * fy;
    P.bater = L.bater; P.altAlvo = L.altAlvo * 0.94; P.altVel = 0.008;
    voar(P, Math.atan2(ty + fy * L.S * 1.5 - P.y, tx + fx * L.S * 1.5 - P.x), L.vel + clamp(frente * 0.015, -0.4, 0.8), 0.04, dt, t, null, 0.3);
  }

  // ---------- aves pequenas ----------
  function atualizarPequenas(dt, t) {
    const soma = new Map();
    for (const p of pequenas) {
      if (!p.vivo) continue;
      let s = soma.get(p.escola);
      if (!s) { s = { x: 0, y: 0, vx: 0, vy: 0, n: 0, alarme: 0 }; soma.set(p.escola, s); }
      s.x += p.x; s.y += p.y; s.vx += p.vx; s.vy += p.vy; s.n++; s.alarme = Math.max(s.alarme, p.alarme);
    }
    for (const s of soma.values()) { s.x /= s.n; s.y /= s.n; s.vx /= s.n; s.vy /= s.n; }
    for (const [e, s] of soma) {
      mudarCasa(e.casa, t);
      s.px = 0; s.py = 0;
      const dx = e.casa.x - s.x, dy = e.casa.y - s.y, d = Math.hypot(dx, dy), zona = Math.min(W, H) * 0.16;
      if (d > zona) { const f = Math.min(1, (d - zona) / zona) * 0.012; s.px += (dx / d) * f; s.py += (dy / d) * f; }
      for (const [o, so] of soma) {
        if (o === e) continue;
        const ox = s.x - so.x, oy = s.y - so.y, od = Math.hypot(ox, oy), lim = 190;
        if (od < lim && od > 0.1) { const f = (1 - od / lim) * 0.025; s.px += (ox / od) * f; s.py += (oy / od) * f; }
      }
    }

    const outras = [...garcas];
    for (const k of casais) outras.push(k.lider, k.par);
    for (const p of pequenas) {
      if (!p.vivo) continue;
      const e = p.escola, s = soma.get(e);
      let ax = 0, ay = 0;
      ax += (s.vx - p.vx) * 0.04 * e.alinha;
      ay += (s.vy - p.vy) * 0.04 * e.alinha;
      ax += (s.x - p.x) * 0.0007 * e.coesao;
      ay += (s.y - p.y) * 0.0007 * e.coesao;
      if (e.giro) { const dx = p.x - s.x, dy = p.y - s.y; ax += -dy * 0.0012 * e.giro; ay += dx * 0.0012 * e.giro; }
      for (const q of pequenas) {
        if (q === p || !q.vivo || q.escola !== e) continue;
        const dx = p.x - q.x, dy = p.y - q.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < C * C * 2.2 && d2 > 0.01) { const d = Math.sqrt(d2); ax += (dx / d) * 0.09; ay += (dy / d) * 0.09; }
      }
      ax += s.px; ay += s.py;
      ax += Math.cos(t * 0.0007 + e.id * 2.1) * 0.014;
      ay += Math.sin(t * 0.0009 + e.id * 1.7) * 0.014;

      // medo: o gavião e o cursor
      let medo = 0;
      for (const k of gavioes) {
        const dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy), R = k.S * 1.9;
        if (d < R && d > 0.1) {
          const f = 1 - d / R;
          const lx = -Math.sin(k.dir), ly = Math.cos(k.dir);
          const lado = dx * lx + dy * ly >= 0 ? 1 : -1;
          ax += ((dx / d) * 0.6 + lx * lado * 0.5) * f;
          ay += ((dy / d) * 0.6 + ly * lado * 0.5) * f;
          medo = Math.max(medo, f);
        }
      }
      // as outras aves grandes são contornadas sem pânico
      for (const k of outras) {
        const dx = p.x - k.x, dy = p.y - k.y, R = k.S * 0.95;
        if (Math.abs(dx) >= R || Math.abs(dy) >= R) continue;
        const d = Math.hypot(dx, dy);
        if (d < R && d > 0.1) { const f = (1 - d / R) * 0.4; ax += (dx / d) * f; ay += (dy / d) * f; }
      }
      if (mouse.ativo) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < 120 && d > 0.1) { const f = 1 - d / 120; ax += (dx / d) * 0.7 * f; ay += (dy / d) * 0.7 * f; medo = Math.max(medo, f); }
      }
      p.alarme = Math.max(p.alarme * Math.pow(0.97, dt), medo, s.alarme * 0.82);

      const m = 50;
      if (p.x < m) ax += (m - p.x) * 0.004;
      if (p.x > W - m) ax -= (p.x - (W - m)) * 0.004;
      if (p.y < m) ay += (m - p.y) * 0.004;
      if (p.y > H - m) ay -= (p.y - (H - m)) * 0.004;

      p.vx += ax * dt; p.vy += ay * dt;
      const v = Math.hypot(p.vx, p.vy) || 1;
      // andorinhas aceleram e freiam em ondas, como quem dá rasantes
      const onda = e.nome === 'andorinha' ? 1 + 0.25 * Math.sin(t * 0.0021 + p.tom * 30) : 1;
      const vMax = e.vel * (1.5 + p.alarme * 1.6) * onda, vMin = e.vel * 0.6;
      const kv = v > vMax ? vMax / v : v < vMin ? vMin / v : 1;
      p.vx *= kv; p.vy *= kv;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.fase += (0.35 + p.alarme * 0.3) * dt;

      const ang = Math.atan2(p.vy, p.vx);
      p.curva = p.curva * 0.85 + (Math.abs(difAng(p.ang, ang)) / Math.max(dt, 0.2)) * 0.15;
      p.ang = ang;
      if (quadroN % 3 === 0) depositar(p.x, p.y, 0.035 + p.alarme * 0.08);
    }

    // as que o gavião pegou voltam num bando novo, entrando pelas bordas
    const mortas = pequenas.filter(p => !p.vivo);
    if (mortas.length >= 5 && mortas.every(p => t > p.volta)) {
      pequenas = pequenas.filter(p => p.vivo);
      novoBando('andorinha', true);
    }
    bandos = bandos.filter(e => pequenas.some(p => p.escola === e));
    casas = casas.filter(c => !c.dono || !('alinha' in c.dono) || bandos.includes(c.dono));
  }

  function atualizarPenas(dt) {
    for (let i = penas.length - 1; i >= 0; i--) {
      const p = penas[i];
      p.idade += dt;
      p.giro += 0.09 * dt;
      p.x += (p.vx + Math.cos(p.giro) * 0.45 + vento.x * 1.5) * dt;
      p.y += (p.vy + Math.sin(p.giro) * 0.3 + vento.y * 1.5) * dt;
      p.vx *= Math.pow(0.97, dt); p.vy *= Math.pow(0.97, dt);
      p.alt = Math.max(0, p.alt - 0.35 * dt);
      if (p.idade > p.vida) penas.splice(i, 1);
    }
  }

  // ---------- desenho ----------
  function selo(ch, aBloco, aTexto, raro) {
    const iB = Math.round(aBloco * 64), iT = Math.round(aTexto * 32);
    const chave = ((ch.charCodeAt(0) * 128 + iB) * 64 + iT) * 2 + (raro ? 1 : 0);
    let i = selos.get(chave);
    const porLinha = Math.floor(LADO_FOLHA / ladoSelo);
    if (i === undefined) {
      if (selos.size >= porLinha * porLinha) limparSelos();
      i = selos.size;
      selos.set(chave, i);
      const g = folhaCtx, e = ladoSelo / C;
      g.setTransform(e, 0, 0, e, (i % porLinha) * ladoSelo, Math.floor(i / porLinha) * ladoSelo);
      g.fillStyle = `rgba(${cores.glyph}, ${iB / 64})`;
      g.fillRect(1, 1, C - 1, C - 1);
      const cor = raro ? cores.signal : cores.escuro ? cores.paperRgb : cores.glyph;
      g.fillStyle = `rgba(${cor}, ${iT / 32})`;
      g.font = `600 ${fs}px ${FONTE}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ch, C / 2, C / 2 + 0.5);
    }
    return i;
  }

  function limparSelos() {
    if (!folha) {
      folha = document.createElement('canvas');
      folha.width = folha.height = LADO_FOLHA;
      folhaCtx = folha.getContext('2d');
    }
    folhaCtx.setTransform(1, 0, 0, 1, 0, 0);
    folhaCtx.clearRect(0, 0, LADO_FOLHA, LADO_FOLHA);
    selos.clear();
    ladoSelo = Math.round(C * dpr);
  }

  // uma célula de pena: bloco sombreado e caractere. tipo: 1 corpo, 2 borda, 3 asa e cauda
  function pintar(c, r, tipo, luz, tick, ch, cor) {
    luz = clamp(luz, 0, 1);
    const cintila = hash(c, r, tick) * 0.12 - 0.06;
    const escuro = clamp(1 - luz + cintila, 0, 1);
    const aBloco = cores.escuro ? 0.08 + luz * 0.4 : 0.05 + escuro * 0.34;
    if (!ch) ch = tipo === 2 ? BORDA[Math.floor(hash(c, r, 5) * BORDA.length)] : PENA[Math.floor(escuro * (PENA.length - 0.01))];
    const raro = cor || (tipo === 1 && hash(c, r, tick >> 2) > 0.985);
    const aTexto = raro ? (cor ? 0.85 : 0.95) : cores.escuro ? 0.55 + luz * 0.4 : tipo === 2 ? 0.34 : 0.32 + escuro * 0.58;
    const i = selo(ch, tipo === 2 ? aBloco * 0.45 : tipo === 3 ? aBloco * 0.8 : aBloco, aTexto, raro);
    const porLinha = Math.floor(LADO_FOLHA / ladoSelo);
    ctx.drawImage(folha, (i % porLinha) * ladoSelo, Math.floor(i / porLinha) * ladoSelo, ladoSelo, ladoSelo, c * C, r * C, C, C);
  }

  function corSombra(alt) {
    const forca = clamp(1.3 - alt / 140, 0.5, 1.2);
    return cores.escuro ? `rgba(0, 0, 0, ${0.17 * forca})` : `rgba(${cores.glyph}, ${0.08 * forca})`;
  }

  function desenharSombra(k) {
    const alt = k.altura - k.e * 7;
    const oc = Math.round((alt * 0.8) / C), or = Math.round(alt / C);
    ctx.fillStyle = corSombra(alt);
    const cel = k.cel;
    for (let i = 0; i < cel.length; i += 6) ctx.fillRect((cel[i] + oc) * C + 1, (cel[i + 1] + or) * C + 1, C - 1, C - 1);
  }

  function desenharAve(k, tick) {
    const cel = k.cel;
    for (let i = 0; i < cel.length; i += 6) pintar(cel[i], cel[i + 1], cel[i + 2], cel[i + 3], tick, cel[i + 4], cel[i + 5]);
    const olho = k.F.olho;
    if (!olho) return;
    const fx = Math.cos(k.dir), fy = Math.sin(k.dir), meio = C / 2, S = k.S * k.escala;
    const p0 = k.F.pescoco || 0, co = Math.cos(k.olhar), so = Math.sin(k.olhar);
    ctx.fillStyle = `rgb(${cores.signal})`;
    let anterior = -1;
    for (const lado of [1, -1]) {
      // posição do olho na cabeça, girada para onde ela olha
      const da = olho.a - p0, yl = olho.lat * lado;
      const a = p0 + da * co - yl * so, y = da * so + yl * co;
      const c = Math.floor((k.x + (fx * a - fy * y) * S) / C), r = Math.floor((k.y + (fy * a + fx * y) * S) / C);
      if (c * 10000 + r === anterior) continue;
      anterior = c * 10000 + r;
      ctx.fillText('o', c * C + meio, r * C + meio + 0.5);
    }
  }

  function desenhar(t) {
    if (!grade.width || !grade.height) return;
    ctx.globalAlpha = 1;
    ctx.drawImage(grade, 0, 0, W, H);
    desenharNuvens();

    // células acesas pelo vento
    const sig = cores.signal;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = rastro[r * cols + c];
        if (v < 0.03) continue;
        const a = Math.min(1, v);
        ctx.fillStyle = `rgba(${sig}, ${a * (cores.escuro ? 0.16 : 0.13)})`;
        ctx.fillRect(c * C + 1, r * C + 1, C - 1, C - 1);
        const tam = 1 + a * 2.2;
        ctx.fillStyle = `rgba(${sig}, ${0.25 + a * 0.75})`;
        ctx.fillRect(c * C + C / 2 - tam / 2, r * C + C / 2 - tam / 2, tam, tam);
      }
    }

    // da mais baixa para a mais alta: garças, araras, gavião
    const aves = grandes();
    for (const k of aves) rasterizar(k);

    // sombras no chão
    // cada ave pequena voa numa altura que sobe e desce devagar
    ctx.fillStyle = corSombra(18);
    for (const p of pequenas) {
      if (!p.vivo) continue;
      const alt = 18 + 10 * Math.sin(t * 0.0012 + p.tom * 40) + p.alarme * 8;
      ctx.fillRect((Math.floor(p.x / C) + Math.round((alt * 0.8) / C)) * C + 1, (Math.floor(p.y / C) + Math.round(alt / C)) * C + 1, C - 1, C - 1);
    }
    for (const p of penas) ctx.fillRect((Math.floor(p.x / C) + Math.round((p.alt * 0.8) / C)) * C + 1, (Math.floor(p.y / C) + Math.round(p.alt / C)) * C + 1, C - 1, C - 1);
    for (const k of aves) desenharSombra(k);

    ctx.font = `600 ${fs}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const meio = C / 2;

    // aves pequenas: uma por célula. A seta mostra para onde voam; com as asas abertas, um traço atravessado
    for (const p of pequenas) {
      if (!p.vivo) continue;
      const c = Math.floor(p.x / C), r = Math.floor(p.y / C);
      const brilha = p.curva > 0.09;
      const asasAbertas = Math.sin(p.fase) > 0.35 && (p.alarme > 0.2 || Math.sin(t * 0.0011 + p.escola.id) < p.escola.esp.bate * 2 - 1);
      let ch = asasAbertas ? traco(p.ang + Math.PI / 2) : seta(p.ang);
      if (brilha && p.curva > 0.18) ch = '*';
      const aBase = (cores.escuro ? 0.6 : 0.55) * p.tom + p.alarme * 0.25;
      ctx.fillStyle = brilha || p.escola.esp.sinal ? `rgba(${sig}, ${brilha ? 1 : 0.55 + p.tom * 0.4})` : `rgba(${cores.glyph}, ${aBase})`;
      ctx.fillText(ch, c * C + meio, r * C + meio + 0.5);
    }

    // penas soltas depois de uma caçada: giram enquanto descem até a própria sombra
    for (const p of penas) {
      const f = p.idade / p.vida;
      ctx.fillStyle = `rgba(${cores.glyph}, ${(1 - f * f) * 0.8})`;
      ctx.fillText(traco(p.giro), Math.floor(p.x / C) * C + meio, Math.floor(p.y / C) * C + meio + 0.5);
    }

    const tick = Math.floor(t / 140);
    for (const k of aves) desenharAve(k, tick);
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  // ---------- laço ----------
  const rodando = () => ativo && !pausado && visivel && !reduzir.matches;
  const redesenhar = () => { if (ativo && !rodando()) desenhar(performance.now()); };

  function passo(dt, t) {
    quadroN++;
    if (mouse.ativo && mouse.px !== null) {
      const d = Math.hypot(mouse.x - mouse.px, mouse.y - mouse.py);
      const n = Math.min(8, Math.ceil(d / C));
      for (let i = 1; i <= n; i++) depositar(mouse.px + (mouse.x - mouse.px) * (i / n), mouse.py + (mouse.y - mouse.py) * (i / n), 0.18);
    }
    mouse.px = mouse.ativo ? mouse.x : null; mouse.py = mouse.ativo ? mouse.y : null;
    juntarCorpos();
    atualizarPequenas(dt, t);
    for (const k of gavioes) atualizarGaviao(k, dt, t);
    for (const k of garcas) atualizarGarca(k, dt, t);
    for (const k of casais) atualizarCasal(k, dt, t);
    atualizarPenas(dt);
    atualizarNuvens(dt, t);
    atualizarRajadas(dt);
    atualizarRastro(dt);
  }

  function quadro(t) {
    if (!rodando()) { loop = false; ultimo = 0; return; }
    const dt = ultimo ? Math.min(3, (t - ultimo) / 16.67) : 1;
    ultimo = t;
    passo(dt, t);
    desenhar(t);
    requestAnimationFrame(quadro);
  }

  function talvezIniciar() {
    if (rodando()) { if (!loop) { loop = true; requestAnimationFrame(quadro); } }
    else redesenhar();
  }

  // quadro parado já assentado: simula alguns segundos antes de desenhar
  function assentar() {
    const t0 = performance.now();
    for (let i = 0; i < 180; i++) passo(1, t0 + i * 16.67);
  }

  function medir() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    C = W < 720 ? 11 : 12;
    fs = Math.round(C * 0.95);
    cols = Math.ceil(W / C) + 1;
    rows = Math.ceil(H / C) + 1;
    // só a cena ativa mexe no canvas (as cenas compartilham o mesmo elemento)
    if (ativo) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  // rajada de vento: um anel que se abre a partir do clique, espalha os bandos por onde passa,
  // assusta as aves grandes e chama o gavião
  const ALCANCE_RAJADA = 280;
  function rajada(x, y) {
    for (let a = 0; a < TAU; a += TAU / 12) depositar(x + Math.cos(a) * C, y + Math.sin(a) * C, 0.7);
    depositar(x, y, 1.2);
    rajadas.push({ x, y, idade: 0, atingidos: new Set() });
    const agora = performance.now();
    for (const k of gavioes) k.curioso = { x, y, ate: agora + 3500 };
  }

  function atualizarRajadas(dt) {
    for (let i = rajadas.length - 1; i >= 0; i--) {
      const g = rajadas[i];
      g.idade += dt;
      const f = Math.min(1, g.idade / 55);
      const R = ALCANCE_RAJADA * (1 - Math.pow(1 - f, 3));
      const forca = 1 - f;
      if (quadroN % 2 === 0) {
        const n = Math.max(10, Math.floor((TAU * R) / (C * 1.2)));
        for (let j = 0; j < n; j++) {
          const a = (j / n) * TAU + g.idade * 0.01;
          depositar(g.x + Math.cos(a) * R, g.y + Math.sin(a) * R, 0.05 + 0.3 * forca);
        }
      }
      for (const p of pequenas) {
        if (!p.vivo || g.atingidos.has(p)) continue;
        const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
        if (d > R) continue;
        g.atingidos.add(p);
        if (d > 0.1) { const fz = (1 - d / (ALCANCE_RAJADA + 20)) * 4.5; p.vx += (dx / d) * fz; p.vy += (dy / d) * fz; }
        p.alarme = 1;
      }
      for (const k of garcas.concat(casais.map(c => c.lider))) {
        if (g.atingidos.has(k) || Math.hypot(k.x - g.x, k.y - g.y) > R) continue;
        g.atingidos.add(k);
        k.susto = 1; k.fuga = Math.atan2(k.y - g.y, k.x - g.x);
      }
      if (f >= 1) rajadas.splice(i, 1);
    }
  }

  // ---------- API ----------
  function iniciar(el, comecarAtivo = true) {
    canvas = el;
    ctx = canvas.getContext('2d');
    root = document.documentElement;
    reduzir = matchMedia('(prefers-reduced-motion: reduce)');
    ativo = comecarAtivo;
    lerCores();
    medir();
    prepararGrade();
    popular();
    if (reduzir.matches) assentar();

    addEventListener('pointermove', e => {
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.ativo = e.pointerType !== 'touch';
    }, { passive: true });
    document.addEventListener('pointerleave', () => { mouse.ativo = false; });
    addEventListener('blur', () => { mouse.ativo = false; });

    canvas.addEventListener('pointerdown', e => {
      if (!ativo) return;
      rajada(e.clientX, e.clientY);
      redesenhar();
    });

    let tm;
    addEventListener('resize', () => {
      clearTimeout(tm);
      tm = setTimeout(() => {
        medir(); prepararGrade(); popular();
        if (reduzir.matches) assentar();
        talvezIniciar();
      }, 150);
    });
    document.addEventListener('visibilitychange', () => { visivel = !document.hidden; talvezIniciar(); });
    reduzir.addEventListener('change', talvezIniciar);
    if (document.fonts) document.fonts.ready.then(() => { limparSelos(); redesenhar(); });

    talvezIniciar();
  }

  window.Dossel = {
    iniciar,
    ativar(v) {
      ativo = v;
      if (v) { lerCores(); medir(); prepararGrade(); popular(); if (reduzir.matches) assentar(); }
      talvezIniciar();
    },
    atualizarCores() { lerCores(); prepararGrade(); redesenhar(); },
    pausar(v) { pausado = v; talvezIniciar(); },
    bolhas(x, y) { rajada(x, y); redesenhar(); },  };
})();
