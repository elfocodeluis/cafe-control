/* Home del rediseño (ver diseno/secciones/home.md y la maqueta aprobada diseno/maquetas/home-v1.html).
   Solo para administradores. Es la primera pantalla: la vieja «Finanzas» se quitó el 10 dic 2026 (Luis). Fase 1: el visor de Alfred es solo lectura. */
// Lo que de verdad queda: ventas de producto menos café, comisiones, envíos, gastos, merma y lo que todavía deben.
// R = resumen, C = creditos_periodo (puede faltar). La usan Home y McLovin Crib para que siempre den lo mismo.
// Reparto por bolsas (Adenda 2, 21 dic 2026): cada venta va con el porcentaje de la bolsa de sus piezas: 📦 Lote 1, 🟤 Leftovers o
// 🟢 Lote 2. Los montos salen de la base (utilidad_socios → rango.partes); aquí solo se escriben. pct() pone el porcentaje
// únicamente si de verdad da ese monto.
const REPARTO = {
  BOLSA: { lote1: '📦 Lote 1', leftovers: '🟤 Leftovers', lote2: '🟢 Lote 2', fijo: '📌 Fijo por acuerdo' },
  QUE: { lote1: 'lo pagado hasta el 21 dic a las 16:29', leftovers: 'lo que ya traían los vendedores el 21 dic a las 16:29', lote2: 'lo que sale del almacén desde la recarga 2' },
  p100: (n) => `${Math.round(+n * 100)}%`,
  pct: (monto, neta, ...partes) => { const p = partes.find((x) => Math.abs(+neta * +x - +monto) < 0.02); return p == null ? '' : `${Math.round(+p * 100)}%`; },
  luis: (p) => REPARTO.pct(p.dueno, p.neta, p.parte_dueno),
  socio: (p) => REPARTO.pct(p.socio, p.neta, p.parte_socio, +p.parte_socio + +p.parte_contador),
  nombre: (p) => REPARTO.BOLSA[p.bolsa] || p.nombre || '',
  regla: (p) => `${REPARTO.nombre(p)}${REPARTO.QUE[p.bolsa] ? `, ${REPARTO.QUE[p.bolsa]}` : ''}: ${REPARTO.p100(p.parte_dueno)} Luis y ${REPARTO.p100(p.parte_socio)} Vicente${+p.parte_contador ? `, más ${REPARTO.p100(p.parte_contador)} al contador de Vicente` : ''}`,
  // Dos renglones que cambian con el corte: cuánto falta por venderse de lo viejo y cómo van los gastos generales
  quedan: (us) => { const l = us?.leftovers; return +l?.piezas ? `De los Leftovers quedan ${fnum(+l.quedan)} de ${fnum(+l.piezas)} piezas (${money0(l.costo_quedan)} de ${money0(l.costo)} a costo).` : ''; },
  generales: (us) => { const g = us?.generales; return !+g?.gasto ? ''
    : g.sin_ganancia ? `Los gastos generales de este corte (${money0(g.gasto)}) van por ahora en el Lote 2; se acomodan solos con las ventas y son provisionales hasta el ✂️ corte de lote.`
    : `Los gastos generales de este corte (${money0(g.gasto)}) se parten según lo que dejaron las ventas de cada bolsa: hoy ${REPARTO.p100(g.parte_leftovers)} Leftovers y ${REPARTO.p100(1 - g.parte_leftovers)} Lote 2. Es provisional hasta el ✂️ corte de lote: lo disponible puede moverse unos pesos.`; },
};
const utilidadNeta = (R, C) => { const t = R.ventas; return t.productos - t.costo - t.comisiones + (t.envio_cobro - t.envio_costo) - R.gastos - +(R.merma?.costo || 0) + +(C?.ajuste_utilidad || 0); };
(() => {
  ICON.home = '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>';
  NAV_ADMIN.unshift(['home', 'Home', 'home']);

  const COL = ['#3fe4ff', '#ff3fd8', '#45ffb0', '#ffb547', '#8f6bff', '#ff4f73'];
  const mx = (n) => (+n < 0 ? '−' : '') + '$' + Math.round(Math.abs(+n || 0)).toLocaleString('es-MX');
  const kx = (n) => Math.abs(+n) >= 1000 ? '$' + fnum(+n / 1000, Math.abs(+n) >= 100000 ? 0 : 1) + 'k' : mx(n);
  const nx = (n) => Math.round(+n || 0).toLocaleString('es-MX');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const movil = () => matchMedia('(max-width:620px)').matches;
  const ini = (s) => String(s || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const fd = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('es-MX', { timeZone: 'UTC', ...o });
  const DSEM = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  function delta(a, b, malo) {
    if (!b) return '';
    const p = Math.round(((a - b) / Math.abs(b)) * 100), sube = p >= 0, bien = malo ? !sube : sube;
    return `<span class="hm-delta ${bien ? 'hm-up' : 'hm-down'}" title="vs el periodo anterior del mismo largo">${sube ? '▲' : '▼'} ${Math.abs(p)}%</span>`;
  }

  /* ---------- carga perezosa: letras, gráficas y 3D (solo cuando se abre Home) ---------- */
  const una = {};
  const cargar = (k, f) => (una[k] = una[k] || f().catch((e) => { delete una[k]; throw e; }));
  const letras = () => cargar('letras', async () => {
    const l = document.createElement('link'); l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@300;400;500;600&family=Inter+Tight:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  });
  const echartsLib = () => window.echarts ? Promise.resolve(window.echarts) : cargar('echarts', () => new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/echarts@5.5.1/dist/echarts.min.js';
    s.onload = () => ok(window.echarts); s.onerror = () => mal(new Error('No cargaron las gráficas')); document.head.appendChild(s);
  }));
  const threeLib = () => cargar('three', () => import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js'));

  /* ---------- sonido (sintetizado; respeta el botón de sonidos de la app) ---------- */
  let actx = null;
  function tono(f, d = 0.06, tipo = 'sine', vol = 0.05, f2) {
    if (!FX.on()) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain(); o.type = tipo; o.frequency.value = f;
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, actx.currentTime + d);
      g.gain.setValueAtTime(vol, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + d);
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d + 0.02);
    } catch (e) { /* sin audio */ }
  }
  const sHover = () => tono(1900, 0.03, 'sine', 0.012);
  const sPress = () => tono(180, 0.09, 'triangle', 0.07, 90);
  const sOk = () => { tono(660, 0.08, 'sine', 0.04); setTimeout(() => tono(990, 0.14, 'sine', 0.04), 70); };
  function confirmar(el) { if (!el) return; el.classList.remove('hm-ok'); void el.offsetWidth; el.classList.add('hm-ok'); sOk(); }
  function contar(el, to, fmt = mx, ms = 900) {
    const from = +el.dataset.v || 0; el.dataset.v = to;
    if (reduce) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    (function paso(t) { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 4); el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(paso); })(t0);
  }

  /* ---------- periodo: Día / Semana / Mes / Año / Todo, flechas y calendario ---------- */
  const S = { per: 'dia', off: 0, a: null, b: null };   // a, b: rango elegido en el calendario (b incluido)
  function rango() {
    const hoy = diaMX();
    let a, b, et, txt;
    if (S.per === 'rango') {
      a = S.a; b = masDias(S.b, 1);
      et = a === S.b ? fd(a, { weekday: 'long', day: 'numeric', month: 'long' }) : `del ${fd(a, { day: 'numeric', month: 'short' })} al ${fd(S.b, { day: 'numeric', month: 'short', year: 'numeric' })}`;
      txt = 'en el rango';
    } else if (S.per === 'semana') {
      a = masDias(masDias(hoy, -dowMX(hoy)), 7 * S.off); b = masDias(a, 7);
      et = `semana del ${fd(a, { day: 'numeric', month: 'short' })} al ${fd(masDias(b, -1), { day: 'numeric', month: 'short' })}`;
      txt = S.off ? 'esa semana' : 'esta semana';
    } else if (S.per === 'mes') {
      const [y, m] = hoy.split('-').map(Number), d0 = new Date(Date.UTC(y, m - 1 + S.off, 1)), d1 = new Date(Date.UTC(y, m + S.off, 1));
      a = d0.toISOString().slice(0, 10); b = d1.toISOString().slice(0, 10);
      et = fd(a, { month: 'long', year: 'numeric' }); txt = S.off ? 'ese mes' : 'este mes';
    } else if (S.per === 'anio') {
      const y = +hoy.slice(0, 4) + S.off; a = `${y}-01-01`; b = `${y + 1}-01-01`; et = String(y); txt = S.off ? 'ese año' : 'este año';
    } else if (S.per === 'todo') {
      a = '2000-01-01'; b = '2100-01-01'; et = 'Desde el inicio'; txt = 'desde el inicio';
    } else {
      a = masDias(hoy, S.off); b = masDias(a, 1);
      et = fd(a, { weekday: 'long', day: 'numeric', month: 'long' }); txt = S.off === 0 ? 'hoy' : S.off === -1 ? 'ayer' : 'ese día';
    }
    return { desde: isoMX(a), hasta: isoMX(b), a, b, et, txt, futuro: b > masDias(hoy, 1) && S.off >= 0 };
  }

  /* ---------- datos ---------- */
  async function traer(r) {
    const p = { p_desde: r.desde, p_hasta: r.hasta };
    const [res, tab, crec, cli, cred, deu, plz] = await Promise.all([
      API.rpc('resumen', p),
      API.rpc('home_tablero', p).catch((e) => ({ falta: e.message })),
      API.rpc('crecimiento').catch(() => null),
      API.rpc('clientes_top', p).catch(() => []),
      API.rpc('creditos_periodo', p).catch(() => null),
      API.rpc('deudores').catch(() => null),
      API.rpc('creditos_con_plazo').catch(() => []),
    ]);
    const us = await API.rpc('utilidad_socios', p).catch(() => null);   // ✂️ cortes (15 dic)
    return { res, tab: tab && tab.falta ? null : tab, falta: tab && tab.falta, crec, cli: cli || [], cred, deu, plz: plz || [], us };
  }

  // ✂️ Cortes del periodo (préstamos pagados con utilidad, doble firma): no bajan la utilidad, sí lo que falta pagarle a cada quien
  const cortesDet = (us) => (us?.socios || []).filter((s) => +s.cobrada_periodo > 0).flatMap((s) => {
    const n = /mclov|vicente/i.test(`${s.usuario || ''} ${s.nombre || ''}`) ? 'Vicente' : String(s.nombre || '').split(' (')[0];
    return [[`${n} · ✂️ cobrado con cortes`, -s.cobrada_periodo, null, 'i']];
  });
  // Los 13 botones del bloque 1. Cada uno: número grande, renglón chico y su ventana de detalle.
  function botones(d, r) {
    const R = d.res, T = d.tab, vt = R.ventas, txt = r.txt;
    const merma = +(R.merma?.costo || 0), bruta = vt.productos - vt.costo, envNeto = vt.envio_cobro - vt.envio_costo;
    // Lo que deben los clientes es faltante: resta a ventas y utilidad hasta que lo paguen; el abono suma el día que entra
    // (creditos_periodo, migración 20261211_1900). Los faltantes que no son venta (ej. auditoría) solo restan a la utilidad.
    const C = d.cred, ajV = +(C?.ajuste_ventas || 0), ajU = +(C?.ajuste_utilidad || 0);
    const ventasCob = +vt.total + ajV;
    const neta = utilidadNeta(R, C);   // lo que de verdad queda, ya pagado todo y sin lo que deben
    const pv = (R.por_vendedor || []).slice();
    const enPoder = pv.reduce((s, x) => s + Math.max(0, +x.en_poder || 0), 0);
    const vic = pv.find((x) => /mclov|vicente/i.test((x.usuario || '') + ' ' + (x.nombre || '')));
    const color = (x) => COL[Math.max(0, pv.indexOf(x)) % COL.length];
    const A = T?.anterior;
    const compAhora = bruta - vt.comisiones - R.gastos, compAntes = A ? A.utilidad_bruta - A.comisiones - A.gastos : 0;
    const top = pv.filter((x) => +x.total > 0).sort((a, b) => b.total - a.total);
    const env = Object.fromEntries((T?.envios || []).map((e) => [e.tipo, e]));
    const nEnv = (t) => (+env[t]?.efectivo_num || 0) + (+env[t]?.transfer_num || 0);
    const minAlm = T ? +T.almacen.granel_min + +T.almacen.empacado_min : 0, maxAlm = T ? +T.almacen.granel_max + +T.almacen.empacado_max : 0;
    const sv = T?.stock_vendedores || [];
    const svMin = sv.reduce((s, x) => s + +x.min, 0), svMax = sv.reduce((s, x) => s + +x.max, 0), svPz = sv.reduce((s, x) => s + +x.piezas, 0);
    const gcat = T?.gastos_cat || [];
    const sinDato = '<span>falta la migración nueva</span>';
    const rp = d.us?.rango, pts = rp?.partes || [], una = pts.length === 1 ? pts[0] : null, conCont = Math.abs(+rp?.contador || 0) > 0.004;
    const quien = (n, p) => `${n}${p ? ` ${p}` : ''}`;
    const L = [
      { k: 'ventas', t: 'Ventas', c: '#8f6bff', g: 1, f: 1, v: ventasCob, ir: '#/ventas',
        sub: `${A ? delta(vt.total, A.total) : ''}${+C?.registrado ? `<span style="color:#ffb547"><b style="color:#ffb547">${mx(vt.total)}</b> registrado · <b style="color:#ffb547">${mx(C.registrado)}</b> a crédito</span>` : ''}<span><b>${mx(vt.efectivo)}</b> efectivo</span><span><b>${mx(vt.transferencia)}</b> transferencia</span>`,
        bar: vt.total ? [[vt.efectivo / vt.total, '#45ffb0'], [vt.transferencia / vt.total, '#3fe4ff']] : null,
        det: [['Ventas registradas', vt.total, '#8f6bff'], ...(C ? [['Quedó a crédito (aún no se cobra)', -C.registrado, '#ff4f73'], ['Cobrado de créditos en el periodo', +C.cobrado, '#45ffb0']] : []),
          ['Efectivo', vt.efectivo, '#45ffb0'], ['Transferencia', vt.transferencia, '#3fe4ff'], ['Transferencias por verificar en el banco', vt.transferencia_pendiente, null, 'i'],
          ['Número de ventas', vt.num, null, 'n'], ['Piezas', R.piezas, null, 'n'], ...(T ? [['Descuentos que se dieron', T.descuentos, null, 'i']] : []), ['Envío cobrado a clientes', vt.envio_cobro, null, 'i']] },
      // La «caja» YA es el efectivo que traen los vendedores (en_poder): no se suma otra vez (antes salía el doble).
      { k: 'boveda', t: 'Bóveda', c: '#3fe4ff', g: 1, v: +R.dinero.banco + +R.dinero.caja, ir: '#/boveda',
        sub: `<span><b>${kx(R.dinero.banco)}</b> banco</span><span><b>${kx(R.dinero.caja)}</b> efectivo con vendedores</span>`,
        bar: (() => { const t = Math.max(0, +R.dinero.banco) + Math.max(0, +R.dinero.caja); return t > 0 ? [[Math.max(0, R.dinero.banco) / t, '#8f6bff'], [Math.max(0, R.dinero.caja) / t, '#3fe4ff']] : null; })(),
        det: [['Banco', R.dinero.banco, '#8f6bff'], ['Efectivo con vendedores', R.dinero.caja, '#3fe4ff'],
          ...pv.filter((x) => +x.en_poder > 0).map((x) => [`· de eso, ${x.nombre} trae`, x.en_poder, null, 'i']),
          ...(Math.abs(+R.dinero.caja - enPoder) > 0.5 ? [['· de eso, sin vendedor asignado', +R.dinero.caja - enPoder, null, 'i']] : []),
          ['Transferencias por verificar', R.dinero.por_verificar, null, 'i'], ['Comisiones por pagar', -R.dinero.por_pagar_comisiones, null, 'i'], ['Paquetería por pagar', -R.dinero.por_pagar_paqueteria, null, 'i']],
        nota: 'Total = banco + efectivo. El efectivo es lo que traen los vendedores hasta que lo depositan.' },
      { k: 'utilidad', t: 'Utilidad', c: '#45ffb0', g: 1, f: 1, v: neta, ir: '',
        sub: `${A ? delta(compAhora, compAntes) : ''}<span>ya pagado todo</span>${ajU < 0 ? `<span style="color:#ffb547">ya resta <b style="color:#ffb547">${mx(-ajU)}</b> que deben</span>` : ''}`,
        det: [['Ventas de producto', vt.productos, '#8f6bff'], ['Costo del café', -vt.costo, '#ff4f73'], ['Comisiones', -vt.comisiones, '#ff4f73'], ['Envíos (cobrado − pagado)', envNeto, envNeto < 0 ? '#ff4f73' : '#45ffb0'],
          ['Gastos', -R.gastos, '#ff4f73'], ['Merma', -merma, '#ff4f73'],
          ...(C ? [['Ventas a crédito sin cobrar', -C.registrado, '#ff4f73'], ['Cobrado de créditos', +C.cobrado, '#45ffb0'],
            ...(+C.faltante ? [['Faltantes anotados en Deudores', -C.faltante, '#ff4f73']] : []), ...(+C.repuesto ? [['Faltantes repuestos', +C.repuesto, '#45ffb0']] : [])] : []),
          ...(T ? [['Ya incluido arriba: descuentos dados', -T.descuentos, null, 'i']] : [])],
        nota: 'Lo que realmente queda para la bolsa: ventas menos café, comisiones, envíos, gastos y merma, y sin lo que todavía deben (eso suma el día que lo paguen).' },
      { k: 'gastos', t: 'Gastos', c: '#ff4f73', g: 1, f: 1, v: R.gastos, ir: '#/caja',
        sub: `${A ? delta(R.gastos, A.gastos, true) : ''}<span>${esc(gcat.slice(0, 3).map((g) => g.categoria).join(', ') || 'sin gastos')}</span>`,
        det: gcat.length ? gcat.map((g) => [g.categoria[0].toUpperCase() + g.categoria.slice(1), g.total, '#ff4f73']) : [['Sin gastos en el periodo', 0, null, 'i']] },
      { k: 'socios', t: 'Utilidad socios', c: '#ffb547', f: 1, v: neta, ir: '',
        sub: !rp ? sinDato : d.us.cuadra === false ? '<span style="color:#ffb547">⚠️ no cuadra: toca para ver</span>'
          : `<span>${quien('Luis', una && REPARTO.luis(una))} <b>${mx(rp.dueno)}</b></span><span>${quien('Vicente', una && REPARTO.socio(una))} <b>${mx(rp.socio)}</b></span>${conCont ? `<span>contador <b>${mx(rp.contador)}</b></span>` : ''}`,
        avs: [['L', '#8f6bff'], ['V', '#ff3fd8']],
        det: [...pts.flatMap((p) => { const c = una ? '' : `${REPARTO.nombre(p)} · `, a = (n, x) => `${c}${n}${x ? ` · ${x}` : ''}`;
          return [[a('Luis', REPARTO.luis(p)), +p.dueno, '#8f6bff'], [a('Vicente', REPARTO.socio(p)), +p.socio, '#ff3fd8'],
            ...(Math.abs(+p.contador) > 0.004 ? [[`${c}Contador ${REPARTO.p100(p.parte_contador)} (de Vicente, aparte)`, +p.contador, '#ffb547']] : [])]; }),
          ...(una || !rp ? [] : [['Luis · total', +rp.dueno, '#8f6bff'], [`Vicente · total${conCont ? ' sin el contador' : ''}`, +rp.socio, '#ff3fd8']]),
          ...cortesDet(d.us), ...(rp && vic && +vic.comision ? [['Vicente · sus comisiones', vic.comision, '#ff3fd8'], ['Vicente · utilidad + comisiones', +rp.socio + +vic.comision, '#ff3fd8']] : []),
          ...pv.filter((x) => x !== vic && +x.comision > 0).map((x) => [`${x.nombre} · comisiones`, x.comision, color(x)])],
        nota: d.us?.cuadra === false ? `⚠️ ${d.us.problema}`
          : ['El número grande es la utilidad total. Cada venta va en la bolsa de sus piezas y lo viejo sale primero.', ...pts.filter((p) => !p.fijo).map((p) => `${REPARTO.regla(p)}.`),
              REPARTO.quedan(d.us), REPARTO.generales(d.us), 'Las comisiones ya se restaron antes de repartirla, por eso van aparte.'].filter(Boolean).join(' ') },
      { k: 'comisiones', t: 'Comisiones', c: '#ff3fd8', f: 1, v: vt.comisiones, ir: '#/caja',
        sub: pv.filter((x) => +x.comision > 0).sort((a, b) => b.comision - a.comision).slice(0, 2).map((x) => `<span>${esc(x.nombre)} <b>${mx(x.comision)}</b></span>`).join(''),
        det: [...pv.filter((x) => +x.comision > 0).map((x) => [x.nombre, x.comision, color(x)]), ['Por pagar hoy (todas)', R.dinero.por_pagar_comisiones, null, 'i']] },
      { k: 'top', t: 'Top vendedores', c: '#8f6bff', f: 1, txt: top[0]?.nombre || '—', ir: '#/ventas',
        sub: top[0] ? `<span><b>${mx(top[0].total)}</b> · ${top[0].num} ventas</span>` : '<span>sin ventas</span>',
        avs: top.slice(0, 4).map((x) => [ini(x.nombre), color(x)]),
        det: [...top.map((x, i) => [`${i + 1} · ${x.nombre} · ${x.num} ventas`, x.total, color(x)]), ...(T ? [['Alfred (bot) cerró, ya contado en su vendedor', T.bot.ventas_total, null, 'i']] : [])] },
      { k: 'envios', t: 'Local y envíos', c: '#3fe4ff', f: 1, txt: `${nx(+vt.local + +vt.paqueteria)} envíos`, ir: '#/ventas',
        sub: `<span>local <b>${nx(vt.local)}</b></span><span>municipio <b>${nx(vt.paqueteria)}</b></span>`,
        det: T ? ['local', 'municipio'].flatMap((t) => [[`${t === 'local' ? 'Local' : 'Municipio'} · efectivo · ${+env[t]?.efectivo_num || 0}`, +env[t]?.efectivo || 0, '#45ffb0'],
          [`${t === 'local' ? 'Local' : 'Municipio'} · transferencia · ${+env[t]?.transfer_num || 0}`, +env[t]?.transfer || 0, '#3fe4ff']]).concat(nEnv('en_mano') ? [[`En mano / tienda · ${nEnv('en_mano')}`, (+env.en_mano.efectivo || 0) + (+env.en_mano.transfer || 0), '#a79dc9']] : [])
          : [['Envíos locales', vt.local, null, 'n'], ['A municipio (paquetería)', vt.paqueteria, null, 'n']] },
      { k: 'bot', t: 'Vendedor bot', c: '#8f6bff', f: 1, txt: T ? `${nx(T.bot.ventas)} ventas` : '—', ir: '#/bot',
        sub: T ? `<span><b>${nx(T.bot.chats)}</b> clientes atendidos</span><span><b>${T.bot.chats ? Math.round((T.bot.ventas / T.bot.chats) * 100) : 0}%</b> cierran</span>` : sinDato,
        det: T ? [['Ventas que cerró Alfred', T.bot.ventas_total, '#8f6bff'], ['Pagadas por transferencia', T.bot.transfer, null, 'n'], ['Pagadas en efectivo', T.bot.efectivo, null, 'n'],
          ['Clientes que escribieron', T.bot.chats, null, 'n'], ['Pedidos que armó', T.bot.pedidos, null, 'n'], ['Terminaron en venta', T.bot.ventas, null, 'n']] : [] },
      { k: 'almacen', t: 'Almacén', c: '#45ffb0', v: +R.inventario.almacen + +R.inventario.empacado, ir: '#/almacen',
        sub: T ? `<span>a precio <b>${kx(minAlm)}</b> – <b>${kx(maxAlm)}</b></span>` : sinDato,
        det: [['A costo', +R.inventario.almacen + +R.inventario.empacado, '#45ffb0'], ...(T ? [['Si se vende todo en piezas grandes (mínimo)', minAlm, '#3fe4ff'], ['Si se vende todo en piezas chicas (máximo)', maxAlm, '#8f6bff'],
          ['Gramos a granel', T.almacen.granel_gramos, null, 'g'], ['Piezas empacadas', T.almacen.empacado_piezas, null, 'n']] : [])] },
      { k: 'stock', t: 'Stock vendedores', c: '#ffb547', v: R.inventario.vendedores, ir: '#/entregar',
        sub: T ? `<span><b>${nx(svPz)}</b> piezas</span><span>a precio <b>${kx(svMin)} – ${kx(svMax)}</b></span>` : sinDato,
        det: [...sv.map((x, i) => [`${x.nombre} · ${nx(x.piezas)} pz · a costo`, x.costo, COL[i % COL.length]]), ...(T ? [['Todo a precio mínimo', svMin, null, 'i'], ['Todo a precio máximo', svMax, null, 'i']] : [])] },
      { k: 'merma', t: 'Merma', c: '#ff4f73', f: 1, v: merma, ir: '#/entregar',
        sub: `<span><b>${fnum(R.merma?.gramos || 0, 1)} g</b> perdidos al empacar</span>`,
        det: (R.merma?.detalle || []).slice(0, 10).map((m) => [`${m.sku} · ${m.vendedor} · ${fnum(m.merma, 1)} g`, m.costo, '#ff4f73']) },
      // Por cobrar: lo que deben los clientes hoy (no depende del periodo). Abre el panel de Deudores, no el detalle.
      ...(d.deu ? [(() => {
        const n = d.deu.clientes.length, venc = d.plz.filter((x) => +x.dias < 0).length;
        const avs = (d.deu.respaldo || []).filter((x) => +x.monto > 0).map((x) => [`${x.nombre} respalda ${kx(x.monto)}`, /mclov|vicente/i.test(`${x.usuario} ${x.nombre}`) ? '#ff3fd8' : '#8f6bff']);
        return { k: 'cobrar', t: 'Por cobrar', c: venc ? '#ff4f73' : '#ffb547', v: +d.deu.total, deudores: true, avs,
          sub: n ? `<span><b>${nx(n)}</b> cliente${n === 1 ? '' : 's'} te deben</span>${venc ? `<span style="color:#ff4f73"><b style="color:#ff4f73">${nx(venc)}</b> con plazo vencido</span>` : ''}` : '<span>nadie debe ✓</span>' };
      })()] : []),
    ];
    return { L, pv, color, neta };
  }

  /* ---------- pintar el bloque 1 ---------- */
  function pintarBotones(box, d, r) {
    const { L, pv, color } = botones(d, r);
    const tarjeta = (b) => `<button type="button" class="hm-card hm-kpi hm-press${b.g ? ' grande' : ''}" data-b="${b.k}" style="--c:${b.c}">
      <i class="hm-glow"></i><div class="et"><span class="hm-dot"></span>${b.t}<small>${b.f ? r.txt : 'ahora'}</small></div>
      <div><div class="num${b.v < 0 ? ' neg' : ''}">${b.txt != null ? esc(b.txt) : mx(0)}</div><div class="sub">${b.sub || ''}</div>
      ${b.bar ? `<div class="hm-bar2">${b.bar.map(([p, c]) => `<i style="width:${Math.max(0, p * 100)}%;background:${c};box-shadow:0 0 10px ${c}"></i>`).join('')}</div>` : ''}
      ${b.avs?.length ? `<div class="hm-avs">${b.avs.map(([l, c]) => `<span style="--a:${c}">${esc(l)}</span>`).join('')}</div>` : ''}</div></button>`;
    const vend = pv.filter((x) => +x.num > 0 || +x.en_poder > 0);
    box.innerHTML = `<div data-lote></div>${d.falta ? `<div class="hm-aviso">Algunos botones esperan la función nueva de la base (migración 20261211_0100). Lo demás ya es real.</div>` : ''}
      <div class="hm-grid4 dinero">${L.filter((b) => b.g).map(tarjeta).join('')}</div>
      <div class="hm-grid4">${L.filter((b) => !b.g).map(tarjeta).join('')}</div>
      ${vend.length ? `<div class="hm-vend">${vend.map((x) => `<button type="button" class="hm-card hm-vcard hm-press" data-vend="${esc(x.vendedor_id)}">
        <div class="hm-av" style="--a:${color(x)}">${esc(ini(x.nombre))}</div><div><div class="n">${esc(x.nombre)}</div><div class="m">${nx(x.num)} ventas · ${mx(x.total)} ${r.txt}</div></div>
        <div class="trae"><small>trae en efectivo</small><b>${mx(x.en_poder)}</b></div></button>`).join('')}</div>` : ''}`;
    window.CorteLote?.aviso($('[data-lote]', box));   // ✂️ corte de lote pendiente (17 dic)
    L.forEach((b) => { const n = $(`[data-b="${b.k}"] .num`, box); if (b.txt == null) contar(n, b.v); });
    $$('[data-b]', box).forEach((el) => {
      const b = L.find((x) => x.k === el.dataset.b);
      el.onclick = () => (b.deudores ? el.dispatchEvent(new CustomEvent('hm-deudores', { bubbles: true })) : detalle(b, r));
    });
    $$('[data-vend]', box).forEach((el) => {
      const x = pv.find((y) => y.vendedor_id === el.dataset.vend);
      el.onclick = () => detalle({ t: x.nombre, v: x.en_poder, ir: '#/caja', det: [['Vendió', x.total, '#8f6bff'], ['Cobró en efectivo', x.efectivo, '#45ffb0'], ['Transferencias de sus ventas', x.transferencia, '#3fe4ff'],
        ['Su comisión', x.comision, '#ffb547'], ['Depositó al banco', x.depositado, '#8f6bff'], ['Transferencias por verificar', x.por_verificar, null, 'i'], ['Comisión pendiente de pagar', x.comision_pendiente, null, 'i'],
        ['Producto que trae (a precio)', x.inventario_publico, null, 'i'], ['Piezas vendidas', x.piezas, null, 'n']], nota: 'El número grande es el efectivo que trae ahora.' }, { txt: 'ahora' });
    });
  }

  function detalle(b, r) {
    let dlg = $('#hm-dlg');
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.id = 'hm-dlg'; dlg.className = 'hm-dlg';
      dlg.innerHTML = `<div class="hm hm-card hm-det" style="padding:28px 30px;margin:0;border-radius:22px"><button type="button" class="hm-cerrar hm-press" aria-label="Cerrar">✕</button><h3></h3><div class="num"></div><div class="rows"></div><p class="nota"></p><a class="ir"></a></div>`;
      document.body.appendChild(dlg);
      $('.hm-cerrar', dlg).onclick = () => dlg.close();
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('pointerdown', (e) => { if (e.target.closest('.hm-press')) sPress(); });
    }
    $('h3', dlg).textContent = `${b.t} · ${b.f ? r.txt : 'ahora'}`;
    const n = $('.num', dlg); n.dataset.v = 0;
    if (b.txt != null) n.textContent = b.txt; else contar(n, b.v);
    const filas = b.det || [], max = Math.max(1, ...filas.filter((f) => !f[3]).map((f) => Math.abs(+f[1] || 0)));
    $('.rows', dlg).innerHTML = filas.length ? filas.map(([t, v, c, tipo]) => `<div class="r"><span>${esc(t)}</span><b class="${+v < 0 && tipo !== 'n' ? 'neg' : ''}">${tipo === 'n' ? nx(v) : tipo === 'g' ? fnum(v, 0) + ' g' : mx(v)}</b>
      ${c && !tipo ? `<div class="hm-barra"><i style="width:${(Math.abs(+v || 0) / max) * 100}%;--bc:${c}"></i></div>` : ''}</div>`).join('') : '<div class="hm-nada">Sin movimientos en el periodo.</div>';
    $('.nota', dlg).textContent = b.nota || '';
    const ir = $('.ir', dlg);
    if (b.ir) { ir.href = b.ir; ir.textContent = 'Abrir la sección completa →'; ir.hidden = false; ir.onclick = () => dlg.close(); } else ir.hidden = true;
    dlg.showModal(); sOk();
  }

  /* ---------- bloque 2: crecimiento ---------- */
  const EC = { textStyle: { fontFamily: 'Inter Tight', color: '#a79dc9' } };
  const ax = { axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: '#6f6694', fontSize: 11 }, splitLine: { lineStyle: { color: 'rgba(176,150,255,.08)' } } };
  const tip = { trigger: 'axis', backgroundColor: 'rgba(14,9,32,.92)', borderColor: 'rgba(176,150,255,.35)', textStyle: { color: '#f3efff' }, valueFormatter: (v) => mx(v) };

  function serieDias(crec) {
    const m = new Map((crec?.dias || []).map((x) => [String(x.dia).slice(0, 10), +x.total]));
    const hoy = crec?.hoy ? String(crec.hoy).slice(0, 10) : diaMX();
    const ini0 = (crec?.dias || [])[0] ? String(crec.dias[0].dia).slice(0, 10) : hoy;
    const dias = []; for (let d = ini0; d <= hoy; d = masDias(d, 1)) dias.push([d, m.get(d) || 0]);
    return { dias, hoy, m, suma: (a, b) => { let s = 0; for (let d = a; d < b; d = masDias(d, 1)) s += m.get(d) || 0; return s; } };
  }

  function pintarCrec(box, d, charts) {
    const T = d.tab, sd = serieDias(d.crec), { dias, hoy, suma } = sd;
    const lunes = masDias(hoy, -dowMX(hoy)), nHoyDow = dowMX(hoy) + 1;
    const semA = suma(lunes, masDias(hoy, 1)), semB = suma(masDias(lunes, -7), masDias(lunes, -7 + nHoyDow));
    const [y, mo] = hoy.split('-').map(Number), d1 = `${hoy.slice(0, 8)}01`, dm = +hoy.slice(8);
    const prevIni = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 10);
    const mesA = suma(d1, masDias(hoy, 1)), mesB = suma(prevIni, masDias(prevIni, dm));
    const p30 = suma(masDias(hoy, -29), masDias(hoy, 1)) / 30, p30b = suma(masDias(hoy, -59), masDias(hoy, -29)) / 30;
    const total = dias.reduce((s, x) => s + x[1], 0), numTot = (d.crec?.dias || []).reduce((s, x) => s + +x.num, 0);
    const mesNom = fd(d1, { month: 'long' }), mesPrevNom = fd(prevIni, { month: 'long' });
    const diasMes = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const p14 = suma(masDias(hoy, -13), masDias(hoy, 1)) / 14, proy = mesA + p14 * (diasMes - dm);
    const conVentas = dias.filter((x) => x[1] > 0), prom = conVentas.length ? total / conVentas.length : 0;
    const umbral = Math.max(1000, Math.floor(prom / 1000) * 1000);
    let racha = 0, mejorRacha = 0; dias.forEach(([, t]) => { racha = t >= umbral ? racha + 1 : 0; mejorRacha = Math.max(mejorRacha, racha); });
    const semanas = new Map(); dias.forEach(([dd, t]) => { const k = masDias(dd, -dowMX(dd)); semanas.set(k, (semanas.get(k) || 0) + t); });
    const mejorSem = [...semanas].sort((a, b) => b[1] - a[1])[0];
    const podio = [...dias].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const ult91 = dias.slice(-91), porDow = DSEM.map((_, i) => { const xs = ult91.filter(([dd]) => dowMX(dd) === i); return xs.length ? xs.reduce((s, x) => s + x[1], 0) / xs.length : 0; });
    const mejorDow = porDow.indexOf(Math.max(...porDow));
    const mini = (t, v, sub, dl) => `<div class="hm-card hm-pnl hm-mini hm-c3"><h3>${t} ${dl || ''}</h3><div class="num" data-n="${v}">$0</div><p>${sub}</p></div>`;
    const env = Object.fromEntries((T?.envios || []).map((e) => [e.tipo, (+e.efectivo || 0) + (+e.transfer || 0)]));
    box.innerHTML = `
      ${mini('Esta semana', semA, `vs ${mx(semB)} a estas alturas de la semana pasada`, delta(semA, semB))}
      ${mini('Este mes', mesA, `vs ${mx(mesB)} a estas alturas de ${mesPrevNom}`, delta(mesA, mesB))}
      ${mini('Promedio diario', p30, 'últimos 30 días vs los 30 anteriores', delta(p30, p30b))}
      ${mini('Desde el inicio', total, `${nx(numTot)} ventas desde el ${dias[0] ? fd(dias[0][0], { day: 'numeric', month: 'long' }) : '—'}`)}
      <div class="hm-card hm-pnl hm-c8"><h3>Ventas <span class="hm-toggle" data-linea><button type="button" aria-pressed="true" data-g="d">Días</button><button type="button" aria-pressed="false" data-g="s">Semanas</button><button type="button" aria-pressed="false" data-g="m">Meses</button></span></h3><div class="hm-chart" data-c="linea"></div></div>
      <div class="hm-card hm-pnl hm-ritmo hm-c4"><h3>Ritmo de hoy <em>se actualiza solo</em></h3><div class="num" data-ritmo>$0</div><div class="vs" data-ritmo-vs></div><div class="hm-chart" data-c="ritmo"></div></div>
      <div class="hm-card hm-pnl hm-c4"><h3>Proyección de ${mesNom}</h3><div class="hm-chart" data-c="proy" style="height:220px"></div></div>
      <div class="hm-card hm-pnl hm-c8"><h3>Cuándo se vende <em>ventas por día y hora · 90 días</em></h3><div class="hm-chart" data-c="calor" style="height:240px"></div></div>
      <div class="hm-card hm-pnl hm-c5"><h3>Mejores días <em>de la historia</em></h3>
        <div class="hm-podio">${[podio[1], podio[0], podio[2]].map((p, i) => p ? `<div style="--pc:${['rgba(176,150,255,.35)', 'rgba(255,181,71,.4)', 'rgba(255,120,71,.3)'][i]};height:${podio[0][1] ? Math.max(30, (p[1] / podio[0][1]) * 100) : 30}%"><span>${['🥈', '🥇', '🥉'][i]}</span><b>${kx(p[1])}</b><small>${fd(p[0], { weekday: 'short', day: 'numeric', month: 'short' })}</small></div>` : '<div style="height:30%;opacity:.3"></div>').join('')}</div></div>
      <div class="hm-card hm-pnl hm-c4"><h3>Por dónde entra <em>${T ? `Alfred cerró ${d.res.ventas.total ? Math.round((T.bot.ventas_total / d.res.ventas.total) * 100) : 0}% del periodo` : 'periodo elegido'}</em></h3><div class="hm-chart" data-c="canal" style="height:230px"></div></div>
      <div class="hm-card hm-pnl hm-c3"><h3>Récords</h3>
        <div class="hm-record"><div class="hm-medalla"><span>⚡</span></div><div><b>${mejorRacha} días seguidos</b><small>arriba de ${mx(umbral)} (el promedio). ${racha ? `Racha actual: ${racha}.` : ''}</small></div></div>
        <div class="hm-record"><div class="hm-medalla" style="animation-duration:9s"><span>📈</span></div><div><b>Mejor semana</b><small>${mejorSem ? `${fd(mejorSem[0], { day: 'numeric', month: 'short' })} · ${mx(mejorSem[1])}` : '—'}</small></div></div></div>
      <div class="hm-card hm-pnl hm-c6"><h3>Clientes nuevos y que regresan <em>por semana</em></h3><div class="hm-chart" data-c="clientes" style="height:230px"></div></div>
      <div class="hm-card hm-pnl hm-c6"><h3>Días que más se vende <em>promedio · 90 días</em></h3><div class="hm-chart" data-c="dias" style="height:230px"></div></div>`;
    $$('.hm-mini .num', box).forEach((n) => contar(n, +n.dataset.n, mx, 1400));

    return echartsLib().then((echarts) => {
      if (!box.isConnected) return;
      const G = echarts.graphic;
      const chart = (k, opt) => { const el = $(`[data-c="${k}"]`, box); if (!el) return null; const c = echarts.init(el, null, { renderer: 'canvas' }); c.setOption({ ...EC, animationDuration: 1400, animationEasing: 'cubicOut', ...opt }); charts.push(c); return c; };
      // ventas por día / semana / mes
      const agrupa = (g) => {
        if (g === 'd') return dias.slice(-60).map(([dd, t]) => [fd(dd, { day: 'numeric', month: 'short' }), t]);
        const m = new Map(); dias.forEach(([dd, t]) => { const k = g === 's' ? masDias(dd, -dowMX(dd)) : dd.slice(0, 7) + '-01'; m.set(k, (m.get(k) || 0) + t); });
        return [...m].slice(g === 's' ? -26 : -24).map(([k, t]) => [g === 's' ? fd(k, { day: 'numeric', month: 'short' }) : fd(k, { month: 'short', year: '2-digit' }), t]);
      };
      const linea = (g) => { const s = agrupa(g), prom7 = s.map((_, i) => { const w = s.slice(Math.max(0, i - 6), i + 1); return Math.round(w.reduce((a, x) => a + x[1], 0) / w.length); });
        return { grid: { left: 48, right: 10, top: 20, bottom: 28 }, tooltip: tip, xAxis: { type: 'category', data: s.map((x) => x[0]), ...ax, boundaryGap: false },
          yAxis: { type: 'value', ...ax, axisLabel: { color: '#6f6694', formatter: (v) => kx(v) } },
          series: [{ name: g === 'd' ? 'Promedio de 7 días' : 'Tendencia', type: 'line', data: prom7, smooth: 0.4, symbol: 'none', lineStyle: { width: 1.5, color: 'rgba(167,157,201,.45)', type: 'dashed' } },
            { name: 'Ventas', type: 'line', data: s.map((x) => x[1]), smooth: 0.4, symbol: 'circle', symbolSize: 6, showSymbol: false,
              lineStyle: { width: 3, color: new G.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: '#3fe4ff' }, { offset: 0.5, color: '#8f6bff' }, { offset: 1, color: '#ff3fd8' }]), shadowBlur: 18, shadowColor: 'rgba(143,107,255,.8)' },
              areaStyle: { color: new G.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(143,107,255,.38)' }, { offset: 1, color: 'rgba(143,107,255,0)' }]) },
              itemStyle: { color: '#fff', borderColor: '#ff3fd8', borderWidth: 2 },
              markPoint: { symbol: 'circle', symbolSize: 10, itemStyle: { color: '#ff3fd8', shadowBlur: 20, shadowColor: '#ff3fd8' }, label: { show: false }, data: [{ type: 'max' }] } }] }; };
      const cL = chart('linea', linea('d'));
      const tg = $('[data-linea]', box);
      $$('button', tg).forEach((b) => { b.onclick = () => { $$('button', tg).forEach((x) => x.setAttribute('aria-pressed', x === b)); cL.setOption(linea(b.dataset.g), true); confirmar(tg); }; });

      // ritmo de hoy: lo vendido hoy vs lo normal a esta hora en este día de la semana (90 días)
      const ahora = new Date(), hMX = +new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', hour: 'numeric', hourCycle: 'h23' }).format(ahora);
      const dowJS = (dowMX(hoy) + 1) % 7, horas = [...Array(24)].map((_, i) => (i + CORTE_H) % 24);
      const porHora = new Map((T?.calor || []).filter((c) => +c[0] === dowJS).map((c) => [+c[1], +c[3] / 13]));
      let acc = 0; const normal = horas.map((h) => (acc += porHora.get(h) || 0));
      const iAhora = horas.indexOf(hMX), hoyT = sd.m.get(hoy) || 0;
      const cR = chart('ritmo', { grid: { left: 4, right: 4, top: 10, bottom: 4 }, tooltip: { ...tip, formatter: (p) => `${p[0].axisValue}:00 · normal ${mx(p[0].value)}` },
        xAxis: { type: 'category', data: horas, show: false, boundaryGap: false }, yAxis: { type: 'value', show: false, max: Math.max(hoyT, normal[23] || 0) * 1.1 || 1 },
        series: [{ type: 'line', data: normal, smooth: true, symbol: 'none', lineStyle: { width: 1.5, color: 'rgba(167,157,201,.4)', type: 'dashed' },
          markPoint: { symbol: 'circle', symbolSize: 14, itemStyle: { color: '#45ffb0', shadowBlur: 22, shadowColor: '#45ffb0' }, label: { show: false }, data: [{ coord: [Math.max(0, iAhora), hoyT] }] } }] });
      contar($('[data-ritmo]', box), hoyT);
      $('[data-ritmo-vs]', box).textContent = T ? `a esta hora de un ${fd(hoy, { weekday: 'long' })} normal ibas ${mx(normal[Math.max(0, iAhora)] || 0)}` : '';

      chart('proy', { series: [{ type: 'gauge', startAngle: 210, endAngle: -30, min: 0, max: Math.max(proy * 1.3, 1), radius: '92%', center: ['50%', '58%'],
        progress: { show: true, width: 14, itemStyle: { color: new G.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: '#3fe4ff' }, { offset: 1, color: '#ff3fd8' }]), shadowBlur: 16, shadowColor: 'rgba(255,63,216,.6)' } },
        axisLine: { lineStyle: { width: 14, color: [[1, 'rgba(176,150,255,.1)']] } }, pointer: { show: false }, axisTick: { show: false }, splitLine: { show: false }, axisLabel: { show: false },
        title: { offsetCenter: [0, '34%'], color: '#a79dc9', fontSize: 12 }, detail: { offsetCenter: [0, '-2%'], fontFamily: 'Unbounded', fontSize: 24, color: '#f3efff', formatter: (v) => mx(v) },
        data: [{ value: Math.round(proy), name: `probable: ${kx(proy * 0.9)} – ${kx(proy * 1.1)}` }] }] });

      const calor = (T?.calor || []).map((c) => [+c[1], (+c[0] + 6) % 7, +c[2], +c[3]]);
      chart('calor', { grid: { left: 36, right: 10, top: 6, bottom: 24 },
        tooltip: { position: 'top', backgroundColor: 'rgba(14,9,32,.92)', borderColor: 'rgba(176,150,255,.35)', textStyle: { color: '#f3efff' }, formatter: (p) => `${DSEM[p.value[1]]} ${p.value[0]}:00 · ${p.value[2]} ventas · ${mx(p.value[3])}` },
        xAxis: { type: 'category', data: [...Array(24)].map((_, i) => i), ...ax, splitLine: { show: false } }, yAxis: { type: 'category', data: DSEM, ...ax, splitLine: { show: false } },
        visualMap: { show: false, min: 0, max: Math.max(1, ...calor.map((c) => c[2])), dimension: 2, inRange: { color: ['#120a2a', '#3b1f8a', '#8f6bff', '#ff3fd8', '#ffd0f4'] } },
        series: [{ type: 'heatmap', data: calor, itemStyle: { borderRadius: 4, borderColor: '#06030d', borderWidth: 2 }, emphasis: { itemStyle: { shadowBlur: 16, shadowColor: '#ff3fd8' } } }] });

      chart('canal', { tooltip: { trigger: 'item', backgroundColor: 'rgba(14,9,32,.92)', borderColor: 'rgba(176,150,255,.35)', textStyle: { color: '#f3efff' }, valueFormatter: (v) => mx(v) },
        series: [{ type: 'pie', radius: ['58%', '82%'], padAngle: 3, itemStyle: { borderRadius: 8 }, label: { color: '#a79dc9', fontSize: 11, formatter: '{b}\n{d}%' }, labelLine: { lineStyle: { color: 'rgba(176,150,255,.3)' } },
          data: [['Local', env.local, '#8f6bff'], ['Municipio', env.municipio, '#3fe4ff'], ['En mano', env.en_mano, '#ffb547']].filter((x) => x[1] > 0).map(([n, v, c]) => ({ name: n, value: v, itemStyle: { color: c } })) }] });

      const cs = T?.clientes_semana || [];
      chart('clientes', { grid: { left: 30, right: 10, top: 30, bottom: 24 }, legend: { top: 0, right: 0, textStyle: { color: '#a79dc9' }, itemWidth: 10, itemHeight: 10 }, tooltip: { ...tip, valueFormatter: (v) => v },
        xAxis: { type: 'category', data: cs.map((x) => fd(String(x.semana).slice(0, 10), { day: 'numeric', month: 'short' })), ...ax }, yAxis: { type: 'value', ...ax },
        series: [{ name: 'Regresan', type: 'bar', stack: 'c', data: cs.map((x) => +x.regresan), barWidth: 26, itemStyle: { color: '#8f6bff' } },
          { name: 'Nuevos', type: 'bar', stack: 'c', data: cs.map((x) => +x.nuevos), itemStyle: { color: '#3fe4ff', borderRadius: [8, 8, 0, 0] } }] });

      chart('dias', { grid: { left: 40, right: 64, top: 6, bottom: 6 }, tooltip: tip, xAxis: { type: 'value', show: false }, yAxis: { type: 'category', data: DSEM, inverse: true, ...ax, splitLine: { show: false } },
        series: [{ type: 'bar', data: porDow.map((v, i) => ({ value: Math.round(v), itemStyle: { color: i === mejorDow ? new G.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: '#8f6bff' }, { offset: 1, color: '#ff3fd8' }]) : 'rgba(143,107,255,.45)', borderRadius: 8, shadowBlur: i === mejorDow ? 18 : 0, shadowColor: '#ff3fd8' } })),
          barWidth: 14, label: { show: true, position: 'right', color: '#f3efff', fontFamily: 'Unbounded', fontSize: 11, formatter: (p) => kx(p.value) }, showBackground: true, backgroundStyle: { color: 'rgba(255,255,255,.04)', borderRadius: 8 } }] });
      return cR;
    }).catch(() => { $$('[data-c]', box).forEach((el) => { el.innerHTML = '<div class="hm-nada">No cargaron las gráficas (¿sin internet?).</div>'; }); });
  }

  /* ---------- bloque 4: lo más vendido y los clientes ---------- */
  function pintarListas(box, d) {
    const prods = d.res.por_producto || [];
    const lista = (modo) => { const xs = [...prods].sort((a, b) => b[modo] - a[modo]).slice(0, 8), max = Math.max(1, ...xs.map((x) => +x[modo]));
      return xs.length ? xs.map((p, i) => `<div class="hm-fila"><span class="pos">${String(i + 1).padStart(2, '0')}</span><div class="nm">${esc(p.descripcion)}${+p.gratis ? `<small>${nx(p.gratis)} de regalo (3×2)</small>` : ''}<div class="hm-barra"><i style="width:${(+p[modo] / max) * 100}%;--bc:${COL[i % COL.length]};animation-delay:${i * 0.08}s"></i></div></div><span class="vl">${modo === 'piezas' ? nx(p.piezas) + ' pz' : kx(p.total)}</span></div>`).join('')
        : '<div class="hm-nada">Sin ventas en el periodo.</div>'; };
    const hoy = diaMX(), cli = d.cli.slice(0, 8), maxC = Math.max(1, ...cli.map((c) => +c.total));
    box.innerHTML = `<div class="hm-card hm-pnl"><h3>Lo más vendido <span class="hm-toggle" data-tp><button type="button" aria-pressed="true" data-m="piezas">Piezas</button><button type="button" aria-pressed="false" data-m="total">Dinero</button></span></h3><div class="hm-lista" data-prod>${lista('piezas')}</div></div>
      <div class="hm-card hm-pnl"><h3>Clientes que más compran <em>en ámbar: se están enfriando</em></h3><div class="hm-lista">${cli.length ? cli.map((c, i) => {
        const dias = Math.max(0, Math.round((new Date(hoy + 'T12:00:00Z') - new Date(diaMX(c.ultima) + 'T12:00:00Z')) / 864e5)), frio = dias >= 14 && +c.historico >= 2;
        return `<div class="hm-fila"><span class="pos">${String(i + 1).padStart(2, '0')}</span><div class="nm">${esc(c.nombre)}${frio ? '<span class="hm-frio">se enfría</span>' : ''}<small>${nx(c.compras)} compras · ${dias === 0 ? 'hoy' : dias === 1 ? 'hace 1 día' : `hace ${dias} días`}${c.vendedor ? ' · ' + esc(c.vendedor) : ''}</small><div class="hm-barra"><i style="width:${(+c.total / maxC) * 100}%;--bc:${frio ? '#ffb547' : '#8f6bff'};animation-delay:${i * 0.08}s"></i></div></div><span class="vl">${kx(c.total)}</span></div>`; }).join('') : '<div class="hm-nada">Sin clientes con nombre en el periodo.</div>'}</div></div>`;
    const tg = $('[data-tp]', box);
    $$('button', tg).forEach((b) => { b.onclick = () => { $$('button', tg).forEach((x) => x.setAttribute('aria-pressed', x === b)); $('[data-prod]', box).innerHTML = lista(b.dataset.m); confirmar(tg); }; });
  }

  /* ---------- bloque 3: la estación de Alfred (solo lectura en la fase 1) ---------- */
  const PASO = { inicio: 'Platicando', menu: 'Viendo el menú', carrito: 'Armando pedido', datos: 'Dando sus datos', pago: 'Pagando', confirmar: 'Confirmando' };
  const ESTADO_PED = { nuevo: 'Pedido nuevo', pendiente: 'Esperando pago', pagado: 'Pagó', asignado: 'En ruta', entregado: 'Entregado', cerrado: 'Vendido', cancelado: 'Cancelado' };
  const wa = (s) => esc(s).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_([^_\n]+)_/g, '<i>$1</i>').replace(/\n/g, '<br>');
  const hora = (iso) => new Date(iso).toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: '2-digit' });

  function estacion(raiz, vivo) {
    const A = { ultimo: null, chats: new Map(), sel: null, convs: [], hoy: null, caps: new Map(), orbe: () => {},
      ord: [], tom: new Map(), ordOk: null, sigOrd: '', accKey: '', panel: null, trab: new Set(), vistos: new Set(), fx: new Map(),
      real: new Map(), cont: new Map() };   // texto real por evento y contacto por chat (alfred_vivo_real, solo admin)
    const el = (s) => $(s, raiz);
    const chat = (k) => { if (!A.chats.has(k)) A.chats.set(k, { msgs: [] }); return A.chats.get(k); };
    const color = (k) => COL[[...k].reduce((s, c) => s + c.charCodeAt(0), 0) % COL.length];
    // Como está en la agenda del celular (o su nombre de WhatsApp); si es nuevo, su número; luego el nombre del pedido y el código.
    const tel = (t) => (t && t.length === 10 ? `${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6)}` : t || '');
    const nombreDe = (k, cliente) => { const x = A.cont.get(k); return x?.nombre || (x?.telefono ? tel(x.telefono) : '') || cliente || k || 'Cliente'; };
    const nombre = (c) => nombreDe(c?.chat, c?.cliente);
    const enPausa = (c) => !!(c && (c.pausa || A.tom.has(c.chat)));
    const actual = () => A.convs.find((x) => x.chat === A.sel);
    const conv = (k) => A.convs.find((x) => x.chat === k) || { chat: k };
    const MOTIVO = { no_se_entiende: 'No le entendió', formato_incorrecto: 'Datos con formato raro', pide_persona: 'Pidió hablar con una persona', queja: 'Queja',
      pago_no_encontrado: 'No encontró su pago', monto_distinto: 'El monto no cuadra', lector_caido: 'El lector de pagos falló', quiere_cambiar: 'Quiere cambiar su pedido',
      cambio_con_pago_en_revision: 'Cambio con el pago en revisión', no_se_entiende_el_producto: 'No entendió el producto', no_se_entiende_el_cambio: 'No entendió el cambio',
      no_se_entiende_el_pago: 'No entendió el pago' };
    const motivo = (m) => MOTIVO[m] || (m ? String(m).replace(/_/g, ' ') : 'Pidió ayuda');
    const hace = (iso) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000)); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h ${m % 60} min`; };

    // ---------- estado de cada cliente en su órbita ----------
    function estadoCap(c) {
      const fx = A.fx.get(c.chat);
      if (fx && fx.hasta > Date.now()) return fx;
      if (A.tom.has(c.chat)) return { t: 'Lo atiendes tú', k: 'tu' };
      if (A.trab.has(c.chat)) return { t: 'Te necesita', k: 'sos' };
      if (c.pausa || c.paso === 'humano') return { t: 'Esperando persona', k: 'espera' };
      if (c.paso === 'verificando' || c.estado === 'pendiente') return { t: 'Pago pendiente', k: 'pago' };
      if (c.estado === 'cerrado') return { t: 'Venta cerrada', k: 'venta' };
      if (c.estado) return { t: ESTADO_PED[c.estado] || 'Con pedido', k: 'pedido' };
      return { t: PASO[c.paso] || 'Platicando', k: '' };
    }
    const fx = (k, t, cls, ms = 2600) => { A.fx.set(k, { t, k: cls, hasta: Date.now() + ms }); pintarCap(k); setTimeout(() => pintarCap(k), ms + 50); };

    function setEstado(s, quien) {
      const n = A.convs.length;
      const m = { idle: [n ? 'Atendiendo' : 'En espera', n ? `${n} conversaci${n === 1 ? 'ón' : 'ones'} en la última hora` : 'nadie ha escrito en la última hora', '#8f6bff'],
        piensa: ['Pensando', `lee a ${quien || ''}`, '#3fe4ff'], responde: ['Respondiendo', `le contesta a ${quien || ''}`, '#ff3fd8'],
        pausa: ['Se hizo a un lado', 'en este chat atiende una persona', '#ffb547'] }[s];
      el('[data-et]').textContent = m[0]; el('[data-es]').textContent = m[1]; el('.hm-estado').style.setProperty('--ec', m[2]);
      A.orbe(s);
    }
    function burbuja(m) {
      const d = document.createElement('div');
      d.className = `hm-b ${m.t}${m.x.length > 350 ? ' largo' : ''}${m.est === 'fallo' ? ' fallo' : ''}`;
      const est = m.t !== 'yo' ? '' : m.est === 'hecha' ? ' · ✓ enviado' : m.est === 'fallo' ? ` · no salió: ${m.res || 'error'}` : ' · enviando…';
      d.innerHTML = m.t === 'sis' ? esc(m.x) : `${wa(m.x)}<small>${m.t === 'cli' ? 'cliente' : m.t === 'yo' ? esc(m.quien || 'Tú') : 'Alfred'} · ${hora(m.h)}${esc(est)}</small>`;
      return d;
    }
    function pintarChat() {
      const c = actual(), box = el('.hm-msgs');
      el('[data-ch-av]').textContent = c ? ini(nombre(c)) : '·';
      el('[data-ch-av]').style.setProperty('--a', c ? color(c.chat) : '#3b2a6a');
      el('[data-ch-n]').textContent = c ? nombre(c) : 'Sin conversaciones';
      const ct = c && A.cont.get(c.chat);
      el('[data-ch-s]').textContent = c ? [estadoCap(c).t, ct?.telefono ? `📞 ${tel(ct.telefono)}` : '', ct?.pedido ? `Pedido #${ct.pedido}` : '', c.chat].filter(Boolean).join(' · ') : 'Cuando alguien escriba, aparece aquí';
      raiz.classList.toggle('pausa', enPausa(c));
      const ords = c ? A.ord.filter((o) => o.chat === c.chat).map((o) => o.tipo === 'mensaje'
        ? { t: 'yo', x: o.texto || '', h: o.creado, est: o.estado, res: o.resultado, quien: o.quien }
        : { t: 'sis', h: o.creado, x: (o.tipo === 'tomar' ? `${o.quien || 'Alguien'} tomó la conversación` : `${o.quien || 'Alguien'} se la regresó a Alfred`)
            + (o.estado === 'fallo' ? ` (no se pudo: ${o.resultado || 'error'})` : o.estado === 'hecha' ? '' : ' · avisando al bot…') }) : [];
      const msgs = c ? [...chat(c.chat).msgs, ...ords].sort((a, b) => new Date(a.h) - new Date(b.h)) : [];
      box.replaceChildren(...(msgs.length ? msgs.slice(-50).map((m) => { const b = burbuja(m); b.style.animation = 'none'; return b; }) : [Object.assign(document.createElement('div'), { className: 'hm-vacio', textContent: c ? 'Todavía no hay mensajes de esta conversación en las últimas 3 horas.' : 'Alfred está esperando clientes. Cada cliente que escribe aparece girando alrededor del agujero negro.' })]));
      box.scrollTop = box.scrollHeight;
      A.caps.forEach((b, k) => b.setAttribute('aria-pressed', k === A.sel));
    }
    function pintarCap(k) {
      const b = A.caps.get(k); if (!b) return;
      const c = conv(k), e = estadoCap(c);
      b.style.setProperty('--cc', color(k));
      b.dataset.k = e.k || '';
      b.innerHTML = `<i>${esc(ini(nombre(c)))}</i><span class="nm">${esc(nombre(c))}</span><em>${esc(e.t)}</em>`;
    }
    function seleccionar(k) { if (!A.convs.find((c) => c.chat === k)) A.convs.push({ chat: k }); A.sel = k; pintarCaps(); pintarChat(); acciones(); }
    function pintarCaps() {
      const wrap = el('[data-caps]'), vivos = new Set(A.convs.map((c) => c.chat));
      A.caps.forEach((b, k) => { if (!vivos.has(k)) { b.classList.add('sale'); setTimeout(() => b.remove(), 600); A.caps.delete(k); A.orb.delete(k); } });
      A.convs.forEach((c) => {
        if (!A.caps.has(c.chat)) {
          const b = document.createElement('button'); b.type = 'button'; b.className = 'hm-cap';
          b.onclick = () => { seleccionar(c.chat); confirmar(b); };
          wrap.appendChild(b); A.caps.set(c.chat, b); A.orb.set(c.chat, { k: 0, llega: A.listo ? 0 : 1 });
          if (A.listo && !A.vistos.has(c.chat)) { b.classList.add('llega'); tono(880, 0.05, 'sine', 0.02); }
          A.vistos.add(c.chat);
        }
        pintarCap(c.chat);
      });
      A.caps.forEach((b, k) => b.setAttribute('aria-pressed', k === A.sel));
    }
    function stats() {
      const h = A.hoy || {}, at = +h.atendidos || 0;
      el('[data-s-at]').textContent = nx(at); el('[data-s-cu]').textContent = nx(A.convs.length);
      el('[data-s-ve]').textContent = nx(h.ventas); el('[data-s-ta]').textContent = at ? Math.round(((+h.ventas || 0) / at) * 100) + '%' : '—';
      if (A.panel) {
        el('[data-s-tv]').textContent = nx(A.panel.verificadas_hoy);
        const n = (A.panel.trabados || []).length, s = el('[data-sos]');
        s.hidden = false; s.classList.toggle('hay', n > 0);
        s.querySelector('b').textContent = n; s.querySelector('span').textContent = n ? (n === 1 ? 'Te necesita 1 chat' : `Te necesitan ${n} chats`) : 'Nadie te necesita';
      }
    }

    // ---------- coreografía: una animación a la vez, como Alfred atiende a un cliente a la vez ----------
    A.orb = new Map(); A.cola = []; let animando = false;
    const espera = (ms) => new Promise((r) => setTimeout(r, reduce ? Math.min(ms, 200) : ms));
    const tween = (o, prop, a, b, ms, ease) => new Promise((res) => {
      if (reduce) { o[prop] = b; res(); return; }
      const t0 = performance.now();
      (function f(t) { const p = Math.min(1, (t - t0) / ms); o[prop] = a + (b - a) * ease(p); if (p < 1 && vivo()) requestAnimationFrame(f); else res(); })(t0);
    });
    const easeIn = (p) => p * p * p, easeBack = (p) => { const c = 1.7; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };
    function chispas(k, colorx, n = 14) {
      const b = A.caps.get(k); if (!b || reduce) return;
      const r = b.getBoundingClientRect(), w = el('.hm-orbe-wrap').getBoundingClientRect();
      for (let i = 0; i < n; i++) {
        const s = document.createElement('i'); s.className = 'hm-chispa'; s.style.background = colorx;
        s.style.left = `${r.left - w.left + r.width / 2}px`; s.style.top = `${r.top - w.top + r.height / 2}px`;
        const a = Math.random() * 6.283, d = 40 + Math.random() * 70;
        s.style.setProperty('--dx', `${Math.cos(a) * d}px`); s.style.setProperty('--dy', `${Math.sin(a) * d}px`);
        el('.hm-orbe-wrap').appendChild(s); setTimeout(() => s.remove(), 1000);
      }
    }
    async function correrCola() {
      if (animando) return;
      animando = true;
      while (A.cola.length && vivo()) {
        const e = A.cola.shift(), k = e.chat, quien = nombre(conv(k)), o = A.orb.get(k), b = A.caps.get(k);
        if (!b || !o) continue;
        if (e.tipo === 'vivo' && (e.respuestas || []).length) {
          // 1) llega el mensaje del cliente: su cápsula brilla y Alfred lo lee
          fx(k, 'Escribió…', 'msg', 1200); b.classList.add('late'); tono(520, 0.05, 'sine', 0.02); setEstado('piensa', quien);
          await espera(1000);
          // 2) Alfred va a contestar: el agujero negro lo jala al centro
          fx(k, 'Alfred le contesta', 'habla', 2400); b.classList.add('tragado'); setEstado('responde', quien); tono(300, 0.25, 'sine', 0.03, 120);
          await tween(o, 'k', o.k, 1, 750, easeIn);
          tono(740, 0.12, 'sine', 0.03, 1100);
          await espera(850);
          // 3) lo regresa a su órbita
          b.classList.remove('tragado', 'late');
          await tween(o, 'k', 1, 0, 800, easeBack);
        } else if (e.tipo === 'vivo') {
          fx(k, 'Escribió…', 'msg', 1600); b.classList.add('late'); setEstado('piensa', quien); await espera(1100); b.classList.remove('late');
        } else if (e.tipo === 'vivo_en_pausa') {
          fx(k, 'Te escribió', 'espera', 3000); b.classList.add('tiembla'); tono(440, 0.08, 'triangle', 0.025); await espera(700); b.classList.remove('tiembla');
        } else if (e.tipo === 'pedido_guardado') {
          fx(k, 'Pedido 🧾', 'pedido', 3500); b.classList.add('anillo'); chispas(k, '#ffd36b', 10); tono(660, 0.1, 'sine', 0.03, 990); await espera(900); b.classList.remove('anillo');
        } else if (e.tipo === 'vivo_pago') {
          fx(k, 'Pago 💸', 'pago', 3500); b.classList.add('anillo'); chispas(k, '#45ffb0', 12); tono(700, 0.1, 'sine', 0.03, 1050); await espera(900); b.classList.remove('anillo');
        } else if (e.tipo === 'venta_cerrada') {
          fx(k, 'Venta ✅', 'venta', 4500); chispas(k, '#45ffb0', 22); chispas(k, '#ffd36b', 14); tono(523, 0.12, 'sine', 0.035); setTimeout(() => tono(784, 0.18, 'sine', 0.035), 140); await espera(1100);
        } else if (e.tipo === 'vivo_charla_nueva') {
          b.classList.add('llega'); await espera(500);
        }
        setEstado(enPausa(actual()) ? 'pausa' : 'idle');
      }
      animando = false;
    }
    function absorber(evs, primera) {
      evs.forEach((e) => {
        const c = chat(e.chat), re = A.real.get(e.id);
        if (re) { if (re.mensaje != null && re.mensaje !== '') e = { ...e, mensaje: re.mensaje }; if (Array.isArray(re.respuestas)) e = { ...e, respuestas: re.respuestas }; }
        if (e.tipo === 'vivo_en_pausa' && e.mensaje) c.msgs.push({ t: 'cli', x: e.mensaje, h: e.creado });
        else if (e.tipo === 'vivo') {
          if (e.mensaje) c.msgs.push({ t: 'cli', x: e.mensaje, h: e.creado });
          (Array.isArray(e.respuestas) ? e.respuestas : []).forEach((x) => { if (x) c.msgs.push({ t: 'alf', x: String(x), h: e.creado }); });
        } else {
          const s = { vivo_charla_nueva: 'Conversación nueva', vivo_en_pausa: 'Escribió mientras Alfred estaba a un lado', vivo_retoma: 'Alfred retomó la conversación',
            vivo_pago: 'Mandó su comprobante de pago', pedido_guardado: 'Pedido guardado', venta_cerrada: 'Venta cerrada ✅' }[e.tipo];
          if (s) c.msgs.push({ t: 'sis', x: s, h: e.creado });
        }
        if (!primera) A.cola.push(e);
      });
      if (A.cola.length > 12) A.cola.splice(0, A.cola.length - 12);   // si se juntan muchos, se ven los últimos
    }

    // ---------- tomar / escribir / regresar ----------
    async function leerOrdenes() {
      try {
        const [o, p] = await Promise.all([API.rpc('alfred_ordenes', {}), API.rpc('alfred_panel', {}).catch(() => null)]);
        A.ordOk = true; A.ord = o.ordenes || []; A.tom = new Map((o.tomados || []).map((t) => [t.chat, t]));
        if (p) { A.panel = p; A.trab = new Set((p.trabados || []).map((t) => t.chat)); }
      } catch { A.ordOk = false; A.ord = []; A.tom = new Map(); }
      A.tom.forEach((t, k) => { if (!A.convs.find((c) => c.chat === k)) A.convs.push({ chat: k, pausa: true, ultimo: t.desde }); });
      const sig = JSON.stringify([A.ord.map((o) => [o.id, o.estado]), [...A.tom.keys()], [...A.trab]]);
      const cambio = sig !== A.sigOrd; A.sigOrd = sig;
      return cambio;
    }
    async function refrescar() { if (await leerOrdenes()) { pintarCaps(); pintarChat(); } stats(); acciones(); if (!animando) setEstado(enPausa(actual()) ? 'pausa' : 'idle'); }
    async function orden(tipo, extra = {}, k = A.sel) {
      if (!k) return false;
      try {
        const r = await API.rpc('alfred_orden', { p_chat: k, p_tipo: tipo, ...extra });
        if (tipo === 'tomar' && r?.ya && r.quien) toast(`Esta conversación ya la tiene ${r.quien}.`);
        await refrescar();
        [3500, 8000].forEach((ms) => setTimeout(() => vivo() && refrescar(), ms));
        return true;
      } catch (e) { toast(e.message, true); return false; }
    }
    function acciones() {
      const c = actual(), t = c && A.tom.get(c.chat), box = el('.hm-acciones');
      const esperando = t && (t.estado === 'pendiente' || t.estado === 'enviando');
      el('.hm-candado span').textContent = t ? 'La atiendes tú' : 'La atiende Alfred';
      const key = `${c?.chat}|${!!t}|${esperando}|${t?.quien}|${A.ordOk}`;
      if (key !== A.accKey) {
        A.accKey = key;
        if (!c) { box.innerHTML = '<p>Cuando alguien escriba, aquí decides quién lo atiende: Alfred o tú.</p>'; return; }
        if (A.ordOk === false) { box.innerHTML = '<p>Para tomar conversaciones falta la función nueva de la base (migración 20261211_0200).</p>'; return; }
        box.innerHTML = `<div class="hm-quien" role="group" aria-label="¿Quién atiende este chat?">
            <button type="button" class="hm-press" data-q="alfred" aria-pressed="${!t}"><span class="ic">🤖</span><span><b>Alfred</b><small>${t ? 'Regresársela' : 'La tiene él'}</small></span></button>
            <button type="button" class="hm-press" data-q="tu" aria-pressed="${!!t}"><span class="ic">🙋</span><span><b>Tú</b><small>${t ? (esperando ? 'Avisando a Alfred…' : 'La tienes tú') : 'Tomar conversación'}</small></span></button>
          </div>
          <div class="hm-reloj" data-reloj ${t ? '' : 'hidden'}></div>
          <form class="hm-escribir"><textarea rows="2" maxlength="1000" ${t ? '' : 'disabled'} placeholder="${t ? 'Escríbele al cliente… (Enter manda)' : 'Toma la conversación para escribirle'}" aria-label="Mensaje para el cliente"></textarea><button type="submit" class="hm-btn primario hm-press" ${t ? '' : 'aria-disabled="true"'}>Enviar</button></form>
          <p>Solo le llega si el cliente escribió en las últimas 24 horas (regla de WhatsApp).</p>`;
        const [bA, bT] = [$('[data-q="alfred"]', box), $('[data-q="tu"]', box)];
        bT.disabled = !!t; bA.disabled = !t;
        bT.onclick = async () => { bT.disabled = true; confirmar(bT); if (!(await orden('tomar'))) bT.disabled = false; };
        bA.onclick = async () => { bA.disabled = true; confirmar(bA); if (!(await orden('regresar'))) bA.disabled = false; };
        const ta = $('textarea', box), f = $('form', box);
        ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } };
        f.onsubmit = async (e) => {
          e.preventDefault();
          const x = ta.value.trim(), b = $('button', f); if (!x || ta.disabled || b.getAttribute('aria-disabled') === 'true') return;
          b.setAttribute('aria-disabled', 'true');
          if (await orden('mensaje', { p_texto: x })) { ta.value = ''; tono(660, 0.06, 'sine', 0.02); }
          b.removeAttribute('aria-disabled'); ta.focus();
        };
        if (t && !esperando) ta.focus({ preventScroll: true });
      }
      reloj();
    }
    // cuenta regresiva: si la persona no escribe en 10 min, Alfred la retoma
    function reloj() {
      const r = el('[data-reloj]'); if (!r) return;
      const c = actual(), t = c && A.tom.get(c.chat);
      if (!t || !t.hasta) { r.hidden = true; return; }
      const s = Math.max(0, Math.round((new Date(t.hasta) - Date.now()) / 1000));
      r.hidden = false; r.classList.toggle('poco', s < 120);
      r.innerHTML = s > 0 ? `Si no escribes, Alfred la retoma en <b>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b>. Cada mensaje tuyo reinicia los 10 minutos.` : 'Alfred está retomando la conversación…';
      if (s === 0) setTimeout(() => vivo() && refrescar(), 2500);
    }
    const tic = setInterval(() => { if (!vivo()) { clearInterval(tic); return; } reloj(); }, 1000);

    // ---------- ventanas: transferencias verificadas y chats que te necesitan ----------
    function ventana(titulo, cuerpo, montar) {
      let d = $('#hm-dlg2');
      if (!d) {
        d = document.createElement('dialog'); d.id = 'hm-dlg2'; d.className = 'hm-dlg';
        d.innerHTML = '<div class="hm hm-card hm-det hm-ven" style="padding:28px 30px;margin:0;border-radius:22px"><button type="button" class="hm-cerrar hm-press" aria-label="Cerrar">✕</button><h3></h3><div class="cuerpo"></div></div>';
        document.body.appendChild(d);
        $('.hm-cerrar', d).onclick = () => d.close();
        d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
      }
      $('h3', d).textContent = titulo; $('.cuerpo', d).innerHTML = cuerpo; montar?.(d); d.showModal(); sOk();
      return d;
    }
    el('[data-tv]').onclick = (e) => {
      confirmar(e.currentTarget);
      const p = A.panel || {}, l = p.verificadas || [];
      ventana('Transferencias que verificó Alfred', `<div class="num">${nx(p.verificadas_hoy)}<small> hoy · ${nx(p.verificadas_semana)} en 7 días</small></div>
        <p class="nota">Alfred encontró el depósito en el banco y lo ligó al pedido él solo, sin que nadie lo confirmara.</p>
        <div class="hm-lista">${l.length ? l.map((x) => `<div class="it"><i style="--a:${color(x.chat || '·')}">${esc(ini(nombreDe(x.chat, x.cliente)))}</i>
          <div class="tx"><b>${esc(nombreDe(x.chat, x.cliente))}</b><small>${x.pedido ? `Pedido #${esc(x.pedido)} · ` : ''}${esc(ESTADO_PED[x.estado] || x.estado || '')} · ${esc(new Date(x.creado).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', weekday: 'short', hour: 'numeric', minute: '2-digit' }))}</small></div>
          <div class="vl">${x.total != null ? mx(x.total) : '—'}</div></div>`).join('') : '<div class="hm-nada">Esta semana Alfred todavía no verifica transferencias solo.</div>'}</div>`);
    };
    el('[data-sos]').onclick = (e) => {
      confirmar(e.currentTarget);
      const l = (A.panel?.trabados || []);
      ventana(l.length ? (l.length === 1 ? 'Este chat te necesita' : `${l.length} chats te necesitan`) : 'Nadie te necesita', `
        <p class="nota">Aquí salen los chats donde Alfred se trabó y pidió ayuda (no entendió, queja, pago que no cuadra…). Se quitan solos cuando alguien los toma, Alfred retoma o se cierra la venta.</p>
        <div class="hm-lista">${l.length ? l.map((x) => `<div class="it sos"><i style="--a:${color(x.chat)}">${esc(ini(nombreDe(x.chat, x.cliente)))}</i>
          <div class="tx"><b>${esc(nombreDe(x.chat, x.cliente))}</b><small>${esc(motivo(x.motivo))} · ${esc(hace(x.desde))}${+x.esperando ? ` · ${nx(x.esperando)} mensaje${+x.esperando === 1 ? '' : 's'} sin contestar` : ''}</small>
            ${x.mensaje ? `<q>${esc(String(x.mensaje).slice(0, 140))}</q>` : ''}</div>
          <div class="bt"><button type="button" class="hm-btn hm-press" data-ver="${esc(x.chat)}">Ver</button><button type="button" class="hm-btn tomar hm-press" data-tom="${esc(x.chat)}">Tomar</button></div></div>`).join('') : '<div class="hm-nada">Todo en orden: Alfred está pudiendo con todos. 💪</div>'}</div>`, (d) => {
        $$('[data-ver]', d).forEach((b) => { b.onclick = () => { d.close(); seleccionar(b.dataset.ver); el('.hm-chat').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }; });
        $$('[data-tom]', d).forEach((b) => { b.onclick = async () => { b.setAttribute('aria-disabled', 'true'); seleccionar(b.dataset.tom); if (await orden('tomar', {}, b.dataset.tom)) { d.close(); el('.hm-chat').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } else b.removeAttribute('aria-disabled'); }; });
      });
    };

    // ---------- sondeo ----------
    let fallos = 0;
    async function sondeo(primera) {
      if (!vivo()) return;
      if (document.hidden && !primera) { setTimeout(() => sondeo(false), 5000); return; }
      try {
        const args = A.ultimo == null ? {} : { p_desde_id: A.ultimo };
        const [r, rr] = await Promise.all([API.rpc('alfred_vivo', args), API.rpc('alfred_vivo_real', args).catch(() => null)]);
        if (rr) {
          (rr.reales || []).forEach((x) => A.real.set(x.id, x));
          if (A.real.size > 600) [...A.real.keys()].slice(0, A.real.size - 600).forEach((k) => A.real.delete(k));
          (rr.contactos || []).forEach((x) => A.cont.set(x.chat, x));
        }
        fallos = 0;
        if (!vivo()) return;
        const extra = A.convs.filter((c) => !(r.conversaciones || []).find((x) => x.chat === c.chat) && (c.chat === A.sel || A.tom.has(c.chat)));
        A.convs = [...(r.conversaciones || []), ...extra]; A.hoy = r.hoy;
        if (r.ultimo_id != null) A.ultimo = r.ultimo_id;
        absorber(r.eventos || [], primera);
        // una venta se cerró (desde la app, el grupo o el bot): Home recarga sus números en ese momento
        if (!primera && (r.eventos || []).some((e) => e.tipo === 'venta_cerrada')) raiz.dispatchEvent(new CustomEvent('hm-venta', { bubbles: true }));
        const cambio = await leerOrdenes();
        if (!A.convs.find((c) => c.chat === A.sel)) A.sel = A.convs[0]?.chat || null;
        pintarCaps(); stats(); A.listo = true;
        if (primera || (r.eventos || []).length || cambio) pintarChat();
        acciones();
        correrCola();
        if (!animando) setEstado(enPausa(actual()) ? 'pausa' : 'idle');
      } catch (e) {
        fallos++;
        if (primera) { el('.hm-msgs').innerHTML = `<div class="hm-vacio">${/home|alfred_vivo|function/i.test(e.message) ? 'El visor espera la función nueva de la base (migración 20261211_0100).' : esc(e.message)}</div>`; }
      }
      setTimeout(() => sondeo(false), Math.min(30000, 4000 * (1 + fallos)));
    }
    // cápsulas en órbita; la que Alfred atiende se va al centro (o.k: 0 = en su órbita, 1 = dentro del agujero)
    const wrapO = el('.hm-orbe-wrap');
    (function orbitar(t) {
      if (!vivo()) return;
      const W = wrapO.clientWidth, H = wrapO.clientHeight, ch = W < 620, cx = W / 2, cy = H * (ch ? 0.33 : 0.43), rx = Math.min(W * 0.42, 330), ry = Math.min(H * (ch ? 0.17 : 0.28), 165);
      const caps = [...A.caps.entries()];
      caps.forEach(([k, b], i) => {
        const o = A.orb.get(k) || { k: 0 };
        const a0 = (reduce ? 0 : t / 9000) + i * ((Math.PI * 2) / caps.length), a = a0 + o.k * o.k * 2.4;   // espiral al caer
        const r = 1 - o.k, x = cx + Math.cos(a) * rx * r, y = cy + Math.sin(a) * ry * r, z = Math.sin(a0);
        const s = (0.82 + z * 0.18) * (1 - 0.72 * o.k);
        const bw = b.offsetWidth * s / 2, xc = Math.max(bw + 6, Math.min(W - bw - 6, x));   // que no se salga por los lados
        b.style.transform = `translate(${xc - b.offsetWidth / 2}px,${y - b.offsetHeight / 2}px) scale(${s})`;
        b.style.zIndex = o.k > 0.02 ? 7 : z > 0 ? 5 : 1;
        b.style.opacity = o.k > 0.02 ? 1 - o.k * 0.35 : 0.55 + (z + 1) * 0.225;
      });
      requestAnimationFrame(orbitar);
    })(0);
    orbe(el('.hm-orbe'), wrapO, vivo).then((f) => { A.orbe = f; }).catch(() => { el('.hm-orbe').replaceWith(Object.assign(document.createElement('div'), { className: 'hm-orbe-css' })); });
    setEstado('idle'); sondeo(true);
  }

  /* el orbe: agujero negro de partículas de luz (three.js). Devuelve la función para cambiarle el estado. */
  async function orbe(cv, wrap, vivo) {
    const THREE = await threeLib();
    const chico = movil();
    const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); ren.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    cam.position.set(0, 1.35, 9.2); cam.lookAt(0, 0, 0);
    const N = chico ? 14000 : 42000;
    const g = new THREE.BufferGeometry(), aR = new Float32Array(N), aA = new Float32Array(N), aY = new Float32Array(N), aS = new Float32Array(N);
    for (let i = 0; i < N; i++) { aR[i] = 1.25 + Math.pow(Math.random(), 2.1) * 3.6; aA[i] = Math.random() * Math.PI * 2; aY[i] = (Math.random() - 0.5) * (Math.random() < 0.85 ? 1 : 4); aS[i] = Math.random(); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('aR', new THREE.BufferAttribute(aR, 1)); g.setAttribute('aA', new THREE.BufferAttribute(aA, 1)); g.setAttribute('aY', new THREE.BufferAttribute(aY, 1)); g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
    const U = { uTime: { value: 0 }, uSpeed: { value: 1 }, uDeform: { value: 0 }, uPulse: { value: 0 }, uHot: { value: new THREE.Color('#ffd9ff') }, uMid: { value: new THREE.Color('#8f6bff') }, uCool: { value: new THREE.Color('#2a1a7a') }, uPx: { value: ren.getPixelRatio() } };
    const disco = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aR,aA,aY,aS; uniform float uTime,uSpeed,uDeform,uPulse,uPx; varying float vM,vA;
void main(){ float a=aA+uTime*uSpeed*(1.9/pow(aR,1.5)); float w=sin(a*3.0+uTime*1.7+aS*6.283)*uDeform;
  float r=aR*(1.0+0.12*w)+uPulse*0.55*sin(aR*3.2-uTime*9.0)*smoothstep(1.2,2.4,aR);
  float y=aY*(0.06+aR*0.045)+sin(a*2.0+uTime*1.3)*uDeform*0.28*aR*0.25; vec3 p=vec3(cos(a)*r,y,sin(a)*r);
  vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=(0.6+aS*1.8)*uPx*(26.0/-mv.z)*(1.0+uPulse*0.9);
  vM=clamp((aR-1.25)/3.4,0.0,1.0); vA=smoothstep(1.22,1.5,aR)*(1.0-smoothstep(3.9,4.85,aR))*(0.55+0.45*aS); }`,
      fragmentShader: `uniform vec3 uHot,uMid,uCool; uniform float uPulse; varying float vM,vA;
void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; float s=pow(1.0-d*2.0,1.8);
  vec3 c=vM<0.25?mix(uHot,uMid,vM/0.25):mix(uMid,uCool,(vM-0.25)/0.75); gl_FragColor=vec4(c*(1.0+uPulse*0.8),s*vA*0.9); }` }));
    scene.add(disco);
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.02, 64, 64), new THREE.MeshBasicMaterial({ color: 0x000000 })));
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.0-1.0; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ',
      fragmentShader: `uniform vec3 uHot,uMid; uniform float uTime,uPulse,uDeform; varying vec2 vU;
void main(){ float r=length(vU); float ang=atan(vU.y,vU.x); float ring=exp(-pow((r-0.56-0.015*sin(ang*5.0+uTime*2.0)*uDeform)*22.0,2.0));
  float glow=exp(-pow((r-0.56)*5.5,2.0))*0.35; vec3 c=mix(uMid,uHot,ring); float a=(ring*(0.9+uPulse)+glow)*smoothstep(0.5,0.54,r); gl_FragColor=vec4(c,a); }` }));
    scene.add(halo);
    const sg = new THREE.BufferGeometry(), sp = new Float32Array((chico ? 600 : 1800) * 3);
    for (let i = 0; i < sp.length; i += 3) { const r = 20 + Math.random() * 30, t = Math.random() * 6.283, f = Math.acos(2 * Math.random() - 1); sp[i] = r * Math.sin(f) * Math.cos(t); sp[i + 1] = r * Math.cos(f); sp[i + 2] = r * Math.sin(f) * Math.sin(t); }
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const estrellas = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xb7a8ff, size: 0.06, transparent: true, opacity: 0.6 }));
    scene.add(estrellas);
    const EST = { idle: { speed: 1, deform: 0.15, hot: '#ffd9ff', mid: '#8f6bff', cool: '#2a1a7a' }, piensa: { speed: 2.6, deform: 1, hot: '#d6fbff', mid: '#3fe4ff', cool: '#1b2a8a' },
      responde: { speed: 1.8, deform: 0.55, hot: '#fff0fb', mid: '#ff3fd8', cool: '#4a1270' }, pausa: { speed: 0.35, deform: 0.08, hot: '#fff1d6', mid: '#ffb547', cool: '#5a2a08' } };
    let meta = EST.idle; const tmp = { hot: new THREE.Color(), mid: new THREE.Color(), cool: new THREE.Color() };
    const tam = () => { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return; ren.setSize(w, h, false); cam.aspect = w / h; cam.position.z = w < 620 ? 11.5 : 9.2; cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(tam); ro.observe(wrap); tam();
    let mxp = 0, myp = 0; wrap.addEventListener('pointermove', (e) => { const b = wrap.getBoundingClientRect(); mxp = (e.clientX - b.left) / b.width - 0.5; myp = (e.clientY - b.top) / b.height - 0.5; });
    const clock = new THREE.Clock(); let t = 0;
    (function frame() {
      if (!vivo()) { ro.disconnect(); ren.dispose(); g.dispose(); return; }
      const dt = Math.min(clock.getDelta(), 0.05); t += dt * (reduce ? 0.15 : 1) * U.uSpeed.value * 0.9 + dt * 0.1;
      U.uTime.value = t; U.uSpeed.value += (meta.speed - U.uSpeed.value) * 0.04; U.uDeform.value += (meta.deform - U.uDeform.value) * 0.05; U.uPulse.value *= 0.95;
      U.uHot.value.lerp(tmp.hot.set(meta.hot), 0.05); U.uMid.value.lerp(tmp.mid.set(meta.mid), 0.05); U.uCool.value.lerp(tmp.cool.set(meta.cool), 0.05);
      disco.rotation.z = -0.18 + myp * 0.15; disco.rotation.x = 0.08 + myp * 0.1; scene.rotation.y = mxp * 0.35;
      halo.quaternion.copy(cam.quaternion); estrellas.rotation.y += dt * 0.01;
      if (!document.hidden) ren.render(scene, cam);
      requestAnimationFrame(frame);
    })();
    return (s) => { meta = EST[s] || EST.idle; if (s === 'responde') U.uPulse.value = 1; };
  }

  /* polvo de estrellas de fondo, solo dentro de Home */
  function cielo(cv, vivo) {
    const cx = cv.getContext('2d'); let pts = [], W = 0, H = 0;
    const tam = () => { const b = cv.parentElement.getBoundingClientRect(); W = cv.width = b.width * devicePixelRatio; H = cv.height = b.height * devicePixelRatio;
      pts = [...Array(movil() ? 60 : 160)].map(() => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + 0.2, v: Math.random() * 0.15 + 0.03, a: Math.random() })); };
    const ro = new ResizeObserver(tam); ro.observe(cv.parentElement); tam();
    (function c() {
      if (!vivo()) { ro.disconnect(); return; }
      if (!document.hidden) { cx.clearRect(0, 0, W, H); for (const p of pts) { p.y -= p.v * (reduce ? 0 : 1); if (p.y < 0) p.y = H; p.a += 0.01; cx.fillStyle = `rgba(200,185,255,${0.25 + 0.35 * Math.abs(Math.sin(p.a))})`; cx.beginPath(); cx.arc(p.x, p.y, p.r * devicePixelRatio, 0, 7); cx.fill(); } }
      requestAnimationFrame(c);
    })();
  }

  /* ---------- la vista ---------- */
  const flecha = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="${d}"/></svg>`;
  VIEWS.home = async (v) => {
    letras();
    const r0 = rango(), d0 = await traer(r0);
    v.innerHTML = `<div class="hm">
      <canvas class="hm-cielo" aria-hidden="true"></canvas><div class="hm-nebula" aria-hidden="true"></div>
      <header class="hm-top">
        <div class="hm-titulo"><h1>Home</h1><p data-fecha></p></div>
        <div class="hm-ctl">
          <button type="button" class="hm-chip hm-press" data-prev aria-label="Periodo anterior">${flecha('M15 18l-6-6 6-6')}</button>
          <div class="hm-seg" role="group" aria-label="Periodo">${[['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes'], ['anio', 'Año'], ['todo', 'Todo']].map(([k, l]) => `<button type="button" data-p="${k}" aria-pressed="${S.per === k}">${l}</button>`).join('')}</div>
          <button type="button" class="hm-chip hm-press" data-next aria-label="Periodo siguiente">${flecha('M9 18l6-6-6-6')}</button>
          <button type="button" class="hm-chip hm-press" data-cal><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>Calendario</button>
          <div class="hm-card hm-pop" data-pop>
            <label>Desde <input type="date" data-d1 max="${diaMX()}"></label><label>Hasta <input type="date" data-d2 max="${diaMX()}"></label>
            <button type="button" class="hm-btn primario hm-press" data-aplicar>Ver este rango</button>
          </div>
        </div>
      </header>
      <section aria-label="Resumen" data-b1></section>
      <section class="hm-sec">
        <div class="hm-sec-h"><h2>Alfred en vivo</h2><span>Mira cómo atiende, en tiempo real.</span></div>
        <div class="hm-card hm-alfred" data-alfred>
          <div class="hm-orbe-wrap">
            <canvas class="hm-orbe" aria-hidden="true"></canvas>
            <div class="hm-estado"><span class="pulso"></span><div><b data-et>Conectando</b><div data-es></div></div></div>
            <button type="button" class="hm-sos hm-press" data-sos hidden><b>0</b><span>Nadie te necesita</span></button>
            <div data-caps></div>
            <div class="hm-stats">
              <div class="hm-stat"><small>Atendidos hoy</small><b data-s-at>—</b></div><div class="hm-stat"><small>En la última hora</small><b data-s-cu>—</b></div>
              <div class="hm-stat"><small>Ventas que cerró hoy</small><b data-s-ve>—</b></div><div class="hm-stat"><small>Tasa de cierre</small><b data-s-ta>—</b></div>
              <button type="button" class="hm-stat hm-stat-btn hm-press" data-tv><small>Transferencias que verificó hoy</small><b data-s-tv>—</b><em>Ver detalle →</em></button>
            </div>
          </div>
          <div class="hm-chat">
            <div class="hm-chat-h"><div class="hm-av" data-ch-av>·</div><div><div class="n" data-ch-n>Conectando…</div><div class="s" data-ch-s></div></div>
              <div class="hm-candado"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg><span>La atiende Alfred</span></div></div>
            <div class="hm-msgs" aria-live="polite"></div>
            <div class="hm-acciones"><p>Conectando con Alfred…</p></div>
          </div>
        </div>
      </section>
      <section class="hm-sec"><div class="hm-sec-h"><h2>Crecimiento del negocio</h2><span>Siempre con toda la historia; no cambia con el periodo de arriba.</span></div><div class="hm-crec" data-crec></div></section>
      <section class="hm-sec"><div class="hm-dos" data-b4></div></section>
    </div>`;
    const root = $('.hm', v), vivo = () => root.isConnected;
    let charts = [], cargaN = 0, ritmoT = null;
    const pintar = (d, r) => {
      $('[data-fecha]', root).textContent = r.et[0].toUpperCase() + r.et.slice(1);
      $$('[data-p]', root).forEach((b) => b.setAttribute('aria-pressed', b.dataset.p === S.per));
      $('[data-next]', root).disabled = S.per === 'todo' || S.per === 'rango' || S.off >= 0;
      $('[data-prev]', root).disabled = S.per === 'todo' || S.per === 'rango';
      pintarBotones($('[data-b1]', root), d, r);
      pintarListas($('[data-b4]', root), d);
    };
    const pintarTodo = (d, r) => {
      pintar(d, r);
      charts.forEach((c) => c.dispose()); charts = [];
      pintarCrec($('[data-crec]', root), d, charts);
    };
    async function recargar(el) {
      const n = ++cargaN, r = rango();
      root.style.setProperty('opacity', '.75');
      try { const d = await traer(r); if (n !== cargaN || !vivo()) return; pintar(d, r); confirmar(el); }
      catch (e) { toast(e.message, 'err'); }
      finally { root.style.removeProperty('opacity'); }
    }
    pintar(d0, r0);
    // Las decisiones de doble llave de McLovin que salían aquí arriba pasaron a «McLovin Crib» (v-crib.js, 14 dic 2026).
    // Tarjeta «Por cobrar»: abre el panel de Deudores; al cobrar o dar por perdida, se recargan los números.
    root.addEventListener('hm-deudores', (e) => window.Deudores?.abrir(() => recargar(e.target)));
    // venta cerrada en vivo (ver sondeo): recarga números y crecimiento, juntando varias seguidas en una sola recarga
    let ventaT = null;
    root.addEventListener('hm-venta', () => {
      clearTimeout(ventaT);
      ventaT = setTimeout(async () => {
        if (!vivo()) return;
        const n = ++cargaN, r = rango();
        try { const d = await traer(r); if (n === cargaN && vivo()) pintarTodo(d, r); } catch { /* la vuelta de 2 min lo reintenta */ }
      }, 1500);
    });
    root.addEventListener('pointerdown', (e) => { if (e.target.closest('.hm-press,.hm-cap,.hm-seg button,.hm-toggle button')) sPress(); });
    root.addEventListener('pointerover', (e) => { const b = e.target.closest('.hm-press'); if (b && !b.contains(e.relatedTarget)) sHover(); });
    $$('[data-p]', root).forEach((b) => { b.onclick = () => { S.per = b.dataset.p; S.off = 0; recargar($('.hm-seg', root)); }; });
    $('[data-prev]', root).onclick = (e) => { S.off--; recargar(e.currentTarget); };
    $('[data-next]', root).onclick = (e) => { if (S.off < 0) { S.off++; recargar(e.currentTarget); } };
    const pop = $('[data-pop]', root);
    $('[data-cal]', root).onclick = () => { const r = rango(); $('[data-d1]', pop).value = r.a; $('[data-d2]', pop).value = masDias(r.b, -1) > diaMX() ? diaMX() : masDias(r.b, -1); pop.classList.toggle('ver'); };
    $('[data-aplicar]', root).onclick = () => {
      let a = $('[data-d1]', pop).value, b = $('[data-d2]', pop).value;
      if (!a) return; if (!b) b = a; if (b < a) [a, b] = [b, a];
      S.per = 'rango'; S.a = a; S.b = b; S.off = 0; pop.classList.remove('ver'); recargar($('[data-cal]', root));
    };
    const teclas = (e) => {
      if (!vivo()) { removeEventListener('keydown', teclas); return; }
      if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || $('#hm-dlg')?.open) return;
      if (e.key === 'ArrowLeft' && !$('[data-prev]', root).disabled) $('[data-prev]', root).click();
      if (e.key === 'ArrowRight' && !$('[data-next]', root).disabled) $('[data-next]', root).click();
    };
    addEventListener('keydown', teclas);
    // ya en pantalla: gráficas, cielo, orbe y visor de Alfred
    v.addEventListener('vista-lista', () => {
      pintarTodo(d0, r0);
      cielo($('.hm-cielo', root), vivo);
      estacion($('[data-alfred]', root), vivo);
      const onR = () => { if (!vivo()) { removeEventListener('resize', onR); return; } charts.forEach((c) => c.resize()); };
      addEventListener('resize', onR);
      // el crecimiento (y el ritmo de hoy) se refresca cada 2 minutos mientras Home esté abierta
      ritmoT = setInterval(async () => {
        if (!vivo()) { clearInterval(ritmoT); return; }
        if (document.hidden) return;
        try { const d = await traer(rango()); if (!vivo()) return; charts.forEach((c) => c.dispose()); charts = []; pintarCrec($('[data-crec]', root), d, charts); } catch (e) { /* lo intenta en la siguiente vuelta */ }
      }, 120000);
    }, { once: true });
  };
})();
