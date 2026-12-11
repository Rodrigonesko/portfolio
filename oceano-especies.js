/*
 * Os outros moradores do tema Oceano: baleia, polvo, águas-vivas e os caranguejos do rodapé.
 *
 * Tudo é desenhado na mesma grade de células dos tubarões (oceano.js):
 *   - a baleia usa o mesmo rasterizador de espinha, com outro formato de corpo e sopro de água;
 *   - o polvo nada a jato, com oito braços que seguem o corpo, e solta tinta quando se assusta;
 *   - as águas-vivas pulsam e deixam os tentáculos para trás;
 *   - os caranguejos, em pixels cor de terracota como o mascote do Claude, andam de lado no fim da página.
 *
 * Uso (só pelo oceano.js): const fauna = OceanoEspecies(meio);
 */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const difAng = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const sortear = (s, h) => s[Math.min(s.length - 1, Math.floor(h * s.length))];

  // luz vindo de cima e da esquerda, igual à dos tubarões
  const LX = -0.45, LY = -0.55, LZ = 0.7;

  // ---------- formato da baleia (jubarte vista de cima) ----------
  const NADADEIRA_BALEIA = 0.23;
  // A baleia bate a cauda para cima e para baixo. Vista de cima, a nadadeira caudal encurta
  // (escorço) quando inclina e fica clara quando sobe, escura quando desce; o pedúnculo acompanha.
  const BALEIA = {
    onda: 0.007, margem: 0.36, uFim: 3, fim: 1.1,
    olhoS: 0.19, olhoAfasta: 0.78, olho: 'o',
    meiaLargura(s) {
      if (s < 0.14) return 0.085 * Math.pow(Math.sin(((s / 0.14) * Math.PI) / 2), 0.55);
      if (s < 0.34) return 0.085 + 0.025 * suave(0.14, 0.34, s);
      if (s < 0.9) return 0.016 + 0.094 * Math.pow(1 - (s - 0.34) / 0.56, 1.15);
      return 0.016 - 0.004 * clamp((s - 0.9) / 0.1, 0, 1);
    },
    nadadeira(s, e, lat, k) {
      // peitorais muito longas, que remam devagar no ritmo da cauda
      if (e < NADADEIRA_BALEIA) {
        const centro = 0.27 + e * (1.05 + 0.16 * Math.sin(k.batida * 0.5));
        const grossura = 0.008 + 0.042 * (1 - Math.pow(e / NADADEIRA_BALEIA, 2));
        if (Math.abs(s - centro) < grossura) return true;
      }
      // cauda larga, com o entalhe no meio, encurtada pela inclinação
      if (lat < 0.17) {
        const entalhe = lat < 0.028 ? 0.022 * (1 - lat / 0.028) : 0;
        const ini = 0.9 + lat * 0.48, fim = 0.992 + lat * 0.5 - entalhe;
        const escorco = 0.45 + 0.55 * Math.abs(Math.cos(k.batida));
        if (s > ini && s < ini + (fim - ini) * escorco) return true;
      }
      return false;
    },
    luzNadadeira(d, hw, L, s, k) {
      if (s > 0.86) return clamp(0.5 + 0.32 * Math.sin(k.batida), 0, 1);
      return 0.62 + clamp(1 - (d - hw) / (0.2 * L), 0, 1) * 0.24;
    },
    luzExtra(s, k) {
      if (s < 0.6) return 0;
      return 0.22 * Math.sin(k.batida - (s - 0.6) * 5) * suave(0.6, 0.95, s);
    },
    marca(c, r, tipo, s, nn, hash) {
      const h = hash(c, r, 11);
      if (tipo === 3) return h > 0.86 ? 'o' : undefined; // cracas nas nadadeiras
      if (tipo !== 1) return undefined;
      if (s < 0.2 && Math.abs(nn) < 0.13) return '#'; // quilha da cabeça
      if (s < 0.22 && h > 0.84) return 'o'; // calombos
      if (s > 0.63 && s < 0.71 && Math.abs(nn) < 0.22) return '@'; // dorsal
      return undefined;
    },
  };

  window.OceanoEspecies = function (meio) {
    const { depositar, pintar, hash } = meio;
    let baleias = [], polvos = [], aguas = [], caranguejos = [];
    let sopro = [], tinta = [];

    // =====================================================================
    // população
    // =====================================================================
    function popular() {
      const { W, H } = meio;
      const estreito = W < 720;
      sopro = []; tinta = [];

      // a baleia atravessa a tela (meio.entrar); os outros reservam seu canto do mar (meio.reservar)
      const Lb = estreito ? W * 0.95 : clamp(W * 0.5, 480, 680);
      const b = meio.novoNadador(Lb, 0, 0, 0);
      Object.assign(b, {
        vel: 0.4, vagar: Math.random() * 100, giro: 0, batida: rnd(0, TAU),
        // mergulho: prof 0 na superfície, 1 no fundo
        prof: 0.35, subindo: true, ciclo: rnd(300, 600),
        proximoSopro: performance.now() + rnd(2500, 6000), soprando: 0,
      });
      baleias = [b];
      meio.entrar(b, true);

      const Lp = estreito ? 160 : clamp(W * 0.19, 210, 290);
      const casaP = meio.reservar(Lp * 0.45);
      const polvo = novoPolvo(casaP.x, casaP.y, Lp);
      polvo.casa = casaP; casaP.dono = polvo;
      polvos = [polvo];

      const n = W < 1100 ? 2 : 3;
      aguas = [];
      for (let i = 0; i < n; i++) aguas.push(novaAgua(i));

      const nc = estreito ? 2 : W < 1100 ? 3 : 4;
      caranguejos = [];
      for (let i = 0; i < nc; i++) {
        caranguejos.push({
          x: (W * (i + 0.5)) / nc + rnd(-W / nc / 5, W / nc / 5),
          dir: Math.random() < 0.5 ? -1 : 1,
          vel: rnd(0.45, 0.85),
          andando: i % 2 === 0, ate: performance.now() + rnd(500, 3000),
          garras: 0, pulo: 0, passada: rnd(0, 4), pisca: rnd(1000, 5000),
          escala: i % 3 === 2 ? 0.8 : 1,
        });
      }
    }

    // =====================================================================
    // baleia
    // =====================================================================
    function atualizarBaleias(dt, t) {
      const { W, H } = meio;
      for (const k of baleias) {
        if (k.ausente) { if (t < k.ausente) continue; meio.entrar(k, false); }
        const cab = k.nos[0];
        k.vagar += 0.003 * dt;
        // atravessa a tela sem desviar de ninguém: nada no fundo, por baixo de todos
        const alvo = meio.rumoDaRota(k, cab.x, cab.y, 0.3);
        // curvas bem largas: raio mínimo de um terço do corpo, e o giro muda devagar
        const lim = Math.min(0.0065, k.vel / (k.L * 0.34));
        const quer = clamp(difAng(k.dir, alvo) * 0.03, -lim, lim);
        k.giro += (quer - k.giro) * Math.min(1, 0.03 * dt);
        k.dir += k.giro * dt;

        // mergulho: sobe para respirar, sopra algumas vezes e desce de novo
        k.ciclo -= dt;
        if (k.ciclo <= 0) {
          k.subindo = !k.subindo;
          k.ciclo = k.subindo ? rnd(600, 900) : rnd(900, 1500);
          if (k.subindo) k.proximoSopro = t + rnd(2500, 4000);
        }
        k.prof += ((k.subindo ? 0 : 1) - k.prof) * 0.006 * dt;
        k.vel += (0.34 + k.prof * 0.14 - k.vel) * 0.02 * dt;

        cab.x += Math.cos(k.dir) * k.vel * dt;
        cab.y += Math.sin(k.dir) * k.vel * dt;
        meio.seguirEspinha(k);
        k.batida += (0.026 + k.vel * 0.02) * dt;
        k.fase += 0.012 * dt;
        if (meio.quadro % 3 === 0) for (let i = 4; i < k.K; i += 4) depositar(k.nos[i].x, k.nos[i].y, 0.07 * (1 - k.prof * 0.75));

        // sopro: um jato curto saindo do alto da cabeça, só quando está na superfície
        if (k.prof < 0.2 && t > k.proximoSopro) { k.soprando = 34; k.proximoSopro = t + rnd(3500, 6000); }
        if (k.soprando > 0) {
          k.soprando -= dt;
          const o = k.nos[3];
          for (let i = 0; i < 2; i++) {
            const a = rnd(0, TAU), v = rnd(0.7, 3.4);
            sopro.push({ x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: rnd(55, 100), idade: 0 });
          }
          depositar(o.x, o.y, 0.25);
        }
        if (meio.conferirSaida(k, t, [6000, 14000])) k.soprando = 0;
      }
      for (let i = sopro.length - 1; i >= 0; i--) {
        const p = sopro[i];
        p.idade += dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.pow(0.96, dt); p.vy *= Math.pow(0.96, dt);
        if (p.idade > p.vida) sopro.splice(i, 1);
      }
    }

    function desenharSopro() {
      const { ctx, C, cores } = meio;
      for (const p of sopro) {
        const f = p.idade / p.vida;
        const c = Math.floor(p.x / C), r = Math.floor(p.y / C);
        ctx.fillStyle = `rgba(${cores.paperRgb}, ${(1 - f) * 0.85})`;
        ctx.fillRect(c * C + 1, r * C + 1, C - 1, C - 1);
        ctx.fillStyle = `rgba(${cores.signal}, ${(1 - f) * 0.3})`;
        ctx.fillRect(c * C + 1, r * C + 1, C - 1, C - 1);
        ctx.fillStyle = `rgba(${cores.signal}, ${1 - f * 0.85})`;
        ctx.fillText(f < 0.25 ? '@' : f < 0.5 ? 'o' : f < 0.75 ? '°' : '·', c * C + C / 2, r * C + C / 2 + 0.5);
      }
    }

    // =====================================================================
    // polvo
    // =====================================================================
    const BRACOS = 8, ELOS = 11;

    function novoPolvo(x, y, L) {
      const k = { x, y, L, dir: rnd(0, TAU), vel: 0.4, ciclo: Math.random(), aperto: 0, susto: 0, proximaTinta: 0, vagar: Math.random() * 100, jorro: 0, bracos: [] };
      const seg = (L * 0.64) / (ELOS - 1);
      for (let i = 0; i < BRACOS; i++) {
        const nos = [];
        const ang = k.dir + Math.PI + ((i - 3.5) / 3.5) * 1.5;
        for (let j = 0; j < ELOS; j++) nos.push({ x: x + Math.cos(ang) * (L * 0.07 + seg * j), y: y + Math.sin(ang) * (L * 0.07 + seg * j) });
        k.bracos.push({ nos, seg });
      }
      return k;
    }

    function soltarTinta(k, n, forca) {
      for (let i = 0; i < n; i++) {
        const a = rnd(0, TAU), v = Math.pow(Math.random(), 0.6) * forca;
        tinta.push({ x: k.x + rnd(-14, 14), y: k.y + rnd(-14, 14), vx: Math.cos(a) * v, vy: Math.sin(a) * v, idade: 0, vida: rnd(90, 210) });
      }
    }

    function assustar(k, x, y, t) {
      k.susto = 1;
      k.fuga = Math.atan2(k.y - y, k.x - x);
      k.ciclo = 0; // novo impulso na hora
      if (t > k.proximaTinta) { soltarTinta(k, 90, 5); k.jorro = 28; k.proximaTinta = t + 4500; }
    }

    function atualizarPolvos(dt, t) {
      const { W, H, mouse } = meio;
      for (const k of polvos) {
        meio.mudarCasa(k.casa, t);
        if (mouse.ativo && k.susto < 0.3 && Math.hypot(mouse.x - k.x, mouse.y - k.y) < k.L * 0.45) assustar(k, mouse.x, mouse.y, t);
        k.susto *= Math.pow(0.985, dt);
        if (k.jorro > 0) { k.jorro -= dt; soltarTinta(k, 4, 2.2); }
        k.vagar += 0.007 * dt;

        // ciclo do jato: aperta o manto, dispara e depois desliza abrindo os braços
        k.ciclo = (k.ciclo + (dt / 175) * (1 + k.susto * 1.6)) % 1;
        const p = k.ciclo;
        k.aperto = p < 0.22 ? suave(0, 0.22, p) : 1 - suave(0.22, 0.85, p);
        if (p < 0.22) k.vel += (0.045 + k.susto * 0.2) * dt;
        k.vel *= Math.pow(0.975, dt);

        let alvo = k.dir + Math.sin(k.vagar) * 0.8;
        if (k.susto > 0.25) alvo = k.fuga;
        alvo = meio.rumo(k, k.susto > 0.25 ? null : k.casa, k.x, k.y, alvo, k.L * 0.45, k.L * 0.4);
        k.dir += clamp(difAng(k.dir, alvo), -(0.012 + k.susto * 0.05) * dt, (0.012 + k.susto * 0.05) * dt);
        k.x += Math.cos(k.dir) * k.vel * dt;
        k.y += Math.sin(k.dir) * k.vel * dt;

        // braços: cada elo persegue a posição de repouso com atraso
        const abre = 0.85 + 1.0 * (1 - k.aperto);
        const segue = 1 - Math.pow(0.88, dt);
        k.bracos.forEach((b, i) => {
          const lado = (i - 3.5) / 3.5;
          const base = k.dir + Math.PI + lado * abre;
          const raiz = k.dir + Math.PI + lado * 1.7;
          b.nos[0].x = k.x + Math.cos(raiz) * k.L * 0.07;
          b.nos[0].y = k.y + Math.sin(raiz) * k.L * 0.07;
          for (let j = 1; j < ELOS; j++) {
            const f = j / (ELOS - 1);
            const ang = base
              + Math.sin(t * 0.0021 - j * 0.85 + i * 2.3) * (0.35 + 0.95 * f)
              + Math.sign(lado) * f * f * 2.3 * (1 - k.aperto * 0.8); // pontas enroladas
            const a = b.nos[j - 1], n = b.nos[j];
            n.x += (a.x + Math.cos(ang) * b.seg - n.x) * segue * (1 - f * 0.45);
            n.y += (a.y + Math.sin(ang) * b.seg - n.y) * segue * (1 - f * 0.45);
            const dx = n.x - a.x, dy = n.y - a.y, d = Math.hypot(dx, dy) || 1;
            n.x = a.x + (dx / d) * b.seg; n.y = a.y + (dy / d) * b.seg;
          }
          if (meio.quadro % 4 === 0) depositar(b.nos[ELOS - 1].x, b.nos[ELOS - 1].y, 0.07);
        });
        if (meio.quadro % 2 === 0) depositar(k.x, k.y, 0.05 + k.vel * 0.05);
      }
      for (let i = tinta.length - 1; i >= 0; i--) {
        const p = tinta[i];
        p.idade += dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= Math.pow(0.95, dt); p.vy *= Math.pow(0.95, dt);
        if (p.idade > p.vida) tinta.splice(i, 1);
      }
    }

    function corpoPolvo(k, t) {
      const { C, cols, rows } = meio;
      const L = k.L, fx = Math.cos(k.dir), fy = Math.sin(k.dir);
      // manto: um ovo à frente da cabeça, que afina ao apertar
      const a = L * 0.27 * (1 + k.aperto * 0.1), b = L * 0.205 * (1 - k.aperto * 0.18);
      const mx = k.x + fx * L * 0.23, my = k.y + fy * L * 0.23;

      const raioBase = L * 0.05, raioMin = C * 0.48;
      let x0 = mx - a, y0 = my - a, x1 = mx + a, y1 = my + a;
      // a caixa de cada braço evita medir os que estão longe da célula
      const caixas = k.bracos.map(br => {
        let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity;
        for (const n of br.nos) { ax = Math.min(ax, n.x); ay = Math.min(ay, n.y); bx = Math.max(bx, n.x); by = Math.max(by, n.y); }
        x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by);
        const folga = Math.max(raioMin, raioBase) * 1.15;
        return { br, ax: ax - folga, ay: ay - folga, bx: bx + folga, by: by + folga };
      });
      const c0 = Math.max(0, Math.floor((x0 - C * 2) / C)), c1 = Math.min(cols - 1, Math.ceil((x1 + C * 2) / C));
      const r0 = Math.max(0, Math.floor((y0 - C * 2) / C)), r1 = Math.min(rows - 1, Math.ceil((y1 + C * 2) / C));
      const tick = Math.floor(t / 140);

      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const px = c * C + C / 2, py = r * C + C / 2;
          // manto e cabeça: duas elipses
          const u = (px - mx) * fx + (py - my) * fy, v = -(px - mx) * fy + (py - my) * fx;
          let n = Math.hypot(u / a, v / b), nx = (u / a) * fx - (v / b) * fy, ny = (u / a) * fy + (v / b) * fx;
          let elo = -1;
          const hx = px - k.x - fx * L * 0.015, hy = py - k.y - fy * L * 0.015, nh = Math.hypot(hx, hy) / (L * 0.125);
          if (nh < n) { n = nh; nx = hx / (L * 0.125); ny = hy / (L * 0.125); }
          // braços: cápsulas que afinam até a ponta
          if (n > 0.82) {
            for (const { br, ax, ay, bx, by } of caixas) {
              if (px < ax || px > bx || py < ay || py > by) continue;
              for (let j = 0; j < ELOS - 1; j++) {
                const p = br.nos[j], q = br.nos[j + 1];
                const rj = Math.max(raioMin, raioBase * (1 - j / (ELOS - 0.5)));
                if (Math.abs(px - p.x) > br.seg + rj * 1.3 || Math.abs(py - p.y) > br.seg + rj * 1.3) continue;
                const ex = q.x - p.x, ey = q.y - p.y;
                const w = clamp(((px - p.x) * ex + (py - p.y) * ey) / (ex * ex + ey * ey || 1), 0, 1);
                const dx = px - p.x - ex * w, dy = py - p.y - ey * w;
                const m = Math.hypot(dx, dy) / rj;
                if (m < n) { n = m; nx = dx / rj; ny = dy / rj; elo = j; }
              }
            }
          }
          if (n > 1.12) continue;
          const tipo = n <= 0.82 ? 1 : 2;
          const q = clamp(n, 0, 1), norma = Math.hypot(nx, ny) || 1;
          // um mínimo de luz mantém o contorno da cabeça visível no lado da sombra
          const luz = clamp((nx / norma) * q * LX + (ny / norma) * q * LY + Math.sqrt(1 - q * q) * LZ, 0.28, 1);
          // ventosas ao longo dos braços e manchas no manto
          let ch;
          if (tipo === 1 && elo >= 0 && elo % 2 === 1 && hash(c, r, 13) > 0.45) ch = 'o';
          else if (tipo === 1 && elo < 0 && hash(c, r, 15) > 0.9) ch = '*';
          // as pontas dos braços ficam mais apagadas
          pintar(c, r, elo >= 7 ? 3 : tipo, luz, tick, ch);
        }
      }
    }

    function olhosPolvo(k) {
      const { C, ctx, cores } = meio;
      const L = k.L, fx = Math.cos(k.dir), fy = Math.sin(k.dir);
      ctx.fillStyle = `rgb(${cores.signal})`;
      for (const lado of [1, -1]) {
        const ox = k.x + fx * L * 0.03 - fy * L * 0.085 * lado, oy = k.y + fy * L * 0.03 + fx * L * 0.085 * lado;
        const c = Math.floor(ox / C), r = Math.floor(oy / C);
        ctx.fillRect(c * C + 1, r * C + 1, C - 1, C - 1);
        ctx.fillStyle = cores.paper;
        ctx.fillText('@', c * C + C / 2, r * C + C / 2 + 0.5);
        ctx.fillStyle = `rgb(${cores.signal})`;
      }
    }

    function desenharTinta() {
      const { ctx, C, cores } = meio;
      for (const p of tinta) {
        const f = p.idade / p.vida;
        const c = Math.floor(p.x / C), r = Math.floor(p.y / C);
        ctx.fillStyle = `rgba(${cores.glyph}, ${(1 - f) * 0.18})`;
        ctx.fillRect(c * C + 1, r * C + 1, C - 1, C - 1);
        ctx.fillStyle = `rgba(${cores.glyph}, ${(1 - f) * 0.75})`;
        ctx.fillText(f < 0.3 ? '@' : f < 0.55 ? '%' : f < 0.8 ? ':' : '.', c * C + C / 2, r * C + C / 2 + 0.5);
      }
    }

    // =====================================================================
    // águas-vivas
    // =====================================================================
    function novaAgua(i) {
      const { W } = meio;
      const R = (W < 720 ? rnd(34, 44) : rnd(54, 74)) * (i === 2 ? 0.8 : 1);
      // a casa da água-viva só marca onde ela está, para os outros escolherem lugar longe dela
      const casa = meio.reservar(R * 1.8);
      const j = { x: casa.x, y: casa.y, R, casa, dir: -Math.PI / 2 + rnd(-0.8, 0.8), vel: 0.2, ciclo: Math.random(), aperto: 0, vagar: Math.random() * 100, fios: [] };
      casa.dono = j;
      refazerFios(j);
      return j;
    }

    // tentáculos finos nas beiradas e dois braços orais mais grossos no centro
    function refazerFios(j) {
      const fx = Math.cos(j.dir), fy = Math.sin(j.dir);
      j.fios = [-0.85, -0.5, -0.18, 0.18, 0.5, 0.85, -0.1, 0.1].map((lado, i) => {
        const oral = i >= 6;
        const n = oral ? 9 : 12;
        const seg = (j.R * (oral ? 1.5 : 2.1 + (i % 3) * 0.3)) / (n - 1);
        const nos = [];
        for (let q = 0; q < n; q++) nos.push({ x: j.x - fy * lado * j.R - fx * seg * q, y: j.y + fx * lado * j.R - fy * seg * q });
        return { lado, oral, seg, nos };
      });
    }

    function atualizarAguas(dt, t) {
      const { W, H, mouse } = meio;
      for (const j of aguas) {
        const perto = mouse.ativo && Math.hypot(mouse.x - j.x, mouse.y - j.y) < j.R * 2.2;
        j.vagar += 0.006 * dt;
        j.ciclo = (j.ciclo + (dt / 150) * (perto ? 2 : 1)) % 1;
        const p = j.ciclo;
        j.aperto = p < 0.3 ? suave(0, 0.3, p) : 1 - suave(0.3, 1, p);
        if (p < 0.3) j.vel += (0.022 + (perto ? 0.035 : 0)) * dt;
        j.vel *= Math.pow(0.974, dt);

        let alvo = -Math.PI / 2 + Math.sin(j.vagar) * 1.1 + Math.sin(j.vagar * 0.41 + 3) * 0.6;
        if (perto) alvo = Math.atan2(j.y - mouse.y, j.x - mouse.x);
        // desvia dos vizinhos; as bordas não importam, porque ela sai por um lado e volta pelo outro
        else alvo = meio.rumo(j, null, j.x, j.y, alvo, j.R * 2.5, j.R * 2, { bordas: false });
        j.dir += clamp(difAng(j.dir, alvo), -(perto ? 0.05 : 0.008) * dt, (perto ? 0.05 : 0.008) * dt);
        const fx = Math.cos(j.dir), fy = Math.sin(j.dir);
        j.x += fx * j.vel * dt;
        j.y += fy * j.vel * dt - 0.05 * dt; // empuxo leve

        // saiu da tela: volta pelo lado oposto
        const m = j.R * 3.4;
        let voltou = false;
        if (j.y < -m) { j.y = H + m * 0.8; j.x = meio.pontoLivre(j.R * 1.8, j.casa).x; voltou = true; }
        else if (j.y > H + m) { j.y = -m * 0.8; voltou = true; }
        if (j.x < -m) { j.x = W + m * 0.8; voltou = true; }
        else if (j.x > W + m) { j.x = -m * 0.8; voltou = true; }
        j.casa.x = j.x; j.casa.y = j.y;
        if (voltou) { refazerFios(j); continue; }

        const largura = j.R * (1 - j.aperto * 0.24);
        const segue = 1 - Math.pow(0.9, dt);
        j.fios.forEach((f, i) => {
          const raiz = f.nos[0];
          raiz.x = j.x - fy * f.lado * largura - fx * j.R * 0.12;
          raiz.y = j.y + fx * f.lado * largura - fy * j.R * 0.12;
          for (let q = 1; q < f.nos.length; q++) {
            const s = q / (f.nos.length - 1);
            const ang = j.dir + Math.PI
              + Math.sin(t * 0.0026 - q * 0.9 + i * 2.3) * (0.2 + 0.85 * s)
              - f.lado * 0.25 * j.aperto;
            const a = f.nos[q - 1], n = f.nos[q];
            n.x += (a.x + Math.cos(ang) * f.seg - n.x) * segue * 0.7;
            n.y += (a.y + Math.sin(ang) * f.seg - n.y) * segue * 0.7;
            const dx = n.x - a.x, dy = n.y - a.y, d = Math.hypot(dx, dy) || 1;
            n.x = a.x + (dx / d) * f.seg; n.y = a.y + (dy / d) * f.seg;
          }
        });
        if (meio.quadro % 3 === 0) depositar(j.x, j.y, 0.08 + j.aperto * 0.08);
      }
    }

    function desenharAgua(j, t) {
      const { ctx, C, cols, rows, cores } = meio;
      const escuro = cores.escuro;
      const fx = Math.cos(j.dir), fy = Math.sin(j.dir);
      const tick = Math.floor(t / 180);

      // fios: um caractere por célula, apontando na direção do tentáculo
      const usadas = new Set();
      for (const f of j.fios) {
        for (let q = 0; q < f.nos.length - 1; q++) {
          const a = f.nos[q], b = f.nos[q + 1];
          const passos = Math.max(1, Math.ceil(f.seg / (C * 0.6)));
          let ang = Math.atan2(b.y - a.y, b.x - a.x) % Math.PI; if (ang < 0) ang += Math.PI;
          const traco = ang < Math.PI / 8 || ang > (Math.PI * 7) / 8 ? '-' : ang < (Math.PI * 3) / 8 ? '\\' : ang < (Math.PI * 5) / 8 ? '|' : '/';
          for (let i = 0; i < passos; i++) {
            const u = i / passos;
            const c = Math.floor((a.x + (b.x - a.x) * u) / C), r = Math.floor((a.y + (b.y - a.y) * u) / C);
            const chave = r * 4096 + c;
            if (c < 0 || r < 0 || c >= cols || r >= rows || usadas.has(chave)) continue;
            usadas.add(chave);
            const s = (q + u) / (f.nos.length - 1);
            const alfa = (1 - s * 0.72) * (escuro ? 0.85 : 0.8);
            if (f.oral && s < 0.8) {
              ctx.fillStyle = `rgba(${cores.signal}, ${alfa * 0.22})`;
              ctx.fillRect(c * C + 1, r * C + 1, C - 1, C - 1);
            }
            ctx.fillStyle = `rgba(${cores.signal}, ${alfa})`;
            ctx.fillText(f.oral ? sortear('%;S:', hash(c, r, tick >> 2)) : s > 0.8 ? '.' : traco, c * C + C / 2, r * C + C / 2 + 0.5);
          }
        }
      }

      // sino: cúpula translúcida, com a borda mais densa
      const a = j.R * (0.78 + j.aperto * 0.26), b = j.R * (1.04 - j.aperto * 0.26);
      const alcance = Math.max(a, b) + C;
      const c0 = Math.max(0, Math.floor((j.x - alcance) / C)), c1 = Math.min(cols - 1, Math.ceil((j.x + alcance) / C));
      const r0 = Math.max(0, Math.floor((j.y - alcance) / C)), r1 = Math.min(rows - 1, Math.ceil((j.y + alcance) / C));
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const px = c * C + C / 2 - j.x, py = r * C + C / 2 - j.y;
          const u = px * fx + py * fy, v = -px * fy + py * fx;
          const vn = v / b;
          // a barra do sino é ondulada
          const barra = -j.R * (0.16 + 0.1 * Math.cos(vn * Math.PI * 3.5));
          const n = Math.hypot(u / a, vn);
          if (n > 1.08 || u < barra) continue;
          const borda = n > 0.76 || u < barra + C * 0.9;
          // quatro gônadas em ferradura, vistas através do sino
          const gonada = !borda && Math.hypot((u - a * 0.34) / (a * 0.2), (Math.abs(Math.abs(vn) - 0.33)) / 0.17) < 1;
          const nx = (u / a) * fx - vn * fy, ny = (u / a) * fy + vn * fx;
          const luz = clamp(nx * LX + ny * LY + Math.sqrt(Math.max(0, 1 - n * n)) * LZ, 0, 1);
          const forca = gonada ? 0.4 : borda ? 0.24 + (1 - luz) * 0.12 : 0.07 + luz * 0.1;
          ctx.fillStyle = `rgba(${cores.signal}, ${n > 0.96 ? forca * 0.45 : forca})`;
          ctx.fillRect(c * C + 1, r * C + 1, C - 1, C - 1);
          const ch = gonada ? '@' : n > 0.96 ? sortear(".'`,", hash(c, r, 5))
            : borda ? sortear('%S#8', hash(c, r, tick >> 1)) : sortear(':.;·', hash(c, r, 17));
          ctx.fillStyle = `rgba(${cores.signal}, ${gonada ? 1 : borda ? 0.95 : 0.55 + luz * 0.3})`;
          ctx.fillText(ch, c * C + C / 2, r * C + C / 2 + 0.5);
        }
      }
    }

    // =====================================================================
    // caranguejos do rodapé (no espírito do mascote do Claude)
    // =====================================================================
    // '#' casco, 'o' olho
    const CORPO = [
      '................',
      '................',
      '...##########...',
      '...#o######o#...',
      '#.##o######o##.#',
      '################',
      '...##########...',
      '...##########...',
    ];
    const CORPO_GARRAS = [
      '#.#..........#.#',
      '###..........###',
      '.#.##########.#.',
      '.###o######o###.',
      '..##o######o##..',
      '...##########...',
      '...##########...',
      '...##########...',
    ];
    const PERNAS = {
      parado: ['....#.#..#.#....', '....#.#..#.#....'],
      passoA: ['....#.#..#.#....', '....#....#......'],
      passoB: ['....#.#..#.#....', '......#....#....'],
    };
    const TERRACOTA = '217, 119, 87';
    const TERRACOTA_SOMBRA = '140, 66, 44';
    const TERRACOTA_LUZ = '240, 160, 128';

    const pixel = e => Math.max(4, Math.round((meio.W < 720 ? 5 : 6.5) * e));

    function atualizarCaranguejos(dt, t) {
      const { W, mouse, chao } = meio;
      for (const k of caranguejos) {
        const p = pixel(k.escala), meia = p * 8;
        const cy = chao - p * 5;
        const perto = mouse.ativo && Math.abs(mouse.x - k.x) < meia + 50 && Math.abs(mouse.y - cy) < p * 5 + 50;
        if (perto) {
          // levanta as garras e foge de lado
          k.dir = k.x >= mouse.x ? 1 : -1;
          k.andando = true; k.ate = t + 700;
          k.garras = t + 600;
        } else if (t > k.ate) {
          k.andando = !k.andando;
          k.ate = t + (k.andando ? rnd(1500, 4500) : rnd(900, 3000));
          if (k.andando) { if (Math.random() < 0.5) k.dir *= -1; }
          else if (Math.random() < 0.35) k.garras = t + rnd(700, 1400);
        }
        if (k.andando) {
          const v = k.vel * (perto ? 2.4 : 1);
          k.x += k.dir * v * dt;
          k.passada += v * 0.12 * dt;
        }
        if (k.x < meia) { k.x = meia; k.dir = 1; }
        if (k.x > W - meia) { k.x = W - meia; k.dir = -1; }
        if (k.pulo > 0) k.pulo = Math.max(0, k.pulo - dt / 30);
      }
      // dois caranguejos que se encontram dão meia-volta
      for (let i = 0; i < caranguejos.length; i++) {
        for (let j = i + 1; j < caranguejos.length; j++) {
          const a = caranguejos[i], b = caranguejos[j];
          const minimo = (pixel(a.escala) + pixel(b.escala)) * 8.5;
          const d = b.x - a.x;
          if (Math.abs(d) < minimo) {
            const s = d >= 0 ? 1 : -1, ajuste = Math.min(minimo - Math.abs(d), 1.2 * dt) / 2;
            a.x -= s * ajuste; b.x += s * ajuste;
            a.dir = -s; b.dir = s;
          }
        }
      }
    }

    function desenharCaranguejos(t) {
      const { ctx, W, H, C, cores, chao } = meio;
      if (chao > H + 100) return; // o fim da página ainda não apareceu

      // areia: grãos e conchas esparsos sob os caranguejos
      for (let i = 0; i < 3; i++) {
        const y = chao - 6 - i * C * 0.9;
        for (let c = 0; c * C < W; c++) {
          const h = hash(c, i, 23);
          if (h > 0.5 - i * 0.16) continue;
          ctx.fillStyle = `rgba(${cores.glyph}, ${0.34 - i * 0.09})`;
          ctx.fillText(sortear(i === 0 ? '._,.:o' : "..,'", hash(c, i, 29)), c * C + C / 2, y);
        }
      }

      for (const k of caranguejos) {
        const p = pixel(k.escala);
        const garras = t < k.garras || k.pulo > 0;
        const passo = !k.andando ? PERNAS.parado : Math.floor(k.passada) % 2 ? PERNAS.passoA : PERNAS.passoB;
        const linhas = (garras ? CORPO_GARRAS : CORPO).concat(passo);
        const salto = Math.sin(k.pulo * Math.PI) * p * 2.5;
        const x0 = Math.round(k.x - p * 8);
        const y0 = Math.round(chao - 8 - linhas.length * p - salto);
        const piscando = (t + k.pisca) % 4200 < 140;
        ctx.font = `600 ${p + 1}px ${meio.fonte}`;
        for (let r = 0; r < linhas.length; r++) {
          for (let c = 0; c < 16; c++) {
            const q = linhas[r][c];
            if (q === '.') continue;
            const x = x0 + c * p, y = y0 + r * p;
            // olho: o par de cima fecha ao piscar
            if (q === 'o' && !(piscando && linhas[r + 1][c] === 'o')) {
              ctx.fillStyle = 'rgb(28, 16, 12)';
              ctx.fillRect(x, y, p, p);
              continue;
            }
            ctx.fillStyle = `rgb(${TERRACOTA})`;
            ctx.fillRect(x, y, p, p);
            // textura ASCII discreta: clara em cima, densa embaixo
            const topo = r === 0 || linhas[r - 1][c] === '.';
            const h = hash(c, r, 31);
            if (h > 0.45 || topo) {
              ctx.fillStyle = topo ? `rgba(${TERRACOTA_LUZ}, 0.95)` : `rgba(${TERRACOTA_SOMBRA}, ${0.35 + r * 0.045})`;
              ctx.fillText(topo ? "'" : sortear(':;%#', h * 1.8 - 0.8), x + p / 2, y + p / 2 + 0.5);
            }
          }
        }
      }
      ctx.font = `600 ${meio.fs}px ${meio.fonte}`;
    }

    // =====================================================================
    // interface com o oceano.js
    // =====================================================================
    return {
      popular,
      atualizar(dt, t) {
        atualizarBaleias(dt, t);
        atualizarPolvos(dt, t);
        atualizarAguas(dt, t);
        atualizarCaranguejos(dt, t);
      },
      // anota as células de cada corpo uma vez por quadro: servem à sombra e ao desenho
      rasterizar(t) {
        for (const k of baleias) k.cel = k.ausente ? [] : meio.coletar(() => meio.corpoNadador(k, t, BALEIA));
        for (const k of polvos) k.cel = meio.coletar(() => corpoPolvo(k, t));
      },
      // a baleia mergulha: quanto mais funda, mais perto do chão e mais fraca a sombra
      sombras() {
        for (const k of baleias) {
          const d = Math.round(1 + (1 - k.prof) * 2);
          meio.sombra(k.cel, d, d + 1, 1 - k.prof * 0.45);
        }
        for (const k of polvos) meio.sombra(k.cel, 1, 2, 1);
      },
      // a baleia passa no fundo, por baixo de todos
      desenharFundo(t) {
        const { ctx, cores } = meio;
        // quanto mais funda, mais apagada
        for (const k of baleias) {
          if (k.ausente) continue;
          ctx.globalAlpha = (cores.escuro ? 0.88 : 0.8) * (1 - k.prof * 0.6);
          meio.desenharNadador(k, t, BALEIA, k.cel);
        }
        ctx.globalAlpha = 1;
        desenharSopro();
      },
      desenharMeio(t) {
        desenharTinta();
        for (const k of polvos) { meio.pintarLista(k.cel); olhosPolvo(k); }
      },
      desenharFrente(t) {
        for (const j of aguas) desenharAgua(j, t);
      },
      desenharCaranguejos,
      // quem atravessa a tela, além dos tubarões
      nadadores: () => baleias,
      // onde cada bicho está, para os outros desviarem
      corpos(lista) {
        // fundo: ninguém desvia da baleia, mas ela conta na hora de escolher um canto vazio
        for (const k of baleias) if (!k.ausente) for (const i of [1, 4, 7, 10, 13, 16]) lista.push({ dono: k, x: k.nos[i].x, y: k.nos[i].y, R: k.L * (i < 12 ? 0.17 : 0.12), fundo: true });
        for (const k of polvos) lista.push({ dono: k, x: k.x, y: k.y, R: k.L * 0.4 });
        for (const j of aguas) lista.push({ dono: j, x: j.x - Math.cos(j.dir) * j.R * 0.8, y: j.y - Math.sin(j.dir) * j.R * 0.8, R: j.R * 1.8 });
      },
      // o que os peixes contornam
      obstaculos() {
        const lista = [];
        for (const k of baleias) if (!k.ausente) for (let i = 1; i < k.K; i += 4) lista.push({ x: k.nos[i].x, y: k.nos[i].y, R: k.L * 0.16, f: 0.3 });
        for (const k of polvos) lista.push({ x: k.x, y: k.y, R: k.L * 0.5, f: 0.45 });
        for (const j of aguas) lista.push({ x: j.x, y: j.y, R: j.R * 1.7, f: 0.3 });
        return lista;
      },
      respingo(x, y) {
        const t = performance.now();
        for (const k of polvos) if (Math.hypot(k.x - x, k.y - y) < 260) assustar(k, x, y, t);
        for (const j of aguas) {
          if (Math.hypot(j.x - x, j.y - y) < 260) { j.dir = Math.atan2(j.y - y, j.x - x); j.vel += 1.4; j.ciclo = 0; }
        }
        for (const k of baleias) {
          if (!k.ausente && k.nos.some(n => Math.hypot(n.x - x, n.y - y) < k.L * 0.14)) k.soprando = 34;
        }
        for (const k of caranguejos) {
          const dy = Math.abs(meio.chao - pixel(k.escala) * 5 - y);
          if (Math.abs(k.x - x) < 170 && dy < 130) { k.pulo = 1; k.garras = t + 900; }
        }
      },
    };
  };
})();
