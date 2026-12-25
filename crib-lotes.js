/* Lote 1 contra lote 2, día por día (lo pidió Vicente, 22 dic 2026): día 1 contra día 1, y el promedio de venta mientras dure la rifa.
   Solo lee: usa ventas_de, la misma lectura de la pantalla de Ventas. La cuenta va aparte de lo que se dibuja para poder probarla.
   Reglas para no engañarse solo: los promedios usan únicamente días completos y la misma cantidad de días de cada lote; hoy se
   compara a la misma hora; y la lectura de abajo dice cuándo el resultado depende de una sola venta o de muy pocos días.
   Está en la pestaña 1vs1, con las otras comparaciones (Vicente, 24 dic; antes en McLovin Crib).
   Interruptor: borra en index.html la línea de crib-lotes.js (1vs1 sigue igual sin esta tarjeta). */
window.CribLotes = (() => {
  const INICIO = '2026-11-10';                       // primer día de ventas = día 1 del lote 1
  const FRONTERA = +new Date('2026-12-21T22:29:00Z'); // 21 dic 2026, 16:29 en México: entró la recarga 2 (Adenda 2, §1)
  // La rifa se prendió el 22 dic 2026 a las 16:54 (nota de Luis en BITACORA.md) y su lista cierra el 30 ene 2027 a las 5 pm. null = apagada.
  const RIFA = { desde: '2026-12-22T22:54:00Z', hasta: '2027-01-30T23:00:00Z' };
  const MIN_DIAS = 7;
  const suma = (l) => l.reduce((t, x) => t + x, 0), prom = (l) => l.length ? suma(l) / l.length : null;
  const mediana = (l) => { if (!l.length) return null; const s = l.slice().sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const entre = (a, b) => Math.round((new Date(`${b}T12:00:00Z`) - new Date(`${a}T12:00:00Z`)) / 864e5);
  const cambio = (hoy, antes) => antes > 0 && hoy != null ? ((hoy - antes) / antes) * 100 : null;

  function calcular(ventas, ahora = Date.now(), rifa = RIFA) {
    const vs = ventas.filter((v) => !v.anulada).map((v) => ({ t: +new Date(v.fecha), m: +v.total || 0 })).filter((v) => v.t <= ahora);
    const ini2 = diaMX(FRONTERA), hoy = diaMX(ahora), n = entre(ini2, hoy) + 1, llenos1 = entre(INICIO, ini2);   // días completos del lote 1
    const va = ahora - +new Date(isoMX(hoy));   // cuánto lleva el día de hoy
    const de = (dia, f = () => true) => vs.filter((v) => diaMX(v.t) === dia && f(v));
    const dato = (l) => ({ total: suma(l.map((v) => v.m)), num: l.length, max: Math.max(0, ...l.map((v) => v.m)) });
    const filas = [];
    for (let k = 1; k <= n; k++) {
      const d1 = masDias(INICIO, k - 1), d2 = masDias(ini2, k - 1), curso = k === n, corte = +new Date(isoMX(d1)) + va;
      filas.push({ k, d1, d2, curso, parcial: k === 1,
        a: k <= llenos1 ? dato(de(d1, (v) => v.t < FRONTERA && (!curso || v.t <= corte))) : null,
        b: dato(de(d2, (v) => v.t >= FRONTERA)) });
    }
    const buenos = filas.filter((f) => f.a && !f.parcial && !f.curso);
    const A = buenos.map((f) => f.a.total), B = buenos.map((f) => f.b.total), mayor = Math.max(0, ...buenos.map((f) => f.b.max));
    const r = { filas, dias: buenos.length, a: prom(A), b: prom(B), ma: mediana(A), mb: mediana(B),
      gana: buenos.filter((f) => f.b.total > f.a.total).length, mayor, sinMayor: buenos.length ? (suma(B) - mayor) / buenos.length : null,
      va: prom(buenos.map((f) => f.a.num)), vb: prom(buenos.map((f) => f.b.num)) };
    r.pct = cambio(r.b, r.a);
    r.lectura = leer(r);
    r.rifa = deRifa(vs, ahora, hoy, rifa);
    return r;
  }

  function leer(r) {
    if (!r.dias) return { tono: 'pronto', t: 'Todavía no hay un día completo del lote 2 para comparar.' };
    if (r.dias < MIN_DIAS) return { tono: 'pronto', t: `Es muy pronto para sacar conclusiones: van ${r.dias} de los ${MIN_DIAS} días completos que hacen falta como mínimo.` };
    const sube = r.b > r.a;
    if (r.b === r.a) return { tono: 'igual', t: 'Los dos lotes venden lo mismo en promedio.' };
    if (sube && r.sinMayor <= r.a) return { tono: 'duda', t: 'El lote 2 va arriba solo por una venta grande. Sin ella, no le gana al lote 1.' };
    if (sube !== (r.mb > r.ma)) return { tono: 'duda', t: `El promedio dice que el lote 2 va ${sube ? 'arriba' : 'abajo'}, pero en un día típico pasa lo contrario: unos pocos días mueven el promedio.` };
    if (Math.abs(r.pct) < 10) return { tono: 'igual', t: 'La diferencia es menor al 10 %: puede ser variación normal de un día a otro.' };
    return sube ? { tono: 'sube', t: 'El lote 2 va arriba en promedio y también en un día típico.' } : { tono: 'baja', t: 'El lote 2 va abajo en promedio y también en un día típico.' };
  }

  // Durante la rifa contra los mismos días de antes. Cuentan desde el primer día completo con la rifa prendida.
  function deRifa(vs, ahora, hoy, rifa) {
    if (!rifa.desde || +new Date(rifa.desde) > ahora) return null;
    const dia0 = diaMX(rifa.desde), fin = +new Date(rifa.hasta), cerrada = ahora >= fin;
    const hasta = cerrada ? diaMX(fin) : hoy;   // el día en que cierra tampoco está completo
    const n = Math.max(0, entre(dia0, hasta) - 1), total = (d) => suma(vs.filter((v) => diaMX(v.t) === d).map((v) => v.m));
    const con = Array.from({ length: n }, (_, i) => total(masDias(dia0, i + 1)));
    const antes = Array.from({ length: n }, (_, i) => masDias(dia0, -1 - i)).filter((d) => d >= INICIO).map(total);
    return { desde: dia0, dias: n, cerrada, con: prom(con), antes: prom(antes), diasAntes: antes.length, pct: cambio(prom(con), prom(antes)) };
  }

  const corta = (d) => new Date(`${d}T18:00:00Z`).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const flecha = (p) => p == null ? '' : Math.round(p) > 0 ? `▲ ${Math.round(p)} %` : Math.round(p) < 0 ? `▼ ${-Math.round(p)} %` : '= igual';
  const dias = (n) => `${fnum(n)} ${n === 1 ? 'día' : 'días'}`, ventasN = (n) => `${fnum(n)} ${n === 1 ? 'venta' : 'ventas'}`;

  function html(r, quien) {
    const max = Math.max(1, ...r.filas.flatMap((f) => [f.a?.total || 0, f.b.total]));
    const barra = (c, n, x, nota = '') => `<div class="cl-b ${c}"><small>${n}</small><i><span style="width:${x ? (x.total / max) * 100 : 0}%"></span></i><b>${x ? money0(x.total) : '—'}</b><em>${x ? ventasN(x.num) : 'no hubo ese día'}${nota}</em></div>`;
    const fila = (f) => `<li><div class="cl-d"><b>Día ${f.k}</b><small>${corta(f.d1)} contra ${corta(f.d2)}</small>
        ${f.parcial ? '<span class="badge">el lote 2 empezó a las 4:29 pm</span>' : f.curso ? '<span class="badge b-brand">hoy, los dos a esta hora</span>' : `<span class="cl-p">${f.a ? flecha(cambio(f.b.total, f.a.total)) : ''}</span>`}</div>
        ${barra('cl-1', 'Lote 1', f.a)}${barra('cl-2', 'Lote 2', f.b)}</li>`;
    const R = r.rifa;
    return `<section class="card crib-s cl" data-sec="lotes"><div class="card-head"><h2>📊 Lote 1 contra lote 2</h2>
        <div class="seg cl-q" role="group" aria-label="De quién son las ventas">${[['todos', 'Toda la empresa'], ['mio', 'McLovin']].map(([k, n]) => `<button type="button" data-clq="${k}" class="${quien === k ? 'on' : ''}" aria-pressed="${quien === k}">${n}</button>`).join('')}</div></div>
      ${r.dias ? `<div class="crib-3"><div><small>Lote 1 · por día</small><b>${money0(r.a)}</b><small>día típico ${money0(r.ma)}</small></div>
        <div><small>Lote 2 · por día</small><b>${money0(r.b)}</b><small>día típico ${money0(r.mb)}</small></div>
        <div><small>Diferencia</small><b>${flecha(r.pct) || '—'}</b><small>ganó ${fnum(r.gana)} de ${dias(r.dias)}</small></div></div>` : ''}
      <p class="cl-l" data-tono="${r.lectura.tono}"><b>Lectura crítica:</b> ${r.lectura.t}</p>
      <ol class="cl-f" tabindex="0" aria-label="Comparación por día">${r.filas.slice().reverse().map(fila).join('')}</ol>
      <div class="cl-r"><b>🎮 Durante la rifa</b>${!R ? '<span>No está prendida.</span>'
        : !R.dias ? '<span>Ya empezó. El promedio sale cuando termine su primer día completo.</span>'
          : `<span>Promedio <b>${money0(R.con)}</b> por día en ${dias(R.dias)}${R.cerrada ? ' (terminó)' : ''} · antes <b>${money0(R.antes)}</b> en ${dias(R.diasAntes)} ${flecha(R.pct)}</span>`}</div>
      <details class="crib-mas"><summary>Qué cuenta y qué no</summary><p class="crib-n">Los promedios usan solo días completos: no entran el día 1, porque el lote 2 empezó en la tarde, ni el de hoy. «Día típico» es el de en medio, para que una venta grande no engañe.</p>
        <p class="crib-n">Cada venta cuenta el día con el que quedó registrada; si se registró tarde, cae en otro día. «Lote 2» es por fecha: incluye piezas viejas que se vendieron después de la recarga.</p>
        <p class="crib-n">Una diferencia no prueba que la causa sea la rifa: también cambian el día de la semana, diciembre, los clientes que ya había y el bot.</p></details></section>`;
  }

  async function montar(caja, id) {
    let vs = null;
    const pintar = () => {
      const quien = store.get('crib.lotes', 'todos');
      caja.innerHTML = html(calcular(quien === 'mio' ? vs.filter((v) => v.vendedor_id === id) : vs), quien);
      $$('[data-clq]', caja).forEach((b) => b.addEventListener('click', () => { store.set('crib.lotes', b.dataset.clq); FX.tap(); pintar(); $(`[data-clq="${b.dataset.clq}"]`, caja)?.focus(); }));
    };
    try { vs = await API.rpc('ventas_de', { p_desde: isoMX(INICIO), p_hasta: isoMX(masDias(diaMX(), 1)), p_vendedor: null }); pintar(); }
    catch { caja.innerHTML = '<section class="card crib-s cl"><p class="crib-n">⚠️ No se pudo cargar la comparación de los lotes. Lo demás de esta pantalla sigue bien.</p></section>'; }
  }
  return { calcular, html, montar, RIFA, FRONTERA };
})();
