/* 1vs1 (lo pidió Vicente, 24 dic 2026): McLovin contra Rola desde que empezó la segunda etapa (lote 2). Solo números: pedidos
   atendidos y la utilidad que le dejaron a la cafetería, en dos cuadros: los del chat de ventas y los agregados a mano.
   Solo lee: usa ventas_de (la de Ventas) y pedidos_tablero (la de Bot). No enseña clientes, teléfonos ni notas.
   La ven los mismos que McLovin Crib: él y Luis. La cuenta va aparte de lo que se dibuja para poder probarla.
   Abajo va «Lote 1 contra lote 2» (crib-lotes.js), que antes estaba en McLovin Crib.
   Interruptor: borra en index.html las líneas de uno-vs-uno.css y v-uno-vs-uno.js. */
window.UnoVsUno = (() => {
  const INICIO = '2026-12-21T22:29:00Z';   // 21 dic 2026, 16:29 en México: la misma frontera del reparto por bolsas y de «Lote 1 contra lote 2»
  const de = (rx) => (x) => rx.test(`${x?.usuario || ''} ${x?.nombre || ''}`);
  const ES_MC = de(/mclov/i), ES_ROLA = de(/\brola\b/i);
  const puede = () => ME?.rol === 'admin' && (ME.dueno || ES_MC(ME));

  // Lo que una venta le deja a la cafetería, igual que en el reparto: sin costo, comisión, paquetería ni lo que falta por cobrar.
  const utilidad = (v) => (+v.total || 0) - (+v.costo || 0) - (+v.comision || 0) - (+v.envio_costo || 0) - (v.credito ? +v.por_cobrar || 0 : 0);

  // jugadores: [{ id, nombre }]. Es del chat si un pedido del grupo está ligado a la venta, o si la venta nació de uno (lo dice su nota).
  function calcular(ventas, pedidos, jugadores, inicio = INICIO) {
    const ligadas = new Set(pedidos.filter((p) => p.venta_id != null).map((p) => +p.venta_id)), t0 = +new Date(inicio);
    const esChat = (v) => ligadas.has(+v.id) || /pedido del bot #\d+/i.test(v.nota || '');
    const buenas = ventas.filter((v) => !v.anulada && +new Date(v.fecha) >= t0);
    const cuenta = (l) => ({ pedidos: l.length, utilidad: Math.round(l.reduce((t, v) => t + utilidad(v), 0) * 100) / 100 });
    return jugadores.map((j) => {
      const l = buenas.filter((v) => v.vendedor_id === j.id);
      return { chat: cuenta(l.filter(esChat)), mano: cuenta(l.filter((v) => !esChat(v))), total: cuenta(l),
        // entregados del chat que todavía no son venta: no se sabe su utilidad, así que solo se avisa cuántos son
        faltan: pedidos.filter((p) => p.venta_id == null && ['entregado', 'enviado'].includes(p.estado) && p.vendedor === j.nombre).length };
    });
  }

  const QUIEN = ['McLovin', 'Rola'], pedidosN = (n) => `${fnum(n)} ${n === 1 ? 'pedido' : 'pedidos'}`;
  const medida = (titulo, vals, f) => {
    const max = Math.max(...vals, 0);
    return `<div class="uv-m"><h3>${titulo}</h3>${vals.map((x, i) => `<div class="uv-b uv-${i + 1}"><span>${QUIEN[i]}</span><i aria-hidden="true"><s style="width:${max ? (Math.max(0, x) / max) * 100 : 0}%"></s></i><b>${f(x)}</b></div>`).join('')}</div>`;
  };
  function cuadro(titulo, sub, r, k) {
    const faltan = k === 'chat' ? r.map((x, i) => x.faltan && `${QUIEN[i]} ${fnum(x.faltan)}`).filter(Boolean).join(' · ') : '';
    return `<section class="card uv-c" data-uv="${k}"><div class="card-head"><h2>${titulo}</h2></div><p class="uv-s">${sub}</p>
      ${medida('Pedidos atendidos', r.map((x) => x[k].pedidos), fnum)}
      ${medida('Utilidad para la cafetería', r.map((x) => x[k].utilidad), money0)}
      ${faltan ? `<p class="uv-s uv-f">Entregados sin venta registrada, no contados: ${faltan}</p>` : ''}</section>`;
  }
  const html = (r) => `<div class="uv"><div class="page-head"><div><h1>1vs1</h1><div class="muted small">Desde que empezó la segunda etapa: 21 de diciembre, 4:29 pm</div></div></div>
    <div class="uv-t" data-uv="total">${r.map((x, i) => `<div><span>${QUIEN[i]}</span><b>${money0(x.total.utilidad)}</b><small>de utilidad en ${pedidosN(x.total.pedidos)}</small></div>`).join('')}</div>
    <div class="uv-g">${cuadro('💬 Del chat de ventas', 'Los que se tomaron del chat', r, 'chat')}${cuadro('✍️ Agregados a mano', 'Los que se registraron en Vender', r, 'mano')}</div>
    <p class="uv-s">La utilidad ya no trae el costo del producto, la comisión, la paquetería ni lo que falta por cobrar. No descuenta gasolina ni gastos generales. Las ventas canceladas no cuentan.</p></div>`;

  if (typeof NAV_ADMIN !== 'undefined') {
    ICON.vs = '<path d="M4 4l11 11M4 4v4M4 4h4M20 4L9 15M20 4v4M20 4h-4M13 17l4-4M7 13l4 4M16 16l4 4M8 16l-4 4"/>';
    NAV_ADMIN.splice(NAV_ADMIN.findIndex(([k]) => k === 'crib') + 1, 0, ['1vs1', '1vs1', 'vs', puede]);
    VIEWS['1vs1'] = async (v) => {
      if (!puede()) throw new Error('Esta sección es solo para McLovin y Luis');
      const p = { p_desde: INICIO, p_hasta: isoMX(masDias(diaMX(), 1)), p_vendedor: null };
      // pedidos_tablero da hasta 90 días; de los más viejos, la nota de la venta dice que vienen del chat
      const dias = Math.min(90, Math.ceil((Date.now() - new Date(INICIO)) / 864e5) + 15);
      const [gente, ventas, tb] = await Promise.all([API.rpc('ventas_panel', p), API.rpc('ventas_de', p), API.rpc('pedidos_tablero', { p_dias: dias })]);
      const mc = gente.find(ES_MC) || gente.find(de(/vicente/i)), ro = gente.find(ES_ROLA);
      if (!mc || !ro) throw new Error(`No encontré a ${mc ? 'Rola' : 'McLovin'} entre los vendedores activos`);
      v.innerHTML = `${html(calcular(ventas, tb.pedidos || [], [mc, ro].map((x) => ({ id: x.vendedor_id, nombre: x.nombre }))))}<div class="uv-l" data-lotes></div>`;
      if (window.CribLotes) CribLotes.montar($('[data-lotes]', v), mc.vendedor_id);   // se carga aparte: si falla, lo de arriba sigue
    };
  }
  return { calcular, utilidad, html, INICIO };
})();
