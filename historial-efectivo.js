/* Desglose del efectivo de la empresa que trae un vendedor (McLovin Crib → Debo → «📜 Desglose»): de dónde salió cada
   peso (ventas en efectivo, cobros de crédito) y a dónde se fue (banco, comisiones, envíos, gastos), con lo que iba
   trayendo después de cada movimiento. Es la misma cuenta que public._en_poder: los movimientos de «caja» a su nombre.
   Base: public.tesoreria desde el inicio (solo lectura). Usa los estilos de historial-proveedor.css (pedido de Vicente, 14 dic).
   Colores de siempre (Vicente, 17 dic): lo que suma, verde; lo que resta, rojo. */
window.HistorialEfectivo = (() => {
  const r2 = (n) => Math.round(n * 100) / 100;
  const GASTO = { gasolina: 'Gasolina', bolsas: 'Bolsas', empaque: 'Empaque', insumos: 'Insumos', renta: 'Renta', sueldos: 'Sueldos',
    taxis: 'Taxis', propinas: 'Propinas', otros: 'Otro gasto' };
  // grupo de cada movimiento: para el resumen de arriba
  const grupo = (m) => m.tipo === 'venta' ? 'entra'
    : m.tipo === 'deposito' ? 'banco'
      : m.tipo === 'pago_comision' || m.tipo === 'pago_envio' ? 'com'
        : m.tipo === 'gasto' ? 'gasto' : 'otro';
  const titulo = (m) => {
    if (m.tipo === 'venta') return m.categoria === 'cobro_credito' ? 'Cobré un crédito' : 'Venta cobrada en efectivo';
    if (m.tipo === 'deposito') return 'Lo entregué al banco';
    if (m.tipo === 'pago_comision') return 'Mi comisión (la tomé del efectivo)';
    if (m.tipo === 'pago_envio') return 'Envío pagado del efectivo';
    if (m.tipo === 'gasto') return `Gasto: ${GASTO[m.categoria] || m.categoria || 'sin categoría'}`;
    if (m.tipo === 'retiro') return m.categoria === 'prestamo' ? 'Préstamo personal' : 'Retiro';
    if (m.tipo === 'reverso') return 'Se regresó (venta cancelada o corregida)';
    if (m.tipo === 'ajuste') return +m.monto >= 0 ? 'Ajuste a favor' : 'Ajuste en contra';
    return m.tipo || 'Movimiento';
  };

  async function abrir(usuario, nombre, enPoder) {
    const dlg = modal(`<h2>📜 Efectivo que trae ${esc(String(nombre || '').split(' (')[0])}</h2><div data-he><div class="small muted">Cargando…</div></div>`, true);
    const box = $('[data-he]', dlg);
    let t;
    try { t = await API.rpc('tesoreria', { p_desde: '2020-01-01T06:00:00Z', p_hasta: new Date(Date.now() + 864e5).toISOString() }); }
    catch (e) { box.innerHTML = `<div class="alert alert-err">${esc(e.message)}</div>`; return; }
    const yo = (t.vendedores || []).find((x) => x.usuario === usuario);
    const movs = (t.movimientos || []).filter((m) => m.cuenta === 'caja' && yo && m.vendedor === yo.nombre)
      .sort((a, b) => new Date(a.fecha) - new Date(b.fecha) || a.id - b.id);
    if (!movs.length) { box.innerHTML = '<div class="empty">No tiene movimientos de efectivo.</div>'; return; }

    let saldo = 0;
    const linea = movs.map((m) => ({ m, saldo: (saldo = r2(saldo + +m.monto)) }));
    const tot = (g) => r2(movs.filter((m) => grupo(m) === g).reduce((s, m) => s + +m.monto, 0));
    const cuantos = (g) => { const n = movs.filter((m) => grupo(m) === g).length; return `${n} ${n === 1 ? 'movimiento' : 'movimientos'}`; };
    const hoy = enPoder != null ? +enPoder : +yo.en_poder;
    const cuadra = Math.abs(saldo - hoy) < 0.01;
    const otro = tot('otro');

    box.innerHTML = `
      <div class="hp-res">
        <div><span>Cobré en efectivo</span><b class="in-t">${money0(tot('entra'))}</b><small>${cuantos('entra')}</small></div>
        <div><span>Entregué al banco</span><b class="out-t">${money0(-tot('banco'))}</b><small>${cuantos('banco')}</small></div>
        <div><span>Comisiones, envíos y gastos</span><b class="out-t">${money0(-(tot('com') + tot('gasto')))}</b><small>comisiones y envíos ${money0(-tot('com'))} · gastos ${money0(-tot('gasto'))}</small></div>
        <div><span>Traigo hoy</span><b>${money0(hoy)}</b><small>${hoy > 0.005 ? 'falta entregarlo al banco' : 'todo entregado ✓'}</small></div>
      </div>
      ${Math.abs(otro) > 0.005 ? `<p class="small muted">También cuentan ajustes, préstamos y regresos: ${otro > 0 ? '+' : '−'}${money0(Math.abs(otro))} (${cuantos('otro')}).</p>` : ''}
      ${cuadra ? '' : `<div class="alert alert-warn">La suma de los movimientos da ${money0(saldo)} y la tarjeta dice ${money0(hoy)}. Avísale a Luis.</div>`}
      <h3>Uno por uno <span class="small muted">lo más nuevo arriba</span></h3>
      <ol class="hp-lista">${linea.slice().reverse().map(({ m, saldo: s }) => `<li class="hp-i ${+m.monto < 0 ? 'he-menos' : 'he-mas'}">
        <div class="hp-l"><b>${esc(titulo(m))}</b>${m.venta_id ? ` <span class="small">venta ${folio(m.venta_id)}</span>` : ''}
          ${m.concepto ? `<div class="hp-nota">📝 ${esc(m.concepto)}</div>` : ''}
          <div class="small muted">${fecha(m.fecha)}${m.usuario ? ` · registró ${esc(String(m.usuario).split(' (')[0])}` : ''} · movimiento #${m.id}</div></div>
        <div class="hp-m"><b class="${+m.monto < 0 ? 'out-t' : 'in-t'}">${+m.monto < 0 ? '−' : '+'}${money0(Math.abs(+m.monto))}</b><small>${s > 0.005 ? `traía ${money0(s)}` : 'no traía nada'}</small></div></li>`).join('')}</ol>`;
  }
  return { abrir };
})();
