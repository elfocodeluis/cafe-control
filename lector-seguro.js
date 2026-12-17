// Lector de Mercado Pago blindado (migración 20261215_0200_lector_blindado). Solo lo ve Luis, arriba de «Depósitos sin venta»:
//  · 🔒 depósitos retenidos (más de $3,000 que anotó el lector): «Sí está en Mercado Pago» los suelta; «No está» los descarta.
//  · 🔌 Reconectar Mercado Pago: la extensión aprieta «Entrar con WhatsApp» y Luis escribe aquí el código (no en Telegram).
//  · 🧮 Cuadrar con Mercado Pago: escribe el saldo que dice la app de Mercado Pago y compara con banco + sin venta.
// Sin la migración aplicada, las funciones no existen y aquí no se pinta nada.
window.LectorSeguro = (() => {
  let reloj = null;

  async function pintar(box, refrescar) {
    if (!box || !ME?.dueno) return;
    let s;
    try { s = await API.rpc('lector_seguridad'); } catch { box.innerHTML = ''; return; }
    const rec = await API.rpc('lector_reconexion_estado').catch(() => null);
    const abierta = rec && ['pedida', 'boton', 'esperando_codigo', 'codigo_listo', 'entregado'].includes(rec.estado);
    const cuadre = s.ultimo_cuadre;
    const hoy = cuadre && new Date(cuadre.creado).toDateString() === new Date().toDateString();
    const PASO = {
      pedida: '⏳ Esperando a que la extensión apriete «Entrar con WhatsApp» (hasta 30 s)…',
      boton: '⏳ Apretó «Entrar con WhatsApp». Esperando la casilla del código…',
      esperando_codigo: '📲 Te llegó un código por WhatsApp: escríbelo aquí.',
      codigo_listo: '⏳ Código enviado a la extensión…', entregado: '⏳ Escribiendo el código en Mercado Pago…',
      reconectado: '✅ Reconectado', fallo: '⚠️ No se pudo', ensayo: '🧪 Ensayo (no apretó nada)', vencida: 'Venció', cancelada: 'Cancelada',
    };
    box.innerHTML = `<div class="card lec-seg" style="margin-bottom:10px;padding:10px 12px">
      ${s.retenidos.length ? `<div><b>🔒 ${s.retenidos.length === 1 ? '1 depósito retenido' : `${s.retenidos.length} depósitos retenidos`}</b>
        <span class="small muted">El lector anotó más de $3,000. No se liga ni se usa hasta que lo veas en tu app de Mercado Pago.</span>
        ${s.retenidos.map((d) => `<div class="inline small" style="margin-top:6px;gap:6px;flex-wrap:wrap">
          <b>${money(d.monto)}</b> · ${fecha(d.fecha)}${d.remitente ? ` · ${esc(d.remitente)}` : ''}
          <button type="button" class="btn btn-sm btn-primary" data-soltar="${d.id}" data-monto="${d.monto}">✓ Sí está en Mercado Pago</button>
          <button type="button" class="btn btn-sm btn-ghost" data-falso="${d.id}" data-monto="${d.monto}">✕ No está: descartar</button></div>`).join('')}</div>` : ''}
      <div class="inline small" style="gap:6px;flex-wrap:wrap;${s.retenidos.length ? 'margin-top:10px' : ''}">
        <button type="button" class="btn btn-sm" id="ls-recon" ${abierta ? 'disabled' : ''}>🔌 Reconectar Mercado Pago</button>
        <button type="button" class="btn btn-sm" id="ls-cuadre">🧮 Cuadrar con Mercado Pago</button>
        <span class="muted">${cuadre ? `Último cuadre: ${fecha(cuadre.creado)} · ${Math.abs(+cuadre.diferencia) < 0.01 ? '<span class="badge b-ok">cuadró</span>' : `<span class="badge b-warn">diferencia ${money(cuadre.diferencia)}</span>`}` : 'Todavía no cuadras con Mercado Pago'}${hoy ? '' : ' · <b>toca el de hoy</b>'}</span></div>
      ${rec && (abierta || Date.now() - new Date(rec.creado) < 15 * 60000) ? `<div class="small" style="margin-top:8px">🔌 ${esc(PASO[rec.estado] || rec.estado)}${rec.detalle ? ` <span class="muted">(${esc(rec.detalle)})</span>` : ''}
        ${['pedida', 'boton', 'esperando_codigo'].includes(rec.estado) ? `<span class="inline" style="gap:6px;margin-top:6px">
          <input id="ls-cod" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="6 números" style="width:110px;font-size:18px;letter-spacing:2px">
          <button type="button" class="btn btn-sm btn-primary" id="ls-cod-ok">Enviar código</button></span>` : ''}</div>` : ''}
    </div>`;

    // en la lista de abajo, un retenido se marca y solo se puede descartar (la base rechaza lo demás)
    const lista = box.parentElement || document;
    s.retenidos.forEach((d) => {
      const it = lista.querySelector(`.dep-item[data-dep="${+d.id}"]`);
      if (!it || it.dataset.retenido) return;
      it.dataset.retenido = '1';
      it.querySelectorAll('button:not([data-descartar])').forEach((b) => { b.disabled = true; b.title = 'Retenido: primero confírmalo arriba («Sí está en Mercado Pago»)'; });
      it.querySelector('.dep-cab b')?.insertAdjacentHTML('afterend', ' <span class="badge b-warn">🔒 retenido</span>');
    });

    $$('[data-soltar]', box).forEach((b) => b.addEventListener('click', () => run(b, async () => {
      if (!(await confirmar('🔒 Soltar depósito', `Abre tu app de Mercado Pago y busca una transferencia recibida de ${money(+b.dataset.monto)}.\n¿La ves ahí?`, 'Sí, está'))) return;
      const r = await API.rpc('deposito_soltar', { p_deposito: +b.dataset.soltar });
      toast(r.ligados ? `Soltado y ligado solo a su venta` : 'Soltado: ya puedes ligarlo abajo'); refrescar();
    })));
    $$('[data-falso]', box).forEach((b) => b.addEventListener('click', () => run(b, async () => {
      if (!(await confirmar('✕ Depósito que no está en Mercado Pago', `Se descarta el depósito de ${money(+b.dataset.monto)} (no mueve dinero).\nSi no lo ves en Mercado Pago, alguien pudo usar la llave del lector: saca una llave nueva.`, 'Descartar', true))) return;
      const r = await API.rpc('descartar_deposito', { p_deposito: +b.dataset.falso, p_motivo: 'Retenido: no aparece en Mercado Pago' });
      toast(r?.pendiente ? 'El descarte espera la otra firma. Considera sacar una llave nueva del lector.' : 'Descartado. Considera sacar una llave nueva del lector.', true); refrescar();
    })));
    $('#ls-recon', box).onclick = (e) => run(e.currentTarget, async () => {
      if (!(await confirmar('🔌 Reconectar Mercado Pago', 'La extensión del Chrome de la Mac va a apretar «Entrar con WhatsApp» en Mercado Pago.\nTe llegará un código por WhatsApp: lo escribes aquí, no en ningún otro lado.\n(Si la extensión está en modo ensayo, solo dirá qué apretaría.)', 'Reconectar'))) return;
      await API.rpc('lector_reconexion_pedir'); toast('Pedido. Espera el código de WhatsApp.'); pintar(box, refrescar);
    });
    $('#ls-cuadre', box).onclick = () => cuadrar(box, refrescar);
    const cod = $('#ls-cod', box);
    if (cod) {
      const enviar = () => run($('#ls-cod-ok', box), async () => {
        await API.rpc('lector_reconexion_codigo', { p_id: rec.id, p_codigo: cod.value }); cod.value = '';
        toast('Código enviado'); pintar(box, refrescar);
      });
      $('#ls-cod-ok', box).onclick = enviar;
      cod.onkeydown = (e) => { if (e.key === 'Enter') enviar(); };
    }
    // mientras haya una reconexión abierta, se refresca solo cada 4 s; con la casilla del código a la vista, solo
    // si cambió el paso y la casilla está vacía y sin foco (para no borrar lo que Luis está escribiendo)
    clearTimeout(reloj);
    const vigilar = async () => {
      if (!box.isConnected) return;
      const c = $('#ls-cod', box);
      if (c) {
        const ahora = await API.rpc('lector_reconexion_estado').catch(() => null);
        if (ahora?.estado === rec.estado || c.value || document.activeElement === c) { reloj = setTimeout(vigilar, 4000); return; }
      }
      pintar(box, refrescar);
    };
    if (abierta) reloj = setTimeout(vigilar, 4000);
  }

  async function cuadrar(box, refrescar) {
    modal(`<h2>🧮 Cuadrar con Mercado Pago</h2>
      <p class="muted">Abre tu app de Mercado Pago y escribe el <b>dinero disponible</b> que dice ahora mismo.</p>
      <input id="cmp" inputmode="decimal" placeholder="0.00" style="width:100%;font-size:20px">
      <div class="modal-actions"><button class="btn btn-primary" id="cmp-ok">Cuadrar</button><button class="btn" data-close>Cancelar</button></div>`);
    $('#cmp-ok', dlg).onclick = (e) => run(e.currentTarget, async () => {
      const v = +String($('#cmp', dlg).value).replace(/[^\d.]/g, '');
      if (!(v >= 0) || $('#cmp', dlg).value.trim() === '') return toast('Escribe el saldo', true);
      const r = await API.rpc('cuadre_mp', { p_saldo_mp: v });
      $('.modal-actions', dlg).insertAdjacentHTML('beforebegin', `<div class="card" style="padding:10px;margin:10px 0">
        ${r.cuadra ? '<b class="ok">✅ Cuadra al centavo</b>' : `<b class="mal">⚠️ No cuadra: ${+r.diferencia > 0 ? 'Mercado Pago tiene' : 'a Mercado Pago le faltan'} ${money(Math.abs(+r.diferencia))}</b>`}
        <div class="small muted" style="margin-top:4px">Banco en la app ${money(r.banco)} + depósitos sin venta ${money(r.sin_venta)}${+r.retenidos ? ` + retenidos ${money(r.retenidos)}` : ''} = ${money(+r.banco + +r.sin_venta + +r.retenidos)} · Mercado Pago ${money(r.saldo_mp)}</div>
        ${r.cuadra ? '' : '<div class="small" style="margin-top:6px">Antes de registrar cualquier ajuste, revisa que no sea una venta que un vendedor todavía no registra.</div>'}</div>`);
      $('#cmp-ok', dlg).remove();
      const cerrar = $('[data-close]', dlg); if (cerrar) cerrar.textContent = 'Listo';
      pintar(box, refrescar);
    });
  }

  return { pintar };
})();
