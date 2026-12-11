/*
 * Oceano visto de cima, em ASCII: o fundo do tema Oceano.
 *
 * Inspirado no estilo de github.com/stackedlol/ascii-sharks (MIT), com implementação própria:
 *   1. uma grade de células, como papel quadriculado debaixo d'água;
 *   2. um rastro que se espalha pelas células por onde algo nada, acendendo-as na cor do tema;
 *   3. cardumes de peixes desenhados como traços, um por célula, que brilham em curvas fechadas;
 *   4. tubarões rasterizados célula a célula: blocos sombreados pela luz e caracteres mais densos na sombra,
 *      com uma espinha que ondula enquanto nadam;
 *   5. baleia, polvo, águas-vivas e caranguejos, em oceano-especies.js, sobre a mesma grade;
 *   6. a água em si: a luz do sol dançando no fundo (cáusticas), neve marinha levada pela corrente
 *      e a sombra de cada bicho no fundo, mais longe quanto mais raso ele nada.
 *
 * Os cardumes, o polvo e as águas-vivas têm uma casa, um canto do mar escolhido longe dos outros, e
 * mudam de casa de tempos em tempos. A baleia e os tubarões não: atravessam a tela de uma borda à
 * outra, saem e voltam depois por outro lado. Todos desviam uns dos outros olhando à frente, menos
 * da baleia, que nada no fundo e por baixo de todos.
 *
 * Os tubarões alternam batidas de cauda e planeio, fazem curvas com inércia e caçam em duas fases:
 * aproximação e bote. O alarme corre pelo cardume e todos fogem juntos. Peixes comidos voltam depois,
 * entrando pelas bordas. O cursor também assusta os peixes e deixa rastro; um clique faz um respingo
 * que espalha o cardume e chama a atenção dos tubarões.
 *
 * Uso: Oceano.iniciar(canvas, ativo); Oceano.ativar(true|false); Oceano.atualizarCores();
 *      Oceano.pausar(true|false); Oceano.bolhas(x, y)  // respingo
 */
