/* Desglose de los préstamos personales de un administrador (Caja y pagos → Nos deben → «📜 Desglose»): qué día fue cada uno,
   de dónde salió el dinero, la nota que se dejó y cuánto iba debiendo. Base: public.prestamos_historial (solo lectura).
   Usa los estilos de historial-proveedor.css. */
window.HistorialPrestamos = (() => {
  const corto = (n) => String(n || '').split(' (')[0];
  const r2 = (n) => Math.round(n * 100) / 100;

  async function abrir(id, nombre) {
    const dlg = modal(`<h2>📜 Préstamos de ${esc(corto(nombre))}</h2><div data-hp><div class="small muted">Cargando…</div></div>`, true);
    const box = $('[data-hp]', dlg);
    let h;
    try { h = await API.rpc('prestamos_historial', { p_admin: id }); }
    catch (e) { box.innerHTML = `<div class="alert alert-err">${esc(e.message)}</div>`; return; }
    if (!h.movs.length) { box.innerHTML = '<div class="empty">No tiene préstamos registrados.</div>'; return; }

    // cargo: se le anotó como préstamo por un faltante, no porque haya pedido el dinero (se reconoce por la nota)
    const cargo = (m) => +m.monto > 0 && /faltante/i.test(m.concepto || '');
    // «Préstamo a Luis (admin) · Oxxo» → «Oxxo»
    const nota = (m) => String(m.concepto || '').split(' · ').slice(1).join(' · ').trim();
    const origen = (m) => {
      if (+m.monto < 0) return m.cuenta === 'caja' ? `💵 al efectivo de ${esc(corto(m.efectivo_de) || 'caja')}` : '🏦 al banco';
      if (m.cuenta !== 'caja') return '🏦 del banco';
      return m.efectivo_id === id ? '💵 del efectivo del negocio que traía' : `💵 del efectivo de ${esc(corto(m.efectivo_de) || 'caja')}`;
    };
    let saldo = 0;
    const linea = h.movs.map((m) => ({ m, saldo: (saldo = r2(saldo + +m.monto)) }));
    const suma = (f) => r2(h.movs.filter(f).reduce((s, m) => s + Math.abs(+m.monto), 0));
    const pedidos = h.movs.filter((m) => +m.monto > 0 && !cargo(m)), cargos = h.movs.filter(cargo), bajas = h.movs.filter((m) => +m.monto < 0);
    const cuantos = (l) => `${l.length} ${l.length === 1 ? 'movimiento' : 'movimientos'}`;

    box.innerHTML = `
      <div class="hp-res">
        <div><span>Préstamos</span><b>${money0(suma((m) => pedidos.includes(m)))}</b><small>${cuantos(pedidos)}</small></div>
        <div><span>Cargos por faltantes</span><b>${money0(suma((m) => cargos.includes(m)))}</b><small>${cuantos(cargos)}</small></div>
        <div><span>Ha devuelto</span><b class="in-t">${money0(suma((m) => bajas.includes(m)))}</b><small>${cuantos(bajas)}</small></div>
        <div><span>Debe hoy</span><b class="${+h.pendiente > 0.005 ? 'out-t' : 'in-t'}">${money0(h.pendiente)}</b><small>${+h.pendiente > 0.005 ? 'pendiente' : 'todo devuelto ✓'}</small></div>
      </div>
      <h3>Uno por uno <span class="small muted">lo más nuevo arriba</span></h3>
      <ol class="hp-lista">${linea.slice().reverse().map(({ m, saldo: s }) => `<li class="hp-i ${+m.monto < 0 ? 'hp-pago' : ''}">
        <div class="hp-l"><b>${+m.monto < 0 ? (m.categoria === 'devolucion' ? 'Devolvió' : 'Se corrigió') : cargo(m) ? 'Cargo por faltante' : 'Préstamo'}</b> <span class="small">${origen(m)}</span>
          <div class="hp-nota">${nota(m) ? `📝 ${esc(nota(m))}` : '<span class="muted">Sin nota</span>'}</div>
          <div class="small muted">${fecha(m.fecha)}${m.registro ? ` · registró ${esc(corto(m.registro))}` : ''} · movimiento #${m.id}</div></div>
        <div class="hp-m"><b class="${+m.monto < 0 ? 'in-t' : 'out-t'}">${+m.monto < 0 ? '−' : '+'}${money0(Math.abs(+m.monto))}</b><small>${s > 0.005 ? `debía ${money0(s)}` : 'no debía nada'}</small></div></li>`).join('')}</ol>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-historial-prest]');
    if (b) abrir(b.dataset.historialPrest, b.dataset.nombre);
  });
  return { abrir };
})();
