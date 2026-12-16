/* Fondo de la Bóveda: universo (nebulosas, galaxias, estrellas) y un agujero negro que sigue al cursor.
   Todo es un solo shader de WebGL a pantalla completa (sin librerías). El agujero negro curva la luz de lo que
   tiene detrás (lente gravitacional de masa puntual), arrastra el espacio a su alrededor (las estrellas cercanas
   orbitan más rápido que las lejanas) y tiene disco de acreción con efecto Doppler, anillo de fotones y la
   imagen del lado de atrás del disco doblada por encima y por debajo de la sombra.
   Solo se ve en la Bóveda: el lienzo va en <body> y se quita solo al salir de esa pantalla.
   Interruptor: borra en index.html la línea de boveda-cosmos.js. */
(() => {
  'use strict';
  const reducir = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const VS = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
  const FS = `precision highp float;
uniform vec2 uRes; uniform float uT; uniform vec2 uBH; uniform float uR; uniform float uGir;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) { v += a * ruido(p); p = m * p; a *= .5; } return v; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

vec3 estrellas(vec2 p, float esc, float dens){
  vec2 g = p * esc, id = floor(g), f = fract(g) - .5;
  float r = h21(id), r2 = h21(id + 7.3);
  vec2 o = (vec2(r2, h21(id + 3.1)) - .5) * .7;
  float d = length(f - o);
  float on = step(1. - dens, r);
  float tam = mix(.035, .11, pow(r2, 6.));
  float tw = .65 + .35 * sin(uT * (.8 + r2 * 2.5) + r * 60.);
  float b = on * (smoothstep(tam, 0., d) + .015 / (d * d * 900. + .3) * step(.9, r2)) * tw;
  vec3 c = mix(vec3(.62, .74, 1.), vec3(1., .86, .7), h21(id + 11.));
  c = mix(c, vec3(1.), .5);
  return c * b;
}

vec3 galaxia(vec2 q, float ang, float incl, float esc, vec3 tinte){
  q = rot(ang) * q; q.y /= incl; q /= esc;
  float r = length(q);
  if (r > 1.4) return vec3(0.);
  float a = atan(q.y, q.x);
  float brazo = pow(.5 + .5 * sin(2. * a - log(r + .02) * 4.2 + uT * .02), 2.5);
  float polvo = fbm(q * 6. + 4.);
  float disco = exp(-r * 3.2) * (.25 + brazo * polvo * 1.4);
  float nucleo = exp(-r * r * 90.) * 1.6 + exp(-r * 9.) * .35;
  return tinte * disco * .55 + vec3(1., .92, .8) * nucleo;
}

vec3 cielo(vec2 p){
  vec3 c = vec3(.016, .009, .04);
  vec2 dr = vec2(uT * .004, uT * .0015);
  float n = fbm(p * 1.2 + dr);
  float n2 = fbm(p * 2.4 - n * 1.6 + 3. + dr);
  float n3 = fbm(p * 1.7 + 9. - dr);
  vec3 violeta = vec3(.56, .42, 1.), magenta = vec3(1., .25, .85), cian = vec3(.25, .89, 1.);
  c += violeta * pow(n, 2.8) * .85;
  c += magenta * pow(n2, 3.4) * .8 * smoothstep(.3, .75, n);
  c += cian * pow(n3, 4.4) * .6;
  // franja de la vía láctea, con polvo oscuro
  float db = dot(p, normalize(vec2(.55, -1.))) + .08;
  float banda = exp(-db * db * 7.) * (.35 + .65 * fbm(p * 3.5 + 1.));
  banda *= 1. - .75 * smoothstep(.48, .68, fbm(p * 7. + 2.));
  c += vec3(.75, .7, 1.) * banda * .22;
  c += estrellas(p, 46., .16) + estrellas(p + 3.7, 110., .22) * .7 + estrellas(p + 9.1, 260., .3) * .45;
  c += estrellas(p + 1.9, 70., .5) * banda * .8;
  c += galaxia(p - vec2(-.62, .3), .5, .42, .085, vec3(.75, .6, 1.));
  c += galaxia(p - vec2(.78, -.33), -.9, .28, .06, vec3(1., .55, .85));
  c += galaxia(p - vec2(.2, .46), 2.1, .7, .035, vec3(.55, .85, 1.));
  return c;
}

vec3 calor(float t){ // de rojo-naranja a blanco azulado
  return mix(mix(vec3(1., .28, .05), vec3(1., .72, .38), smoothstep(0., .5, t)), vec3(1., .96, .9), smoothstep(.5, 1., t));
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5 * uRes) / uRes.y;
  vec2 bh = (uBH - .5 * uRes) / uRes.y;
  float R = uR / uRes.y;                 // radio de la sombra
  vec2 d = uv - bh; float r = length(d);
  float rr = max(r, 1e-4);

  // lente gravitacional (masa puntual): la luz que vemos en uv viene de bh + d·(1 − E²/r²)
  float E = R * 1.25;
  vec2 src = bh + d * (1. - E * E / (rr * rr));
  // arrastre del espacio: lo cercano gira más rápido (como órbitas)
  float giro = uGir * pow(R / rr, 2.2) + uT * .09 * pow(R / rr, 3.);
  src = bh + rot(giro) * (src - bh);
  vec3 col = cielo(src);
  // corrimiento al rojo cerca del horizonte
  col *= smoothstep(R * .98, R * 2.2, r);
  // sombra
  float sombra = smoothstep(R * 1.02, R * .96, r);
  col *= 1. - sombra;

  // disco de acreción (inclinado: casi de canto)
  float inc = .2;
  vec2 dd = rot(-.12) * d;
  vec2 q = vec2(dd.x, dd.y / inc);
  float rd = length(q);
  float rin = R * 1.55, rout = R * 5.2;
  float enDisco = smoothstep(rin * .92, rin * 1.08, rd) * smoothstep(rout, rout * .55, rd);
  vec2 qr = rot(uT * 1.6 * pow(rin / max(rd, 1e-4), 1.5)) * q;
  float vetas = .45 + .9 * fbm(qr / R * 1.6 + vec2(rd / R * 2.3, 0.));
  float temp = pow(rin / max(rd, rin), 1.6);
  float dop = 1. + .55 * (-q.x / max(rd, 1e-4));      // lado que se acerca: más brillante y más blanco
  dop = max(dop, .12);
  vec3 cd = calor(clamp(temp * .9 * dop, 0., 1.)) * temp * vetas * pow(dop, 2.2) * 2.4;
  float delante = step(dd.y, 0.) + (1. - step(dd.y, 0.)) * smoothstep(R * .98, R * 1.06, r);
  col += cd * enDisco * delante;

  // imagen del lado de atrás del disco, doblada por la gravedad alrededor de la sombra (arco arriba y abajo)
  float ah = atan(dd.y, dd.x);
  float halo = exp(-pow((r - R * 1.2) / (R * .22), 2.));
  float arriba = .35 + .65 * smoothstep(-.6, 1., sin(ah));
  vec2 hq = rot(uT * 1.2) * vec2(cos(ah), sin(ah)) * 2.;
  float hv = .5 + .9 * fbm(hq + 5.);
  float hd = 1. + .45 * (-cos(ah));
  col += calor(.7 * hd) * halo * arriba * hv * hd * 3.2 * (1. - sombra * .9);
  // anillo de fotones: fino y brillante, justo en el borde de la sombra
  float anillo = exp(-pow((r - R * 1.03) / (R * .028), 2.));
  col += vec3(1., .88, .7) * anillo * (1.1 + .6 * (-cos(ah)));
  // resplandor suave alrededor
  col += vec3(1., .55, .25) * .09 * exp(-max(r - R, 0.) / (R * 1.1)) * (1. - sombra);

  // viñeta y tono (filmico suave)
  vec2 vq = gl_FragCoord.xy / uRes - .5;
  col *= 1. - dot(vq, vq) * .9;
  col = 1. - exp(-col * 1.35);
  col = pow(col, vec3(.92));
  gl_FragColor = vec4(col, 1.);
}`;

  let vivo = null; // un solo fondo a la vez

  function montar(duenio) {
    if (vivo) { vivo.duenio = duenio; vivo.visto = false; return; }
    const cv = document.createElement('canvas');
    cv.className = 'bv-cosmos';
    cv.setAttribute('aria-hidden', 'true');
    const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    let pr;
    try {
      pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    } catch (e) { console.warn('Fondo de la Bóveda: no se pudo crear', e); return; }
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries(['uRes', 'uT', 'uBH', 'uR', 'uGir'].map((k) => [k, gl.getUniformLocation(pr, k)]));

    document.body.prepend(cv);
    document.body.classList.add('bv-cosmos-on');
    requestAnimationFrame(() => cv.classList.add('visible'));

    // resolución: a media escala se ve igual (es un fondo suave) y cuesta 4 veces menos
    let W = 0, H = 0, esc = 1;
    const medir = () => {
      esc = Math.min(window.devicePixelRatio || 1, 2) * (innerWidth * innerHeight > 1.6e6 ? .5 : .6);
      W = Math.max(2, Math.round(innerWidth * esc)); H = Math.max(2, Math.round(innerHeight * esc));
      cv.width = W; cv.height = H; gl.viewport(0, 0, W, H);
    };
    medir(); addEventListener('resize', medir);

    // el agujero negro va detrás del cursor, con inercia; sin cursor, flota solo
    const pos = { x: innerWidth * .78, y: innerHeight * .3 }, meta = { ...pos };
    let ultimoMov = -1e9, giro = 0;
    const dbg = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? (window.__cosmos = { fijo: null }) : null; // solo pruebas locales
    const alMover = (e) => { meta.x = e.clientX; meta.y = e.clientY; ultimoMov = performance.now(); };
    addEventListener('pointermove', alMover, { passive: true });

    let t0 = performance.now(), tAnt = t0, raf = 0;
    const cuadro = (ahora) => {
      raf = requestAnimationFrame(cuadro);
      // la app arma la pantalla fuera del documento y la pega después: se apaga solo cuando ya estuvo y se quitó
      if (vivo && vivo.duenio.isConnected) vivo.visto = true;
      if (!vivo || (!vivo.duenio.isConnected && (vivo.visto || ahora - t0 > 15000))) { apagar(); return; }
      if (document.hidden) { tAnt = ahora; return; }
      const dt = Math.min(.05, (ahora - tAnt) / 1000); tAnt = ahora;
      const t = (ahora - t0) / 1000;
      if (ahora - ultimoMov > 2500) { // sin cursor: deriva lenta en una curva
        meta.x = innerWidth * (.72 + .14 * Math.sin(t * .11));
        meta.y = innerHeight * (.32 + .12 * Math.sin(t * .17 + 1));
      }
      if (dbg && dbg.fijo) { meta.x = pos.x = dbg.fijo[0]; meta.y = pos.y = dbg.fijo[1]; }
      const k = 1 - Math.exp(-dt * 2.4);
      const vx = (meta.x - pos.x) * k, vy = (meta.y - pos.y) * k;
      pos.x += vx; pos.y += vy;
      giro += (Math.hypot(vx, vy) * .004 - giro) * .05; // al moverse, el espacio se tuerce un poco más
      const R = Math.min(innerWidth, innerHeight) * .055 * esc;
      gl.uniform2f(U.uRes, W, H);
      gl.uniform1f(U.uT, reducir ? 8 : t);
      gl.uniform2f(U.uBH, pos.x * esc, H - pos.y * esc);
      gl.uniform1f(U.uR, R);
      gl.uniform1f(U.uGir, .5 + giro);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    raf = requestAnimationFrame(cuadro);

    function apagar() {
      cancelAnimationFrame(raf);
      removeEventListener('resize', medir); removeEventListener('pointermove', alMover);
      document.body.classList.remove('bv-cosmos-on');
      cv.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      vivo = null;
    }
    vivo = { duenio, apagar };
  }

  window.BovedaCosmos = { montar };
})();
