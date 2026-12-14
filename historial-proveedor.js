/* Historial de un proveedor (Caja y pagos → Proveedores → «📜 Historial»): deuda inicial, por qué se le debe y cada pago
   con su día, cantidad y lo que quedó debiéndose. Base: public.proveedor_historial (solo lectura). */
window.HistorialProveedor = (() => {
  const corto = (n) => String(n || '').split(' (')[0];
  const dia = (iso) => new Date(iso).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', year: 'numeric' });
  const r2 = (n) => Math.round(n * 100) / 100;

  async function abrir(proveedor, nombre) {
    const dlg = modal(`<h2>📜 Historial de ${esc(nombre)}</h2><div data-hp><div class="small muted">Cargando…</div></div>`, true);
    const box = $('[data-hp]', dlg);
    let h;
    try { h = await API.rpc('proveedor_historial', { p_proveedor: proveedor }); }
    catch (e) { box.innerHTML = `<div class="alert alert-err">${esc(e.message)}</div>`; return; }
    if (!h.compras.length) { box.innerHTML = '<div class="empty">No hay nada registrado con este proveedor.</div>'; return; }
    // «B-GUM 5 kg · KNOW» → sin repetir el nombre del proveedor
    const que = (c) => String(c.concepto || '').split(' · ').filter((t) => t.trim().toUpperCase() !== proveedor).join(' · ') || c.sku || 'Compra';
    const compra = Object.fromEntries(h.compras.map((c) => [c.id, c]));

    // un abono a la cuenta se guarda repartido entre varias compras: aquí se junta en un solo pago
    const pagos = [];
    h.pagos.forEach((p) => {
      const k = `${p.fecha}|${+p.abono >= 0}`;
      let g = pagos.find((x) => x.k === k);
      if (!g) pagos.push(g = { k, fecha: p.fecha, abono: 0, partes: [], registro: p.registro });
      g.abono = r2(g.abono + +p.abono); g.partes.push(p);
    });
    // línea de tiempo con lo que se debía después de cada movimiento
    const linea = [...h.compras.map((c) => ({ t: 'compra', fecha: c.fecha, c, cambio: +c.monto })), ...pagos.map((p) => ({ t: 'pago', fecha: p.fecha, p, cambio: -p.abono }))]
      .sort((a, b) => new Date(a.fecha) - new Date(b.fecha) || (a.t === 'compra' ? -1 : 1));
    let saldo = 0;
    linea.forEach((x) => { saldo = r2(saldo + x.cambio); x.saldo = saldo; });

    // deuda inicial: lo que se registró el primer día
    const d1 = dia(h.compras[0].fecha), primeras = h.compras.filter((c) => dia(c.fecha) === d1);
    const inicial = primeras.reduce((s, c) => s + +c.monto, 0), total = h.compras.reduce((s, c) => s + +c.monto, 0);
    const pagado = pagos.reduce((s, p) => s + p.abono, 0);

    // compensación: bajó la deuda sin que se le diera dinero (se reconoce por el concepto que se escribió)
    const comp = (p) => p.partes.some((x) => /compens|faltante/i.test(x.concepto || ''));
    const compensado = pagos.filter(comp).reduce((s, p) => s + p.abono, 0);
    const fuente = (p) => {
      if (comp(p)) return '⚖️ sin entregarle dinero';
      const ef = p.partes.filter((x) => x.cuenta === 'caja'), bc = p.partes.filter((x) => x.cuenta === 'banco');
      const s = (l) => money0(l.reduce((a, x) => a + Math.abs(+x.abono), 0));
      const de = [...new Set(ef.map((x) => corto(x.efectivo_de)).filter(Boolean))].join(' y ');
      if (ef.length && bc.length) return `🏦 ${s(bc)} del banco y 💵 ${s(ef)} en efectivo${de ? ` de ${esc(de)}` : ''}`;
      return ef.length ? `💵 En efectivo${de ? ` de ${esc(de)}` : ''}` : '🏦 Del banco';
    };
    const fila = (x) => {
      if (x.t === 'compra') {
        return `<li class="hp-i hp-compra"><div class="hp-l"><b>Se le quedó a deber: ${esc(que(x.c))}</b>
          <div class="small muted">${fecha(x.fecha)}${x.c.registro ? ` · registró ${esc(corto(x.c.registro))}` : ''}</div></div>
          <div class="hp-m"><b class="out-t">+${money0(x.c.monto)}</b><small>se debía ${money0(x.saldo)}</small></div></li>`;
      }
      const p = x.p, notas = [...new Set(p.partes.map((y) => y.concepto).filter(Boolean))];
      return `<li class="hp-i hp-pago"><div class="hp-l"><b>${p.abono < 0 ? 'Se regresó un pago' : comp(p) ? 'Se le descontó' : 'Se le pagó'}</b> <span class="small">${fuente(p)}</span>
        <div class="small muted">${fecha(x.fecha)}${p.registro ? ` · registró ${esc(corto(p.registro))}` : ''}</div>
        <details class="hp-det"><summary>A qué se aplicó</summary>${p.partes.map((y) => `<div class="hp-parte"><span>${esc(que(compra[y.deuda_id]))}</span><b>${money0(Math.abs(+y.abono))}</b></div>`).join('')}
          ${notas.map((n) => `<div class="small muted">📝 ${esc(n)}</div>`).join('')}<div class="small muted">Movimiento ${p.partes.map((y) => `#${y.id}`).join(', ')}</div></details></div>
        <div class="hp-m"><b class="${p.abono >= 0 ? 'in-t' : 'out-t'}">${p.abono >= 0 ? '−' : '+'}${money0(Math.abs(p.abono))}</b><small>${x.saldo > 0.005 ? `quedó en ${money0(x.saldo)}` : 'quedó pagado ✓'}</small></div></li>`;
    };
    box.innerHTML = `
      <div class="hp-res">
        <div><span>Deuda inicial</span><b>${money0(inicial)}</b><small>${esc(d1)}</small></div>
        <div><span>Se sumó después</span><b>${money0(total - inicial)}</b><small>${h.compras.length - primeras.length} ${h.compras.length - primeras.length === 1 ? 'compra' : 'compras'}</small></div>
        <div><span>Se le ha pagado</span><b class="in-t">${money0(pagado - compensado)}</b><small>${compensado ? `y se le descontó ${money0(compensado)}` : `${pagos.length} ${pagos.length === 1 ? 'pago' : 'pagos'}`}</small></div>
        <div><span>Se le debe hoy</span><b class="${saldo > 0.005 ? 'out-t' : 'in-t'}">${money0(saldo)}</b><small>${saldo > 0.005 ? 'pendiente' : 'todo pagado ✓'}</small></div>
      </div>
      <h3>¿Por qué se le debe?</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Concepto</th><th class="num">Era</th><th class="num">Abonado</th><th class="num">Resta</th></tr></thead><tbody>
        ${h.compras.map((c) => { const s = r2(+c.monto - +c.pagado); return `<tr><td>${esc(que(c))}<div class="small muted">${esc(dia(c.fecha))}</div></td><td class="num">${money0(c.monto)}</td>
          <td class="num">${money0(c.pagado)}</td><td class="num">${s > 0.005 ? `<b>${money0(s)}</b>` : '<span class="badge b-ok">Pagada ✓</span>'}</td></tr>`; }).join('')}
      </tbody></table></div>
      <h3>Día por día <span class="small muted">lo más nuevo arriba</span></h3>
      <ol class="hp-lista">${linea.slice().reverse().map(fila).join('')}</ol>`;
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-historial-prov]');
    if (b) abrir(b.dataset.historialProv, b.dataset.nombre);
  });
  return { abrir };
})();