(() => {
  'use strict';

  const FONTE = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const difAng = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const hash = (a, b, c) => {
    let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  // pele: caracteres esparsos na luz, densos na sombra
  const PELE = ':;t%SX8#@';
  const BORDA = ".',`";
  const NADADEIRA = '%;tS:';
  const CRISTA = '@8%';

  let canvas, ctx, root, reduzir;
  let W = 0, H = 0, dpr = 1, C = 14, fs = 13, cols = 0, rows = 0;
  let cores = {};
  let grade = null;
  let rastro = null, rastroTmp = null;
  let peixes = [], escolas = [], tubaroes = [];
  let mouse = { x: -1e4, y: -1e4, ativo: false, px: null, py: null };
  let pausado = false, visivel = true, loop = false, ultimo = 0, ativo = true, quadroN = 0;
  let fauna = null, alturaPagina = 0;
  // luz do sol na água, neve marinha e ondas dos cliques
  let causticas = null, particulas = [], ondas = [];
  // enquanto não for null, pintar() só anota as células em vez de desenhar (para as sombras)
  let coletor = null;
  // células de pele já desenhadas, guardadas numa folha só: copiar é bem mais barato que escrever o texto de novo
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
      // a cor de destaque só aparece no rastro e no brilho dos peixes
      destaque: s.getPropertyValue('--destaque-rgb').trim() || s.getPropertyValue('--signal-rgb').trim(),
      escuro: root.dataset.theme === 'dark',
    };
    cores.paperRgb = hexParaRgb(cores.paper);
  }

  function prepararGrade() {
    limparSelos(); // cores ou tamanho da célula podem ter mudado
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

  // ---------- água: luz do sol, neve marinha e ondas ----------
  // Cáusticas: a luz que atravessa a superfície ondulada forma uma rede de linhas claras que
  // dança no fundo. Duas ondas que se deformam uma à outra; as linhas ficam onde a soma passa
  // perto de zero. Calculada a cada dois quadros e guardada em 4 níveis por célula.
  function atualizarCausticas(t) {
    if (!causticas || causticas.length !== cols * rows) causticas = new Uint8Array(cols * rows);
    const k = t * 0.00042;
    for (let r = 0; r < rows; r++) {
      const y = r * C;
      const dy = Math.sin(y * 0.021 - k * 0.7) * 1.7;
      for (let c = 0; c < cols; c++) {
        const x = c * C;
        const n = Math.sin(x * 0.026 + k + dy) + Math.sin(y * 0.03 - k * 0.8 + Math.sin(x * 0.019 + k * 0.6) * 1.7);
        const v = 1 - Math.abs(n) * 1.5;
        causticas[r * cols + c] = v <= 0.45 ? 0 : Math.min(4, Math.ceil((v - 0.45) * 7.5));
      }
    }
  }

  function desenharCausticas() {
    if (!causticas) return;
    for (let nivel = 1; nivel <= 4; nivel++) {
      const q = nivel / 4;
      // no claro a luz clareia a célula; no escuro ela acende de leve
      ctx.beginPath();
      for (let i = 0; i < causticas.length; i++) {
        if (causticas[i] !== nivel) continue;
        const c = i % cols, r = (i / cols) | 0;
        ctx.rect(c * C + 1, r * C + 1, C - 1, C - 1);
      }
      ctx.fillStyle = cores.escuro ? `rgba(${cores.glyph}, ${q * 0.028})` : `rgba(255, 255, 255, ${q * 0.5})`;
      ctx.fill();
      // e o ponto do meio da célula cresce, como um brilho
      const tam = 1 + q * 0.8;
      ctx.beginPath();
      for (let i = 0; i < causticas.length; i++) {
        if (causticas[i] !== nivel) continue;
        const c = i % cols, r = (i / cols) | 0;
        ctx.rect(c * C + C / 2 - tam / 2, r * C + C / 2 - tam / 2, tam, tam);
      }
      ctx.fillStyle = `rgba(${cores.glyph}, ${(cores.escuro ? 0.09 : 0.1) + q * 0.08})`;
      ctx.fill();
    }
  }

  // neve marinha: partículas que a corrente leva devagar e que os bichos empurram ao passar
  function novasParticulas() {
    particulas = [];
    const n = Math.round((W * H) / (W < 720 ? 16000 : 20000));
    for (let i = 0; i < n; i++) particulas.push({ x: rnd(0, W), y: rnd(0, H), z: rnd(0.35, 1), fase: rnd(0, TAU) });
  }

  function atualizarParticulas(dt, t) {
    for (const p of particulas) {
      // corrente: um campo suave que muda com o tempo
      const a = Math.sin(p.x * 0.004 + t * 0.00011) * 1.6 + Math.cos(p.y * 0.005 - t * 0.00009) * 1.4 + p.fase * 0.15;
      let vx = Math.cos(a) * 0.13 * p.z, vy = Math.sin(a) * 0.13 * p.z + 0.02;
      for (const c of corpos) {
        const dx = p.x - c.x, dy = p.y - c.y;
        if (Math.abs(dx) > c.R || Math.abs(dy) > c.R) continue;
        const d = Math.hypot(dx, dy);
        if (d < c.R && d > 0.1) { const f = (1 - d / c.R) * 0.9; vx += (dx / d) * f; vy += (dy / d) * f; }
      }
      if (mouse.ativo) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < 70 && d > 0.1) { const f = (1 - d / 70) * 1.2; vx += (dx / d) * f; vy += (dy / d) * f; }
      }
      p.x += vx * dt; p.y += vy * dt;
      if (p.x < -10) p.x += W + 20; else if (p.x > W + 10) p.x -= W + 20;
      if (p.y < -10) p.y += H + 20; else if (p.y > H + 10) p.y -= H + 20;
    }
  }

  function desenharParticulas(t) {
    for (const p of particulas) {
      const c = Math.floor(p.x / C), r = Math.floor(p.y / C);
      // piscam devagar, como algo que vira contra a luz
      const brilho = 0.55 + 0.45 * Math.sin(t * 0.0012 + p.fase * 3);
      ctx.fillStyle = `rgba(${cores.glyph}, ${(cores.escuro ? 0.22 : 0.26) * p.z * (0.5 + brilho * 0.5)})`;
      ctx.fillText(p.z > 0.8 ? '·' : p.z > 0.55 ? '.' : '`', c * C + C / 2, r * C + C / 2 + 0.5);
    }
  }

  // ondas de um clique: dois anéis que se abrem e somem
  function atualizarOndas(dt) {
    for (let i = ondas.length - 1; i >= 0; i--) {
      ondas[i].idade += dt;
      if (ondas[i].idade > 80) ondas.splice(i, 1);
    }
  }

  function desenharOndas() {
    for (const o of ondas) {
      for (let anel = 0; anel < 2; anel++) {
        const raio = (o.idade - anel * 9) * 3.1;
        if (raio <= C) continue;
        const f = clamp(o.idade / 80, 0, 1), a = (1 - f) * (1 - f) * (anel ? 0.65 : 1);
        const passos = Math.ceil((TAU * raio) / (C * 0.7));
        const vistas = new Set();
        ctx.fillStyle = `rgba(${cores.destaque}, ${a * 0.22})`;
        ctx.beginPath();
        const pontos = [];
        for (let i = 0; i < passos; i++) {
          const ang = (i / passos) * TAU;
          const c = Math.floor((o.x + Math.cos(ang) * raio) / C), r = Math.floor((o.y + Math.sin(ang) * raio) / C);
          const chave = r * 4096 + c;
          if (vistas.has(chave)) continue;
          vistas.add(chave);
          ctx.rect(c * C + 1, r * C + 1, C - 1, C - 1);
          pontos.push(c, r);
        }
        ctx.fill();
        ctx.fillStyle = `rgba(${cores.destaque}, ${a * 0.85})`;
        for (let i = 0; i < pontos.length; i += 2) ctx.fillText(anel ? '·' : 'o', pontos[i] * C + C / 2, pontos[i + 1] * C + C / 2 + 0.5);
      }
    }
  }

  // ---------- espaço: cada bicho tem seu canto do mar ----------
  // Cada bicho grande, e cada cardume, recebe uma casa: um ponto escolhido o mais longe possível das
  // outras. Ele passeia em volta dela e, de tempos em tempos, muda para o canto mais vazio. A cada
  // quadro os corpos registram onde estão, e todos desviam uns dos outros e das bordas olhando à frente.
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

  function mudarCasa(casa, t) {
    if (!casa || t < casa.troca) return;
    const p = pontoLivre(casa.R, casa);
    casa.x = p.x; casa.y = p.y;
    casa.troca = t + rnd(25000, 45000);
  }

  // direção a seguir: a que o bicho quer, corrigida pelas bordas, pelos vizinhos e pela casa
  function rumo(dono, casa, x, y, quer, alcance, raio, opc = {}) {
    const peso = opc.peso ?? 1;
    let vx = Math.cos(quer), vy = Math.sin(quer);
    const ax = x + Math.cos(quer) * alcance, ay = y + Math.sin(quer) * alcance;
    if (opc.bordas !== false) {
      const m = raio * 0.8;
      const parede = p => (p < m ? Math.min(3, (m - p) / m) : 0);
      vx += (parede(ax) - parede(W - ax)) * 2.2 + (parede(x) - parede(W - x)) * 1.5;
      vy += (parede(ay) - parede(H - ay)) * 2.2 + (parede(y) - parede(H - y)) * 1.5;
    }
    for (const c of corpos) {
      // a baleia nada no fundo: os outros passam por cima dela em vez de desviar
      if (c.dono === dono || c.fundo) continue;
      const lim = c.R + raio;
      let dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy);
      if (d < lim && d > 0.1) { const f = (1 - d / lim) * 2.2 * peso; vx += (dx / d) * f; vy += (dy / d) * f; }
      dx = ax - c.x; dy = ay - c.y; d = Math.hypot(dx, dy);
      if (d < lim && d > 0.1) { const f = (1 - d / lim) * 1.4 * peso; vx += (dx / d) * f; vy += (dy / d) * f; }
    }
    // a casa só puxa quando o bicho se afasta demais dela
    if (casa) {
      const dx = casa.x - x, dy = casa.y - y, d = Math.hypot(dx, dy);
      const zona = Math.min(W, H) * 0.18 + casa.R * 0.5;
      if (d > zona) { const f = Math.min(1.2, (d - zona) / zona); vx += (dx / d) * f; vy += (dy / d) * f; }
    }
    return Math.atan2(vy, vx);
  }

  function juntarCorpos() {
    corpos = [];
    for (const k of tubaroes) if (!k.ausente) for (const i of [1, 7, 13]) corpos.push({ dono: k, x: k.nos[i].x, y: k.nos[i].y, R: k.L * 0.16 });
    fauna.corpos(corpos);
  }

  // ---------- travessias: os bichos grandes cruzam a tela e saem ----------
  // A baleia e os tubarões não moram na tela: entram por uma borda, atravessam com curvas largas e
  // saem pela outra. Ficam um tempo fora e voltam por outro lado. Assim ninguém fica encurralado
  // entre as bordas e os vizinhos, que era o que fazia os corpos se enrolarem.
  function sortearRota(L) {
    // em tela larga, quase sempre na horizontal; em tela alta, quase sempre na vertical
    const horizontal = Math.random() < W / (W + H) + 0.1;
    const fora = 24;
    if (horizontal) {
      const daEsquerda = Math.random() < 0.5;
      return { ex: daEsquerda ? -fora : W + fora, ey: rnd(H * 0.12, H * 0.88), sx: daEsquerda ? W + L : -L, sy: rnd(H * 0.12, H * 0.88) };
    }
    const deCima = Math.random() < 0.5;
    return { ex: rnd(W * 0.12, W * 0.88), ey: deCima ? -fora : H + fora, sx: rnd(W * 0.12, W * 0.88), sy: deCima ? H + L : -L };
  }

  const grandes = () => tubaroes.concat(fauna.nadadores());

  // põe o bicho no começo de uma rota (ou no meio dela, ao abrir a página), com o corpo reto atrás
  // da cabeça; entre algumas rotas sorteadas, fica com a que passa mais longe dos outros
  function entrar(k, noMeio) {
    let melhor = null, nota = -Infinity;
    for (let i = 0; i < 10; i++) {
      const r = sortearRota(k.L);
      const f = noMeio ? rnd(0.3, 0.5) : 0;
      const x = r.ex + (r.sx - r.ex) * f, y = r.ey + (r.sy - r.ey) * f;
      let folga = Infinity;
      for (const o of grandes()) {
        if (o === k || o.ausente || !o.nos) continue;
        for (let j = 0; j < o.K; j += 3) folga = Math.min(folga, Math.hypot(o.nos[j].x - x, o.nos[j].y - y));
      }
      if (folga > nota) { nota = folga; melhor = { r, x, y }; }
    }
    const { r, x, y } = melhor;
    const dir = Math.atan2(r.sy - r.ey, r.sx - r.ex);
    for (let i = 0; i < k.K; i++) { k.nos[i].x = x - Math.cos(dir) * k.seg * i; k.nos[i].y = y - Math.sin(dir) * k.seg * i; }
    k.dir = dir; k.giro = 0;
    k.alvo = { x: r.sx, y: r.sy };
    k.ausente = 0; k.entrou = false; k.entrada = performance.now();
  }

  function naTela(k) {
    for (const n of k.nos) if (n.x > -C && n.x < W + C && n.y > -C && n.y < H + C) return true;
    return false;
  }

  // depois de entrar, quando o corpo inteiro sai da tela, o bicho some por um tempo
  function conferirSaida(k, t, espera) {
    if (!k.entrou) {
      if (naTela(k)) k.entrou = true;
      else if (t - k.entrada > 20000) entrar(k, false); // não conseguiu entrar: tenta outra rota
      return false;
    }
    if (naTela(k)) return false;
    k.ausente = t + rnd(espera[0], espera[1]);
    k.entrou = false;
    return true;
  }

  // rumo da travessia: para o ponto de saída, com um passeio leve
  function rumoDaRota(k, x, y, amplitude) {
    return Math.atan2(k.alvo.y - y, k.alvo.x - x) + Math.sin(k.vagar) * amplitude + Math.sin(k.vagar * 0.41 + 1) * amplitude * 0.5;
  }

  // ---------- população ----------
  function novaEscola(entrandoPelaBorda) {
    const tam = Math.round(rnd(12, 24) * (W < 720 ? 0.6 : 1));
    const e = { id: Math.floor(Math.random() * 1000), vel: rnd(1.0, 1.5), alinha: rnd(1.2, 2.6), coesao: rnd(0.7, 1.4), giro: Math.random() < 0.25 ? (Math.random() < 0.5 ? 1 : -1) : 0 };
    e.casa = reservar(W < 720 ? 50 : 80, e);
    let x, y, ang;
    if (entrandoPelaBorda) {
      // entra pela borda mais perto da casa nova
      const bordas = [[-30, e.casa.y, e.casa.x], [W + 30, e.casa.y, W - e.casa.x], [e.casa.x, -30, e.casa.y], [e.casa.x, H + 30, H - e.casa.y]];
      bordas.sort((a, b) => a[2] - b[2]);
      [x, y] = bordas[0];
      ang = Math.atan2(e.casa.y - y, e.casa.x - x) + rnd(-0.3, 0.3);
    } else {
      x = e.casa.x; y = e.casa.y; ang = rnd(0, TAU);
    }
    escolas.push(e);
    for (let i = 0; i < tam; i++) {
      peixes.push({
        x: x + rnd(-40, 40), y: y + rnd(-30, 30),
        vx: Math.cos(ang) * e.vel, vy: Math.sin(ang) * e.vel,
        escola: e, alarme: 0, curva: 0, ang, vivo: true, volta: 0,
        tom: rnd(0.55, 1),
      });
    }
  }

  // corpo com espinha: tubarões e baleia
  function novoNadador(L, x, y, dir) {
    const K = 20;
    const seg = L / (K - 1);
    const nos = [];
    for (let i = 0; i < K; i++) nos.push({ x: x - Math.cos(dir) * seg * i, y: y - Math.sin(dir) * seg * i });
    return { L, K, seg, nos, dir, vel: 0.8, fase: Math.random() * TAU };
  }

  function novoTubarao(fator) {
    const L = (W < 720 ? 230 : clamp(W * 0.3, 300, 460)) * fator;
    const k = Object.assign(novoNadador(L, 0, 0, 0), {
      fome: rnd(0.2, 0.6), curioso: null, vagar: Math.random() * 100,
      giro: 0, esforco: 0.4, ritmo: rnd(60, 200), planando: false, descanso: 0, bote: false,
    });
    entrar(k, true);
    return k;
  }

  // a espinha segue a cabeça
  function seguirEspinha(k) {
    for (let i = 1; i < k.K; i++) {
      const a = k.nos[i - 1], b = k.nos[i];
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
      b.x = a.x - (dx / d) * k.seg; b.y = a.y - (dy / d) * k.seg;
    }
  }

  function popular() {
    peixes = []; escolas = []; tubaroes = []; casas = []; corpos = [];
    // os maiores escolhem o lugar primeiro: baleia, polvo e águas-vivas, depois tubarões e cardumes
    fauna.popular();
    tubaroes.push(novoTubarao(1));
    if (W >= 720) tubaroes.push(novoTubarao(0.72));
    const n = W < 720 ? 3 : W < 1100 ? 4 : 5;
    for (let i = 0; i < n; i++) novaEscola(false);
    rastro = new Float32Array(cols * rows);
    rastroTmp = new Float32Array(cols * rows);
    causticas = null; ondas = [];
    novasParticulas();
  }

  // ---------- peixes ----------
  function atualizarPeixes(dt, t) {
    // por escola: centro, velocidade média e alarme
    const soma = new Map();
    for (const p of peixes) {
      if (!p.vivo) continue;
      let s = soma.get(p.escola);
      if (!s) { s = { x: 0, y: 0, vx: 0, vy: 0, n: 0, alarme: 0 }; soma.set(p.escola, s); }
      s.x += p.x; s.y += p.y; s.vx += p.vx; s.vy += p.vy; s.n++; s.alarme = Math.max(s.alarme, p.alarme);
    }
    for (const s of soma.values()) { s.x /= s.n; s.y /= s.n; s.vx /= s.n; s.vy /= s.n; }
    // cada cardume volta para perto da sua casa e mantém distância dos outros cardumes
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

    const obstaculos = fauna.obstaculos();
    for (const p of peixes) {
      if (!p.vivo) continue;
      const e = p.escola, s = soma.get(e);
      let ax = 0, ay = 0;
      // alinhamento e coesão
      ax += (s.vx - p.vx) * 0.04 * e.alinha;
      ay += (s.vy - p.vy) * 0.04 * e.alinha;
      ax += (s.x - p.x) * 0.0007 * e.coesao;
      ay += (s.y - p.y) * 0.0007 * e.coesao;
      // cardume que gira em bola
      if (e.giro) { const dx = p.x - s.x, dy = p.y - s.y; ax += -dy * 0.0012 * e.giro; ay += dx * 0.0012 * e.giro; }
      // separação: cada peixe quer sua própria célula
      for (const q of peixes) {
        if (q === p || !q.vivo || q.escola !== e) continue;
        const dx = p.x - q.x, dy = p.y - q.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < C * C * 2.2 && d2 > 0.01) { const d = Math.sqrt(d2); ax += (dx / d) * 0.09; ay += (dy / d) * 0.09; }
      }
      ax += s.px; ay += s.py;
      // passeio
      ax += Math.cos(t * 0.0007 + e.id * 2.1) * 0.012;
      ay += Math.sin(t * 0.0009 + e.id * 1.7) * 0.012;

      // medo: tubarões e cursor
      let medo = 0;
      for (const k of tubaroes) {
        if (k.ausente) continue;
        for (let j = 0; j < k.K; j += 5) {
          const n = k.nos[j];
          const dx = p.x - n.x, dy = p.y - n.y, d = Math.hypot(dx, dy), R = k.L * 0.45;
          if (d < R && d > 0.1) {
            const f = 1 - d / R;
            // foge para o lado do caminho do tubarão (efeito fonte)
            const lx = -Math.sin(k.dir), ly = Math.cos(k.dir);
            const lado = dx * lx + dy * ly >= 0 ? 1 : -1;
            ax += ((dx / d) * 0.6 + lx * lado * 0.5) * f;
            ay += ((dy / d) * 0.6 + ly * lado * 0.5) * f;
            medo = Math.max(medo, f);
          }
        }
      }
      // os outros animais são contornados sem pânico
      for (const o of obstaculos) {
        const dx = p.x - o.x, dy = p.y - o.y;
        if (Math.abs(dx) >= o.R || Math.abs(dy) >= o.R) continue;
        const d = Math.hypot(dx, dy);
        if (d < o.R && d > 0.1) { const f = (1 - d / o.R) * o.f; ax += (dx / d) * f; ay += (dy / d) * f; }
      }
      if (mouse.ativo) {
        const dx = p.x - mouse.x, dy = p.y - mouse.y, d = Math.hypot(dx, dy);
        if (d < 120 && d > 0.1) { const f = 1 - d / 120; ax += (dx / d) * 0.7 * f; ay += (dy / d) * 0.7 * f; medo = Math.max(medo, f); }
      }
      // o alarme corre pelo cardume
      p.alarme = Math.max(p.alarme * Math.pow(0.97, dt), medo, s.alarme * 0.82);

      // bordas: volta para dentro com suavidade
      const m = 50;
      if (p.x < m) ax += (m - p.x) * 0.004;
      if (p.x > W - m) ax -= (p.x - (W - m)) * 0.004;
      if (p.y < m) ay += (m - p.y) * 0.004;
      if (p.y > H - m) ay -= (p.y - (H - m)) * 0.004;

      p.vx += ax * dt; p.vy += ay * dt;
      const v = Math.hypot(p.vx, p.vy) || 1;
      const vMax = e.vel * (1.6 + p.alarme * 1.8), vMin = e.vel * 0.55;
      const k = v > vMax ? vMax / v : v < vMin ? vMin / v : 1;
      p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt;

      const ang = Math.atan2(p.vy, p.vx);
      p.curva = p.curva * 0.85 + (Math.abs(difAng(p.ang, ang)) / Math.max(dt, 0.2)) * 0.15;
      p.ang = ang;
      if (quadroN % 3 === 0) depositar(p.x, p.y, 0.04 + p.alarme * 0.08);
    }

    // peixes comidos voltam em uma nova escola, entrando pelas bordas
    const mortos = peixes.filter(p => !p.vivo);
    if (mortos.length >= 12 && mortos.every(p => t > p.volta)) {
      peixes = peixes.filter(p => p.vivo);
      novaEscola(true);
    }
    escolas = escolas.filter(e => peixes.some(p => p.escola === e));
    casas = casas.filter(c => !c.dono || !('alinha' in c.dono) || escolas.includes(c.dono));
  }

  // ---------- tubarões ----------
  function atualizarTubaroes(dt, t) {
    for (const k of tubaroes) {
      if (k.ausente) { if (t < k.ausente) continue; entrar(k, false); }
      const cab = k.nos[0];
      k.fome = Math.min(1, k.fome + 0.0006 * dt);
      k.vagar += 0.006 * dt;
      // travessia: segue para o ponto de saída, com curvas largas e lentas
      let alvoDir = rumoDaRota(k, cab.x, cab.y, 0.35);
      let vel = 0.72 * (W < 720 ? 0.8 : 1), esforco = 0.45, giroMax = 0.018, peso = 1;
      k.bote = false;

      // ritmo de cruzeiro: algumas batidas de cauda e depois um planeio
      k.ritmo -= dt;
      if (k.ritmo <= 0) { k.planando = !k.planando; k.ritmo = k.planando ? rnd(50, 110) : rnd(120, 260); }
      if (k.planando) { esforco = 0.06; vel *= 0.82; }
      // depois de um bote, nada devagar por um tempo
      if (k.descanso > 0) { k.descanso -= dt; vel *= 0.6; esforco = 0.12; }

      if (k.curioso && t < k.curioso.ate) {
        // curiosidade: vai até o ponto do clique
        alvoDir = Math.atan2(k.curioso.y - cab.y, k.curioso.x - cab.x);
        vel *= 1.45; esforco = 0.8; giroMax = 0.03;
        if (Math.hypot(k.curioso.x - cab.x, k.curioso.y - cab.y) < 30) k.curioso = null;
      } else if (k.fome > 0.55 && k.descanso <= 0) {
        // caça: prefere peixes afastados do cardume, que confundem menos
        let melhor = null, nota = Infinity;
        for (const p of peixes) {
          if (!p.vivo) continue;
          const d = Math.hypot(p.x - cab.x, p.y - cab.y);
          if (d > k.L * 1.8) continue;
          let viz = 0;
          for (const q of peixes) if (q !== p && q.vivo && Math.abs(q.x - p.x) < 40 && Math.abs(q.y - p.y) < 40) viz++;
          const n = d + viz * 18;
          if (n < nota) { nota = n; melhor = p; }
        }
        if (melhor) {
          // aproxima com calma e, perto da presa, dá o bote
          const d = Math.hypot(melhor.x - cab.x, melhor.y - cab.y);
          k.bote = d < k.L * 0.55;
          alvoDir = Math.atan2(melhor.y + melhor.vy * 20 - cab.y, melhor.x + melhor.vx * 20 - cab.x);
          peso = 0.5;
          vel = 0.72 * (W < 720 ? 0.8 : 1) * (k.bote ? 2.8 : 1.5);
          esforco = k.bote ? 1 : 0.7;
          giroMax = k.bote ? 0.045 : 0.028;
          if (d < k.L * 0.07 + 6) {
            melhor.vivo = false; melhor.volta = t + rnd(6000, 12000);
            k.fome = 0; k.descanso = rnd(100, 170); k.bote = false;
            for (let i = 0; i < 10; i++) depositar(cab.x + rnd(-C * 1.5, C * 1.5), cab.y + rnd(-C * 1.5, C * 1.5), 0.55);
          }
        }
      }
      // mantém distância do cursor
      if (mouse.ativo && Math.hypot(mouse.x - cab.x, mouse.y - cab.y) < 110) {
        alvoDir = Math.atan2(cab.y - mouse.y, cab.x - mouse.x); esforco = Math.max(esforco, 0.8); giroMax = 0.035;
      }
      // desvia dos outros bichos; as bordas não seguram ninguém, porque ele vai sair por elas.
      // Enquanto ainda está entrando, só segue a rota
      const livre = k.entrou ? rumo(k, null, cab.x, cab.y, alvoDir, k.L * 0.45, k.L * 0.28, { peso, bordas: false }) : alvoDir;

      // raio mínimo de curva, proporcional ao corpo: sem isso a cabeça gira num círculo
      // menor que o próprio tubarão e o corpo se enrola nele mesmo
      giroMax = Math.min(giroMax, Math.max(k.vel, 0.4) / (k.L * (k.bote ? 0.17 : 0.26)));

      // curva com inércia: a velocidade de giro muda aos poucos, e o corpo acompanha a cabeça
      const quer = clamp(difAng(k.dir, livre) * 0.06, -giroMax, giroMax);
      k.giro += (quer - k.giro) * Math.min(1, 0.08 * dt);
      k.dir += k.giro * dt;
      k.vel += (vel - k.vel) * (k.bote ? 0.06 : 0.025) * dt;
      k.esforco += (esforco - k.esforco) * 0.05 * dt;
      cab.x += Math.cos(k.dir) * k.vel * dt;
      cab.y += Math.sin(k.dir) * k.vel * dt;
      seguirEspinha(k);
      // a cauda bate mais rápido com esforço; no planeio quase para
      k.fase += (0.025 + k.esforco * 0.12) * dt;
      if (quadroN % 2 === 0) for (let i = 2; i < k.K; i += 3) depositar(k.nos[i].x, k.nos[i].y, 0.05 + k.esforco * 0.07);
      conferirSaida(k, t, [2500, 7000]);
    }
  }

  // ---------- desenho dos animais ----------
  // meia-largura vista de cima, em fração do comprimento (s: 0 focinho → 1 cauda)
  function meiaLargura(s) {
    if (s < 0.09) return 0.078 * Math.pow(Math.sin(((s / 0.09) * Math.PI) / 2), 0.8);
    if (s < 0.3) return 0.078 + 0.01 * suave(0.09, 0.3, s);
    if (s < 0.84) return 0.015 + 0.073 * Math.pow(1 - (s - 0.3) / 0.54, 1.25);
    const k = (s - 0.84) / 0.16;
    return 0.015 * (1 - k) + 0.007 * k;
  }
  // nadadeiras, vistas de cima: triângulos varridos para trás.
  // e = distância além da lateral do corpo, em fração do comprimento
  function naNadadeira(s, e, lat, k, lado) {
    // peitorais: grandes, a ponta fica bem atrás da raiz. A de dentro da curva se recolhe,
    // a de fora abre; no bote as duas se fecham junto ao corpo
    const abre = clamp(1 - (k.giro || 0) * lado * 18, 0.55, 1.25) * (k.bote ? 0.7 : 1);
    const ep = e / abre;
    if (ep < 0.2 && s > 0.2 + ep * 0.95 && s < 0.34 + ep * 0.75) return true;
    // pélvicas: pequenas, mais atrás
    if (e < 0.05 && s > 0.6 + e * 0.9 && s < 0.66 + e * 0.6) return true;
    // cauda: dois lobos curtos abrindo para os lados
    if (e < 0.05 && s > 0.94 + e * 0.4 && s < 1.03 + e * 0.6) return true;
    return false;
  }

  const TUBARAO = {
    onda: 0.045, margem: 0.34, uFim: 1.4, fim: 1.08,
    olhoS: 0.07, olhoAfasta: 0.55, olho: 'o',
    meiaLargura,
    nadadeira: naNadadeira,
    luzNadadeira: (d, hw, L) => 0.4 + clamp(1 - (d - hw) / (0.2 * L), 0, 1) * 0.25,
    marca(c, r, tipo, s, nn) {
      const crista = tipo === 1 && Math.abs(nn) < 0.16 && s > 0.28 && s < 0.5;
      return crista ? CRISTA[Math.floor(hash(c, r, 3) * CRISTA.length)] : undefined;
    },
  };

  function espinhaOndulada(k, onda) {
    const P = [];
    for (let i = 0; i < k.K; i++) {
      const s = i / (k.K - 1);
      const a = k.nos[Math.max(0, i - 1)], b = k.nos[Math.min(k.K - 1, i + 1)];
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      // quem tem esforço (tubarões) ondula conforme ele; a cabeça balança um pouco, ao contrário da cauda
      const forca = k.esforco !== undefined ? 0.3 + k.esforco * 0.95 : 0.6 + k.vel * 0.4;
      const amp = k.L * onda * (0.08 + Math.pow(s, 1.6)) * forca;
      const off = Math.sin(k.fase - s * TAU * 0.85) * amp;
      P.push({ x: k.nos[i].x + nx * off, y: k.nos[i].y + ny * off, nx, ny });
    }
    return P;
  }

  // devolve a posição, na folha, da célula com este bloco e este caractere (desenha na primeira vez)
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

  // uma célula de pele: bloco sombreado e caractere. tipo: 1 corpo, 2 borda, 3 nadadeira
  function pintar(c, r, tipo, luz, tick, ch) {
    if (coletor) { coletor.push(c, r, tipo, luz, tick, ch); return; }
    const cintila = hash(c, r, tick) * 0.12 - 0.06;
    const escuro = clamp(1 - luz + cintila, 0, 1);

    // bloco de fundo da célula
    // no claro, até o lado iluminado tem um mínimo de preenchimento, para a silhueta não ficar furada
    const aBloco = cores.escuro ? 0.08 + luz * 0.4 : 0.1 + escuro * 0.3;

    // caractere
    if (!ch) {
      if (tipo === 1) ch = PELE[Math.floor(escuro * (PELE.length - 0.01))];
      else if (tipo === 2) ch = BORDA[Math.floor(hash(c, r, 5) * BORDA.length)];
      else ch = NADADEIRA[Math.floor(hash(c, r, 9) * NADADEIRA.length)];
    }

    const raro = tipo === 1 && hash(c, r, tick >> 2) > 0.985;
    const aTexto = raro ? 0.95 : cores.escuro ? 0.55 + luz * 0.4 : tipo === 2 ? 0.3 : 0.32 + escuro * 0.58;
    const i = selo(ch, tipo === 2 ? aBloco * 0.55 : tipo === 3 ? aBloco * 0.75 : aBloco, aTexto, raro);
    const porLinha = Math.floor(LADO_FOLHA / ladoSelo);
    ctx.drawImage(folha, (i % porLinha) * ladoSelo, Math.floor(i / porLinha) * ladoSelo, ladoSelo, ladoSelo, c * C, r * C, C, C);
  }

  // anota as células do corpo (para a sombra) e devolve a lista, sem desenhar
  function coletar(fn) {
    const lista = [];
    coletor = lista;
    try { fn(); } finally { coletor = null; }
    return lista;
  }
  function pintarLista(l) {
    for (let i = 0; i < l.length; i += 6) pintar(l[i], l[i + 1], l[i + 2], l[i + 3], l[i + 4], l[i + 5]);
  }

  // sombra no fundo do mar: o mesmo contorno, deslocado para baixo e para a direita (a luz vem
  // do alto à esquerda). Quanto mais raso o bicho, mais longe a sombra cai.
  function sombra(l, dx, dy, forca) {
    if (!l || !l.length || forca <= 0) return;
    const corpo = new Set();
    for (let i = 0; i < l.length; i += 6) corpo.add(l[i + 1] * 4096 + l[i]);
    ctx.beginPath();
    for (let i = 0; i < l.length; i += 6) {
      const c = l[i] + dx, r = l[i + 1] + dy;
      if (corpo.has(r * 4096 + c)) continue;
      ctx.rect(c * C + 1, r * C + 1, C - 1, C - 1);
    }
    ctx.fillStyle = cores.escuro ? `rgba(0, 0, 0, ${forca * 0.42})` : `rgba(${cores.glyph}, ${forca * 0.06})`;
    ctx.fill();
  }

  function desenharNadador(k, t, forma, lista) {
    const P = espinhaOndulada(k, forma.onda);
    if (lista) pintarLista(lista);
    else corpoNadador(k, t, forma, P);
    desenharOlhos(P, k.L, forma);
  }

  function corpoNadador(k, t, forma, P = espinhaOndulada(k, forma.onda)) {
    const L = k.L;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of P) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const marg = L * forma.margem;
    const c0 = Math.max(0, Math.floor((x0 - marg) / C)), c1 = Math.min(cols - 1, Math.ceil((x1 + marg) / C));
    const r0 = Math.max(0, Math.floor((y0 - marg) / C)), r1 = Math.min(rows - 1, Math.ceil((y1 + marg) / C));
    // luz vindo de cima e da esquerda
    const lx = -0.45, ly = -0.55, lz = 0.7;
    const tick = Math.floor(t / 140);
    const meio = C / 2;
    // além desta distância dos nós não há corpo nem nadadeira
    const alcance = marg + k.seg * forma.uFim;

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const px = c * C + meio, py = r * C + meio;
        // longe do animal: pula de uma vez as células que certamente estão vazias
        let perto = Infinity;
        for (let j = P.length - 1; j >= 0; j -= 2) {
          const d2 = (px - P[j].x) * (px - P[j].x) + (py - P[j].y) * (py - P[j].y);
          if (d2 < perto) perto = d2;
        }
        if (perto > alcance * alcance) { c += Math.floor((Math.sqrt(perto) - alcance) / C); continue; }
        // ponto mais próximo da espinha
        let melhor = Infinity, sMelhor = 0, lado = 0, nxM = 0, nyM = 0;
        for (let j = 0; j < P.length - 1; j++) {
          const a = P[j], b = P[j + 1];
          const ex = b.x - a.x, ey = b.y - a.y, l2 = ex * ex + ey * ey || 1;
          let u = ((px - a.x) * ex + (py - a.y) * ey) / l2;
          u = clamp(u, j === 0 ? -0.6 : 0, j === P.length - 2 ? forma.uFim : 1);
          const qx = a.x + ex * u, qy = a.y + ey * u;
          const d2 = (px - qx) * (px - qx) + (py - qy) * (py - qy);
          if (d2 < melhor) {
            melhor = d2;
            sMelhor = (j + u) / (P.length - 1);
            lado = ex * (py - a.y) - ey * (px - a.x) >= 0 ? 1 : -1;
            nxM = a.nx; nyM = a.ny;
          }
        }
        const s = sMelhor;
        if (s < -0.02 || s > forma.fim) continue;
        const d = Math.sqrt(melhor);
        const hw = forma.meiaLargura(clamp(s, 0, 1)) * L;
        const n = d / Math.max(hw, 0.5);
        const e = (d - hw) / L;

        let tipo = 0; // 1 corpo, 2 borda, 3 nadadeira
        if (n <= 0.82 && s <= 1) tipo = 1;
        else if (n <= 1.08 && s <= 1) tipo = 2;
        else if (forma.nadadeira(s, Math.max(0, e), d / L, k, lado)) tipo = 3;
        else continue;

        // sombreamento: a seção do corpo tratada como um cilindro iluminado
        const nn = clamp(n, 0, 1) * lado;
        const sx = nxM * nn, sy = nyM * nn, sz = Math.sqrt(Math.max(0, 1 - nn * nn));
        let luz = tipo === 3 ? forma.luzNadadeira(d, hw, L, s, k) : clamp(sx * lx + sy * ly + sz * lz, 0, 1);
        if (tipo !== 3 && forma.luzExtra) luz = clamp(luz + forma.luzExtra(s, k), 0, 1);

        pintar(c, r, tipo, luz, tick, forma.marca(c, r, tipo, s, nn, hash));
      }
    }
  }

  function desenharOlhos(P, L, forma) {
    const meio = C / 2;
    const iO = Math.round(forma.olhoS * (P.length - 1));
    const o = P[iO], hwO = forma.meiaLargura(forma.olhoS) * L * forma.olhoAfasta;
    ctx.fillStyle = `rgb(${cores.signal})`;
    for (const lado of [1, -1]) {
      const c = Math.floor((o.x + o.nx * hwO * lado) / C), r = Math.floor((o.y + o.ny * hwO * lado) / C);
      ctx.fillText(forma.olho, c * C + meio, r * C + meio + 0.5);
    }
  }

  // ---------- desenho geral ----------
  function desenhar(t) {
    if (!grade.width || !grade.height) return; // janela ainda sem tamanho
    ctx.globalAlpha = 1;
    ctx.drawImage(grade, 0, 0, W, H);
    desenharCausticas();

    // células acesas pelo rastro, na cor de destaque
    const sig = cores.destaque;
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

    ctx.font = `600 ${fs}px ${FONTE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    desenharParticulas(t);

    // primeiro as sombras de todos, no fundo; depois os corpos, do mais fundo para o mais raso:
    // baleia, polvo, peixes, águas-vivas, tubarões
    const corposTub = tubaroes.map(k => (k.ausente ? [] : coletar(() => corpoNadador(k, t, TUBARAO))));
    fauna.rasterizar(t);
    fauna.sombras();
    for (const l of corposTub) sombra(l, 2, 3, 1);

    fauna.desenharFundo(t);
    fauna.desenharMeio(t);

    // peixes: um traço por célula, na direção em que nadam
    const meio = C / 2;
    for (const p of peixes) {
      if (!p.vivo) continue;
      let a = p.ang % Math.PI; if (a < 0) a += Math.PI;
      const ch = a < Math.PI / 8 || a > (Math.PI * 7) / 8 ? '-' : a < (Math.PI * 3) / 8 ? '\\' : a < (Math.PI * 5) / 8 ? '|' : '/';
      const c = Math.floor(p.x / C), r = Math.floor(p.y / C);
      const brilha = p.curva > 0.09;
      const forca = (cores.escuro ? 0.7 : 0.66) * p.tom + p.alarme * 0.25;
      // a cauda: um ponto apagado na célula de trás
      const v = Math.hypot(p.vx, p.vy) || 1;
      const cc = Math.floor((p.x - (p.vx / v) * C) / C), rc = Math.floor((p.y - (p.vy / v) * C) / C);
      if (cc !== c || rc !== r) {
        ctx.fillStyle = `rgba(${cores.glyph}, ${forca * 0.35})`;
        ctx.fillText('·', cc * C + meio, rc * C + meio + 0.5);
      }
      ctx.fillStyle = brilha ? `rgba(${sig}, 1)` : `rgba(${cores.glyph}, ${forca})`;
      ctx.fillText(brilha && p.curva > 0.18 ? '*' : ch, c * C + meio, r * C + meio + 0.5);
    }

    fauna.desenharFrente(t);
    tubaroes.forEach((k, i) => { if (!k.ausente) desenharNadador(k, t, TUBARAO, corposTub[i]); });
    desenharOndas();
    fauna.desenharCaranguejos(t);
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
    atualizarPeixes(dt, t);
    atualizarTubaroes(dt, t);
    fauna.atualizar(dt, t);
    atualizarRastro(dt);
    atualizarParticulas(dt, t);
    atualizarOndas(dt);
    if (quadroN % 2 === 0 || !causticas) atualizarCausticas(t);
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
    // só mexe no canvas enquanto está ativa
    if (ativo) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  // fim da página: os caranguejos do rodapé acompanham a rolagem
  function lerPagina() { alturaPagina = document.documentElement.scrollHeight; }

  function respingo(x, y) {
    for (let a = 0; a < TAU; a += TAU / 16) {
      depositar(x + Math.cos(a) * C * 1.5, y + Math.sin(a) * C * 1.5, 0.8);
      depositar(x + Math.cos(a) * C * 3, y + Math.sin(a) * C * 3, 0.4);
    }
    depositar(x, y, 1.2);
    ondas.push({ x, y, idade: 0 });
    for (const p of peixes) {
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
      if (d < 220 && d > 0.1) { const f = (1 - d / 220) * 4; p.vx += (dx / d) * f; p.vy += (dy / d) * f; p.alarme = 1; }
    }
    const agora = performance.now();
    for (const k of tubaroes) if (!k.ausente) k.curioso = { x, y, ate: agora + 3500 };
    fauna.respingo(x, y);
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
    lerPagina();
    prepararGrade();
    // o que oceano-especies.js enxerga do oceano
    fauna = window.OceanoEspecies({
      get ctx() { return ctx; }, get W() { return W; }, get H() { return H; },
      get C() { return C; }, get fs() { return fs; }, get cols() { return cols; }, get rows() { return rows; },
      get cores() { return cores; }, get mouse() { return mouse; }, get quadro() { return quadroN; },
      get chao() { return alturaPagina - scrollY; },
      fonte: FONTE, hash, depositar, pintar, novoNadador, seguirEspinha, desenharNadador, corpoNadador,
      coletar, pintarLista, sombra,
      reservar, pontoLivre, mudarCasa, rumo, entrar, conferirSaida, rumoDaRota,
    });
    popular();
    if (reduzir.matches) assentar();

    addEventListener('scroll', () => redesenhar(), { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(() => { lerPagina(); redesenhar(); }).observe(document.body);

    addEventListener('pointermove', e => {
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.ativo = e.pointerType !== 'touch';
    }, { passive: true });
    document.addEventListener('pointerleave', () => { mouse.ativo = false; });
    addEventListener('blur', () => { mouse.ativo = false; });

    canvas.addEventListener('pointerdown', e => {
      if (!ativo) return;
      respingo(e.clientX, e.clientY);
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

  window.Oceano = {
    iniciar,
    ativar(v) {
      ativo = v;
      if (v) { lerCores(); medir(); lerPagina(); prepararGrade(); popular(); if (reduzir.matches) assentar(); }
      talvezIniciar();
    },
    atualizarCores() { lerCores(); prepararGrade(); redesenhar(); },
    pausar(v) { pausado = v; talvezIniciar(); },
    bolhas(x, y) { respingo(x, y); redesenhar(); },
  };
})();
