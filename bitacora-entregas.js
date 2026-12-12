/* Bitácora de entregas (pantalla «Producir y entregar»): filtros por quién entregó, a quién, producto y fecha,
   y cuántas piezas de cada tipo recibió cada persona. Base: public.entregas_bitacora (solo lectura). */
window.BitacoraEntregas = (() => {
  // se conservan al volver a pintar la pantalla (por ejemplo, después de entregar)
  let periodo = 'semana';
  const filtro = { entrego: '', para: '', sku: '' };
  const corto = (n) => String(n || '—').split(' (')[0];
  const peso = (g) => (g >= 1000 ? `${fnum(g / 1000, 2)} kg` : `${fnum(g, 1)} g`);

  // [{presentacion, gramos, piezas}] de varias entregas → una fila por tipo de pieza, de menor a mayor
  function porTipo(ents) {
    const t = new Map();
    ents.forEach((e) => e.items.forEach((i) => {
      const x = t.get(i.presentacion) || { nombre: i.presentacion, gramos: +i.gramos || 0, piezas: 0 };
      x.piezas += +i.piezas; t.set(i.presentacion, x);
    }));
    return [...t.values()].sort((a, b) => (a.gramos || 1e9) - (b.gramos || 1e9) || a.nombre.localeCompare(b.nombre));
  }
  const piezas = (tipos) => tipos.reduce((s, x) => s + x.piezas, 0);
  const gramos = (tipos) => tipos.reduce((s, x) => s + x.piezas * x.gramos, 0);
  const chips = (tipos) => `<div class="be-tipos">${tipos.map((x) => `<span class="be-tipo"><b>${fnum(x.piezas)}</b> × ${esc(x.nombre)}</span>`).join('')}</div>`;
  const agrupar = (lista, clave) => lista.reduce((m, e) => m.set(clave(e), [...(m.get(clave(e)) || []), e]), new Map());

  function tarjeta(titulo, ents, total) {
    const t = porTipo(ents);
    const prods = [...agrupar(ents, (e) => e.sku)].map(([sku, l]) => [sku, porTipo(l)]).sort((a, b) => piezas(b[1]) - piezas(a[1]));
    return `<div class="be-card ${total ? 'be-total' : ''}">
      <div class="be-h">${total ? '' : `<span class="mini-ava">${avatar({ nombre: ents[0].vendedor })}</span>`}<b>${esc(titulo)}</b>
        <span class="be-n"><b>${fnum(piezas(t))}</b> pz</span></div>
      <div class="small muted">${ents.length} ${ents.length === 1 ? 'entrega' : 'entregas'}${gramos(t) ? ` · ${peso(gramos(t))} de café` : ''}</div>
      ${chips(t)}
      <details class="be-det"><summary>Por producto</summary>${prods.map(([sku, x]) => `<div class="be-prod"><b>${esc(sku)}</b>${chips(x)}</div>`).join('')}</details>
    </div>`;
  }

  function pintar(box) {
    box.innerHTML = `<div class="card-head"><h2>📒 Bitácora de entregas</h2></div>
      <div class="be-rango">${rangoHTML(periodo === 'custom' ? 'semana' : periodo, true, { quick: [['hoy', 'Hoy'], ['semana', 'Semana'], ['mes', 'Mes']], cal: true })}</div>
      <div class="be-filtros">
        <label class="field"><span>¿Quién entregó?</span><select data-f="entrego"></select></label>
        <label class="field"><span>¿A quién?</span><select data-f="para"></select></label>
        <label class="field"><span>Producto</span><select data-f="sku"></select></label>
        <button type="button" class="btn btn-sm btn-ghost" data-limpiar>Quitar filtros</button>
      </div>
      <div data-res><div class="small muted">Cargando…</div></div>`;
    const res = $('[data-res]', box), sels = $$('[data-f]', box);
    let ents = [], atendidas = [], carga = 0;

    function opciones() {
      const pone = (k, todos, pares) => {
        const m = new Map(pares);
        // si lo elegido no aparece en este periodo se queda en la lista, para que se vea que el filtro sigue puesto
        if (filtro[k] && !m.has(filtro[k])) m.set(filtro[k], filtro[`${k}Txt`] || filtro[k]);
        const s = $(`[data-f=${k}]`, box);
        s.innerHTML = `<option value="">${todos}</option>${[...m].sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) => `<option value="${esc(id)}">${esc(n)}</option>`).join('')}`;
        s.value = filtro[k];
      };
      pone('entrego', 'Todos', ents.map((e) => [e.entrego_id || '-', corto(e.entrego)]));
      pone('para', 'Todos', ents.map((e) => [e.vendedor_id, corto(e.vendedor)]));
      pone('sku', 'Todos', ents.map((e) => [e.sku, e.sku]));
    }

    // la solicitud que se atendió con esta entrega: mismo vendedor y producto, atendida al momento de entregar
    const pidio = (e) => atendidas.find((x) => x.vendedor === e.vendedor && String(x.descripcion || '').startsWith(e.sku)
      && x.atendida_fecha && Math.abs(new Date(x.atendida_fecha) - new Date(e.fecha)) < 15 * 60e3);

    function lista() {
      $('[data-limpiar]', box).classList.toggle('hidden', !filtro.entrego && !filtro.para && !filtro.sku);
      const l = ents.filter((e) => (!filtro.entrego || (e.entrego_id || '-') === filtro.entrego)
        && (!filtro.para || e.vendedor_id === filtro.para) && (!filtro.sku || e.sku === filtro.sku));
      if (!l.length) { res.innerHTML = `<div class="empty">${ents.length ? 'Ninguna entrega con esos filtros.' : 'No hubo entregas en este periodo.'}</div>`; return; }
      const suman = l.filter((e) => !e.directa), directas = l.length - suman.length;
      const personas = [...agrupar(suman, (e) => e.vendedor_id).values()].sort((a, b) => piezas(porTipo(b)) - piezas(porTipo(a)));
      res.innerHTML = `${personas.length ? `<div class="be-cards">${personas.map((p) => tarjeta(corto(p[0].vendedor), p)).join('')}
          ${personas.length > 1 ? tarjeta('Total entregado', suman, true) : ''}</div>` : ''}
        ${directas ? `<div class="small muted be-nota">${directas} ${directas === 1 ? 'salida fue directa' : 'salidas fueron directas'} a un revendedor: ${directas === 1 ? 'aparece' : 'aparecen'} en la lista, pero no se ${directas === 1 ? 'suma' : 'suman'} a nadie.</div>` : ''}
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Día</th><th>Para</th><th>Producto</th><th>Piezas</th><th>Entregó</th><th>¿Quién lo pidió?</th></tr></thead><tbody>
        ${l.map((e) => { const s = pidio(e), t = porTipo([e]), g = gramos(t);
          return `<tr><td class="small">${fecha(e.fecha)}</td><td><b>${esc(corto(e.vendedor))}</b></td>
            <td>${esc(e.sku)}${e.origen === 'empacado' ? ' <span class="badge">empacado</span>' : ''}${e.nota ? `<div class="small muted">📝 ${esc(e.nota)}</div>` : ''}</td>
            <td>${chips(t)}${g ? `<div class="small muted">${peso(g)}</div>` : ''}</td><td class="small">${esc(corto(e.entrego))}</td>
            <td class="small">${s ? `🔔 <b>${esc(corto(s.vendedor))}</b> pidió ${s.piezas} × ${esc(s.descripcion)}<div class="muted">el ${fecha(s.fecha)}</div>` : '<span class="muted">Entrega directa (sin pedido)</span>'}</td></tr>`; }).join('')}
        </tbody></table></div>`;
    }

    sels.forEach((s) => s.addEventListener('change', () => { filtro[s.dataset.f] = s.value; filtro[`${s.dataset.f}Txt`] = s.selectedOptions[0]?.text; FX.tap(); lista(); }));
    $('[data-limpiar]', box).addEventListener('click', () => { filtro.entrego = filtro.para = filtro.sku = ''; opciones(); lista(); });

    const cargar = async (r) => {
      const yo = ++carga;
      periodo = $('[data-r=sel]', box).value;
      try {
        const [e, a] = await Promise.all([
          API.rpc('entregas_bitacora', { p_desde: r.desde, p_hasta: r.hasta }),
          API.rpc('solicitudes_lista', { p_estado: 'atendida' }).catch(() => []),
        ]);
        if (yo !== carga) return;   // ya se eligió otro periodo
        ents = e; atendidas = a; opciones(); lista();
      } catch (err) { if (yo === carga) res.innerHTML = `<div class="alert alert-err">${esc(err.message)}</div>`; }
    };
    cargar(bindRango(box, cargar)());
  }
  return { pintar };
})();
