/* =====================================================================
   BOT DE WHATSAPP (solo admin) — Plan Nivel 2, contratos 1 y 2
   · Recorrido de cada pedido: pedido → pagado → asignado → entregado/enviado → venta
   · Pendientes por paso, ventas recomendadas (se confirman con un toque) y métricas del bot
   · WhatsApp de cada vendedor: sin esta liga, su voto en la encuesta del grupo no cuenta
   Base: public.pedidos_tablero, pedido_bot_confirmar, vendedores_whatsapp_lista y vendedor_whatsapp_guardar
   (migración 20261209_1900).
   ===================================================================== */
const BOT_ESTADO = {
  verificando: ['Pago por revisar', 'b-warn'], verificado: ['Pagado · sin vendedor', 'b-info'], asignado: ['Asignado', 'b-info'],
  entregado: ['Entregado', 'b-ok'], enviado: ['Enviado', 'b-ok'], cerrado: ['Venta registrada', 'b-ok'],
  humano: ['Con una persona', 'b-err'], cancelado: ['Cancelado', ''], expirado: ['Expirado', ''],
};

VIEWS['bot'] = async (v, q) => {
  const dias = [1, 7, 30].includes(+q.dias) ? +q.dias : 7;
  const [tb, wa, perfiles] = await Promise.all([
    API.rpc('pedidos_tablero', { p_dias: dias }),
    API.rpc('vendedores_whatsapp_lista'),
    API.rpc('perfiles_lista'),
  ]);
  const vendedores = perfiles.filter((p) => p.activo && (p.rol === 'vendedor' || (p.rol === 'admin' && p.vende)));
  const m = tb.metricas || {}, pe = tb.pendientes || {};
  const pct = (a, b) => (b ? Math.round((100 * a) / b) + ' %' : '—');
  const porConfirmar = tb.pedidos.filter((p) => ['entregado', 'enviado'].includes(p.estado) && !p.venta_id);
  const minutos = (n) => (n == null ? '—' : n < 60 ? `${n} min` : `${Math.floor(n / 60)} h ${n % 60} min`);

  const paso = (ok, txt, cuando) => `<span class="small ${ok ? '' : 'muted'}">${ok ? '●' : '○'} ${txt}${cuando ? ' ' + hora(cuando) : ''}</span>`;
  const filaPedido = (p) => {
    const [et, cls] = BOT_ESTADO[p.estado] || [p.estado, ''];
    const votos = (p.votos || []).map((x) => `${esc(x.quien || '¿?')}: ${esc(x.opcion)} ${hora(x.hora)}`).join(' · ');
    return `<div class="card" style="padding:12px 14px;margin-top:8px">
      <div class="inline" style="justify-content:space-between;flex-wrap:wrap;gap:6px">
        <div><b>#${p.id}</b> · ${esc(p.cliente || 'sin nombre')} · ${money0(p.total)} · ${p.tipo === 'municipio' ? '📦 ' + esc(p.municipio || '') : '🛵 local'}
          · ${p.metodo === 'efectivo' ? '💵' : '🏦'}</div>
        <span class="badge ${cls}">${esc(et)}</span></div>
      <div class="inline" style="gap:12px;flex-wrap:wrap;margin-top:6px">
        ${paso(true, 'Pedido', p.creado)}
        ${paso(!!p.pagado_en, p.metodo === 'efectivo' ? 'Efectivo' : 'Pagado', p.pagado_en)}
        ${paso(!!p.asignado_en, p.vendedor ? esc(p.vendedor) : 'Asignado', p.asignado_en)}
        ${paso(!!p.entregado_en, p.tipo === 'municipio' ? 'Enviado' : 'Entregado', p.entregado_en)}
        ${paso(!!p.venta_id, p.venta_id ? 'Venta ' + folio(p.venta_id) : 'Venta', p.cerrado_en)}</div>
      ${p.falta ? `<div class="small muted" style="margin-top:4px">Falta: ${esc(p.falta)}</div>` : ''}
      ${p.motivo_humano ? `<div class="small muted" style="margin-top:4px">Motivo: ${esc(p.motivo_humano)}</div>` : ''}
      ${votos ? `<div class="small muted" style="margin-top:4px">🗳️ ${votos}</div>` : ''}</div>`;
  };

  v.innerHTML = `<div class="page-head"><h1>Bot de WhatsApp</h1>
      <div class="seg">${[1, 7, 30].map((d) => `<a class="btn btn-sm ${d === dias ? 'btn-primary' : ''}" href="#/bot?dias=${d}">${d === 1 ? 'Hoy' : d + ' días'}</a>`).join('')}</div></div>
    <div class="alert ${tb.cierre_automatico ? 'alert-warn' : 'alert-info'} small">
      ${tb.cierre_automatico ? '⚡ <b>Cierre automático prendido:</b> al votar «Entregado» o «Enviado» la venta se registra sola.'
        : '🧪 <b>Fase de prueba:</b> al votar «Entregado» o «Enviado» la venta queda <b>recomendada</b>; el vendedor la confirma en Vender con un toque.'}</div>

    <h2 style="margin-top:18px">Pendientes</h2>
    <div class="kpis kpis-g4">
      ${kpi('Pago por revisar', pe.pago || 0, 'transferencias sin depósito')}
      ${kpi('Sin vendedor', pe.sin_vendedor || 0, 'nadie dijo «Yo voy»')}
      ${kpi('Sin entregar', pe.sin_entregar || 0, 'asignados en camino')}
      ${kpi('Sin registrar', pe.sin_registrar || 0, 'entregados sin venta')}
      ${kpi('Con una persona', pe.humano || 0, 'el bot los pasó')}</div>

    <h2 style="margin-top:18px">Ventas recomendadas</h2>
    <div id="bt-rec">${porConfirmar.length ? porConfirmar.map((p) => `<div class="pp-aviso" style="margin-top:8px">
        <div class="small">🤖 <b>#${p.id}</b> · ${esc(p.cliente || 'sin nombre')} · ${money0(p.total)} · ${esc(p.vendedor || '')}
          · ${p.tipo === 'municipio' ? 'enviado' : 'entregado'} ${p.entregado_en ? hora(p.entregado_en) : ''}</div>
        ${p.falta ? `<div class="small muted">No se puede confirmar todavía: ${esc(p.falta)}</div>`
          : `<div class="inline" style="margin-top:6px"><button class="btn btn-sm btn-primary" data-conf="${p.id}">Confirmar venta a nombre de ${esc(p.vendedor || 'su vendedor')}</button></div>`}
      </div>`).join('') : '<div class="small muted">No hay ventas esperando confirmación.</div>'}</div>

    <h2 style="margin-top:18px">Cómo va el bot</h2>
    <div class="kpis kpis-g4">
      ${kpi('Chats', m.chats || 0, `${m.pedidos || 0} pedidos`)}
      ${kpi('Ventas', m.ventas || 0, `${m.por_bot || 0} registradas solas`)}
      ${kpi('Ventas sin persona', pct(m.ventas_sin_persona || 0, m.pedidos || 0), 'de los pedidos', { info: 'Pedidos que terminaron en venta sin que el bot pidiera ayuda a una persona' })}
      ${kpi('Escalados', m.escalados || 0, pct(m.escalados || 0, m.chats || 0) + ' de los chats')}
      ${kpi('Tiempo a «Yo voy»', minutos(m.min_asignar), 'promedio')}
      ${kpi('Tiempo a entregar', minutos(m.min_entregar), 'desde que lo tomó')}
      ${kpi('Votos sin ligar', tb.votos_sin_vendedor || 0, 'WhatsApp que no está abajo')}</div>

    <h2 style="margin-top:18px">Recorrido de cada pedido</h2>
    <div>${tb.pedidos.length ? tb.pedidos.map(filaPedido).join('') : '<div class="small muted">Sin pedidos en este periodo.</div>'}</div>

    <h2 style="margin-top:22px">WhatsApp de los vendedores</h2>
    <p class="small muted">Liga el número de cada vendedor (10 dígitos, o el id que termina en <code>@lid</code> si WhatsApp lo muestra así en el grupo).
      Un voto de un número que no está aquí no cuenta.</p>
    <div class="card" style="padding:12px 14px">
      <div class="inline" style="gap:10px;align-items:flex-end;flex-wrap:wrap">
        <label class="field"><span>Vendedor</span><select id="wa-v">${vendedores.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select></label>
        <label class="field"><span>WhatsApp</span><input id="wa-n" inputmode="tel" maxlength="40" placeholder="993 123 4567" autocomplete="off"></label>
        <label class="field"><span>Nota (opcional)</span><input id="wa-nota" maxlength="80" placeholder="cel. personal" autocomplete="off"></label>
        <button class="btn btn-primary" id="wa-ok">Ligar</button></div>
      ${wa.length ? `<div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><thead><tr><th>Vendedor</th><th>WhatsApp</th><th>Nota</th><th>Cuenta</th></tr></thead><tbody>
        ${wa.map((w) => `<tr><td>${esc(w.vendedor)}</td><td><code>${esc(w.wa)}</code></td><td class="small">${esc(w.nota || '')}</td>
          <td><label class="chk small"><input type="checkbox" data-wa="${esc(w.wa)}" data-vend="${w.vendedor_id}" ${w.activo ? 'checked' : ''}> ${w.activo ? 'Sí' : 'No'}</label></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="small muted" style="margin-top:8px">Todavía no hay números ligados.</div>'}</div>`;

  const recargar = () => VIEWS.bot(v, q).catch((e) => toast(e.message, true));
  $$('[data-conf]', v).forEach((b) => b.addEventListener('click', async () => {
    const p = porConfirmar.find((x) => x.id === +b.dataset.conf);
    if (!(await confirmar(`¿Registrar la venta del pedido #${p.id}?`, `Se registra a nombre de ${p.vendedor}, por ${money0(p.total)}, con los productos del pedido${p.metodo === 'transferencia' ? ' y su depósito ya verificado' : ' y el efectivo a su cargo'}.`, 'Registrar venta'))) return;
    await run(b, async () => {
      const r = await API.rpc('pedido_bot_confirmar', { p_pedido: p.id });
      if (r.cerrado) { FX.exito(); toast(`Venta ${folio(r.venta_id)} registrada`); await recargar(); }
      else toast(`No se registró: ${r.motivo}`, true);
    });
  }));
  $('#wa-ok', v).addEventListener('click', async (e) => {
    const n = $('#wa-n', v).value.trim();
    if (!n) { $('#wa-n', v).focus(); return toast('Escribe el WhatsApp', true); }
    await run(e.currentTarget, async () => {
      const r = await API.rpc('vendedor_whatsapp_guardar', { p_vendedor: $('#wa-v', v).value, p_wa: n, p_activo: true, p_nota: $('#wa-nota', v).value || null });
      FX.exito(); toast(`${r.wa} ligado a ${r.vendedor}`); await recargar();
    });
  });
  $$('[data-wa]', v).forEach((c) => c.addEventListener('change', async () => {
    await run(null, async () => {
      await API.rpc('vendedor_whatsapp_guardar', { p_vendedor: c.dataset.vend, p_wa: c.dataset.wa, p_activo: c.checked, p_nota: null });
      toast(c.checked ? 'Sus votos vuelven a contar' : 'Sus votos ya no cuentan'); await recargar();
    });
  }));
};
