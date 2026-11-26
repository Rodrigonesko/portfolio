/* Dossel. Cada posição do desenho corresponde a uma célula do terminal. */
(() => {
  'use strict';
  const movimento = matchMedia('(prefers-reduced-motion: reduce)');
  const fonte = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
  let tela, ctx, mata, largura, altura, celula, cores;
  let ativo = false, pausado = false, quadro = 0, anterior = 0, tempo = 0;
  let aves = [], ultimoSusto = -10;
  let plumagens = [];

  // A linha central de cada pose fixa o corpo enquanto as asas mudam de posição.
  const poses = [
    [ // Arara: bico curvo, penas longas na asa e cauda afilada.
      ["   ;/  /", "   tX:t/", "    SX8; .@,", " .:;%X8##o@>", "--ttS88X%; '", "''';:;'"],
      ["", "   .:;tt,", " .;SX8X; .@,", " -:;%X8##o@>", "--ttS88X%; '", "''';:;'"],
      ["", "", "         .@,", " .:;%X8##o@>", "--ttS88X%; '", "''' ;X8;", "    tS/", "   ;/'"]
    ],
    [ // Andorinha: asas em foice e duas pontas na cauda.
      ["     /", "    /S", "   ;X% .o", "'-:tX88%>", " .-':;'"],
      ["", " .-:;/'", "   ;X% .o", "'-:tX88%>", " .-':;'"],
      ["", "", "       .o", "'-:tX88%>", " .-'S%;", "    X/", "    /"]
    ],
    [ // Aves ao longe: uma silhueta leve, com asas que abrem em leque.
      [" ;   /", "  t S", "   %o>"],
      ["", " ._;_,", "   %o>"],
      ["", "", "   %o>", "  / ;", " '   '"]
    ]
  ];

  function prepararPlumagens(escala) {
    const passos = [celula / 2, celula / 2, celula / 3];
    plumagens = poses.map((tipo, especie) => {
      const passo = passos[especie];
      const w = Math.max(...tipo.flat().map(linha => linha.length)) * passo;
      const h = Math.max(...tipo.map(pose => pose.length)) * passo;
      return tipo.map(pose => {
        const imagem = document.createElement('canvas');
        imagem.width = Math.ceil(w * escala);
        imagem.height = Math.ceil(h * escala);
        const g = imagem.getContext('2d');
        g.scale(escala, escala);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = '600 ' + Math.round(passo * 1.12) + 'px ' + fonte;
        pose.forEach((linha, r) => Array.from(linha).forEach((ch, c) => {
          if (ch === ' ') return;
          const denso = 'SX8#@'.includes(ch);
          const tinta = 'o>'.includes(ch) && especie === 0 ? cores.bico : cores.tinta;
          g.fillStyle = 'rgba(' + tinta + ',' + (denso ? .31 : .08) + ')';
          g.fillRect(c*passo+.4, r*passo+.4, passo-.8, passo-.8);
          g.fillStyle = 'rgb(' + tinta + ')';
          g.fillText(ch, (c+.5)*passo, (r+.5)*passo);
        }));
        return {imagem, w, h};
      });
    });
  }

  function povoar() {
    const celular = largura < 721;
    const bando = [];
    const grupos = celular ? 6 : 9;
    for (let i = 0; i < grupos; i++) {
      const especie = [0,2,1,2,0,1,2,1,2][i];
      const direcao = i % 2 ? -1 : 1;
      const base = .18 + i / grupos * .72;
      const frente = (.31 + i*.381966) % 1;
      const quantidade = especie === 0 ? 2 : especie === 1 ? (celular ? 3 : 4) : (celular ? 4 : 6);
      for (let j = 0; j < quantidade; j++) {
        const y = base + (j % 2 ? 1 : -1)*Math.ceil(j/2)*(celular ? .018 : .014);
        bando.push({especie, direcao, x:(1+frente-direcao*j*(celular ? .16 : .054))%1, y, base:y,
          fase:i*2.1+j*.85, vel:direcao*[29,45,23][especie], impulsoX:0, impulsoY:0});
      }
    }
    return bando;
  }

  // O bico, o babador e as penas usam densidades distintas da escala do Oceano.
  const tucano = [
    "         .:t%;,",
    "    .:ttSSS8o8#%,",
    "  :%SX8SS%S#::%@8;",
    " ;8%tt;;::;#.:t8#X",
    " X;'       t..;%#@;",
    " '         ;.::tX@X",
    "            t;tS%#8;",
    "            ;%XS%S#X",
    "             S8#X%S8;",
    "             ;X8#X%S8",
    "              tX88#X8;",
    "               / /;X#8,",
    "                  'tX#8,",
    "                    :S8X",
    "                      ;X;"
  ];
  const tucanoMenor = [
    "     .;t%,",
    " .:tSS8o#X",
    ";%tt;;#.t8;",
    "'     t.:X8",
    "       %tS#X",
    "       ;X8%8;",
    "        / /X8,",
    "            ;X;"
  ];

  function ruido(c, r) {
    const n = Math.sin(c * 78.23 + r * 37.17) * 4387.13;
    return n - Math.floor(n);
  }

  function glifo(g, c, r, letra, tinta, intensidade, bloco = 0) {
    const x = c * celula, y = r * celula;
    if (bloco) {
      g.fillStyle = 'rgba(' + tinta + ',' + bloco + ')';
      g.fillRect(x + 1, y + 1, celula - 1, celula - 1);
    }
    g.fillStyle = 'rgba(' + tinta + ',' + intensidade + ')';
    g.fillText(letra, x + celula / 2, y + celula / 2 + .5);
  }

  function tipografia(g) {
    g.font = '600 ' + Math.round(celula * .95) + 'px ' + fonte;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
  }

  function preparar() {
    const trocarDensidade = (largura < 721) !== (innerWidth < 721);
    largura = innerWidth;
    altura = innerHeight;
    const celular = largura < 721;
    celula = celular ? 11 : 12;
    const escala = Math.min(devicePixelRatio || 1, 2);
    tela.width = Math.round(largura * escala);
    tela.height = Math.round(altura * escala);
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
    tipografia(ctx);
    const estilo = getComputedStyle(document.documentElement);
    const noite = document.documentElement.dataset.theme === 'dark';
    cores = {
      papel: estilo.getPropertyValue('--paper').trim(),
      tinta: estilo.getPropertyValue('--glyph').trim(),
      sinal: estilo.getPropertyValue('--signal-rgb').trim(),
      bico: noite ? '242,187,111' : '144,77,24'
    };
    prepararPlumagens(escala);
    if (!aves.length || trocarDensidade) aves = povoar();
    mata = document.createElement('canvas');
    mata.width = tela.width;
    mata.height = tela.height;
    const g = mata.getContext('2d');
    g.scale(escala, escala);
    tipografia(g);
    g.fillStyle = cores.papel;
    g.fillRect(0, 0, largura, altura);
    const colunas = Math.ceil(largura / celula), linhas = Math.ceil(altura / celula);
    g.beginPath();
    for (let x = .5; x < largura; x += celula) { g.moveTo(x, 0); g.lineTo(x, altura); }
    for (let y = .5; y < altura; y += celula) { g.moveTo(0, y); g.lineTo(largura, y); }
    g.strokeStyle = 'rgba(' + cores.tinta + ',.055)';
    g.stroke();

    // As copas distantes são uma trama rarefeita nas bordas da clareira.
    for (let r = 0; r < linhas; r++) {
      for (let c = 0; c < colunas; c++) {
        const n = ruido(c, r);
        if (n < .55) {
          g.fillStyle = 'rgba(' + cores.tinta + ',.14)';
          g.fillRect((c+.5)*celula-.5, (r+.5)*celula-.5, 1, 1);
        }
        const margem = Math.abs(2*c/colunas-1);
        const copa = linhas*(1.06-.36*margem*margem) + 2*Math.sin(c*.32) + Math.sin(c*.78);
        const profundidade = Math.min(1, (r-copa)/10);
        if (profundidade >= 0 && n < .36 + .38*profundidade) {
          const trama = ".,:;t%S";
          glifo(g,c,r,trama[Math.floor((n+.22*profundidade)*6)],cores.tinta,.12+.2*profundidade,.035*profundidade);
        }
      }
    }

    // Cada galho se bifurca em direções locais; as folhas ocupam as células terminais.
    function ramo(x, y, angulo, comprimento, nivel) {
      const dx = Math.cos(angulo), dy = Math.sin(angulo);
      const traco = Math.abs(dx)<.38 ? '|' : Math.abs(dy)<.32 ? '-' : dx*dy<0 ? '/' : '\\';
      let c = x, r = y;
      for (let i = 0; i <= comprimento; i++) {
        c = Math.round(x+dx*i);
        r = Math.round(y+dy*i);
        glifo(g,c,r,nivel>1 && i<comprimento*.7 ? '%':traco,cores.tinta,.46+ .06*nivel,.045*nivel);
      }
      if (nivel > 0) {
        ramo(c,r,angulo-.53,comprimento*.73,nivel-1);
        ramo(c,r,angulo+.68,comprimento*.64,nivel-1);
      } else {
        for (let v=-2; v<=2; v++) for (let u=-3; u<=3; u++) {
          const n=ruido(c+u,r+v);
          if (u*u/10+v*v/5+n*.42>1) continue;
          const folhas=v<0 ? "'.:;" : ';t%S';
          glifo(g,c+u,r+v,folhas[Math.floor(n*4)],cores.sinal,.28+.34*n,.03+.08*n);
        }
      }
    }
    ramo(-2,linhas-1,-1.21,celular?6:12,3);
    ramo(colunas+1,linhas-2,-1.98,celular?5:10,3);
    const ave = celular ? tucanoMenor : tucano;
    const baseX = colunas - (celular ? 19 : 29);
    const baseY = celular ? 11 : Math.max(4, Math.floor(linhas*.32)-8);
    const pe = celular ? 6 : 11;
    for (let i=0; i<colunas-baseX+2; i++) {
      const r = baseY+pe+1-Math.max(0,Math.floor((i-(celular?10:16))/3));
      glifo(g,baseX+i,r,i<3 ? '.' : i<6 ? ':' : '=',cores.tinta,.68,i<4 ? 0 : .13);
    }
    ramo(colunas,baseY+pe-1,-1.83,celular?2:4,1);
    ave.forEach((linha, r) => Array.from(linha).forEach((letra,c) => {
      if (letra===' ') return;
      const bico = r>0 && r<(celular?4:6) && c<(celular?6:11);
      const densidade = Math.max(0,":;t%SX8#@".indexOf(letra))/8;
      glifo(g,baseX+c,baseY+r,letra,bico || letra==='o' ? cores.bico : cores.tinta,
        .76+.24*densidade,letra==='o' ? .27 : .05+.23*densidade);
    }));
    desenhar();
  }

  function desenhar() {
    if (!ativo || !mata) return;
    ctx.drawImage(mata,0,0,largura,altura);
    for (const a of aves) {
      const fase = Math.sin(tempo * (4+a.especie) + a.fase);
      const planeio = Math.sin(tempo*1.1+a.fase*.3) > .65 && Math.abs(a.impulsoY)<12;
      const pose = planeio || Math.abs(fase)<.4 ? 1 : fase>0 ? 0 : 2;
      const {imagem,w,h} = plumagens[a.especie][pose];
      ctx.save();
      ctx.translate(Math.round(a.x*largura), Math.round(a.y*altura));
      ctx.scale(a.direcao, 1);
      ctx.globalAlpha = [.87,.69,.49][a.especie];
      ctx.drawImage(imagem,-w/2,-h/2,w,h);
      ctx.restore();
    }
  }
  function animavel() { return ativo && !pausado && !movimento.matches && !document.hidden; }
  function animar(agora) {
    quadro=0;
    if (!animavel()) return;
    if (!anterior || agora-anterior >= 32) {
      const dt = anterior ? Math.min(.07,(agora-anterior)/1000) : 0;
      anterior=agora; tempo+=dt;
      for (const a of aves) {
        a.x+=(a.vel+a.impulsoX)*dt/largura;
        a.y+=(Math.sin(tempo*.8+a.fase)*5+a.impulsoY+(a.base-a.y)*altura*.6)*dt/altura;
        a.impulsoX*=Math.exp(-1.4*dt); a.impulsoY*=Math.exp(-1.4*dt);
        if (a.x>1.04) a.x=-.035;
        if (a.x<-.04) a.x=1.035;
      }
      desenhar();
    }
    quadro=requestAnimationFrame(animar);
  }
  function sincronizar() {
    cancelAnimationFrame(quadro); quadro=0; anterior=0;
    if (animavel()) quadro=requestAnimationFrame(animar);
  }
  function espantar(x,y,alcance) {
    if (!animavel()) return;
    for (const a of aves) {
      const dx=a.x*largura-x, dy=a.y*altura-y, dist=Math.hypot(dx,dy);
      if (dist>=alcance) continue;
      const forca=1-dist/alcance;
      a.impulsoX=(dx<0?-1:1)*84*forca;
      a.impulsoY=-(32+60*forca);
    }
  }
  function ativar(valor) {
    ativo=valor;
    if (ativo) {
      aves=[];
      preparar();
    } else { mata=null; plumagens=[]; }
    sincronizar();
  }
  window.Dossel={
    iniciar(el, inicial) {
      tela=el; ctx=el.getContext('2d');
      addEventListener('resize',()=>{ if (ativo) preparar(); });
      movimento.addEventListener('change',sincronizar);
      document.addEventListener('visibilitychange',sincronizar);
      el.addEventListener('pointerdown',e=>espantar(e.clientX,e.clientY,Infinity));
      addEventListener('pointermove',e=>{
        if (!ativo || e.pointerType==='touch' || tempo-ultimoSusto<.13) return;
        ultimoSusto=tempo; espantar(e.clientX,e.clientY,90);
      },{passive:true});
      ativar(inicial);
    },
    ativar,
    pausar(v) { pausado=v; sincronizar(); },
    atualizarCores() { if (ativo) preparar(); },
    bolhas(x,y) { espantar(x,y,Infinity); }
  };
})();
