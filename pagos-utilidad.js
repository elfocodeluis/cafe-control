/* 📅 Pago por pago (pedido de Vicente, 22 dic): botón de «De dónde salen mis utilidades» con cada venta y cada gasto en su día,
   de qué fue, cómo se pagó y lo que deja. Solo lee: ventas_de, resumen, creditos_periodo y utilidad_socios. Se pide todo al
   apretar el botón, para comprobar la suma contra la utilidad de ese mismo momento. Sirve antes y después del reparto por
   bolsas: si la base ya lo trae (utilidad_socios → rango), mi parte la da ella por día; si no, todo va al 20 %.
   Estilos .hu-* en historial-proveedor.css. */
window.PagosUtilidad = (() => {
  const LOTE1 = 0.2, MI = 'mi\u00a020\u00a0%';   // mi parte en todo lo de antes del reparto por bolsas (acta del lote 1)
  const r2 = (n) => Math.round(n * 100) / 100;
  const pesos = (n) => (n < -0.005 ? '−' : '') + money0(Math.abs(n));
  const signo = (n) => (n > 0.005 ? '+' : '') + pesos(n);
  const suma = (l, k) => r2(l.reduce((s, x) => s + (+x[k] || 0), 0));
  const de = (l, tipo) => l.filter((x) => x.tipo === tipo);
  const corto = (n) => String(n || '').split(' (')[0];

  // Un renglón por venta, por gasto y por merma. «queda» es lo que suma o resta de la utilidad de la empresa.
  function renglones(ventas, R, frontera) {
    const venta = (v) => {
      const envio = +v.envio_costo || 0, queda = +v.total - +v.costo - +v.comision - envio;
      const resta = [`costo −${money0(v.costo)}`, +v.comision && `comisión −${money0(v.comision)}`, envio && `envío −${money0(envio)}`].filter(Boolean).join(' · ');
      return { tipo: 'entra', fecha: v.fecha, monto: +v.total, queda,
        titulo: `${folio(v.id)} · ${esc((v.items || []).map((i) => `${i.cantidad} × ${i.descripcion}`).join(', ') || 'Venta')}`,
        sub: `${hora(v.fecha)} · ${esc(v.cliente || 'Sin nombre')} · vendió ${esc(corto(v.vendedor))}`, extra: pagoBadges(v, true),
        pie: `${resta} → deja ${pesos(queda)}${+new Date(v.fecha) < frontera ? ` · ${MI}\u00a0${pesos(queda * LOTE1)}` : ''}` };
    };
    const gasto = (g) => ({ tipo: 'sale', fecha: g.fecha, monto: -g.monto, queda: -g.monto,
      titulo: `💸 ${esc(HistorialUtilidad.GASTO[g.categoria] || g.categoria || 'Gasto')}`,
      sub: `${hora(g.fecha)} · ${esc([g.concepto, g.beneficiario].filter(Boolean).join(' · '))}`,
      extra: `<span class="badge">${g.cuenta === 'banco' ? 'Salió del banco' : 'Salió del efectivo'}</span>`, pie: '' });
    const merma = (m) => ({ tipo: 'sale', fecha: m.fecha, monto: -m.costo, queda: -m.costo,
      titulo: `🗑️ Merma · ${esc(m.sku)}`, sub: `${hora(m.fecha)} · ${fnum(m.merma)} de merma`, extra: '', pie: '' });
    return [...ventas.filter((v) => !v.anulada).map(venta), ...(R.gastos_lista || []).map(gasto), ...(R.merma?.detalle || []).map(merma)]
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  }

  // Con el reparto por bolsas: mi parte de ese día, tal como la calcula la base (se pide al abrir el día)
  async function miParte(dia, l) {
    const u = (await API.rpc('utilidad_socios', { p_desde: isoMX(dia), p_hasta: isoMX(masDias(dia, 1)) })).rango;
    const cred = r2(+u.neta - suma(l, 'queda')), partes = (u.partes || []).filter((x) => Math.abs(+x.socio) > 0.004);
    return `Mi parte del día: <b>${pesos(+u.socio)}</b>${partes.length ? ` (${partes.map((x) => `${esc(x.nombre)} ${pesos(+x.socio)}`).join(' · ')})` : ''}${
      +u.contador > 0.004 ? ` · aparte, en mi contador ${pesos(+u.contador)}` : ''}${Math.abs(cred) > 0.5 ? ` · con créditos de ese día: ${signo(cred)}` : ''}`;
  }

  async function pintar(caja, r) {
    const p = { p_desde: r.desde, p_hasta: r.hasta };
    const [ventas, R, C, U] = await Promise.all([API.rpc('ventas_de', { ...p, p_vendedor: null }), API.rpc('resumen', p), API.rpc('creditos_periodo', p), API.rpc('utilidad_socios', p)]);
    const bolsas = U.rango || null, neta = r2(utilidadNeta(R, C)), credito = +(C?.ajuste_utilidad || 0);
    const filas = renglones(ventas, R, bolsas ? +new Date(U.frontera) : Infinity);
    const dias = filas.reduce((m, f) => { const d = diaMX(f.fecha); return m.set(d, [...(m.get(d) || []), f]); }, new Map());
    const sumado = r2(suma(filas, 'queda') + credito), cuadra = Math.abs(sumado - neta) < 0.5;
    const cab = (l) => {
      const e = de(l, 'entra'), s = de(l, 'sale'), q = suma(l, 'queda');
      return [e.length && `entró ${money0(suma(e, 'monto'))} en ${fnum(e.length)} ${e.length === 1 ? 'venta' : 'ventas'}`,
        s.length && `gastos −${money0(-suma(s, 'monto'))}`, bolsas ? `quedó\u00a0${pesos(q)}` : `${MI}\u00a0${signo(q * LOTE1)}`].filter(Boolean).join(' · ');
    };
    caja.innerHTML = `
      <div class="seg hu-seg" role="group" aria-label="Qué ver">
        <button type="button" class="on" data-ver="" aria-pressed="true">Todo</button>
        <button type="button" data-ver="entra" aria-pressed="false">Entró (${fnum(de(filas, 'entra').length)})</button>
        <button type="button" data-ver="sale" aria-pressed="false">Salió (${fnum(de(filas, 'sale').length)})</button></div>
      ${[...dias].map(([dia, l], i) => `<details class="hu-dia" data-dia="${dia}" ${i ? '' : 'open'}><summary><b>${esc(fechaDia(`${dia}T18:00:00Z`))}</b><small>${cab(l)}</small></summary>
        ${bolsas ? '<p class="small" data-mia>Calculando mi parte…</p>' : ''}
        <ul class="hp-lista">${l.map((f) => `<li class="hp-i ${f.tipo === 'entra' ? 'he-mas' : 'he-menos'}" data-tipo="${f.tipo}"><div class="hp-l"><b>${f.titulo}</b>
          <div class="small muted">${f.sub}</div>${f.extra ? `<div class="hu-b">${f.extra}</div>` : ''}${f.pie ? `<div class="small muted">${f.pie}</div>` : ''}</div>
          <div class="hp-m"><b>${f.tipo === 'entra' ? '+' : '−'}${money0(Math.abs(f.monto))}</b></div></li>`).join('')}</ul></details>`).join('') || '<div class="empty">Sin movimientos</div>'}
      ${Math.abs(credito) > 0.005 ? `<p class="small">💳 Ventas a crédito (lo que ya pagaron menos lo que quedaron a deber): <b>${signo(credito)}</b></p>` : ''}
      ${cuadra ? `<p class="small">✓ Cuadra: todo sumado deja ${pesos(sumado)} de utilidad y ${bolsas ? `tu parte es ${pesos(+bolsas.socio)}` : `tu 20 % es ${pesos(sumado * LOTE1)}`}.</p>`
        : `<div class="alert alert-warn">No cuadra: pago por pago suma ${pesos(sumado)} y la utilidad es ${pesos(neta)}. Avísale a Luis.</div>`}
      <p class="small muted">Cada día va de 4:00 am a 4:00 am, como en toda la app. El día es el de la venta, también si pagaron por transferencia.${
        bolsas ? ' Tu parte cambia según la bolsa de cada pieza: sale por día, al abrirlo.' : ''}</p>`;

    $$('[data-ver]', caja).forEach((b) => b.addEventListener('click', () => {
      const t = b.dataset.ver;
      $$('[data-ver]', caja).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      $$('[data-tipo]', caja).forEach((x) => x.classList.toggle('hidden', !!t && x.dataset.tipo !== t));
      $$('.hu-dia', caja).forEach((x) => x.classList.toggle('hidden', !$('[data-tipo]:not(.hidden)', x)));
    }));
    if (bolsas) $$('.hu-dia', caja).forEach((d) => {
      const linea = $('[data-mia]', d);
      const pedir = async () => {
        if (!d.open || linea.dataset.pedida) return;
        linea.dataset.pedida = '1';
        try { linea.innerHTML = await miParte(d.dataset.dia, dias.get(d.dataset.dia)); }
        catch (e) { delete linea.dataset.pedida; linea.textContent = `No se pudo calcular mi parte: ${e.message}`; }   // al volver a abrirlo se pide otra vez
      };
      d.addEventListener('toggle', pedir);
      pedir();
    });
  }

  const boton = `<button type="button" class="btn btn-primary btn-block" data-pagos aria-expanded="false">📅 Ver pago por pago</button>
        <div data-pagos-caja class="hidden"></div>`;
  function enlazar(box, r) {
    const b = $('[data-pagos]', box), caja = $('[data-pagos-caja]', box);
    let listo = false;
    b?.addEventListener('click', () => run(b, async () => {
      const ver = caja.classList.contains('hidden');
      if (ver && !listo) { await pintar(caja, r); listo = true; }
      caja.classList.toggle('hidden', !ver);
      b.setAttribute('aria-expanded', ver);
    }));
  }
  return { boton, enlazar };
})();
