// ✂️ Corte de lote (Luis, 17 dic 2026): cuando el proveedor vuelve a surtir el negocio, antes de repartir el surtido nuevo
// se cierra el lote anterior con doble firma. Solo se puede firmar con todo en verde:
// nadie le debe al negocio, préstamos cortados, firmas al día y ninguna vendedora trae efectivo del negocio.
// Base: lote_estado() y la acción de doble llave 'corte_lote' (migración 20261217_1200_corte_lote).
(function () {
  const ava = (p) => `<span class="deu-ava" aria-hidden="true">${typeof avatar === 'function' ? avatar({ nombre: p.nombre, usuario: p.usuario }) : ''}</span>`;
  const quien = (l, txt) => `<div class="lote-quien">${l.map((x) => `<span>${ava(x)}${esc(x.nombre || 'sin responsable')} · ${money0(x.monto)}${txt ? ` ${txt}` : ''}</span>`).join('')}</div>`;

  // Aviso en Home: solo aparece cuando llegó surtido nuevo y falta el corte
  async function aviso(el) {
    if (!el || ME?.rol !== 'admin') return;
    const e = await API.rpc('lote_estado').catch(() => null);
    if (!e || !e.lote_nuevo) { el.innerHTML = ''; return; }
    el.innerHTML = `<button type="button" class="lote-aviso${e.listo ? ' listo' : ''}" data-lote-abrir>
      <span style="font-size:1.6em" aria-hidden="true">✂️</span>
      <span><b>Llegó surtido nuevo: toca el Corte de lote</b>
        <small>${e.listo ? 'Todo está en verde: falta firmar.' : 'Mientras no se firme, el surtido nuevo no se reparte a vendedores.'}</small></span>
      <span class="lote-ir">${e.listo ? 'Firmar' : 'Ver qué falta'}</span></button>`;
    $('[data-lote-abrir]', el).onclick = () => abrir(() => aviso(el));
  }

  async function abrir(alCambiar) {
    modal('<h2>✂️ Corte de lote</h2><div class="muted small">Cargando…</div>', true);
    const pintar = async () => {
      const [e, dl] = await Promise.all([API.rpc('lote_estado').catch((x) => { toast(x.message, true); return null; }),
        window.DobleLlave ? DobleLlave.lista('corte_lote').catch(() => null) : null]);
      if (!e || !dlg.open) return;
      const pend = (dl?.lista || []).find((x) => x.accion === 'corte_lote' && x.estado === 'pendiente');
      const paso = (ok, titulo, det) => `<div class="lote-paso ${ok ? 'ok' : 'no'}"><span class="lote-luz">${ok ? '🟢' : '🔴'}</span><div><b>${titulo}</b>${det || ''}</div></div>`;
      dlg.querySelector('.modal-body').innerHTML = `<button type="button" class="modal-x" data-close aria-label="Cerrar">✕</button>
        <h2>✂️ Corte de lote</h2>
        <div class="muted small">${e.lote_nuevo
          ? `Desde el último corte entraron <b>${money0(e.entradas)}</b> a costo del proveedor. Hasta firmar este corte, el surtido nuevo no se reparte a vendedores; las ventas siguen normales.`
          : `Todavía no llega surtido grande (van ${money0(e.entradas)} de ${money0(e.umbral)}). El corte se puede hacer cuando quieran si todo está en verde.`}</div>
        <div class="lote-semaforo">
          ${paso(!e.deudores.length, 'Nadie le debe al negocio', e.deudores.length
            ? `<small>Cada quien cobra lo que respaldó. Si un cliente no va a pagar, quien lo respaldó toca 🫵 Me lo cargo en Deudores.</small>${quien(e.deudores, 'por cobrar')}`
            : '<small>Todos los créditos están cobrados o cargados.</small>')}
          ${paso(!e.prestamos.length, 'Préstamos cortados', e.prestamos.length
            ? `<small>Se pagan con ✂️ Corte contra la utilidad (Dinero → Préstamos).</small>${quien(e.prestamos, 'de préstamo')}`
            : '<small>Nadie trae préstamo del negocio.</small>')}
          ${paso(+e.firmas === 0, 'Firmas al día', +e.firmas ? `<small>Hay ${e.firmas} decisión${+e.firmas === 1 ? '' : 'es'} esperando firma en Caja y pagos.</small>` : '<small>No hay nada esperando firma.</small>')}
          ${paso(!e.efectivo.length, 'Efectivo entregado', e.efectivo.length
            ? `<small>Las vendedoras entregan el efectivo del negocio antes del corte.</small>${quien(e.efectivo, 'en efectivo')}`
            : '<small>Ninguna vendedora trae efectivo del negocio.</small>')}
        </div>
        ${e.ultimo ? `<div class="small muted" style="margin-bottom:12px">Último corte: #${e.ultimo.id} · ${fecha(e.ultimo.fecha)} · ${esc(e.ultimo.firmantes || '')}</div>` : ''}
        <div data-firma></div>`;
      $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => dlg.close()));
      const slot = $('[data-firma]', dlg);
      if (!e.listo && !pend) { slot.innerHTML = '<div class="small muted">Cuando todo esté en verde aparece aquí la firma de los dos.</div>'; return; }
      const params = pend?.params || { ref: crypto.randomUUID() };
      slot.append(DobleLlave.crear({ accion: 'corte_lote', clave: 'lote:' + params.ref, params, pendiente: pend || null,
        resumen: `✂️ Corte de lote · ${money0(e.entradas)} de surtido nuevo`, etiqueta: 'Firmar corte de lote',
        alHecho: async () => { FX.exito(); toast('✂️ Corte de lote firmado: ya se puede repartir el surtido nuevo'); await pintar(); alCambiar?.(); } }));
    };
    await pintar();
  }

  window.CorteLote = { aviso, abrir };
})();
