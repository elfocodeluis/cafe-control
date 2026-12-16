/* =====================================================================
   BÓVEDA 3D — solo visual. Reemplaza el dibujo de la puerta de la Bóveda
   por una escena en tiempo real (three.js r170 + bloom) con sonido sintetizado.

   No cambia la lógica: v-boveda.js sigue poniendo las clases en <section id="bv">
   (pidiendo · verif · error · desbloq · abierta · sin-anim) y aquí solo se observan.
   Si el navegador no tiene WebGL o no cargan las librerías, se queda la puerta de siempre.

   Piezas (de three.js en GitHub, mrdoob/three.js · examples/jsm):
   EffectComposer + RenderPass + UnrealBloomPass + OutputPass para el brillo,
   PMREMGenerator con un estudio de luz propio para los reflejos del metal.
   Todo lo demás (texturas, shaders, partículas, sonido) se genera aquí, sin imágenes.
   ===================================================================== */
(() => {
  /* ---------- librerías (perezosas; el import map está en index.html) ---------- */
  let libs = null;
  const cargarLibs = () => (libs = libs || Promise.all([
    import('three'),
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/OutputPass.js'),
  ]).then(([T, EC, RP, UB, OP]) => ({ THREE: T, EffectComposer: EC.EffectComposer, RenderPass: RP.RenderPass,
    UnrealBloomPass: UB.UnrealBloomPass, OutputPass: OP.OutputPass }))
    .catch((e) => { libs = null; throw e; }));

  const hayWebGL = () => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } };

  /* =====================================================================
     SONIDO — motor propio con WebAudio: reverberación metálica, servos,
     pernos, aire a presión y acordes. Respeta el botón de sonidos (FX.on).
     ===================================================================== */
  const SND = (() => {
    let ctx = null, out = null, rev = null, hum = null;
    const permitido = () => { try { return typeof FX === 'undefined' || FX.on(); } catch { return true; } };
    function init() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 5; comp.attack.value = 0.002; comp.release.value = 0.25;
      out = ctx.createGain(); out.gain.value = 0.9;
      out.connect(comp).connect(ctx.destination);
      // sala de acero: ruido que decae, un poco más largo en un canal
      rev = ctx.createConvolver();
      const n = Math.floor(ctx.sampleRate * 2.4), b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, ch ? 3 : 3.6); }
      rev.buffer = b;
      const rg = ctx.createGain(); rg.gain.value = 0.3;
      rev.connect(rg).connect(out);
      return ctx;
    }
    // sin un toque previo el navegador no deja sonar: no se crea el audio todavía
    const listo = () => { if (!permitido()) return false; if (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return false; if (!init()) return false; if (ctx.state === 'suspended') ctx.resume(); return true; };
    const T = (d = 0) => ctx.currentTime + 0.01 + d;
    function salida(g, wet, pan) {
      let n = g;
      if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; }
      n.connect(out);
      if (wet) { const w = ctx.createGain(); w.gain.value = wet; n.connect(w); w.connect(rev); }
    }
    function env(g, t, a, pico, dec) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(pico, 0.0002), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    }
    function tono({ tipo = 'sine', f = 440, f2 = 0, t0 = 0, a = 0.005, dec = 0.3, vol = 0.08, wet = 0.25, pan = 0, lp = 0, vib = 0 }) {
      const t = T(t0), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = tipo; o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + dec);
      if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = vib; lg.gain.value = f * 0.04; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + a + dec + 0.1); }
      let n = o;
      if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); n = fl; }
      n.connect(g); env(g, t, a, vol, dec); salida(g, wet, pan);
      o.start(t); o.stop(t + a + dec + 0.1);
    }
    let blanco = null;
    const bufRuido = () => {
      if (blanco) return blanco;
      const n = ctx.sampleRate * 2; blanco = ctx.createBuffer(1, n, ctx.sampleRate);
      const d = blanco.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      return blanco;
    };
    function ruido({ t0 = 0, a = 0.004, dec = 0.25, vol = 0.08, tipo = 'bandpass', f = 1200, f2 = 0, q = 1, wet = 0.25, pan = 0 }) {
      const t = T(t0), s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = bufRuido(); s.loop = true;
      fl.type = tipo; fl.Q.value = q; fl.frequency.setValueAtTime(f, t);
      if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + dec);
      s.connect(fl).connect(g); env(g, t, a, vol, dec); salida(g, wet, pan);
      s.start(t, Math.random()); s.stop(t + a + dec + 0.1);
    }
    // golpe de metal: grave que cae + ruido + parciales inarmónicos (suena a acero, no a tambor)
    function golpe(t0 = 0, fuerza = 1, pan = 0) {
      tono({ f: 78, f2: 42, t0, a: 0.003, dec: 0.32, vol: 0.16 * fuerza, wet: 0.15, pan });
      ruido({ t0, a: 0.002, dec: 0.09, vol: 0.12 * fuerza, tipo: 'lowpass', f: 900, f2: 200, wet: 0.2, pan });
      [523, 1381, 2297, 3117].forEach((f, i) => tono({ tipo: 'sine', f: f * (0.98 + Math.random() * 0.04), t0, a: 0.002, dec: 0.35 - i * 0.06, vol: 0.012 * fuerza, wet: 0.5, pan }));
    }
    const sonar = (fn) => (...a) => { try { if (listo()) fn(...a); } catch { /* sin audio */ } };

    return {
      // zumbido de la bóveda mientras espera la contraseña (dos senos casi iguales que "laten" + aire)
      zumbido: sonar((on) => {
        if (on && !hum) {
          const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(out);
          const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(); o1.frequency.value = 55; o2.frequency.value = 55.6; o2.type = 'triangle';
          const s = ctx.createBufferSource(); s.buffer = bufRuido(); s.loop = true;
          const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 420; fl.Q.value = 3;
          const sg = ctx.createGain(); sg.gain.value = 0.25;
          o1.connect(g); o2.connect(g); s.connect(fl).connect(sg).connect(g);
          o1.start(); o2.start(); s.start();
          g.gain.exponentialRampToValueAtTime(0.045, T(0.6));
          hum = { g, stop: () => { const t = T(); g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); [o1, o2, s].forEach((n) => n.stop(t + 0.6)); } };
        } else if (!on && hum) { hum.stop(); hum = null; }
      }),
      // barrido del escáner al verificar
      escaneo: sonar(() => {
        tono({ tipo: 'sawtooth', f: 180, f2: 1600, a: 0.02, dec: 0.85, vol: 0.025, lp: 2400, wet: 0.35 });
        ruido({ a: 0.05, dec: 0.8, vol: 0.03, f: 600, f2: 5000, q: 6, wet: 0.3 });
        for (let i = 0; i < 8; i++) tono({ tipo: 'square', f: 2400 + i * 120, t0: i * 0.1, a: 0.001, dec: 0.025, vol: 0.012, wet: 0.1, lp: 5000 });
      }),
      // acceso concedido + servo que gira la rueda
      concedido: sonar(() => {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { tono({ tipo: 'triangle', f, t0: i * 0.07, a: 0.01, dec: 0.9, vol: 0.05, wet: 0.5, pan: (i - 1.5) * 0.25 }); tono({ tipo: 'sine', f: f * 2, t0: i * 0.07, a: 0.01, dec: 0.5, vol: 0.012, wet: 0.6 }); });
        tono({ tipo: 'sawtooth', f: 95, f2: 140, t0: 0.1, a: 0.08, dec: 0.62, vol: 0.05, lp: 900, vib: 14, wet: 0.2 });
        for (let i = 0; i < 12; i++) ruido({ t0: 0.12 + i * 0.05 * (1 - i * 0.025), a: 0.001, dec: 0.02, vol: 0.05, f: 3200, q: 4, wet: 0.15 });
      }),
      // los 12 pernos, uno tras otro, con un siseo de aire al final
      pernos: sonar(() => {
        for (let i = 0; i < 12; i++) golpe(i * 0.035, 0.55 + (i % 3) * 0.12, Math.cos((i / 12) * Math.PI * 2) * 0.6);
        ruido({ t0: 0.42, a: 0.01, dec: 0.7, vol: 0.05, tipo: 'highpass', f: 5200, f2: 1400, wet: 0.35 });
      }),
      // la puerta: sello de presión que suelta aire, rodamiento grave y un rechinido muy bajo
      puerta: sonar(() => {
        ruido({ a: 0.01, dec: 1.3, vol: 0.09, tipo: 'highpass', f: 6000, f2: 900, wet: 0.4 });
        ruido({ t0: 0.15, a: 0.3, dec: 1.2, vol: 0.12, tipo: 'lowpass', f: 160, f2: 70, wet: 0.2 });
        tono({ f: 46, f2: 38, t0: 0.15, a: 0.3, dec: 1.2, vol: 0.12, wet: 0.1 });
        tono({ tipo: 'sawtooth', f: 118, f2: 96, t0: 0.25, a: 0.4, dec: 0.9, vol: 0.012, lp: 700, vib: 6, wet: 0.4 });
        [1318.5, 1975.5, 2637].forEach((f, i) => tono({ f, t0: 0.85 + i * 0.09, a: 0.02, dec: 1.1, vol: 0.012, wet: 0.7 }));
      }),
      cierra: sonar(() => {
        ruido({ a: 0.35, dec: 0.8, vol: 0.12, tipo: 'lowpass', f: 140, f2: 60, wet: 0.2 });
        tono({ tipo: 'sawtooth', f: 100, f2: 80, a: 0.3, dec: 0.7, vol: 0.012, lp: 600, vib: 5, wet: 0.4 });
        golpe(1.0, 1.4); ruido({ t0: 1.0, a: 0.004, dec: 0.4, vol: 0.06, tipo: 'lowpass', f: 300, wet: 0.5 });
      }),
      // acceso denegado: zumbido áspero con distorsión que cae
      denegado: sonar(() => {
        const ws = ctx.createWaveShaper(), k = 40, c = new Float32Array(256);
        for (let i = 0; i < 256; i++) { const x = (i / 128) - 1; c[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x)); }
        ws.curve = c; ws.connect(out);
        [0, 0.2].forEach((t0) => {
          const t = T(t0), o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'square'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(96, t + 0.17);
          env(g, t, 0.004, 0.07, 0.17); o.connect(g).connect(ws); o.start(t); o.stop(t + 0.3);
        });
        tono({ tipo: 'triangle', f: 98, f2: 60, t0: 0.2, a: 0.01, dec: 0.5, vol: 0.08, wet: 0.3 });
      }),
      clic: sonar(() => tono({ tipo: 'square', f: 3100, a: 0.001, dec: 0.02, vol: 0.012, wet: 0.05 })),
      arranque: sonar(() => {
        tono({ tipo: 'sine', f: 70, f2: 220, a: 0.05, dec: 0.5, vol: 0.04, wet: 0.2 });
        for (let i = 0; i < 5; i++) tono({ tipo: 'square', f: 1800 + i * 300, t0: 0.1 + i * 0.06, a: 0.001, dec: 0.03, vol: 0.008, wet: 0.1 });
      }),
    };
  })();

  // La bóveda llama FX.boveda… en los momentos justos; aquí se les da el sonido nuevo
  if (typeof FX !== 'undefined') {
    Object.assign(FX, { bovedaRueda: SND.concedido, bovedaCerrojo: SND.pernos, bovedaPuerta: SND.puerta, bovedaCierra: SND.cierra, bovedaNo: SND.denegado });
  }

  /* =====================================================================
     TEXTURAS PROCEDURALES (canvas): acero cepillado y circuitos
     ===================================================================== */
  const azar = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function lienzo(n, dibujar) { const c = document.createElement('canvas'); c.width = c.height = n; dibujar(c.getContext('2d'), n); return c; }

  // acero cepillado en círculos (como una caja fuerte torneada)
  const lienzoCepillado = (n) => lienzo(n, (g, N) => {
    const r = azar(11); g.fillStyle = '#8d939b'; g.fillRect(0, 0, N, N); g.translate(N / 2, N / 2);
    for (let i = 0; i < 1600; i++) {
      const v = r() < 0.5 ? 30 + r() * 40 : 200 + r() * 55;
      g.strokeStyle = `rgba(${v},${v},${v + 6},${0.04 + r() * 0.1})`; g.lineWidth = 0.5 + r() * 1.6;
      g.beginPath(); g.arc(0, 0, r() * N * 0.71, 0, 7); g.stroke();
    }
  });
  // circuitos que brillan: arcos concéntricos, pistas radiales con quiebres y nodos
  const lienzoCircuito = (n) => lienzo(n, (g, N) => {
    const r = azar(7), R = N / 2; g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.translate(R, R);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineCap = 'round';
    for (let k = 0; k < 7; k++) {
      const rr = R * (0.44 + k * 0.072); g.lineWidth = k % 3 ? 2 : 4;
      let a = r() * 6.283; const fin = a + 6.283;
      while (a < fin) { const len = 0.15 + r() * 0.8; g.beginPath(); g.arc(0, 0, rr, a, Math.min(a + len, fin)); g.stroke(); a += len + 0.06 + r() * 0.3; }
    }
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * 6.283 + r() * 0.03, r0 = R * (0.42 + r() * 0.12), r1 = R * (0.6 + r() * 0.34), rm = (r0 + r1) / 2, a2 = a + (r() - 0.5) * 0.14;
      g.lineWidth = 1.5 + r() * 1.8; g.beginPath();
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * rm, Math.sin(a) * rm); g.lineTo(Math.cos(a2) * r1, Math.sin(a2) * r1); g.stroke();
      g.beginPath(); g.arc(Math.cos(a2) * r1, Math.sin(a2) * r1, 3 + r() * 5, 0, 7); g.fill();
    }
    // marcas finas en el borde, como una escala grabada
    for (let i = 0; i < 240; i++) {
      const a = (i / 240) * 6.283, l = i % 10 ? 10 : 26; g.lineWidth = i % 10 ? 1.4 : 3;
      g.beginPath(); g.moveTo(Math.cos(a) * (R * 0.985 - l), Math.sin(a) * (R * 0.985 - l)); g.lineTo(Math.cos(a) * R * 0.985, Math.sin(a) * R * 0.985); g.stroke();
    }
  });

  /* =====================================================================
     SHADERS
     ===================================================================== */
  const VS_P = 'varying vec2 vP; varying vec2 vUv; void main(){ vP=position.xy; vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  // anillos holográficos: 0 escala con marcas · 1 arcos · 2 punteado con destello que corre
  const FS_ANILLO = `uniform vec3 uCol; uniform float uT,uKind,uA,uIn,uOut,uBusy; varying vec2 vP;
#define TAU 6.2831853
void main(){ float r=length(vP); float a=atan(vP.y,vP.x)/TAU+0.5; float w=clamp((r-uIn)/(uOut-uIn),0.0,1.0); float al=0.0;
 if(uKind<0.5){ float t=step(fract(a*180.0),0.16)*(1.0-smoothstep(0.55,0.9,w)); float big=step(fract(a*12.0),0.01); al=t*0.6+big; }
 else if(uKind<1.5){ float s=fract(a*5.0); al=step(0.06,s)*step(s,0.58)*(1.0-abs(w-0.5)*2.0)*1.1; }
 else { float d=step(0.45,fract(a*64.0)); float h=pow(max(0.0,cos((a-fract(uT*(0.12+uBusy*0.55)))*TAU)),24.0); al=(d*0.3+h*1.8)*(1.0-abs(w-0.5)*2.0); }
 gl_FragColor=vec4(uCol*(1.4+uBusy*1.6),al*uA); }`;
  // capa de circuitos sobre la puerta: ondas que corren hacia afuera + línea del escáner
  const FS_CIRC = `uniform sampler2D uTex; uniform vec3 uCol; uniform float uT,uFlow,uScan,uScanY,uA; varying vec2 vP; varying vec2 vUv;
void main(){ float m=texture2D(uTex,vUv).r; float r=length(vP);
 float ola=pow(0.5+0.5*sin(r*16.0-uT*(1.6+uFlow*7.0)),3.0);
 float sc=uScan*exp(-pow((vP.y-uScanY)*12.0,2.0));
 float g=m*(0.16+0.9*ola*(0.25+uFlow)+sc*3.5)+sc*0.1;
 gl_FragColor=vec4(uCol*g*2.4,clamp(g,0.0,1.0)*uA); }`;
  // panel de la pared: rejilla hexagonal que se desvanece lejos de la bóveda
  const FS_HEX = `uniform vec3 uCol; uniform float uT,uA,uBusy; varying vec2 vP;
float hx(vec2 p){ p=abs(p); return max(dot(p,vec2(0.5,0.8660254)),p.x); }
void main(){ float r=length(vP); if(r<1.4) discard;
 vec2 s=vec2(1.0,1.7320508)*0.2; vec2 a=mod(vP,s)-s*0.5; vec2 b=mod(vP-s*0.5,s)-s*0.5; vec2 gv=dot(a,a)<dot(b,b)?a:b;
 float e=1.0-smoothstep(0.0,0.008,abs(hx(gv)-0.092));
 float caida=exp(-(r-1.4)*1.5); float pulso=0.5+0.5*sin(r*5.0-uT*(1.2+uBusy*5.0));
 gl_FragColor=vec4(uCol*1.7,e*caida*(0.08+0.4*pulso*(0.25+uBusy))*uA); }`;
  // interior de la cámara: líneas de luz que crecen al abrir
  const FS_CAMARA = `uniform vec3 uCol; uniform float uT,uGlow; varying vec2 vUv;
void main(){ float l=pow(abs(sin(vUv.y*34.0)),60.0); float c=pow(abs(sin(vUv.x*3.14159*40.0)),80.0);
 float corre=pow(fract(vUv.y*2.0-uT*0.35),8.0);
 vec3 base=vec3(0.012,0.016,0.026)+vec3(0.03,0.025,0.01)*vUv.y;
 gl_FragColor=vec4(base+uCol*((l+c*0.6)*(0.1+uGlow*0.8)+corre*l*uGlow*1.1),1.0); }`;
  const FS_FONDO = `uniform vec3 uCol; uniform float uGlow,uT; varying vec2 vP;
void main(){ float r=length(vP)/1.25; float h=1.0-smoothstep(0.0,1.0,r);
 float an=pow(abs(sin(r*22.0-uT*2.0)),30.0)*(1.0-r);
 gl_FragColor=vec4(uCol*(h*h*0.6+an*0.8)*(0.12+uGlow*0.9)+vec3(0.01),1.0); }`;
  // partículas suaves (polvo, chispas, vapor)
  const VS_PART = `attribute float aS; attribute vec3 aC; attribute float aA; uniform float uPx; varying vec3 vC; varying float vA;
void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=aS*uPx*(70.0/-mv.z); vC=aC; vA=aA; }`;
  const FS_PART = 'varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; float s=pow(1.0-d*2.0,2.0); gl_FragColor=vec4(vC*s*2.2,s*vA); }';

  /* =====================================================================
     MONTAR: arma la escena dentro de la caja de la bóveda
     ===================================================================== */
  const COL = { cerrada: '#2fd4ff', pidiendo: '#ffb13b', verif: '#8f7bff', error: '#ff2d4a', desbloq: '#33ffa2', abierta: '#33ffa2' };
  const TXT = { cerrada: 'BLOQUEADA', pidiendo: 'IDENTIFÍCATE', verif: 'VERIFICANDO…', error: 'ACCESO DENEGADO', desbloq: 'ACCESO CONCEDIDO', abierta: 'ABIERTA' };

  // si algo falla al armar la escena, se regresa a la puerta de siempre (nunca se queda en negro)
  async function montar(bv) {
    try { await armar(bv); } catch (e) {
      console.warn('Bóveda 3D: se usa la puerta normal', e);
      const w = bv && bv.querySelector('.b3d');
      if (w) {
        const cara = bv.querySelector('.bv-cara');
        w.querySelectorAll('.bv-sello, .bv-tag').forEach((x) => cara && cara.append(x));
        w.remove();
      }
      bv && bv.classList.remove('bv3d');
    }
  }

  async function armar(bv) {
    if (!bv || bv.dataset.b3d || !hayWebGL()) return;
    bv.dataset.b3d = '1';
    const caja = bv.querySelector('.bv-caja'), puerta = bv.querySelector('.bv-puerta');
    if (!caja || !puerta) return;
    const reducir = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const chico = matchMedia('(max-width: 700px)').matches || (navigator.hardwareConcurrency || 8) <= 4;

    // HUD encima del lienzo (texto en HTML para que se lea nítido)
    const wrap = document.createElement('div');
    wrap.className = 'b3d arrancando';
    wrap.innerHTML = `<canvas class="b3d-cv"></canvas>
      <div class="b3d-hud" aria-hidden="true">
        <i class="b3d-c tl"></i><i class="b3d-c tr"></i><i class="b3d-c bl"></i><i class="b3d-c br"></i>
        <div class="b3d-top"><span class="b3d-id">BÓVEDA · B-01</span><span class="b3d-est" data-est>INICIANDO</span></div>
        <div class="b3d-bot"><span data-hex>0x0000</span><span data-reloj>--:--:--</span></div>
        <div class="b3d-scan"></div><div class="b3d-glitch"></div><div class="b3d-boot"><b>INICIANDO SISTEMA</b><span></span></div>
      </div>`;
    caja.prepend(wrap);
    bv.classList.add('bv3d');
    // el saldo y el sello se pasan al HUD (mismos id: v-boveda.js los sigue llenando)
    const hud = wrap.querySelector('.b3d-hud');
    const sello = bv.querySelector('.bv-sello'), tag = bv.querySelector('.bv-tag');
    if (sello) hud.querySelector('.b3d-top').after(sello);
    if (tag) hud.appendChild(tag);

    let L;
    try { L = await cargarLibs(); } catch {
      wrap.remove(); bv.classList.remove('bv3d'); delete bv.dataset.b3d;
      if (sello) puerta.querySelector('.bv-cara')?.append(sello);
      if (tag) puerta.querySelector('.bv-cara')?.append(tag);
      return; // sin internet o sin CDN: se queda la puerta de siempre
    }
    // la app arma la pantalla fuera del documento y la pega al terminar de cargar: se espera a que aparezca
    for (let i = 0; !wrap.isConnected; i++) {
      if (i > 300) return; // ~15 s: esa pantalla ya no se mostró (se cambió de sección)
      await new Promise((r) => setTimeout(r, 50));
    }
    const { THREE } = L;
    const cv = wrap.querySelector('canvas');

    /* ---------- render ---------- */
    let ren;
    try { ren = new THREE.WebGLRenderer({ canvas: cv, antialias: !chico, powerPreference: 'high-performance' }); }
    catch { wrap.remove(); bv.classList.remove('bv3d'); return; }
    const px = Math.min(devicePixelRatio || 1, chico ? 1.5 : 2);
    ren.setPixelRatio(px);
    ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.0;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#04060c');
    const cam = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    cam.position.set(0, 0, 6.6);
    const pmrem = new THREE.PMREMGenerator(ren);
    // estudio propio para los reflejos: cuarto oscuro con paneles de luz suaves
    // (RoomEnvironment trae luces tan intensas que el bloom quemaba el metal)
    const estudio = new THREE.Scene();
    const cuarto = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.035, 0.04, 0.05), side: THREE.BackSide }));
    estudio.add(cuarto);
    [[[0, 4.8, 0], [6, 0.1, 3], [2.2, 2.2, 2.3]], [[-4.8, 1, 1], [0.1, 3, 5], [1.4, 1.5, 1.7]], [[4.8, -1, 2], [0.1, 2, 4], [0.3, 1.2, 1.8]],
     [[0, 0, 4.8], [4, 1.2, 0.1], [1.6, 1.6, 1.7]], [[0, -4.8, 0], [4, 0.1, 4], [0.5, 0.35, 0.2]]].forEach(([pos, tamano, c]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...tamano), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })); m.position.set(...pos); estudio.add(m);
    });
    const envTex = pmrem.fromScene(estudio, 0.03).texture;
    estudio.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    scene.environment = envTex;
    const composer = new L.EffectComposer(ren);
    composer.addPass(new L.RenderPass(scene, cam));
    const bloom = new L.UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.4, 1.35);
    composer.addPass(bloom);
    composer.addPass(new L.OutputPass());

    const desechar = [];
    const D = (x) => (desechar.push(x), x);
    const col = new THREE.Color(COL.cerrada), colMeta = new THREE.Color(COL.cerrada);

    /* ---------- luces ---------- */
    scene.add(new THREE.AmbientLight('#8090b0', 0.25));
    const llave = new THREE.DirectionalLight('#fff3e2', 1.3); llave.position.set(-3, 4, 6); scene.add(llave);
    const borde = new THREE.PointLight('#2fd4ff', 18, 12, 2); borde.position.set(3, -2.2, 2.5); scene.add(borde);
    const luzCamara = new THREE.PointLight('#ffc46b', 0, 6, 2); luzCamara.position.set(0, 0, -0.7); scene.add(luzCamara);

    /* ---------- materiales ---------- */
    const cep = new THREE.CanvasTexture(lienzoCepillado(chico ? 512 : 1024)); cep.colorSpace = THREE.SRGBColorSpace; cep.anisotropy = 8;
    const cepR = new THREE.CanvasTexture(lienzoCepillado(chico ? 512 : 1024)); cepR.anisotropy = 8;
    D(cep); D(cepR);
    const acero = D(new THREE.MeshPhysicalMaterial({ color: '#7d848d', metalness: 1, roughness: 0.34, map: cep, roughnessMap: cepR, clearcoat: 0.5, clearcoatRoughness: 0.25, envMapIntensity: 1 }));
    const aceroOsc = D(new THREE.MeshPhysicalMaterial({ color: '#333840', metalness: 1, roughness: 0.4, clearcoat: 0.3, envMapIntensity: 0.9 }));
    const cromo = D(new THREE.MeshPhysicalMaterial({ color: '#d9dee4', metalness: 1, roughness: 0.12, clearcoat: 1, envMapIntensity: 1.2 }));
    const muro = D(new THREE.MeshStandardMaterial({ color: '#12161d', metalness: 0.85, roughness: 0.5, envMapIntensity: 0.7 }));
    const oro = D(new THREE.MeshPhysicalMaterial({ color: '#f2c460', metalness: 1, roughness: 0.22, clearcoat: 0.6, envMapIntensity: 1.4 }));
    const holo = (kind, rin, rout) => D(new THREE.ShaderMaterial({ uniforms: { uCol: { value: col }, uT: { value: 0 }, uKind: { value: kind }, uA: { value: 1 }, uIn: { value: rin }, uOut: { value: rout }, uBusy: { value: 0 } },
      vertexShader: VS_P, fragmentShader: FS_ANILLO, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));

    /* ---------- pared con el hueco ---------- */
    const forma = new THREE.Shape(); forma.moveTo(-6, -6); forma.lineTo(6, -6); forma.lineTo(6, 6); forma.lineTo(-6, 6); forma.lineTo(-6, -6);
    const hueco = new THREE.Path(); hueco.absarc(0, 0, 1.25, 0, Math.PI * 2, true); forma.holes.push(hueco);
    const pared = new THREE.Mesh(D(new THREE.ExtrudeGeometry(forma, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 4, curveSegments: 128 })), muro);
    pared.position.z = -0.12; scene.add(pared);
    const hexU = { uCol: { value: col }, uT: { value: 0 }, uA: { value: 1 }, uBusy: { value: 0 } };
    const hex = new THREE.Mesh(D(new THREE.PlaneGeometry(12, 12)), D(new THREE.ShaderMaterial({ uniforms: hexU, vertexShader: VS_P, fragmentShader: FS_HEX, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    hex.position.z = 0.152; scene.add(hex);
    // aros del marco: uno de cromo y uno de luz
    const aro = new THREE.Mesh(D(new THREE.TorusGeometry(1.27, 0.05, 24, 160)), cromo); aro.position.z = 0.15; scene.add(aro);
    const aroLuzM = D(new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    const aroLuz = new THREE.Mesh(D(new THREE.TorusGeometry(1.345, 0.012, 12, 200)), aroLuzM); aroLuz.position.z = 0.16; scene.add(aroLuz);
    // bisagras
    [0.55, -0.55].forEach((y) => {
      const b = new THREE.Mesh(D(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 32)), cromo); b.position.set(-1.22, y, 0.22); scene.add(b);
      const p = new THREE.Mesh(D(new THREE.BoxGeometry(0.28, 0.32, 0.06)), aceroOsc); p.position.set(-1.38, y, 0.18); scene.add(p);
    });

    /* ---------- cámara interior (lo que se ve al abrir) ---------- */
    const camU = { uCol: { value: new THREE.Color('#ffbe55') }, uT: { value: 0 }, uGlow: { value: 0 } };
    const tubo = new THREE.Mesh(D(new THREE.CylinderGeometry(1.25, 1.25, 1.6, 96, 1, true)), D(new THREE.ShaderMaterial({ uniforms: camU, vertexShader: VS_P, fragmentShader: FS_CAMARA, side: THREE.BackSide })));
    tubo.rotation.x = Math.PI / 2; tubo.position.z = -0.9; scene.add(tubo);
    const fondo = new THREE.Mesh(D(new THREE.CircleGeometry(1.25, 96)), D(new THREE.ShaderMaterial({ uniforms: camU, vertexShader: VS_P, fragmentShader: FS_FONDO })));
    fondo.position.z = -1.68; scene.add(fondo);
    // el núcleo: icosaedro de luz dorada con monedas que orbitan
    const nucleo = new THREE.Group(); nucleo.position.z = -0.95; scene.add(nucleo);
    const icoM = D(new THREE.LineBasicMaterial({ color: new THREE.Color(1.7, 1.2, 0.45), toneMapped: false, transparent: true, opacity: 0.9 }));
    const ico = new THREE.LineSegments(D(new THREE.EdgesGeometry(D(new THREE.IcosahedronGeometry(0.36, 1)))), icoM); nucleo.add(ico);
    const esferaM = D(new THREE.MeshStandardMaterial({ color: '#241500', emissive: '#ffb84a', emissiveIntensity: 0.4, metalness: 0.4, roughness: 0.3 }));
    const esfera = new THREE.Mesh(D(new THREE.SphereGeometry(0.17, 48, 48)), esferaM); nucleo.add(esfera);
    const NM = 36, monedas = new THREE.InstancedMesh(D(new THREE.CylinderGeometry(0.075, 0.075, 0.016, 32)), oro, NM); nucleo.add(monedas);
    const mtmp = new THREE.Object3D();

    /* ---------- la puerta ---------- */
    const bisagra = new THREE.Group(); bisagra.position.set(-1.02, 0, 0); scene.add(bisagra);
    const hoja = new THREE.Group(); hoja.position.x = 1.02; bisagra.add(hoja);
    const cuerpo = new THREE.Mesh(D(new THREE.CylinderGeometry(1, 1, 0.34, 160, 1)), [aceroOsc, acero, aceroOsc]);
    cuerpo.rotation.x = Math.PI / 2; hoja.add(cuerpo);
    // escalones torneados al frente
    [[0.94, 0.022], [0.74, 0.03], [0.5, 0.018]].forEach(([r, t]) => { const m = new THREE.Mesh(D(new THREE.TorusGeometry(r, t, 18, 160)), cromo); m.position.z = 0.172; hoja.add(m); });
    const disco = new THREE.Mesh(D(new THREE.CylinderGeometry(0.72, 0.74, 0.05, 128)), aceroOsc); disco.rotation.x = Math.PI / 2; disco.position.z = 0.19; hoja.add(disco);
    // circuitos que brillan
    const circT = D(new THREE.CanvasTexture(lienzoCircuito(chico ? 1024 : 2048))); circT.anisotropy = 8;
    const circU = { uTex: { value: circT }, uCol: { value: col }, uT: { value: 0 }, uFlow: { value: 0 }, uScan: { value: 0 }, uScanY: { value: 0 }, uA: { value: 1 } };
    const circ = new THREE.Mesh(D(new THREE.CircleGeometry(0.985, 128)), D(new THREE.ShaderMaterial({ uniforms: circU, vertexShader: VS_P, fragmentShader: FS_CIRC, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    circ.position.z = 0.218; hoja.add(circ);
    // 24 luces en el borde (indicador de estado)
    const leds = [];
    const ledG = D(new THREE.BoxGeometry(0.07, 0.022, 0.02));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + Math.PI / 2, m = D(new THREE.MeshBasicMaterial({ color: col.clone(), toneMapped: false }));
      const l = new THREE.Mesh(ledG, m); l.position.set(Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0.2); l.rotation.z = a + Math.PI / 2; hoja.add(l); leds.push(l);
    }
    // la rueda: cubo de cromo, 5 rayos con perillas y aro
    const rueda = new THREE.Group(); rueda.position.z = 0.27; hoja.add(rueda);
    const cubo = new THREE.Mesh(D(new THREE.CylinderGeometry(0.19, 0.21, 0.14, 64)), cromo); cubo.rotation.x = Math.PI / 2; rueda.add(cubo);
    const lenteM = D(new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    const lente = new THREE.Mesh(D(new THREE.SphereGeometry(0.075, 32, 32)), lenteM); lente.position.z = 0.07; rueda.add(lente);
    const aroLente = new THREE.Mesh(D(new THREE.TorusGeometry(0.11, 0.012, 12, 64)), lenteM); aroLente.position.z = 0.075; rueda.add(aroLente);
    const rayoG = D(new THREE.CylinderGeometry(0.032, 0.04, 0.42, 24)), perillaG = D(new THREE.SphereGeometry(0.07, 32, 32));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2, r = new THREE.Mesh(rayoG, cromo); r.position.set(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0); r.rotation.z = a - Math.PI / 2; rueda.add(r);
      const p = new THREE.Mesh(perillaG, cromo); p.position.set(Math.cos(a) * 0.66, Math.sin(a) * 0.66, 0.02); rueda.add(p);
    }
    const aroRueda = new THREE.Mesh(D(new THREE.TorusGeometry(0.6, 0.028, 16, 120)), cromo); rueda.add(aroRueda);
    // 12 pernos que entran y salen del marco
    const pernos = [], pernoG = D(new THREE.CylinderGeometry(0.06, 0.06, 0.36, 32));
    const puntaG = D(new THREE.CylinderGeometry(0.062, 0.062, 0.04, 32)), puntaM = D(new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12, g = new THREE.Group(); g.rotation.z = a - Math.PI / 2;
      const p = new THREE.Mesh(pernoG, cromo); g.add(p);
      const pt = new THREE.Mesh(puntaG, puntaM); pt.position.y = 0.19; g.add(pt);
      hoja.add(g); pernos.push({ g, a, chispa: false });
    }
    const ponPernos = (k) => pernos.forEach((p, i) => {
      const s = 0.8, local = Math.min(1, Math.max(0, k * (1 + s) - (i / 12) * s));
      const e = local < 0.5 ? 4 * local * local * local : 1 - Math.pow(-2 * local + 2, 3) / 2;
      const r = 1.06 - e * 0.27;
      p.g.position.set(Math.cos(p.a) * r, Math.sin(p.a) * r, 0);
      p.local = local;
    });

    /* ---------- hologramas al frente ---------- */
    const anillos = [
      new THREE.Mesh(D(new THREE.RingGeometry(1.5, 1.6, 256, 1)), holo(0, 1.5, 1.6)),
      new THREE.Mesh(D(new THREE.RingGeometry(1.66, 1.69, 256, 1)), holo(1, 1.66, 1.69)),
      new THREE.Mesh(D(new THREE.RingGeometry(1.42, 1.445, 256, 1)), holo(2, 1.42, 1.445)),
    ];
    anillos.forEach((m, i) => { m.position.z = 0.3 + i * 0.02; scene.add(m); });
    const escanerM = D(new THREE.MeshBasicMaterial({ color: col, toneMapped: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    const escaner = new THREE.Mesh(D(new THREE.PlaneGeometry(2.5, 0.012)), escanerM); escaner.position.z = 0.42; scene.add(escaner);

    /* ---------- partículas: polvo, chispas y vapor ---------- */
    const NP = chico ? 520 : 1100, NPOLVO = chico ? 140 : 320;
    const pg = new THREE.BufferGeometry();
    const P = new Float32Array(NP * 3), C = new Float32Array(NP * 3), S = new Float32Array(NP), A = new Float32Array(NP);
    const vel = new Float32Array(NP * 3), vida = new Float32Array(NP), vmax = new Float32Array(NP), tipo = new Uint8Array(NP), s0 = new Float32Array(NP);
    pg.setAttribute('position', new THREE.BufferAttribute(P, 3)); pg.setAttribute('aC', new THREE.BufferAttribute(C, 3));
    pg.setAttribute('aS', new THREE.BufferAttribute(S, 1)); pg.setAttribute('aA', new THREE.BufferAttribute(A, 1));
    D(pg);
    const partU = { uPx: { value: px } };
    const particulas = new THREE.Points(pg, D(new THREE.ShaderMaterial({ uniforms: partU, vertexShader: VS_PART, fragmentShader: FS_PART, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    particulas.frustumCulled = false; scene.add(particulas);
    const nuevoPolvo = (i, inicio) => {
      P[i * 3] = (Math.random() - 0.5) * 5; P[i * 3 + 1] = inicio ? (Math.random() - 0.5) * 4 : -2.1; P[i * 3 + 2] = 0.3 + Math.random() * 2.2;
      vel[i * 3] = (Math.random() - 0.5) * 0.04; vel[i * 3 + 1] = 0.03 + Math.random() * 0.08; vel[i * 3 + 2] = 0;
      S[i] = 0.25 + Math.random() * 0.55; const k = 0.35 + Math.random() * 0.4; C[i * 3] = k * 0.7; C[i * 3 + 1] = k * 0.85; C[i * 3 + 2] = k; A[i] = 0.25 + Math.random() * 0.35; tipo[i] = 0;
    };
    for (let i = 0; i < NP; i++) { if (i < NPOLVO) nuevoPolvo(i, true); else { A[i] = 0; S[i] = 0; tipo[i] = 9; } }
    let cursor = NPOLVO;
    const libre = () => { for (let k = 0; k < NP - NPOLVO; k++) { const i = NPOLVO + ((cursor - NPOLVO + k) % (NP - NPOLVO)); if (tipo[i] === 9) { cursor = i + 1; return i; } } return -1; };
    const vtmp = new THREE.Vector3();
    function chispas(pos, dir, n, color) {
      for (let k = 0; k < n; k++) {
        const i = libre(); if (i < 0) return;
        P[i * 3] = pos.x; P[i * 3 + 1] = pos.y; P[i * 3 + 2] = pos.z;
        const sp = 1.2 + Math.random() * 2.6;
        vel[i * 3] = dir.x * sp + (Math.random() - 0.5) * 1.6; vel[i * 3 + 1] = dir.y * sp + (Math.random() - 0.5) * 1.6; vel[i * 3 + 2] = 0.6 + Math.random() * 1.8;
        vida[i] = vmax[i] = 0.35 + Math.random() * 0.55; s0[i] = S[i] = 0.18 + Math.random() * 0.3;
        C[i * 3] = color.r; C[i * 3 + 1] = color.g; C[i * 3 + 2] = color.b; A[i] = 1; tipo[i] = 1;
      }
    }
    function vapor(n) {
      for (let k = 0; k < n; k++) {
        const i = libre(); if (i < 0) return;
        const a = Math.random() * Math.PI * 2, r = 1.0 + Math.random() * 0.2;
        P[i * 3] = Math.cos(a) * r; P[i * 3 + 1] = Math.sin(a) * r; P[i * 3 + 2] = 0.2 + Math.random() * 0.1;
        const sp = 0.4 + Math.random() * 0.9;
        vel[i * 3] = Math.cos(a) * sp; vel[i * 3 + 1] = Math.sin(a) * sp + 0.15; vel[i * 3 + 2] = 0.5 + Math.random() * 1.1;
        vida[i] = vmax[i] = 1.2 + Math.random() * 1.2; s0[i] = 1.2 + Math.random() * 1.8; S[i] = s0[i];
        const k2 = 0.22 + Math.random() * 0.12; C[i * 3] = k2 * 0.8; C[i * 3 + 1] = k2 * 0.95; C[i * 3 + 2] = k2; A[i] = 0.5; tipo[i] = 2;
      }
    }
    function moverParticulas(dt) {
      for (let i = 0; i < NP; i++) {
        const t = tipo[i]; if (t === 9) continue;
        const j = i * 3;
        if (t === 0) {
          P[j] += vel[j] * dt; P[j + 1] += vel[j + 1] * dt;
          if (P[j + 1] > 2.2) nuevoPolvo(i, false);
          continue;
        }
        vida[i] -= dt;
        if (vida[i] <= 0) { tipo[i] = 9; A[i] = 0; S[i] = 0; continue; }
        const f = vida[i] / vmax[i];
        if (t === 1) { vel[j + 1] -= 4.2 * dt; vel[j] *= 0.985; vel[j + 2] *= 0.985; A[i] = f; S[i] = s0[i] * (0.4 + f * 0.6); }
        else { vel[j] *= 0.97; vel[j + 1] *= 0.97; vel[j + 2] *= 0.97; A[i] = 0.45 * f * (1 - f) * 4; S[i] = s0[i] * (1.6 - f); }
        P[j] += vel[j] * dt; P[j + 1] += vel[j + 1] * dt; P[j + 2] += vel[j + 2] * dt;
      }
      pg.attributes.position.needsUpdate = true; pg.attributes.aA.needsUpdate = true; pg.attributes.aS.needsUpdate = true; pg.attributes.aC.needsUpdate = true;
    }

    /* ---------- animación: valores con transiciones ---------- */
    const V = { puerta: 0, perno: 0, rueda: 0, brillo: 0, ocupado: 0, escaneo: 0, sacude: 0, hover: 0 };
    const tw = [];
    const eio = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
    const lin = (p) => p;
    const to = (k, b, dur, e = eio, delay = 0) => {
      for (let i = tw.length; i--;) if (tw[i].k === k) tw.splice(i, 1);
      if (reducir) { V[k] = b; return; }
      tw.push({ k, a: null, b, d: Math.max(dur, 0.001), t: -delay, e });
    };
    const pasoTw = (dt) => {
      for (let i = tw.length; i--;) {
        const w = tw[i]; w.t += dt; if (w.t < 0) continue;
        if (w.a === null) w.a = V[w.k];
        const p = Math.min(1, w.t / w.d); V[w.k] = w.a + (w.b - w.a) * w.e(p);
        if (p >= 1) tw.splice(i, 1);
      }
    };

    /* ---------- estado: se lee de las clases que pone v-boveda.js ---------- */
    const estEl = hud.querySelector('[data-est]');
    let modo = '';
    const leerModo = () => {
      const c = bv.classList;
      return c.contains('error') ? 'error' : c.contains('abierta') ? 'abierta' : c.contains('desbloq') ? 'desbloq' : c.contains('verif') ? 'verif' : c.contains('pidiendo') ? 'pidiendo' : 'cerrada';
    };
    let antes = { des: false, abi: false };
    const vib = (p) => { try { if (navigator.vibrate && !reducir) navigator.vibrate(p); } catch { /* sin vibración */ } };
    function aplicar(inicial) {
      const c = bv.classList, des = c.contains('desbloq'), abi = c.contains('abierta'), m = leerModo();
      if (inicial && c.contains('sin-anim')) {
        V.puerta = abi ? 1 : 0; V.perno = des ? 1 : 0; V.rueda = des ? -Math.PI * 3.2 : 0; V.brillo = abi ? 1 : 0;
        pernos.forEach((p) => { p.chispa = des; });
      } else {
        if (des && !antes.des) { to('rueda', -Math.PI * 3.2, 0.95, eio); to('perno', 1, 0.62, lin, 0.62); pernos.forEach((p) => { p.chispa = false; }); vib([18, 40, 18]); }
        if (!des && antes.des) { to('rueda', 0, 0.9, eio); to('perno', 0, 0.5, lin); }
        if (abi && !antes.abi) { to('puerta', 1, 1.45, eio); to('brillo', 1, 1.6, eio, 0.25); setTimeout(() => { if (bv.classList.contains('abierta')) vapor(chico ? 90 : 220); }, reducir ? 0 : 120); }
        if (!abi && antes.abi) { to('puerta', 0, 1.15, eio); to('brillo', 0, 0.9, eio); }
      }
      if (m !== modo) {
        if (m === 'error') { V.sacude = 1; wrap.classList.remove('glitch'); void wrap.offsetWidth; wrap.classList.add('glitch'); vib([60, 40, 60]); }
        if (m === 'verif') { V.escaneo = 0; to('escaneo', 1, 0.9, lin); SND.escaneo(); }
        SND.zumbido(m === 'pidiendo' || m === 'verif');
        to('ocupado', m === 'pidiendo' ? 0.5 : m === 'verif' ? 1 : m === 'error' ? 0.8 : 0, 0.4);
        colMeta.set(COL[m]);
        estEl.textContent = TXT[m];
        wrap.dataset.modo = m;
        modo = m;
      }
      antes = { des, abi };
    }
    const mo = new MutationObserver(() => aplicar(false));
    mo.observe(bv, { attributes: true, attributeFilter: ['class'] });
    aplicar(true);
    const pEnter = () => { V.hoverMeta = 1; SND.clic(); }, pLeave = () => { V.hoverMeta = 0; };
    puerta.addEventListener('pointerenter', pEnter); puerta.addEventListener('pointerleave', pLeave);

    /* ---------- cámara que sigue el puntero ---------- */
    let mx = 0, my = 0, tmx = 0, tmy = 0;
    const pMove = (e) => { const b = caja.getBoundingClientRect(); tmx = (e.clientX - b.left) / b.width - 0.5; tmy = (e.clientY - b.top) / b.height - 0.5; };
    const pOut = () => { tmx = 0; tmy = 0; };
    if (!reducir) { caja.addEventListener('pointermove', pMove); caja.addEventListener('pointerleave', pOut); }

    /* ---------- tamaño y visibilidad ---------- */
    const tam = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return;
      ren.setSize(w, h, false); composer.setPixelRatio(px); composer.setSize(w, h);
      cam.aspect = w / h; cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(tam); ro.observe(wrap); tam();
    let enPantalla = true;
    const io = new IntersectionObserver((es) => { enPantalla = es[0]?.isIntersecting !== false; }); io.observe(wrap);

    /* ---------- HUD: reloj y flujo de datos ---------- */
    const hexEl = hud.querySelector('[data-hex]'), relojEl = hud.querySelector('[data-reloj]');
    let tHud = 0;
    const pasoHud = (dt) => {
      tHud += dt; if (tHud < (V.ocupado > 0.3 ? 0.07 : 0.5)) return; tHud = 0;
      const h = Math.floor(Math.random() * 0xffffff).toString(16).toUpperCase().padStart(6, '0');
      hexEl.textContent = `0x${h} · ${(V.perno * 100).toFixed(0).padStart(3, '0')}%`;
      relojEl.textContent = new Date().toLocaleTimeString('es-MX', { hour12: false });
    };

    /* ---------- cuadro por cuadro ---------- */
    const reloj = new THREE.Clock();
    let t = 0, vivo = true, primero = true;
    const vec = new THREE.Vector3(), dirP = new THREE.Vector3(), base = new THREE.Vector3();
    function apagar() {
      vivo = false; mo.disconnect(); ro.disconnect(); io.disconnect(); SND.zumbido(false);
      puerta.removeEventListener('pointerenter', pEnter); puerta.removeEventListener('pointerleave', pLeave);
      caja.removeEventListener('pointermove', pMove); caja.removeEventListener('pointerleave', pOut);
      desechar.forEach((x) => x.dispose && x.dispose()); envTex.dispose(); pmrem.dispose(); composer.dispose?.(); ren.dispose();
    }
    function cuadro() {
      if (!vivo) return;
      if (!wrap.isConnected) { apagar(); return; }
      requestAnimationFrame(cuadro);
      const dt = Math.min(reloj.getDelta(), 0.05);
      if (document.hidden || (!enPantalla && !primero)) return; // el primer cuadro se pinta siempre
      t += dt;
      pasoTw(dt);
      V.hover += ((V.hoverMeta || 0) - V.hover) * Math.min(1, dt * 8);
      col.lerp(colMeta, Math.min(1, dt * 5));

      // puerta: primero sale hacia el frente, luego gira sobre la bisagra
      const sal = Math.min(1, V.puerta / 0.22), gira = Math.max(0, (V.puerta - 0.12) / 0.88);
      bisagra.position.z = 0.34 * (sal < 1 ? eio(sal) : 1);
      bisagra.rotation.y = -1.92 * eio(Math.min(1, gira));
      rueda.rotation.z = V.rueda - V.hover * 0.28 + Math.sin(t * 0.6) * 0.004;
      ponPernos(V.perno);
      // chispas cuando cada perno termina de salir del marco
      pernos.forEach((p) => {
        if (!p.chispa && p.local > 0.55 && V.perno > 0 && !reducir) {
          p.chispa = true; p.g.getWorldPosition(vec); dirP.set(Math.cos(p.a), Math.sin(p.a), 0);
          vec.addScaledVector(dirP, 0.15); chispas(vec, dirP, chico ? 6 : 14, new THREE.Color(1, 0.75, 0.4));
        }
      });

      // luces de estado en el borde
      const ocupado = V.ocupado;
      leds.forEach((l, i) => {
        let k;
        if (modo === 'desbloq' || modo === 'abierta') k = V.perno * 24 > i ? 1 : 0.15;
        else if (modo === 'error') k = 0.3 + 0.7 * (Math.sin(t * 30) > 0 ? 1 : 0);
        else if (modo === 'pidiendo' || modo === 'verif') { const vel = modo === 'verif' ? 16 : 5; const d = ((t * vel - i) % 24 + 24) % 24; k = 0.12 + Math.max(0, 1 - d / 5) * 1.2; }
        else k = 0.25 + 0.2 * Math.sin(t * 1.6 + i * 0.26);
        l.material.color.copy(col).multiplyScalar(0.4 + k * 2.6);
      });
      lenteM.color.copy(col).multiplyScalar(1.6 + Math.sin(t * (2 + ocupado * 8)) * 0.6 + ocupado);
      puntaM.color.copy(col).multiplyScalar(1.3);
      aroLuzM.color.copy(col).multiplyScalar(1.4 + ocupado * 1.4 + Math.sin(t * 2) * 0.2);
      borde.color.copy(col); borde.intensity = 14 + ocupado * 20;

      // hologramas: giran, se aceleran al verificar y se apagan cuando la puerta se abre
      const fuera = 1 - V.puerta * 0.97;
      anillos.forEach((m, i) => {
        m.rotation.z += dt * [0.05, -0.12, 0.2][i] * (1 + ocupado * 6);
        const u = m.material.uniforms; u.uT.value = t; u.uBusy.value = ocupado; u.uA.value = fuera * (modo === 'error' ? 0.5 + 0.5 * (Math.random() > 0.3 ? 1 : 0) : 1);
        m.scale.setScalar(1 + Math.sin(t * 1.3 + i) * 0.004 + V.puerta * 0.12);
      });
      circU.uT.value = t; circU.uFlow.value = ocupado + (modo === 'desbloq' ? 1.2 : 0); circU.uA.value = 1;
      // escáner: barre la puerta de arriba a abajo mientras verifica
      const esc = modo === 'verif' ? 1 : 0;
      circU.uScan.value += (esc - circU.uScan.value) * Math.min(1, dt * 6);
      const sy = 1.1 - ((t * 1.4) % 1) * 2.2;
      circU.uScanY.value = sy; escaner.position.y = sy; escanerM.opacity = circU.uScan.value * 0.9 * (1 - Math.abs(sy) / 1.3);
      escanerM.color.copy(col).multiplyScalar(3);
      escaner.scale.x = Math.sqrt(Math.max(0, 1.3 * 1.3 - sy * sy)) / 1.25;
      hexU.uT.value = t; hexU.uBusy.value = ocupado;

      // la cámara interior se enciende al abrir
      camU.uT.value = t; camU.uGlow.value = V.brillo;
      luzCamara.intensity = V.brillo * 4;
      nucleo.visible = V.puerta > 0.02;
      if (nucleo.visible) {
        ico.rotation.set(t * 0.4, t * 0.55, t * 0.2);
        esferaM.emissiveIntensity = 0.5 + V.brillo * 1.5 + Math.sin(t * 3) * 0.3;
        nucleo.position.y = Math.sin(t * 1.2) * 0.04;
        for (let i = 0; i < NM; i++) {
          const a = (i / NM) * Math.PI * 2 + t * 0.7, r = 0.6 + Math.sin(i * 1.7) * 0.05;
          mtmp.position.set(Math.cos(a) * r, Math.sin(a) * r * 0.35 + Math.sin(a * 3 + t) * 0.03, Math.sin(a) * r * 0.5);
          mtmp.rotation.set(a * 2 + t, t * 1.5 + i, 0.4); mtmp.updateMatrix(); monedas.setMatrixAt(i, mtmp.matrix);
        }
        monedas.instanceMatrix.needsUpdate = true;
      }

      // cámara: sigue al puntero y se asoma cuando la puerta está abierta
      mx += (tmx - mx) * Math.min(1, dt * 3); my += (tmy - my) * Math.min(1, dt * 3);
      const ab = eio(Math.min(1, V.puerta));
      base.set(mx * 0.7 + ab * 0.95, -my * 0.55 + ab * 0.12, 6.6 - ab * 1.15);
      V.sacude *= Math.pow(0.02, dt);
      if (V.sacude > 0.01 && !reducir) base.add(vtmp.set((Math.random() - 0.5) * 0.12 * V.sacude, (Math.random() - 0.5) * 0.12 * V.sacude, 0));
      cam.position.copy(base);
      cam.lookAt(-ab * 0.25, 0, -ab * 0.5);

      moverParticulas(dt);
      bloom.strength = 0.6 + ocupado * 0.35 + V.brillo * 0.25;
      composer.render();
      pasoHud(dt);
      if (primero) { primero = false; wrap.classList.remove('arrancando'); wrap.classList.add('listo'); SND.arranque(); }
    }
    cuadro();
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__b3d = { ren, bloom, scene, V, est: () => ({ primero, t, enPantalla, vivo, hidden: document.hidden, w: wrap.clientWidth }) };
  }

  window.Boveda3D = { montar, sonidos: SND };
})();
