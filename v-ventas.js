/* =====================================================================
   VENTAS — un solo panel: elegir vendedor → vender → pedidos → desempeño
   (el admin elige vendedor; el vendedor se ve solo a sí mismo)
   ===================================================================== */
// vendedores que solo entregan a domicilio (en taxi): sin «En tienda» ni «Paquetería»
const SOLO_DOMICILIO = ['rola'];
VIEWS['ventas'] = async (v, q) => {
  const admin = ME.rol === 'admin';
  const esMc = admin && ME.usuario === 'mcloving';
  // identidad de Bóveda y Home (ventas-cosmos.css + boveda-3d.css): espacio violeta, siempre oscuro
  v.classList.add('bvx', 'vx');
  if (!document.querySelector('link[data-letras-home]')) {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.dataset.letrasHome = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Unbounded:wght@300;400;500;600&family=Inter+Tight:wght@400;500;600;700&display=swap';
    document.head.appendChild(l);
  }
  // al tocar cualquier botón: se hunde, deja una onda de luz y suena (Luis, 16 dic)
  v.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('button, .tile, .chip, .cat-b, .hc-op, .ava-pick, a.btn');
    if (!b || b.disabled) return;
    const o = document.createElement('span'); o.className = 'vx-onda';
    o.style.left = `${e.clientX}px`; o.style.top = `${e.clientY}px`;
    document.body.appendChild(o); setTimeout(() => o.remove(), 520);
    FX.tap();
  });
  const [perfil, catalogo, vendedores, municipios] = await Promise.all([
    API.rpc('mi_perfil'),
    API.rpc('catalogo_venta'),
    admin ? API.rpc('almacen').then((a) => a.vendedores) : Promise.resolve([{ id: ME.id, nombre: ME.nombre, usuario: ME.usuario, envio_nacional: ME.envio_nacional }]),
    API.rpc('municipios_lista').catch(() => []),
  ]);
  if (!vendedores.length) {
    v.innerHTML = '<div class="page-head"><h1>Ventas</h1></div><div class="alert alert-warn">No hay vendedores activos. Créalos en Usuarios.</div>';
    return;
  }
  let clientes = [];
  API.rpc('clientes_lista').then((c) => { clientes = c; pintarClientes(); }).catch(() => {});
  if (admin) API.rpc('credito_respaldo_opciones').then((o) => { respaldoOps = o || []; }).catch(() => {});   // 20261217_2330

  // el admin que también vende arranca vendiendo como él mismo
  let vendId = admin ? (q.v || store.get('ventas.vend', '') || ME.id) : ME.id;
  if (!vendedores.some((x) => x.id === vendId)) vendId = (vendedores.find((x) => x.id === ME.id) || vendedores[0]).id;
  let verTodos = !!q.pend;
  let soloPend = !!q.pend;
  const filtroPed = { tipo: '', ent: '', gdesde: '', ghasta: '', desde: '', hasta: '' };
  let promoHoy = perfil.dia_promo;
  const vend = () => vendedores.find((x) => x.id === vendId);

  // estado de la venta
  let inv = [];
  let cart = []; // {opcion_id, promo, cantidad}
  let tipo = 'local', metodo = '', ajuste = { modo: 'desc', valor: '' };
  let abono = '', abonoCta = 'banco'; // venta a crédito (solo admin): lo que paga hoy y a dónde entra
  let respaldoCred = '', respaldoOps = [];   // ¿quién lo respalda? (20261217_2330): por defecto el dueño; otro admin lo acepta con su firma
  municipios.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  let munId = null; // municipio de destino (paquetería)
  // Pedido que armó el bot de WhatsApp (public.pedidos_bot_buscar): se encuentra por teléfono o nombre del cliente.
  // Al guardar la venta se llama public.pedido_bot_ligar, que cierra el pedido y liga solo el depósito ya verificado.
  let pedBot = null, pedBotLista = [], pedBotN = 0, pedBotT = null;
  const mun = () => municipios.find((m) => m.id === munId);
  let efMix = '', extra = '', extraAbierto = false; // pago mixto: cuánto en efectivo · extra (propina) por transferencia
  // venta a medias guardada al ir al almacén con «+ Agregar del almacén» (se recupera al volver y se borra)
  const BORR = 'cafe:venta-borrador';
  let borrCampos = null;
  try {
    const b = JSON.parse(sessionStorage.getItem(BORR) || 'null');
    sessionStorage.removeItem(BORR);
    if (b && admin && vendedores.some((x) => x.id === b.vendId)) {
      vendId = b.vendId; cart = b.cart || []; tipo = b.tipo || tipo; metodo = b.metodo || ''; ajuste = b.ajuste || ajuste;
      munId = b.munId ?? null; efMix = b.efMix || ''; extra = b.extra || '';
      borrCampos = { cliente: b.cliente || '', telefono: b.telefono || '', nota: b.nota || '' };
    }
  } catch { /* sin almacenamiento: se empieza de cero */ }
  const guardarBorrador = () => {
    try {
      sessionStorage.setItem(BORR, JSON.stringify({ vendId, cart, tipo, metodo, ajuste, munId, efMix, extra,
        cliente: $('#cliente', v)?.value || '', telefono: $('#telefono', v)?.value || '', nota: $('#nota', v)?.value || '',
        hash: `#/ventas?v=${vendId}` }));
    } catch { /* sin almacenamiento */ }
  };
  const hayTr = () => metodo === 'transferencia' || metodo === 'mixto';
  const extraN = () => (hayTr() ? Math.max(0, +extra || 0) : 0);
  const extraSub = () => (extraN() ? `es ${admin ? `de ${esc(vend().nombre)}` : 'tuyo'} · no cuenta como venta` : 'Toca si el cliente te transfirió propina o servicio');
  const efectivoN = (t) => (metodo === 'efectivo' ? t : metodo === 'mixto' ? Math.max(0, +efMix || 0) : 0);
  const soloDom = () => SOLO_DOMICILIO.includes(vend()?.usuario); // solo entrega a domicilio (taxi)
  const puedePaq = () => !!vend()?.envio_nacional && !soloDom();
  // lo que paga el cliente; por paquetería, la tarifa o lo que cobra la paquetería a ese municipio si es más (10 dic, igual que la base)
  const cobroPaq = (m) => Math.max(+perfil.envio_cobro_paqueteria || 0, +(m?.precio || 0));
  const envio = () => (tipo === 'paqueteria' ? cobroPaq(mun()) : tipo === 'local' ? +perfil.envio_cobro_local : 0);
  const costoPaq = () => (tipo === 'paqueteria' ? +(mun()?.precio || 0) : 0); // lo que se le paga a la paquetería
  const opDe = (id) => catalogo.find((o) => o.opcion_id === +id);
  const invDe = (presId) => inv.find((i) => i.presentacion_id === presId)?.piezas || 0;
  const piezasLinea = (l) => { const o = opDe(l.opcion_id); return l.promo ? 3 * l.cantidad : l.cantidad * o.piezas; };
  const subLinea = (l) => { const o = opDe(l.opcion_id); return l.promo ? 2 * l.cantidad * o.precio : l.cantidad * o.precio; };
  const usadas = (presId) => cart.reduce((s, l) => s + (opDe(l.opcion_id).presentacion_id === presId ? piezasLinea(l) : 0), 0);
  const productos = () => cart.reduce((s, l) => s + subLinea(l), 0);
  const descuento = () => {
    // vendedor: solo lo que la base le permite (descV.tope) y nunca en pedidos del bot
    if (!admin) return pedBot || !descV.tope ? 0 : Math.min(descV.valor, descV.tope, productos());
    if (ajuste.valor === '') return 0;
    const val = +ajuste.valor || 0;
    const d = ajuste.modo === 'desc' ? val : productos() + envio() - val;
    return Math.max(0, Math.min(productos(), Math.round(d * 100) / 100));
  };
  const total = () => productos() - descuento() + envio();

  v.innerHTML = `
    <div class="page-head"><div><h1>${admin ? 'Ventas' : 'Vender'}</h1><div class="muted small">${hoyTxt()}</div></div>
      <div class="tools">${esMc ? '<button type="button" class="btn btn-sm" id="vx-cambio" title="Un cliente regresa algo que salió malo (ej. cápsula VPS) y se le da otro">🔄 Cambio por defecto</button>' : ''}${rangoHTML('hoy')}</div></div>
    ${admin ? `<div class="ava-row" id="avas">${vendedores.map((x) => `
      <button type="button" class="ava-pick ${x.id === vendId ? 'on' : ''}" data-v="${x.id}">
        <span class="ava-wrap">${avatar(x)}</span>
        <span class="ava-name">${esc(x.nombre)}</span>
        <span class="ava-sub" data-sub="${x.id}">&nbsp;</span>
        <span class="ava-vender" data-vender>Vender</span>
      </button>`).join('')}</div>` : ''}
    <div class="ventas-tabs-row">${tabsHTML('ventas', [['vender', 'Vender'], ['pedidos', 'Pedidos'], ['tablero', 'Tablero'], ['inv', 'Inventario'], ['solicitar', 'Solicitar producto'], ...(admin ? [['equipo', 'Equipo']] : [])], q.pend ? 'pedidos' : 'vender')}
      ${admin ? '<button type="button" class="btn btn-rojo" id="btn-exportar" title="Reporte de ventas en PDF para el vendedor">📄 Exportar</button>' : ''}</div>
    <div data-panel="ventas:vender"><div id="bot-mios"></div>
      <button type="button" class="vx-sol" id="vx-sol"><span class="vs-e">📦</span><span><b>Solicitar producto</b><small>${admin ? 'Lo que le hace falta a este vendedor' : '¿Te falta algo? Pídelo a producción'}</small></span><span class="vs-f">→</span></button><div class="ventas-grid">
      <div class="card venta-card" id="nueva"></div>
      <div id="lado"></div>
    </div></div>
    <div data-panel="ventas:pedidos" hidden>${admin ? '<div class="card" id="depos"></div>' : ''}<div class="card" id="pedidos"></div></div>
    <div data-panel="ventas:tablero" hidden><div id="dash"></div></div>
    <div data-panel="ventas:inv" hidden><div class="card"><div class="card-head"><h2>Inventario</h2><span class="muted small" id="invsum"></span></div><div id="invbody"></div></div></div>
    <div data-panel="ventas:solicitar" hidden><div class="card" id="solic"></div></div>
    ${admin ? '<div data-panel="ventas:equipo" hidden><div id="desemp"></div><div id="control-paq"></div></div>' : ''}`;
  // 🔄 Cambio por defecto (solo McLovin): el mismo de Almacén, a la mano en Ventas (Vicente, 17 dic)
  $('#vx-cambio', v)?.addEventListener('click', (e) => run(e.currentTarget, async () => {
    if (!window.AlmControles?.cambio) return toast('No se pudo abrir el cambio: recarga la página', true);
    AlmControles.cambio(await API.rpc('almacen'));
  }));
  const irTab = bindTabs(v, 'ventas', { recordar: !q.pend });
  $('#vx-sol', v).addEventListener('click', () => { irTab('solicitar'); v.querySelector('[data-panel="ventas:solicitar"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('#btn-exportar', v)?.addEventListener('click', () => abrirExportar(vendedores, vendId));
  if (q.pend) irTab('pedidos', false);

  let leer;
  let panel = [];

  /* ---------- nueva venta ---------- */
  let limpiarForm = false;
  function pintarNueva() {
    const box = $('#nueva', v);
    const pagoAbierto = window.Hoja?.abierta($('#hoja-pago', v));
    if (pagoAbierto) Hoja.cerrar($('#hoja-pago', v), { inmediato: true });
    window.Hoja?.abierta($('#hoja-cat', v)) && Hoja.cerrar($('#hoja-cat', v), { inmediato: true });
    const keep = limpiarForm ? [] : ['cliente', 'telefono', 'nota'].map((id) => [id, $('#' + id, v)?.value || '']);
    limpiarForm = false;
    if (tipo === 'paqueteria' && !puedePaq()) tipo = 'local';
    if (soloDom()) tipo = 'local';
    const tiposEntrega = soloDom()
      ? [['local', '🚕', 'Envío a domicilio', money0(perfil.comision_venta || 100)]]
      : [['tienda', '🏪', 'En tienda', 'Sin cargo'], ['local', '🛵', 'Envío local', 'Sin cargo'], ['paqueteria', '📦', 'Paquetería', tipo === 'paqueteria' && mun() ? `${esc(mun().nombre)} · cliente paga +${money0(cobroPaq(mun()))}` : `Cliente paga desde +${money0(perfil.envio_cobro_paqueteria)} · solo transferencia`]];
    if (tipo === 'paqueteria' && metodo !== 'credito') metodo = 'transferencia';
    const hayStock = inv.some((i) => i.piezas > 0);
    box.innerHTML = `
      <div class="card-head"><h2>Nueva venta${admin ? ` · <span class="brand-t">${esc(vend().nombre)}</span>` : ''}</h2>
        ${cart.length ? '<button type="button" class="btn btn-sm" id="vaciar">Empezar de nuevo</button>' : ''}</div>
      ${!hayStock ? `<div class="alert alert-warn">${admin ? `${esc(vend().nombre)} no tiene piezas. Entrégale producto en <a href="#/entregar?v=${vendId}&volver=1">Producir y entregar</a>.` : 'No tienes piezas para vender. Pide producto en <a href="#/pedir">Pedir producto</a>.'}</div>` : ''}
      <div class="paso"><div class="paso-n">1</div><div class="paso-b"><div class="paso-t">¿Para quién es?</div>
        <div class="row">
          <label class="field"><span>Nombre del cliente</span><input id="cliente" list="dl-clientes" placeholder="Ej. Tienda Lupita" autocomplete="off"><datalist id="dl-clientes"></datalist></label>
          <label class="field"><span>Teléfono <i class="muted" id="tel-nota">(opcional)</i></span><input id="telefono" type="tel" inputmode="tel" placeholder="10 dígitos"></label>
        </div>
        <div id="bot-ped"></div>
        <div id="cli-rec"></div></div></div>
      <div class="paso"><div class="paso-n">2</div><div class="paso-b"><div class="paso-t">¿Cómo se entrega?</div>
        <div class="tiles ${tiposEntrega.length === 1 ? 'tiles-1' : 'tiles-3'}" id="tipos">
          ${tiposEntrega.map(([k, e, t, s]) => {
            const lock = k === 'paqueteria' && !puedePaq();
            return `<button type="button" class="tile ${tipo === k ? 'on' : ''}" data-t="${k}" ${lock ? 'disabled' : ''}>
              <span class="tile-e">${e}</span><span class="tile-t">${t}</span><span class="tile-s">${lock ? `${admin ? 'Actívalo en Usuarios' : 'No habilitado'}` : s}</span></button>`;
          }).join('')}
        </div></div></div>
      ${tipo === 'paqueteria' ? `<div class="paso paso-mun ${munId ? '' : 'falta'}" id="pasomun"><div class="paso-n">3</div><div class="paso-b"><div class="paso-t">¿A qué municipio va? <span class="muted small" style="font-weight:400">el cliente paga ${money0(perfil.envio_cobro_paqueteria)}, o lo que cobra la paquetería si es más (abajo)</span></div>
        <div class="mun-grid" id="muns">${municipios.length ? municipios.map((m) => `<button type="button" class="mun ${m.id === munId ? 'on' : ''}" data-mun="${m.id}"><span>${esc(m.nombre)}</span><b>${money0(m.precio)}</b></button>`).join('') : '<div class="empty">No hay municipios. El admin los agrega en Precios.</div>'}</div>
      </div></div>` : ''}
      <div class="paso"><div class="paso-n">${tipo === 'paqueteria' ? 4 : 3}</div><div class="paso-b"><div class="paso-t">¿Qué se lleva? <span class="muted small" style="font-weight:400">${admin ? `stock de ${esc(vend().nombre)}` : 'tu stock'} · elige una categoría</span></div>
        <div class="cat-dock" id="catdock"></div>
        <div class="pk" id="prods">${stockTiles() || '<div class="empty">Sin piezas para vender</div>'}</div>
        <div id="carrito" class="cesta"></div>
      </div></div>
      <div class="hoja hoja-cat" id="hoja-cat" hidden role="dialog" aria-modal="true" aria-label="Productos de la categoría"><div class="hoja-panel"><div class="hoja-asa"></div><div id="hcat"></div></div></div>
      <div class="hoja hoja-pago" id="hoja-pago" hidden role="dialog" aria-modal="true" aria-labelledby="hp-tit"><div class="hoja-panel">
        <div class="hoja-asa"></div>
        <div class="hoja-cab hp-cab">
          <div><div class="hp-k" id="hp-tit">Cobrar a <b id="hp-cli"></b></div><div class="hp-total" id="hp-total">$0</div><div class="hp-lineas" id="hp-lineas"></div></div>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button>
        </div>
        <div class="hoja-cuerpo">
        <div class="hp-paso"><div class="hp-n">1</div><div class="hp-b"><div class="hp-t">¿Cómo te pagó?</div>
        <div class="tiles tiles-3 ${admin ? 'tiles-4' : ''}" id="metodos">
          <button type="button" class="tile ${metodo === 'efectivo' ? 'on' : ''}" data-m="efectivo" ${tipo === 'paqueteria' ? 'disabled' : ''}><span class="tile-e">💵</span><span class="tile-t">Efectivo</span><span class="tile-s">${tipo === 'paqueteria' ? 'No aplica en paquetería' : 'Se cobra en mano'}</span></button>
          <button type="button" class="tile ${metodo === 'transferencia' ? 'on' : ''}" data-m="transferencia"><span class="tile-e">🏦</span><span class="tile-t">Transferencia</span><span class="tile-s">Se verifica en el banco</span></button>
          <button type="button" class="tile ${metodo === 'mixto' ? 'on' : ''}" data-m="mixto" ${tipo === 'paqueteria' ? 'disabled' : ''}><span class="tile-e">🔀</span><span class="tile-t">Mixto</span><span class="tile-s">${tipo === 'paqueteria' ? 'No aplica en paquetería' : 'Parte y parte'}</span></button>
          ${admin ? `<button type="button" class="tile ${metodo === 'credito' ? 'on' : ''}" data-m="credito"><span class="tile-e">💳</span><span class="tile-t">A crédito</span><span class="tile-s">Paga después · solo admin</span></button>` : ''}
        </div>
        ${admin ? `<div class="credbox ${metodo === 'credito' ? '' : 'hidden'}" id="credbox">
          <div class="small muted">Para clientes de confianza. La venta queda en <b>Deudores</b> hasta que pague; el dinero entra cuando lo cobres.</div>
          <div class="row" style="margin-top:10px">
            <label class="field"><span>¿Paga algo hoy? <i class="muted">(opcional)</i></span><input id="abono" type="number" min="0" step="any" inputmode="decimal" placeholder="0" value="${esc(abono)}"></label>
            <div class="field"><span>¿Cómo lo pagó?</span><div class="seg seg-sm" id="abcta"><button type="button" data-c="banco" class="${abonoCta === 'banco' ? 'on' : ''}">🏦 Transferencia</button><button type="button" data-c="caja" class="${abonoCta === 'caja' ? 'on' : ''}">💵 Efectivo</button></div></div>
          </div>
          ${respaldoOps.length > 1 ? `<label class="field" style="margin-top:10px"><span>¿Quién lo respalda?</span><select id="respcred">${respaldoOps.map((a) => `<option value="${a.id}" ${(respaldoCred || respaldoOps.find((o) => o.dueno)?.id) === a.id ? 'selected' : ''}>${a.id === ME?.id ? `Yo (${esc(a.nombre)})` : esc(a.nombre)}${a.dueno ? ' · por defecto' : ' · lo acepta con su firma'}</option>`).join('')}</select></label>` : ''}</div>` : ''}
        <div class="row ${metodo === 'mixto' ? '' : 'hidden'}" id="mixbox" style="margin-top:12px">
          <label class="field"><span>💵 ¿Cuánto pagó en efectivo?</span><input id="efmix" type="number" min="1" step="any" inputmode="decimal" placeholder="Ej. 200" value="${esc(efMix)}"></label>
          <div class="field"><span>🏦 El resto por transferencia</span><div class="mix-resto" id="mixresto">—</div></div>
        </div>
        <label class="field hp-tel hidden" id="hp-telbox" style="margin-top:12px"><span>📱 Teléfono del cliente <i class="muted" id="hp-telnota">(10 dígitos)</i></span><input id="tel2" type="tel" inputmode="tel" placeholder="10 dígitos" autocomplete="off"></label>
        <div class="${hayTr() ? '' : 'hidden'}" id="trbox">
          <button type="button" class="extra-btn ${extraN() ? 'on' : ''}" id="extrabtn" aria-expanded="${extraAbierto || !!extraN()}">
            <span class="extra-e">💵<i>+</i></span>
            <span class="extra-t"><b>Servicio extra o propina</b><small id="extrasub">${extraSub()}</small></span>
            <span class="extra-v" id="extraval">${extraN() ? '+' + money0(extraN()) : '+'}</span>
          </button>
          <div class="extra-box ${extraAbierto || extraN() ? '' : 'hidden'}" id="extrabox">
            <label class="field"><span>¿Cuánto te transfirieron de servicio extra?</span>
              <input id="extra" type="number" min="0" step="any" inputmode="decimal" placeholder="Ej. 100" value="${esc(extra)}"></label>
            <div class="extra-chips">${[50, 100, 150, 200].map((n) => `<button type="button" class="chip" data-ex="${n}">${money0(n)}</button>`).join('')}<button type="button" class="chip" data-ex="0">Quitar</button></div>
          </div>
        </div></div></div>
        <div class="hp-paso"><div class="hp-n">2</div><div class="hp-b"><div class="hp-t">${pedBot ? '¿Algo que anotar? <span class="muted small" style="font-weight:400">opcional</span>' : '¿Le haces descuento? <span class="muted small" style="font-weight:400">opcional</span>'}</div>
        ${pedBot ? '<div class="dsc-off">🤖 Pedido del bot: el bot ya lo vendió, así que no lleva descuento ni promoción.</div>' : admin ? `<details class="ajuste" ${ajuste.valor !== '' ? 'open' : ''}><summary>🏷️ Descuento o precio especial <span class="badge b-brand">solo admin</span></summary>
          <div class="inline" style="margin-top:10px"><div class="seg seg-sm" id="ajm"><button type="button" data-a="desc" class="${ajuste.modo === 'desc' ? 'on' : ''}">Descuento $</button><button type="button" data-a="final" class="${ajuste.modo === 'final' ? 'on' : ''}">Precio final $</button></div>
          <input id="ajv" type="number" min="0" step="any" inputmode="decimal" value="${esc(ajuste.valor)}" style="max-width:160px" placeholder="0"></div></details>`
          : '<div class="dsc" id="dsc"></div>'}
        <details class="ajuste" id="notabox"><summary id="notasum">📝 Agregar nota</summary><textarea id="nota" rows="2" style="margin-top:10px" placeholder="Ej. entregar después de las 5"></textarea></details>
        </div></div>
        <div class="hp-paso hp-fin"><div class="hp-n">3</div><div class="hp-b"><div class="hp-t">Revisa y cobra</div><div class="small hp-desg" id="vdesg"></div></div></div>
        </div>
        <div class="hoja-pie"><button class="btn btn-primary btn-lg hp-ok" id="vguardar" type="button">Cobrar</button></div>
      </div></div>
      <div class="cobrar">
        <div class="cob-izq" id="cobizq" role="button" tabindex="0" aria-label="Ver u ocultar lo que se lleva"><div class="cob-lineas" id="vlineas"></div><div class="muted small cob-tit">Total a cobrar</div><div class="big" id="vtotal">$0</div></div>
        <button class="btn btn-primary btn-lg cob-sig" id="vsig" type="button">Pagar</button>
      </div>`;

    keep.forEach(([id, val]) => { const el = $('#' + id, box); if (el && val) el.value = val; });
    // Con el teclado abierto la barra de cobro se esconde: no tapa lo que se escribe (captura de Rola, 16 dic)
    box.addEventListener('focusin', (e) => { if (e.target.matches('input, textarea, select') && !e.target.closest('.hoja')) box.classList.add('tecleando'); });
    box.addEventListener('focusout', () => setTimeout(() => { if (!box.contains(document.activeElement) || !document.activeElement.matches('input, textarea, select')) box.classList.remove('tecleando'); }, 120));
    $('#vsig', box).addEventListener('click', siguientePaso);
    // el teléfono vive en el paso 1; en la hoja de pago se pide aquí mismo cuando hace falta (transferencia, crédito, Pack)
    const tel1 = $('#telefono', box), tel2 = $('#tel2', box);
    tel2.addEventListener('input', () => { tel1.value = tel2.value; tel2.closest('.field')?.classList.remove('falta-campo'); });
    tel1.addEventListener('input', () => { tel2.value = tel1.value; });
    pintarCats();
    if (pagoAbierto && cart.length) abrirPago();
    $('#cliente', box).addEventListener('input', pintarSig);
    // Celular (vender.css): la barra de cobro es una píldora; tocar el total abre o cierra el detalle
    const cobIzq = $('#cobizq', box);
    const abrirCob = (e) => { if (e.target.closest('[data-quitar]')) return; cobIzq.closest('.cobrar').classList.toggle('abierta'); FX.tap(); };
    cobIzq.addEventListener('click', abrirCob);
    cobIzq.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirCob(e); } });
    if (borrCampos) {
      Object.entries(borrCampos).forEach(([id, val]) => { const el = $('#' + id, box); if (el && val) el.value = val; });
      borrCampos = null;
      setTimeout(() => { $('#nueva', v)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); toast('Regresaste a la venta: sigue donde ibas'); }, 80);
    }
    $$('#tipos .tile', box).forEach((b) => b.addEventListener('click', () => {
      tipo = b.dataset.t;
      if (tipo === 'paqueteria' && !munId) { // cliente conocido: su último municipio
        const c = clientes.find((x) => x.nombre.toLowerCase() === ($('#cliente', v)?.value || '').trim().toLowerCase());
        const m = c?.municipio && municipios.find((x) => x.nombre === c.municipio); if (m) munId = m.id;
      }
      pintarNueva();
      if (tipo === 'paqueteria' && !munId) $('#pasomun', v)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
    $$('#muns .mun', box).forEach((b) => b.addEventListener('click', () => { munId = +b.dataset.mun; FX.tap(); pintarNueva(); }));
    $$('#metodos .tile', box).forEach((b) => b.addEventListener('click', () => {
      metodo = b.dataset.m; $$('#metodos .tile', box).forEach((x) => x.classList.toggle('on', x === b));
      $('#mixbox', box).classList.toggle('hidden', metodo !== 'mixto'); $('#trbox', box).classList.toggle('hidden', !hayTr());
      $('#credbox', box)?.classList.toggle('hidden', metodo !== 'credito');
      FX.tap();
      pintarCarrito();
      if (metodo === 'mixto') $('#efmix', box).focus();
      totales();
    }));
    $('#efmix', box).addEventListener('input', (e) => { efMix = e.target.value; totales(); });
    $('#abono', box)?.addEventListener('input', (e) => { abono = e.target.value; totales(); });
    $('#respcred', box)?.addEventListener('change', (e) => { respaldoCred = e.target.value; });
    $$('#abcta [data-c]', box).forEach((b) => b.addEventListener('click', () => { abonoCta = b.dataset.c; $$('#abcta [data-c]', box).forEach((x) => x.classList.toggle('on', x === b)); FX.tap(); totales(); }));
    const pintaExtra = () => {
      $('#extrabtn', box).classList.toggle('on', !!extraN());
      $('#extraval', box).textContent = extraN() ? '+' + money0(extraN()) : '+';
      $('#extrasub', box).innerHTML = extraSub();
      totales();
    };
    $('#extrabtn', box).addEventListener('click', () => {
      extraAbierto = $('#extrabox', box).classList.toggle('hidden') === false;
      $('#extrabtn', box).setAttribute('aria-expanded', extraAbierto);
      if (extraAbierto) $('#extra', box).focus();
    });
    $('#extra', box).addEventListener('input', (e) => { extra = e.target.value; pintaExtra(); });
    $$('[data-ex]', box).forEach((b) => b.addEventListener('click', () => {
      extra = +b.dataset.ex ? b.dataset.ex : ''; $('#extra', box).value = extra; FX.tap();
      if (!extra) { extraAbierto = false; $('#extrabox', box).classList.add('hidden'); }
      pintaExtra();
    }));
    bindArrastre($('#prods', box));
    $('#vaciar', box)?.addEventListener('click', () => { cart = []; ajuste.valor = ''; pintarNueva(); });
    $$('#ajm button', box).forEach((b) => b.addEventListener('click', () => { ajuste.modo = b.dataset.a; $$('#ajm button', box).forEach((x) => x.classList.toggle('on', x === b)); totales(); }));
    $('#ajv', box)?.addEventListener('input', (e) => { ajuste.valor = e.target.value; totales(); });
    $('#vguardar', box).addEventListener('click', cobrar);
    pintarClientes();
    if ($('#cliente', box)?.value) recomendarCliente($('#cliente', box).value);
    $('#telefono', box).addEventListener('input', buscarPedBot);
    $('#cliente', box).addEventListener('change', buscarPedBot);
    pintarPedBot();
    pintarCarrito();
  }

  /* ---------- flujo de celular (Luis, 16 dic): categorías → producto → cantidad · botón «siguiente» · hoja de pago ----------
     El vendedor nunca ve un botón de cobrar encima de todo: la barra de abajo le dice qué sigue y, cuando ya está todo,
     abre la hoja de pago (cómo pagó, descuento, revisar y cobrar). Hojas: web/hoja.js. */
  // lo que falta ANTES de cobrar, en el orden en que se llena la venta
  function faltaAntes() {
    if (!cart.length) return { txt: 'Elige productos', ir: '#catdock' };
    if (tipo === 'paqueteria' && !mun()) return { txt: 'Elige el municipio', ir: '#pasomun' };
    if (!$('#cliente', v)?.value.trim()) return { txt: '¿Para quién es?', ir: '#cliente' };
    return null;
  }
  function pintarSig() {
    const sig = $('#vsig', v);
    if (!sig) return;
    const f = faltaAntes();
    sig.innerHTML = f ? `<small>Sigue</small>${esc(f.txt)}` : `<small>Listo</small>Pagar ${money0(total())} →`;
    sig.classList.toggle('falta', !!f);
  }
  function siguientePaso() {
    const f = faltaAntes();
    if (!f) return abrirPago();
    FX.tap();
    const el = $(f.ir, v);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (el.matches('input')) setTimeout(() => el.focus({ preventScroll: true }), 380);
    const paso = el.closest('.paso') || el;
    paso.classList.remove('llama'); void paso.offsetWidth; paso.classList.add('llama');
  }
  // fuera de la hoja de pago: la cierra y lleva al campo
  function irA(sel) {
    const el = $(sel, v), h = $('#hoja-pago', v);
    if (el && h && !h.contains(el) && Hoja.abierta(h)) Hoja.cerrar(h);
    setTimeout(() => { el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.focus({ preventScroll: true }); }, 300);
  }
  // con descuento también (20261217_1600): así cada descuento queda a nombre de un cliente
  const necesitaTel = () => metodo === 'credito' || hayTr() || cart.some((l) => opDe(l.opcion_id)?.paquete) || descuento() > 0;
  function pedirTel() {
    $('#hp-telbox', v)?.classList.remove('hidden');
    const t = $('#tel2', v); t.value = $('#telefono', v).value; t.focus();
    t.closest('.field')?.classList.add('falta-campo');
  }
  function abrirPago() {
    const h = $('#hoja-pago', v);
    if (!h) return;
    $('#hp-cli', v).textContent = $('#cliente', v).value.trim();
    $('#tel2', v).value = $('#telefono', v).value;
    Hoja.abrir(h);
    FX.tap();
    pintarDsc();
    totales();
  }

  /* descuento del vendedor (Luis, 16 dic): solo ventas a mano, nunca pedidos del bot; tope = lo más bajo entre el 15 % del
     precio y el 25 % de la ganancia (precio − costo − comisión), en múltiplos de $10. Sale de la ganancia del negocio, no de
     la comisión. La venta se cobra al momento y queda «por firmar» por los dos administradores (aviso por Telegram,
     campanita, Crib y WhatsApp). La base lo calcula y lo revisa (public.descuento_tope); si aún no existe, el botón espera. */
  const descV = { tope: null, valor: 0, n: 0 };
  async function pintarDsc() {
    const el = $('#dsc', v);
    if (!el) return;
    if (pedBot) { descV.valor = 0; el.innerHTML = '<div class="dsc-off">🤖 Es un pedido del bot: se cobra lo que el bot cotizó, sin descuento.</div>'; return; }
    if (!cart.length) { el.innerHTML = ''; return; }
    const yo = ++descV.n;
    el.innerHTML = '<div class="dsc-off">Calculando cuánto puedes descontar…</div>';
    const r = await API.rpc('descuento_tope', { p_items: cart.map((l) => ({ opcion_id: l.opcion_id, cantidad: l.cantidad, promo: l.promo })) }).catch(() => null);
    if (yo !== descV.n || !el.isConnected) return;
    if (!r || r.tope == null) {
      descV.tope = null; descV.valor = 0;
      el.innerHTML = '<button type="button" class="dsc-b" disabled><span class="dsc-e">🏷️</span><span><b>Descuento</b><small>Muy pronto: con aviso y firma de Luis y Vicente</small></span></button>';
      return totales();
    }
    descV.tope = Math.max(0, Math.floor(+r.tope / 10) * 10);
    if (descV.valor > descV.tope) descV.valor = 0;
    if (!descV.tope) { descV.valor = 0; el.innerHTML = '<div class="dsc-off">🏷️ Esta venta no deja margen para descuento.</div>'; return totales(); }
    const n = Math.min(4, descV.tope / 10);
    const pasos = [...new Set(Array.from({ length: n }, (_, k) => Math.round((descV.tope * (k + 1)) / n / 10) * 10))];
    el.innerHTML = `<div class="dsc-cab">🏷️ Puedes descontar hasta <b>${money0(descV.tope)}</b></div>
      <div class="dsc-chips"><button type="button" class="chip ${descV.valor ? '' : 'on'}" data-dv="0">Sin descuento</button>
        ${pasos.map((x) => `<button type="button" class="chip ${descV.valor === x ? 'on' : ''}" data-dv="${x}">−${money0(x)}</button>`).join('')}</div>
      <div class="small muted dsc-nota">Sale de la ganancia del negocio: tu comisión no cambia. Les llega aviso a Luis y Vicente y lo firman después.</div>`;
    $$('[data-dv]', el).forEach((b) => b.addEventListener('click', () => {
      descV.valor = +b.dataset.dv; FX.tap();
      $$('[data-dv]', el).forEach((x) => x.classList.toggle('on', x === b));
      totales();
    }));
    totales();
  }

  /* ¿Qué se lleva?: una píldora por categoría → hoja con sus productos → cantidad */
  function catsDisponibles() {
    const m = new Map();
    inv.filter((i) => i.piezas > 0 && opsDe(i.presentacion_id).length).forEach((i) => {
      const k = i.categoria || 'cafe';
      const c = m.get(k) || { k, q: 0, orden: 1e9 };
      c.q += Math.max(0, quedan(i.presentacion_id)); c.orden = Math.min(c.orden, ordenCat(i.presentacion_id));
      m.set(k, c);
    });
    return [...m.values()].sort((a, b) => a.orden - b.orden);
  }
  function pintarCats() {
    const d = $('#catdock', v);
    if (!d) return;
    const cs = catsDisponibles();
    d.innerHTML = cs.map((c) => `<button type="button" class="cat-b cat-${c.k} ${c.q ? '' : 'agotada'}" data-cat="${c.k}">
      <span class="cat-e">${ICO_CAT[c.k] || '☕'}</span><b>${esc(CAT[c.k] || c.k)}</b><i>${c.q}</i></button>`).join('');
    d.onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) abrirCat(b.dataset.cat); };
  }
  const tamOp = (o, i) => (o.piezas > 1 ? nomOp(o) : i.presentacion === 'Pieza' ? '1 pieza' : i.presentacion);
  function abrirCat(k) {
    const h = $('#hoja-cat', v), c = $('#hcat', v);
    if (!h) return;
    const ico = ICO_CAT[k] || '☕';
    const items = inv.filter((i) => (i.categoria || 'cafe') === k && i.piezas > 0 && opsDe(i.presentacion_id).length)
      .sort((a, b) => ordenCat(a.presentacion_id) - ordenCat(b.presentacion_id));
    const prods = [];
    items.forEach((i) => { let p = prods.find((x) => x.sku === i.sku); if (!p) prods.push(p = { sku: i.sku, nombre: i.producto || i.sku, items: [] }); p.items.push(i); });
    const cerrar = () => $$('[data-hoja-cerrar]', c).forEach((b) => { b.onclick = () => Hoja.cerrar(h); });
    const lista = () => {
      c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">${ico}</span>${esc(CAT[k] || k)}</div>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo"><div class="hc-guia"><b>1</b> Elige el producto</div>
        ${prods.map((p) => `<div class="hc-prod stk-${k}"><div class="hc-pn">${esc(p.nombre)}</div><div class="hc-ops">
          ${p.items.flatMap((i) => opsDe(i.presentacion_id).map((o) => {
            const q = quedan(i.presentacion_id), max = Math.floor(q / o.piezas);
            return `<button type="button" class="hc-op" data-op="${o.opcion_id}" data-pres="${i.presentacion_id}" ${max < 1 ? 'disabled' : ''}>
              <b>${esc(tamOp(o, i))}</b><span>${money0(o.precio)}</span><small>${max < 1 ? 'agotado' : o.piezas > 1 ? `${o.piezas} pz · alcanza para ${max}` : `${q} ${q === 1 ? 'queda' : 'quedan'}`}</small></button>`;
          })).join('')}</div></div>`).join('') || '<div class="empty">No te queda nada de esta categoría</div>'}
        </div>`;
      cerrar();
      $$('.hc-op', c).forEach((b) => b.addEventListener('click', () => { FX.tap(); cantidad(opDe(b.dataset.op), items.find((i) => i.presentacion_id === +b.dataset.pres)); }));
    };
    const cantidad = (o, i) => {
      const max = Math.floor(quedan(o.presentacion_id) / o.piezas);
      /* ¿Cómo lo vende? (Luis, 16 dic) — solo ventas a mano: con 2 o más bolsas de 14 g pregunta «sueltas o Pack 28 g»;
         con 3 o más, en día de promo (viernes a domingo), también «3×2». Cada forma con su total y lo que se ahorra. */
      const pack = opsDe(o.presentacion_id).find((x) => x.piezas === 2 && x.opcion_id !== o.opcion_id);
      const modos = (k) => {
        const ms = [{ id: 'sueltas', e: '☕', t: `${k} ${k === 1 ? 'pieza suelta' : 'piezas sueltas'}`, s: `${money0(o.precio)} cada una`, total: k * o.precio }];
        if (pedBot || o.piezas !== 1) return ms;
        if (pack && k >= 2) {
          const pk = Math.floor(k / 2), r = k % 2;
          ms.push({ id: 'pack', e: '📦', t: `${pk} ${esc(nomOp(pack))}${r ? ` + ${r} suelta` : ''}`, s: `${money0(pack.precio)} el pack de 2`, total: pk * pack.precio + r * o.precio });
        }
        if (k >= 3 && promoHoy && o.promo_3x2) {
          const t3 = Math.floor(k / 3), r = k % 3;
          ms.push({ id: '3x2', e: '🎉', t: `Promo 3×2${t3 > 1 ? ` (×${t3})` : ''}${r ? ` + ${r} suelta${r > 1 ? 's' : ''}` : ''}`, s: 'Lleva 3, paga 2 · viernes a domingo', total: (t3 * 2 + r) * o.precio });
        }
        return ms;
      };
      const meter = (m, k, desde) => {
        Hoja.cerrar(h);
        const tile = $(`.stk[data-pres="${o.presentacion_id}"]`, v);
        let primero = desde;
        const uno = (id, promo) => { agregar(id, promo, tile, primero); primero = null; };
        if (m.id === 'pack') { for (let x = 0; x < Math.floor(k / 2); x++) uno(pack.opcion_id, false); if (k % 2) uno(o.opcion_id, false); }
        else if (m.id === '3x2') { for (let x = 0; x < Math.floor(k / 3); x++) uno(o.opcion_id, true); for (let x = 0; x < k % 3; x++) uno(o.opcion_id, false); }
        else for (let x = 0; x < k; x++) uno(o.opcion_id, false);
        if (m.id !== 'sueltas') toast(`${m.e} ${m.id === 'pack' ? 'Pack' : 'Promo 3×2'} en el carrito: ${money0(m.total)}`);
        setTimeout(() => $('#carrito', v)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 420);
      };
      const elegirModo = (ms, k) => {
        const base = ms[0].total;
        c.innerHTML = `<div class="hoja-cab hc-cab"><button type="button" class="hc-back" data-atras>‹ Cantidad</button>
            <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
          <div class="hoja-cuerpo"><div class="hc-guia"><b>3</b> ¿Cómo se lo vendes?</div>
            <div class="hc-sel"><span class="cat-e">${ico}</span><div><b>${k} × ${esc(i.producto || i.sku)} · ${esc(tamOp(o, i))}</b>
              <div class="muted small">Cada forma lleva su precio</div></div></div>
            <div class="hc-modos" style="margin-top:12px">${ms.map((m) => `<button type="button" class="hc-modo m-${m.id}" data-m="${m.id}">
              <span class="m-e">${m.e}</span><span><b>${m.t}</b><small>${m.s}</small></span>
              <span class="m-t">${money0(m.total)}${base - m.total > 0 ? `<em>ahorra ${money0(base - m.total)}</em>` : ''}</span></button>`).join('')}</div>
            <div class="small muted" style="margin-top:12px">Los packs y las promos quedan marcados en el carrito y en la venta.</div></div>`;
        cerrar();
        $('[data-atras]', c).addEventListener('click', () => { FX.tap(); cantidad(o, i); });
        $$('[data-m]', c).forEach((b) => b.addEventListener('click', () => meter(ms.find((m) => m.id === b.dataset.m), k, b.getBoundingClientRect())));
      };
      let n = 1;
      const tres = promoHoy && o.promo_3x2 && o.piezas === 1;
      c.innerHTML = `<div class="hoja-cab hc-cab"><button type="button" class="hc-back" data-atras>‹ ${esc(CAT[k] || k)}</button>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo hc-cant"><div class="hc-guia"><b>2</b> ¿Cuántas?</div>
          <div class="hc-sel stk-${k}"><span class="cat-e">${ico}</span><div><b>${esc(i.producto || i.sku)} · ${esc(tamOp(o, i))}</b>
            <div class="muted small">${money0(o.precio)} cada una${tres ? ' · hoy 3×2' : ''}</div></div></div>
          <div class="hc-step"><button type="button" data-n="-1" aria-label="Una menos">−</button><output id="hc-n" aria-live="polite">1</output><button type="button" data-n="1" aria-label="Una más">+</button></div>
          <div class="hc-rapidos">${[1, 2, 3, 5, 10].filter((x) => x <= max).map((x) => `<button type="button" class="chip" data-fijo="${x}">${x}</button>`).join('')}</div>
          <div class="hc-info small muted" id="hc-info"></div></div>
        <div class="hoja-pie"><button type="button" class="btn btn-primary btn-lg hp-ok" id="hc-ok">Agregar</button></div>`;
      const pinta = () => {
        $('#hc-n', c).textContent = n;
        $('#hc-ok', c).textContent = modos(n).length > 1 ? `Siguiente · ${n} ${n === 1 ? 'pieza' : 'piezas'} →` : `Agregar ${n} · ${money0(n * o.precio)}`;
        $('#hc-info', c).textContent = `Te alcanza para ${max}`;
        $('[data-n="-1"]', c).disabled = n <= 1; $('[data-n="1"]', c).disabled = n >= max;
        $$('[data-fijo]', c).forEach((b) => b.classList.toggle('on', +b.dataset.fijo === n));
      };
      $$('[data-n]', c).forEach((b) => b.addEventListener('click', () => { n = Math.min(max, Math.max(1, n + +b.dataset.n)); FX.tap(); const o2 = $('#hc-n', c); o2.classList.remove('bump'); void o2.offsetWidth; o2.classList.add('bump'); pinta(); }));
      $$('[data-fijo]', c).forEach((b) => b.addEventListener('click', () => { n = +b.dataset.fijo; FX.tap(); pinta(); }));
      $('[data-atras]', c).addEventListener('click', () => { FX.tap(); lista(); });
      $('#hc-ok', c).addEventListener('click', () => {
        const ms = modos(n);
        if (ms.length > 1) return elegirModo(ms, n);
        meter(ms[0], n, $('#hc-ok', c).getBoundingClientRect());
      });
      cerrar();
      pinta();
    };
    lista();
    Hoja.abrir(h);
    FX.tap();
  }

  /* ---------- pedidos del bot que ya tomó el vendedor en el grupo (Nivel 2) ----------
     «Yo voy» → asignado · «Entregado y cobrado» / «Enviado» → venta RECOMENDADA: se confirma aquí con un toque
     (public.pedidos_bot_mios y public.pedido_bot_confirmar; la venta la arma la base con los productos del pedido). */
  // «❌ Cancelar» (Vicente, 14 dic; Luis: con doble firma): solo efectivo, con motivo, lo propone un administrador y
  // el otro firma (Caja y pagos → Esperando firma). Con transferencia no sale: el dinero ya entró.
  const puedeCancelar = (p) => p.metodo === 'efectivo' && !p.deposito_verificado && ME?.rol === 'admin';
  const MOTIVOS_CANCELAR = ['El cliente ya no lo quiso', 'El cliente no contestó o no estaba', 'Número o dirección equivocados', 'No hay producto'];
  function cancelarBot(p) {
    const d = modal(`<h2>❌ Cancelar el pedido #${p.id}</h2>
      <p>${esc(p.cliente || 'sin nombre')} · ${money0(p.total)} · 💵 Efectivo</p>
      ${p.estado === 'asignado' ? '' : '<p><b>Ojo: está marcado como entregado y cobrado.</b> Cancélalo solo si no se entregó y no recibiste el dinero.</p>'}
      <p class="muted small">No se registra ninguna venta ni se mueve el inventario. Se cancela cuando firme el otro administrador.</p>
      <label for="bcm">¿Por qué se cancela?</label>
      <select id="bcm"><option value="">Elige un motivo…</option>${MOTIVOS_CANCELAR.map((m) => `<option>${m}</option>`).join('')}<option value="otro">Otro…</option></select>
      <input id="bco" class="hidden" maxlength="200" placeholder="Escribe el motivo" aria-label="Escribe el motivo" style="margin-top:8px">
      <div class="modal-actions" style="margin-top:18px"><button type="button" class="btn" data-no>Regresar</button>
        <button type="button" class="btn btn-danger" data-si>Pedir cancelación</button></div>`);
    const sel = $('#bcm', d), otro = $('#bco', d), si = $('[data-si]', d);
    sel.addEventListener('change', () => { otro.classList.toggle('hidden', sel.value !== 'otro'); if (sel.value === 'otro') otro.focus(); });
    $('[data-no]', d).addEventListener('click', () => d.close());
    si.addEventListener('click', async () => {
      const motivo = (sel.value === 'otro' ? otro.value : sel.value).trim();
      if (motivo.length < 4) return toast('Elige o escribe por qué se cancela', true);
      await run(si, async () => {
        const r = await API.rpc('pedido_bot_cancelar', { p_pedido: p.id, p_motivo: motivo });
        d.close(); toast(r?.pendiente ? `🔑 Pedido #${p.id}: ${r.mensaje}` : `Pedido #${p.id} cancelado`);
        await cargarTodo();
      });
    });
  }

  // «☕ Cambiar producto» (Luis y Vicente, 14 dic): se entregó otro café o alguien se equivocó. El total no cambia y la
  // diferencia queda como descuento; lo propone un administrador y firma el otro. La base calcula y revisa todo.
  // Si se acabó el producto y cumple las reglas (20261218_1900), se cambia al momento y el otro administrador firma después.
  const MOTIVOS_CAMBIO = ['Se acabó el producto que pidió', 'El vendedor se equivocó al registrar', 'El cliente se equivocó al pedir', 'El cliente prefirió otro'];
  function cambiarProductoBot(p) {
    const grupos = [...new Set(catalogo.map((o) => o.producto))];
    const nomOpcion = (o) => (o.piezas > 1 ? o.opcion : o.presentacion);
    const actual = (it) => catalogo.find((o) => o.producto === it.producto && o.presentacion === it.presentacion && o.piezas === (+it.piezas || 1));
    const items = p.items?.length ? p.items : [{ cantidad: 1 }];
    const opciones = (sel) => `${sel ? '' : '<option value="">Elige el producto…</option>'}${grupos.map((g) => `<optgroup label="${esc(g)}">${catalogo.filter((o) => o.producto === g)
      .map((o) => `<option value="${o.opcion_id}" ${o.opcion_id === sel ? 'selected' : ''}>${esc(g)} ${esc(nomOpcion(o))} · ${money0(o.precio)}</option>`).join('')}</optgroup>`).join('')}`;
    const d = modal(`<h2>☕ Cambiar el producto del pedido #${p.id}</h2>
      <p>${esc(p.cliente || 'sin nombre')} · el cliente paga <b>${money0(p.total)}</b> y eso no cambia</p>
      ${items.map((it, i) => `<div data-ren="${i}" style="margin-top:12px">
        <div class="small muted">Dice: ${it.producto ? `${it.cantidad} × ${esc(it.producto)} ${esc(it.piezas > 1 ? it.opcion || '' : it.presentacion)}` : 'sin producto'}</div>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) 84px;gap:8px;margin-top:4px">
          <label>Se entregó<select data-op>${opciones(actual(it)?.opcion_id)}</select></label>
          <label>Cantidad<input data-cant type="number" inputmode="numeric" min="1" max="50" value="${+it.cantidad || 1}"></label></div></div>`).join('')}
      <label for="bpm" style="margin-top:12px;display:block">¿Por qué se cambia?</label>
      <select id="bpm"><option value="">Elige un motivo…</option>${MOTIVOS_CAMBIO.map((m) => `<option>${m}</option>`).join('')}<option value="otro">Otro…</option></select>
      <input id="bpo" class="hidden" maxlength="120" placeholder="Escribe el motivo" aria-label="Escribe el motivo" style="margin-top:8px">
      <p class="small" data-calc role="status" style="margin-top:12px;min-height:2.8em">Elige qué producto se entregó.</p>
      <div class="modal-actions" style="margin-top:8px"><button type="button" class="btn" data-no>Regresar</button>
        <button type="button" class="btn btn-primary" data-si disabled>Pedir el cambio 🔑</button></div>`);
    const sel = $('#bpm', d), otro = $('#bpo', d), si = $('[data-si]', d), calc = $('[data-calc]', d);
    const leer = () => $$('[data-ren]', d).map((x) => ({ opcion_id: +$('[data-op]', x).value || null, cantidad: +$('[data-cant]', x).value || 0 }));
    let n = 0, espera, calculo = null;
    const pintaCalc = () => {
      const r = calculo; if (!r) return;
      const seAcabo = sel.value === MOTIVOS_CAMBIO[0], ya = seAcabo && r.escasez?.ok;
      const base = +r.descuento > 0 ? `Catálogo ${money0(+r.catalogo + +r.envio)} · paga ${money0(r.total)} · queda un descuento de ${money0(r.descuento)}.` : 'Cuesta lo mismo: no hay descuento.';
      calc.textContent = ya ? `${base} Se cambia ahora y el otro administrador lo revisa después.${+r.descuento > 0 ? ' Si no lo aprueba, el descuento lo debes tú.' : ''}`
        : `${base} Cambia cuando firme el otro administrador${seAcabo && r.escasez?.por_que ? `: ${r.escasez.por_que}` : ''}.`;
      si.textContent = ya ? 'Cambiar ahora ☕' : 'Pedir el cambio 🔑';
    };
    const revisar = () => {
      clearTimeout(espera); si.disabled = true; calculo = null;
      const yo = ++n, its = leer();
      if (its.some((x) => !x.opcion_id)) { calc.textContent = 'Elige qué producto se entregó.'; return; }
      espera = setTimeout(async () => {
        let txt, bien = false, r;
        try {
          r = await API.rpc('pedido_cambiar_producto', { p_pedido: p.id, p_items: its, p_motivo: null, p_probar: true });
          if (r.ya_estaba) txt = `🔑 ${r.mensaje}`;
          else bien = true;
        } catch (e) { txt = e.message; }
        if (yo !== n || !calc.isConnected) return;
        si.disabled = !bien;
        if (bien) { calculo = r; pintaCalc(); } else calc.textContent = txt;
      }, 250);
    };
    $$('[data-op], [data-cant]', d).forEach((x) => x.addEventListener('input', revisar));
    sel.addEventListener('change', () => { otro.classList.toggle('hidden', sel.value !== 'otro'); if (sel.value === 'otro') otro.focus(); pintaCalc(); });
    $('[data-no]', d).addEventListener('click', () => d.close());
    si.addEventListener('click', async () => {
      const motivo = (sel.value === 'otro' ? otro.value : sel.value).trim();
      if (motivo.length < 4) return toast('Elige o escribe por qué se cambia', true);
      await run(si, async () => {
        const r = await API.rpc('pedido_cambiar_producto', { p_pedido: p.id, p_items: leer(), p_motivo: motivo });
        d.close(); if (r.aplicado) FX.exito?.(); else FX.llaveMedia?.(); toast(`${r.aplicado ? '☕' : '🔑'} Pedido #${p.id}: ${r.mensaje}`);
        await cargarTodo();
      });
    });
  }

  async function pintarBotMios(yo) {
    const box = $('#bot-mios', v);
    if (!box) return;
    const lista = await API.rpc('pedidos_bot_mios', { p_vendedor: admin ? vendId : null }).catch(() => []);
    if (yo !== cargaN) return;
    const hb0 = $('#hoja-bot', v), botAbierta = window.Hoja?.abierta(hb0);
    if (botAbierta) Hoja.cerrar(hb0, { inmediato: true });
    if (!Array.isArray(lista) || !lista.length) { box.innerHTML = ''; return; }
    // Luis, 16 dic: un solo botón; la lista sale en una hoja flotante y solo con lo que le toca a este vendedor
    const porConf = lista.filter((p) => p.listo), porEnt = lista.filter((p) => !p.listo);
    const tarjeta = (p) => `<article class="hb-p ${p.listo ? 'listo' : ''}">
        <div class="hb-l1"><b>#${p.id} · ${esc(p.cliente || 'sin nombre')}</b><span class="hb-m">${money0(p.total)}</span></div>
        <div class="hb-l2">${(p.items || []).map((i) => `${i.cantidad} × ${esc(i.producto)} ${esc(i.piezas > 1 ? i.opcion || '' : i.presentacion)}`).join(' · ')}</div>
        <div class="hb-l3"><span>${p.metodo === 'efectivo' ? '💵 Efectivo' : p.deposito_verificado ? `✅ Depósito ${money0(p.deposito?.monto)}` : '⏳ Depósito sin verificar'}</span>
          <span>${p.tipo === 'municipio' ? '📦 ' + esc(p.municipio || '') : '🛵 Local'}</span>
          <span>${p.estado === 'asignado' ? `🙋 Lo tomaste ${p.asignado_en ? hora(p.asignado_en) : ''}` : `${p.tipo === 'municipio' ? '📦 Enviado' : '✅ Entregado'} ${p.entregado_en ? hora(p.entregado_en) : ''}`}</span></div>
        ${!p.listo ? `<div class="hb-falta">${p.estado === 'asignado'
          ? `Cuando lo ${p.tipo === 'municipio' ? 'envíes, vota «📦 Enviado»' : 'entregues, vota «✅ Entregado y cobrado»'} en el grupo`
          : esc(p.falta || '')}</div>` : ''}
        ${p.listo || puedeCancelar(p) || ME?.rol === 'admin' ? `<div class="hb-acc">${p.listo ? `<button type="button" class="btn btn-primary hb-ok" data-bconf="${p.id}">Confirmar venta · ${money0(p.total)}</button>` : ''}
          ${puedeCancelar(p) ? `<button type="button" class="btn btn-sm" data-bcanc="${p.id}">❌ Cancelar</button>` : ''}${ME?.rol === 'admin' ? `<button type="button" class="btn btn-sm" data-bcamb="${p.id}">☕ Cambiar producto</button>` : ''}</div>` : ''}
      </article>`;
    const grupo = (t, sub, xs) => (xs.length ? `<section class="hb-g"><div class="hb-gt">${t} <i>${xs.length}</i></div><div class="small muted hb-gs">${sub}</div>${xs.map(tarjeta).join('')}</section>` : '');
    const resumen = [porConf.length ? `${porConf.length} por confirmar` : '', porEnt.length ? `${porEnt.length} por entregar` : ''].filter(Boolean).join(' · ');
    box.innerHTML = `<button type="button" class="bot-dock ${porConf.length ? 'urge' : ''}" id="bot-dock" aria-haspopup="dialog">
        <span class="bd-ico">🤖</span><span class="bd-t"><b>Mis pedidos del bot</b><small>${resumen}</small></span><span class="bd-n">${porConf.length || lista.length}</span></button>
      <div class="hoja hoja-bot" id="hoja-bot" hidden role="dialog" aria-modal="true" aria-labelledby="hb-tit"><div class="hoja-panel"><div class="hoja-asa"></div>
        <div class="hoja-cab hb-cab"><div><div class="hp-k" id="hb-tit">🤖 Pedidos que ${admin ? `tomó ${esc(vend().nombre)}` : 'tomaste'} del bot</div><div class="small muted">${resumen}</div></div>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo">${grupo('⭐ Listos para confirmar', 'Ya los marcaste en el grupo: confírmalos y quedan como venta.', porConf)}${grupo('🛵 Por entregar', 'Cuando lo entregues, vota en el grupo y pasará arriba.', porEnt)}</div>
      </div></div>`;
    $('#bot-dock', box).addEventListener('click', () => { FX.tap(); Hoja.abrir($('#hoja-bot', box)); });
    if (botAbierta) Hoja.abrir($('#hoja-bot', box));
    $$('[data-bcamb]', box).forEach((b) => b.addEventListener('click', () => cambiarProductoBot(lista.find((x) => x.id === +b.dataset.bcamb))));
    $$('[data-bcanc]', box).forEach((b) => b.addEventListener('click', () => cancelarBot(lista.find((x) => x.id === +b.dataset.bcanc))));
    $$('[data-bconf]', box).forEach((b) => b.addEventListener('click', async () => {
      const p = lista.find((x) => x.id === +b.dataset.bconf);
      if (!(await confirmar(`¿Registrar la venta del pedido #${p.id}?`,
        `${money0(p.total)} a nombre de ${admin ? vend().nombre : 'ti'}, con los productos del pedido${p.metodo === 'transferencia' ? ' y su depósito ya verificado' : '. El efectivo queda a tu cargo'}.`, 'Registrar venta'))) return;
      await run(b, async () => {
        const r = await API.rpc('pedido_bot_confirmar', { p_pedido: p.id });
        if (!r.cerrado) { if (await DobleLlave.descuentoPedido(p.id, r.motivo)) return; return toast(`No se registró: ${r.motivo}`, true); }
        FX.venta(); toast(`Venta ${folio(r.venta_id)} registrada · pedido #${p.id} cerrado`);
        await cargarTodo();
      });
    }));
  }

  // Ventas del bot ya listas para este cliente o teléfono. Si hay, avisa «Ventas ya registradas, solo confírmalas»
  // y deja confirmarlas ahí mismo. Devuelve true si el vendedor ya no debe registrar a mano (confirmó o canceló).
  async function ofrecerConfirmarBot(cliente, telefono) {
    const tel = String(telefono || '').replace(/\D/g, '').slice(-10);
    const nom = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    const lista = await API.rpc('pedidos_bot_mios', { p_vendedor: admin ? vendId : null }).catch(() => []);
    const igual = (Array.isArray(lista) ? lista : []).filter((p) => p.listo && (
      (tel.length === 10 && String(p.telefono || '').replace(/\D/g, '').slice(-10) === tel) || (nom(cliente).length >= 3 && nom(p.cliente) === nom(cliente))));
    if (!igual.length) return false;
    const txt = igual.map((p) => `• Pedido #${p.id} · ${p.cliente || 'sin nombre'} · ${money0(p.total)} · ${(p.items || []).map((i) => `${i.cantidad} × ${i.producto}`).join(', ')}`).join('\n');
    const ok = await confirmar('Ventas ya registradas, solo confírmalas',
      `El bot ya tiene ${igual.length === 1 ? 'esta venta lista' : 'estas ventas listas'} con los productos del pedido:\n${txt}\n\nConfírmala${igual.length === 1 ? '' : 's'} aquí en lugar de registrarla otra vez. Si de verdad es otra compra, confirma primero y luego vuelve a guardar.`,
      igual.length === 1 ? 'Confirmar venta' : `Confirmar ${igual.length} ventas`);
    if (!ok) return true;
    let hechas = 0;
    for (const p of igual) {
      const r = await API.rpc('pedido_bot_confirmar', { p_pedido: p.id }).catch((e) => ({ cerrado: false, motivo: e.message }));
      if (r && r.cerrado) { hechas++; toast(`Venta ${folio(r.venta_id)} confirmada · pedido #${p.id} cerrado`); }
      else if (!(await DobleLlave.descuentoPedido(p.id, r?.motivo))) toast(`Pedido #${p.id}: no se registró: ${r?.motivo || 'error'}`, true);
    }
    if (!hechas) return true;   // nada se registró: el formulario queda como estaba
    cart = []; metodo = ''; limpiarForm = true;
    FX.venta();
    await cargarTodo();
    return true;
  }

  /* ---------- pedido del bot de WhatsApp ---------- */
  function buscarPedBot() {
    clearTimeout(pedBotT);
    pedBotT = setTimeout(async () => {
      const tel = ($('#telefono', v)?.value || '').replace(/\D/g, '').slice(-10);
      const cli = ($('#cliente', v)?.value || '').trim();
      const yo = ++pedBotN;
      const r = tel.length < 10 && cli.length < 3 ? []
        : await API.rpc('pedidos_bot_buscar', { p_telefono: tel.length === 10 ? tel : null, p_cliente: cli.length >= 3 ? cli : null }).catch(() => []);
      if (yo !== pedBotN) return;
      pedBotLista = Array.isArray(r) ? r : [];
      if (pedBot && !pedBotLista.some((p) => p.id === pedBot.id)) pedBot = null;
      pintarPedBot();
    }, 400);
  }
  function pintarPedBot() {
    const box = $('#bot-ped', v);
    if (!box) return;
    const lista = pedBot ? [pedBot] : pedBotLista;
    if (!lista.length) { box.innerHTML = ''; return; }
    box.innerHTML = lista.slice(0, 3).map((p) => `<div class="pp-aviso" style="margin-top:10px">
      <div class="small">🤖 <b>Pedido del bot #${p.id}</b> · ${esc(p.cliente || 'sin nombre')}${p.telefono ? ' · ' + esc(p.telefono) : ''} · ${money0(p.total)}
        · ${p.tipo === 'municipio' ? '📦 ' + esc(p.municipio || '') : '🛵 local'}</div>
      <div class="small" style="margin:4px 0">${(p.items || []).map((i) => `${i.cantidad} × ${esc(i.producto)} ${esc(i.piezas > 1 ? i.opcion || '' : i.presentacion)}`).join(' · ')}</div>
      <div class="small">${p.metodo === 'efectivo' ? '💵 Paga en efectivo al recibir'
        : p.deposito_verificado ? `✅ <b>Depósito verificado</b> ${money0(p.deposito?.monto)} · ${fecha(p.deposito?.fecha)}` : '⏳ Depósito sin verificar'}</div>
      <div class="inline" style="margin-top:8px">${pedBot ? `<span class="small muted">Al guardar la venta se cierra este pedido${p.deposito_verificado ? ' y se liga su depósito' : ''}.</span>
        <button type="button" class="btn btn-sm" data-pbq>Quitar</button>`
        : `<button type="button" class="btn btn-sm btn-primary" data-pbu="${p.id}">Usar este pedido</button>`}</div></div>`).join('');
    $$('[data-pbu]', box).forEach((b) => b.addEventListener('click', () => usarPedBot(pedBotLista.find((x) => x.id === +b.dataset.pbu))));
    $('[data-pbq]', box)?.addEventListener('click', () => { pedBot = null; pintarPedBot(); });
  }
  // Llena la venta con el pedido del bot: cliente, teléfono, entrega, método y productos (el vendedor revisa y guarda).
  function usarPedBot(p) {
    if (!p) return;
    pedBot = p;
    if (p.cliente) $('#cliente', v).value = p.cliente;
    if (p.telefono) $('#telefono', v).value = p.telefono;
    tipo = p.tipo === 'municipio' && puedePaq() ? 'paqueteria' : 'local';
    munId = tipo === 'paqueteria' ? (municipios.find((m) => m.nombre === p.municipio)?.id ?? null) : null;
    metodo = p.metodo === 'efectivo' ? 'efectivo' : 'transferencia';
    cart = [];
    pintarNueva();
    const desde = $('#bot-ped', v)?.getBoundingClientRect();
    let faltan = 0;
    auto3x2 = false;
    for (const it of p.items || []) {
      const o = catalogo.find((x) => x.producto === it.producto && x.presentacion === it.presentacion && x.piezas === (+it.piezas || 1));
      if (!o) { faltan++; continue; }
      // paquete que el vendedor no trae → bolsas de 14 g al precio del paquete: 3×2 = 3 bolsas con promo,
      // Pack 28 g = la opción «Pack 28 g» de 2 bolsas de la 14 g (si Luis la tiene encendida)
      if (o.paquete && invDe(o.presentacion_id) - usadas(o.presentacion_id) < +it.cantidad) {
        const suelta = (f) => catalogo.find((x) => x.producto === o.producto && !x.paquete && x.presentacion === '14 g' && f(x));
        const s3 = /^3×2/.test(o.presentacion) && suelta((x) => x.piezas === 1 && x.promo_3x2);
        const s2 = !s3 && suelta((x) => x.piezas > 1 && x.opcion === o.presentacion);
        if (s3) { for (let k = 0; k < +it.cantidad; k++) agregar(s3.opcion_id, true, null, desde); continue; }
        if (s2) { for (let k = 0; k < +it.cantidad; k++) agregar(s2.opcion_id, false, null, desde); continue; }
      }
      // el bot cobró 3×2 si el subtotal salió menor que precio × cantidad: cada 3 piezas van como una línea 3×2
      const tres = +it.subtotal < +it.precio_unit * +it.cantidad - 0.005 ? Math.floor(+it.cantidad / 3) : 0;
      for (let k = 0; k < tres; k++) agregar(o.opcion_id, true, null, desde);
      for (let k = 0; k < +it.cantidad - tres * 3; k++) agregar(o.opcion_id, false, null, desde);
    }
    auto3x2 = false;
    pintarPedBot();
    if (faltan) toast(`${faltan} producto(s) del pedido no están en tu catálogo: agrégalos a mano`, true);
    else if (Math.abs(total() - +p.total) > 0.5) toast(`Revisa: la venta suma ${money0(total())} y el bot cobró ${money0(p.total)}`, true);
    else toast(`Pedido #${p.id} listo: revisa y guarda la venta`);
  }

  // Cliente conocido: lo que pide seguido (para agregarlo con un toque) y, si suele tener descuento, sugerirlo
  let recN = 0, recCache = null; // historial del año, guardado 1 minuto
  async function recomendarCliente(nombre) {
    const box = $('#cli-rec', v);
    const n = String(nombre || '').trim().toLowerCase();
    if (!box) return;
    if (!n) { box.innerHTML = ''; return; }
    const yo = ++recN, hoy = diaMX();
    const ventas = recCache && Date.now() - recCache.t < 60e3 ? recCache.v
      : (recCache = { t: Date.now(), v: await API.rpc('ventas_de', { p_desde: isoMX(masDias(hoy, -365)), p_hasta: isoMX(masDias(hoy, 1)), p_vendedor: null, p_pendientes: false }).catch(() => []) }).v;
    if (yo !== recN) return;
    const suyas = ventas.filter((x) => !x.anulada && String(x.cliente || '').trim().toLowerCase() === n).sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
    if (!suyas.length) { box.innerHTML = '<div class="small muted" style="margin-top:6px">Cliente nuevo: todavía no hay compras registradas.</div>'; return; }
    // cada línea vendida → la opción del catálogo (pieza, pack, 3×2)
    const opDeItem = (it) => {
      const pz = it.cantidad ? Math.round((+it.piezas - (+it.piezas_gratis || 0)) / +it.cantidad) || 1 : 1;
      return catalogo.find((o) => o.presentacion_id === it.presentacion_id && o.piezas === (it.promo ? 1 : pz)) || catalogo.find((o) => o.presentacion_id === it.presentacion_id);
    };
    const cuenta = new Map();
    suyas.forEach((x) => (x.items || []).forEach((it) => {
      const o = opDeItem(it); if (!o) return;
      const k = o.opcion_id + (it.promo ? 'p' : '');
      const c = cuenta.get(k) || { o, promo: !!it.promo, veces: 0, cant: 0 };
      c.veces++; c.cant += +it.cantidad || 1; cuenta.set(k, c);
    }));
    const top = [...cuenta.values()].sort((a, b) => b.veces - a.veces || b.cant - a.cant).slice(0, 4);
    const ult = (suyas[0].items || []).map((it) => ({ o: opDeItem(it), promo: !!it.promo, cant: +it.cantidad || 1 })).filter((x) => x.o);
    const conDesc = suyas.filter((x) => +x.descuento > 0);
    const descProm = conDesc.length ? Math.round(conDesc.reduce((t, x) => t + +x.descuento, 0) / conDesc.length) : 0;
    const sugiereDesc = admin && conDesc.length >= 2 && conDesc.length / suyas.length >= 0.5;
    const usual = (c) => Math.max(1, Math.round(c.cant / c.veces));
    box.innerHTML = `<div class="pp-aviso" style="margin-top:10px">
      <div class="small" style="margin-bottom:8px">🤖 <b>${esc(suyas[0].cliente)}</b> lleva ${suyas.length} ${suyas.length === 1 ? 'compra' : 'compras'} · la última ${fecha(suyas[0].fecha)} (${money0(suyas[0].total)})</div>
      <div class="small muted" style="margin-bottom:6px">Lo que pide seguido · toca para agregar:</div>
      <div class="chips" style="margin-bottom:8px">${top.map((c, i) => `<button type="button" class="chip" data-rec="${i}">${usual(c)} × ${esc(c.o.descripcion)}${c.o.piezas > 1 ? ' · ' + esc(c.o.opcion) : ''}${c.promo ? ' 3×2' : ''} <span class="muted">(${c.veces} ${c.veces === 1 ? 'vez' : 'veces'})</span></button>`).join('')}</div>
      ${ult.length ? `<button type="button" class="btn btn-sm" id="rec-ult">🔁 Repetir su último pedido</button>` : ''}
      ${sugiereDesc ? `<div class="small" style="margin-top:8px">💸 Suele tener descuento: ${money0(descProm)} en ${conDesc.length} de ${suyas.length} compras. <button type="button" class="btn btn-sm" id="rec-desc">Aplicar ${money0(descProm)}</button></div>` : ''}
    </div>`;
    const poner = (lista, el) => {
      let ok = 0;
      lista.forEach(({ o, promo, cant }) => { for (let k = 0; k < cant; k++) { const antes = cart.reduce((t, l) => t + l.cantidad, 0); agregar(o.opcion_id, promo, $(`.stk[data-pres="${o.presentacion_id}"]`, v), el.getBoundingClientRect()); if (cart.reduce((t, l) => t + l.cantidad, 0) > antes) ok++; } });
      if (ok) pintarCarrito();
    };
    $$('[data-rec]', box).forEach((b) => b.addEventListener('click', () => { const c = top[+b.dataset.rec]; poner([{ o: c.o, promo: c.promo, cant: usual(c) }], b); }));
    $('#rec-ult', box)?.addEventListener('click', (e) => poner(ult, e.currentTarget));
    $('#rec-desc', box)?.addEventListener('click', () => {
      ajuste.modo = 'desc'; ajuste.valor = String(descProm);
      const d = $('details.ajuste', v); if (d) d.open = true;
      const inp = $('#ajv', v); if (inp) inp.value = descProm;
      $$('#ajm button', v).forEach((x) => x.classList.toggle('on', x.dataset.a === 'desc'));
      totales(); toast(`Descuento de ${money0(descProm)} aplicado`);
    });
  }

  function pintarClientes() {
    const dl = $('#dl-clientes', v);
    if (dl) dl.innerHTML = clientes.slice(0, 200).map((c) => `<option value="${esc(c.nombre)}">${c.telefono ? esc(c.telefono) + ' · ' : ''}${c.compras} compras</option>`).join('');
    const ci = $('#cliente', v);
    if (ci && !ci.dataset.b) {
      ci.dataset.b = 1;
      ci.addEventListener('change', () => recomendarCliente(ci.value));
      ci.addEventListener('change', () => {
        const c = clientes.find((x) => x.nombre.toLowerCase() === ci.value.trim().toLowerCase());
        if (c?.telefono && !$('#telefono', v).value) $('#telefono', v).value = c.telefono;
        const m = tipo === 'paqueteria' && !munId && c?.municipio && municipios.find((x) => x.nombre === c.municipio);
        if (m) { munId = m.id; pintarNueva(); toast(`${c.nombre}: envío a ${m.nombre}`); }
      });
    }
  }

  /* ---------- stock del vendedor en cuadritos: se arrastran al carrito ---------- */
  const ICO_CAT = CAT_ICO;
  const opsDe = (presId) => catalogo.filter((o) => o.presentacion_id === presId).sort((a, b) => a.piezas - b.piezas);
  const quedan = (presId) => invDe(presId) - usadas(presId);
  const necesita = (o, promo) => (promo ? 3 : o.piezas);
  const nomOp = (o) => (o.piezas > 1 ? o.opcion.replace('Paquete de ', 'Paq ') : o.presentacion);
  // Productos agrupados: categoría → producto → presentaciones (botones grandes: gramos, precio, cuántas quedan)
  function tileHTML(i) {
    const ops = opsDe(i.presentacion_id);
    const def = ops.find((o) => o.piezas === 1) || ops[0];
    const otras = ops.filter((o) => o !== def);
    const q = quedan(i.presentacion_id);
    const chips = [
      ...otras.map((o) => `<button type="button" class="stk-c" data-op="${o.opcion_id}" title="Se lleva ${o.piezas} piezas"><b>${esc(nomOp(o))}</b><span>${o.piezas} pz · ${money0(o.precio)}</span></button>`),
    ].join('');
    const tam = def.piezas > 1 ? nomOp(def) : i.presentacion === 'Pieza' ? '1 pieza' : i.presentacion;
    return `<div class="stk-w">
      <div class="stk stk-${i.categoria || 'cafe'} ${q < def.piezas ? 'agotado' : ''}" data-op="${def.opcion_id}" data-pres="${i.presentacion_id}" role="button" tabindex="0" aria-label="Agregar ${esc(i.producto)} ${esc(tam)}, ${money0(def.precio)}">
        <span class="stk-g ${tam.length > 7 ? 'stk-g-l' : ''}">${esc(tam)}</span>
        <span class="stk-pr">${money0(def.precio)}</span>
        <span class="stk-q"><b data-n>${q}</b> ${q === 1 ? 'queda' : 'quedan'}</span>
      </div>
      ${chips ? `<div class="stk-cs">${chips}</div>` : ''}
    </div>`;
  }
  // Admin: presentaciones que el vendedor NO trae, con atajo para entregárselas desde el almacén
  const ordenCat = (presId) => { const k = catalogo.findIndex((o) => o.presentacion_id === presId); return k < 0 ? 9999 : k; };
  function addHTML(i) {
    const tam = i.presentacion === 'Pieza' ? '1 pieza' : i.presentacion;
    return `<div class="stk-w"><a class="stk-add" href="#/entregar?v=${vendId}&sku=${encodeURIComponent(i.sku)}&volver=1" title="Entregarle ${esc(i.producto)} ${esc(tam)} desde el almacén"
      style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-height:96px;padding:10px;border:1.5px dashed currentColor;border-radius:var(--r-sm);opacity:.75;text-decoration:none;color:inherit">
      <span style="font-weight:700">${esc(tam)}</span><span class="small">+ Agregar</span><span class="small muted">del almacén</span></a></div>`;
  }
  function stockTiles() {
    const items = inv.filter((i) => i.piezas > 0 && opsDe(i.presentacion_id).length);
    const tiene = new Set(items.map((i) => i.presentacion_id));
    // los paquetes (Pack 28 g, 3×2 de 14 g) ya no se le dan a los vendedores: se venden con bolsas de 14 g (Vicente, 14 dic)
    const faltan = !admin ? [] : [...new Map(catalogo.filter((o) => !tiene.has(o.presentacion_id) && !o.paquete)
      .map((o) => [o.presentacion_id, { presentacion_id: o.presentacion_id, sku: o.sku, producto: o.producto, categoria: o.categoria, presentacion: o.presentacion, falta: true }])).values()];
    if (!items.length && !faltan.length) return '';
    const cats = [];
    [...items, ...faltan].sort((a, b) => ordenCat(a.presentacion_id) - ordenCat(b.presentacion_id)).forEach((i) => {
      const ck = i.categoria || 'cafe';
      let c = cats.find((x) => x.k === ck); if (!c) cats.push(c = { k: ck, prods: [] });
      let pr = c.prods.find((x) => x.sku === i.sku); if (!pr) c.prods.push(pr = { sku: i.sku, nombre: i.producto || i.sku, items: [] });
      pr.items.push(i);
    });
    return cats.map((c) => `<section class="pk-cat">
      ${cats.length > 1 ? `<div class="pk-cat-h">${ICO_CAT[c.k] || '☕'} ${esc(CAT[c.k] || c.k)}</div>` : ''}
      ${c.prods.map((pr) => `<div class="pk-prod stk-${c.k}">
        <div class="pk-prod-h"><span class="pk-ico">${ICO_CAT[c.k] || '☕'}</span><b>${esc(pr.nombre)}</b></div>
        <div class="pk-row">${pr.items.map((i) => (i.falta ? addHTML(i) : tileHTML(i))).join('')}</div>
      </div>`).join('')}
    </section>`).join('');
  }
  function bindArrastre(zona) {
    if (!zona) return;
    let st = null; let nocl = false;
    const fin = () => { window.removeEventListener('pointermove', mover); window.removeEventListener('pointerup', soltar); window.removeEventListener('pointercancel', cancelar); document.body.classList.remove('arrastrando'); $('#carrito', v)?.classList.remove('sobre'); };
    const sobreCesta = (x, y) => { const c = $('#carrito', v); if (!c) return false; const r = c.getBoundingClientRect(); return x >= r.left - 10 && x <= r.right + 10 && y >= r.top - 10 && y <= r.bottom + 10; };
    function mover(e) {
      if (!st) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y;
      if (!st.g) {
        if (Math.hypot(dx, dy) < 7) return;
        const r = st.el.getBoundingClientRect();
        const g = document.createElement('div');
        g.className = 'stk-ghost'; g.innerHTML = st.label;
        g.style.left = `${e.clientX}px`; g.style.top = `${e.clientY}px`;
        document.body.appendChild(g); st.g = g; st.r = r;
        document.body.classList.add('arrastrando'); st.el.classList.add('levantado'); FX.tap();
      }
      st.g.style.left = `${e.clientX}px`; st.g.style.top = `${e.clientY}px`;
      $('#carrito', v)?.classList.toggle('sobre', sobreCesta(e.clientX, e.clientY));
    }
    function soltar(e) {
      if (!st) return;
      const s0 = st; st = null; fin();
      s0.el.classList.remove('levantado');
      if (!s0.g) return;
      nocl = true; setTimeout(() => { nocl = false; }, 50);
      if (sobreCesta(e.clientX, e.clientY)) { const r = s0.g.getBoundingClientRect(); s0.g.remove(); agregar(+s0.op, s0.promo, s0.tile, r); }
      else { s0.g.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { left: `${s0.r.left + s0.r.width / 2}px`, top: `${s0.r.top + s0.r.height / 2}px`, transform: 'translate(-50%,-50%) scale(.4)', opacity: 0 }], { duration: 260, easing: 'ease-in' }).onfinish = () => s0.g.remove(); }
    }
    function cancelar() { if (st?.g) st.g.remove(); st?.el.classList.remove('levantado'); st = null; fin(); }
    zona.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.pointerType === 'touch') return; // en el celular: tocar agrega
      const el = e.target.closest('.stk-c') || e.target.closest('.stk');
      if (!el || el.disabled || el.classList.contains('agotado')) return;
      const tile = el.closest('.stk-w')?.querySelector('.stk');
      const o = opDe(el.dataset.op); const promo = !!el.dataset.promo;
      if (quedan(o.presentacion_id) < necesita(o, promo)) return;
      e.preventDefault();
      st = { x: e.clientX, y: e.clientY, el, tile, op: el.dataset.op, promo, label: `<b>${esc(o.sku)}</b><span>${promo ? '3×2 · 3 pz' : o.piezas > 1 ? `${esc(nomOp(o))} · ${o.piezas} pz` : esc(o.presentacion)}</span>` };
      window.addEventListener('pointermove', mover); window.addEventListener('pointerup', soltar); window.addEventListener('pointercancel', cancelar);
    });
    zona.addEventListener('click', (e) => {
      if (nocl) return;
      const el = e.target.closest('.stk-c') || e.target.closest('.stk');
      if (!el || el.disabled) return;
      const tile = el.closest('.stk-w')?.querySelector('.stk');
      if (tile.classList.contains('agotado') && el === tile) return;
      agregar(+el.dataset.op, !!el.dataset.promo, tile, el.getBoundingClientRect());
    });
    zona.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('stk')) { e.preventDefault(); e.target.click(); } });
  }
  // la pieza vuela del cuadrito al carrito
  function volar(desde, html) {
    const ico = $('#cesta-ico', v);
    if (!ico || !desde) return;
    const r = ico.getBoundingClientRect();
    const f = document.createElement('div');
    f.className = 'stk-fly'; f.innerHTML = html;
    f.style.left = `${desde.left + desde.width / 2}px`; f.style.top = `${desde.top + desde.height / 2}px`;
    document.body.appendChild(f);
    const tx = r.left + r.width / 2 - (desde.left + desde.width / 2), ty = r.top + r.height / 2 - (desde.top + desde.height / 2);
    f.animate([
      { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1 },
      { transform: `translate(calc(-50% + ${tx * 0.5}px), calc(-50% + ${ty * 0.5 - 60}px)) scale(.9) rotate(-12deg)`, opacity: 1, offset: 0.5 },
      { transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(.25) rotate(8deg)`, opacity: 0.6 },
    ], { duration: 520, easing: 'cubic-bezier(.5,0,.6,1)' }).onfinish = () => {
      f.remove(); FX.cesta();
      const c = $('#cesta-ico', v); c?.classList.remove('trago'); void c?.offsetWidth; c?.classList.add('trago');
    };
  }
  // 3×2 ya no se aplica solo (Luis, 16 dic): al elegir 3 o más el vendedor escoge «sueltas» o «3×2» (abrirCat → cantidad)
  let auto3x2 = false;
  function agregar(opId, promo, tile, desde) {
    const o = opDe(opId);
    const nuevo = necesita(o, promo);
    if (usadas(o.presentacion_id) + nuevo > invDe(o.presentacion_id)) { FX.error(); tile?.classList.add('niega'); setTimeout(() => tile?.classList.remove('niega'), 400); return toast(`No hay más piezas de ${o.descripcion}`, true); }
    const l = cart.find((x) => x.opcion_id === opId && x.promo === promo);
    if (l) l.cantidad++; else cart.push({ opcion_id: opId, promo, cantidad: 1 });
    // 3×2 sin botón (Vicente, 14 dic): de viernes a domingo, cada 3 bolsas de 14 g del mismo café se cobran como 2
    if (!promo && auto3x2 && promoHoy && o.promo_3x2 && o.piezas === 1) {
      const s1 = cart.find((x) => x.opcion_id === opId && !x.promo);
      if (s1 && s1.cantidad >= 3) {
        s1.cantidad -= 3; if (!s1.cantidad) cart.splice(cart.indexOf(s1), 1);
        const p3 = cart.find((x) => x.opcion_id === opId && x.promo);
        if (p3) p3.cantidad++; else cart.push({ opcion_id: opId, promo: true, cantidad: 1 });
        toast(`3×2: 3 bolsas de ${o.descripcion} por ${money0(o.precio * 2)}`);
      }
    }
    FX.add();
    if (tile) {
      const n = $('[data-n]', tile); n?.classList.remove('bump'); void n?.offsetWidth; n?.classList.add('bump');
      const m = document.createElement('span'); m.className = 'stk-menos'; m.textContent = `−${nuevo}`; tile.appendChild(m); setTimeout(() => m.remove(), 700);
    }
    volar(desde, `<b>${esc(o.sku)}</b><span>${promo ? '3×2 · 3 pz' : o.piezas > 1 ? `${esc(nomOp(o))} · ${o.piezas} pz` : esc(o.presentacion)}</span>`);
    refrescarOps();
    pintarCarrito();
  }
  function refrescarOps() {
    pintarCats();
    $$('.stk', v).forEach((t) => {
      const pres = +t.dataset.pres;
      const q = quedan(pres);
      $('[data-n]', t).textContent = q;
      t.classList.toggle('agotado', q < opDe(t.dataset.op).piezas);
      $$('.stk-c', t.closest('.stk-w')).forEach((c) => { c.disabled = !!c.dataset.off || q < necesita(opDe(c.dataset.op), !!c.dataset.promo); });
    });
  }
  function pintarCarrito() {
    const box = $('#carrito', v);
    const tn = $('#tel-nota', v);
    if (tn) { const req = cart.some((l) => opDe(l.opcion_id)?.paquete), cred = metodo === 'credito', dsc = descuento() > 0; tn.textContent = cred ? '(obligatorio para crédito)' : req ? '(obligatorio: lleva Pack o 3×2)' : dsc ? '(obligatorio: lleva descuento)' : '(opcional)'; tn.classList.toggle('tel-req', req || cred || dsc); }
    const pz = cart.reduce((s, l) => s + piezasLinea(l), 0);
    box.classList.toggle('llena', !!cart.length);
    box.innerHTML = `<div class="cesta-h"><span class="cesta-ico" id="cesta-ico">🛒${pz ? `<i>${pz}</i>` : ''}</span>
        <div><b>Carrito</b><div class="small muted">${cart.length ? `${pz} ${pz === 1 ? 'pieza' : 'piezas'} · ${money0(productos())}` : (matchMedia('(max-width: 1023px)').matches ? 'Elige una categoría arriba' : 'Toca un producto para agregarlo')}</div></div></div>
      ${cart.length ? `<div class="cart">${cart.map((l, i) => {
      const o = opDe(l.opcion_id);
      return `<div class="cart-l pop">
        <div class="cart-d"><b>${esc(o.descripcion)}${o.piezas > 1 ? ' · ' + esc(o.opcion) : ''}</b>${l.promo ? '<span class="cart-tag t-3x2">🎉 Promo 3×2</span>' : o.piezas > 1 ? '<span class="cart-tag t-pack">📦 Pack</span>' : ''}
          <div class="small muted">${piezasLinea(l)} pz${l.promo ? ` (${l.cantidad} gratis)` : ''}</div></div>
        <div class="qty"><button type="button" data-q="-1" data-i="${i}" aria-label="Menos">−</button><span>${l.cantidad}</span><button type="button" data-q="1" data-i="${i}" aria-label="Más">+</button></div>
        <b class="cart-s">${money0(subLinea(l))}</b></div>`;
    }).join('')}</div>` : ''}`;
    $$('[data-q]', box).forEach((b) => b.addEventListener('click', () => {
      const l = cart[+b.dataset.i];
      if (+b.dataset.q > 0) { agregar(l.opcion_id, l.promo, $(`.stk[data-pres="${opDe(l.opcion_id).presentacion_id}"]`, v)); return; }
      l.cantidad--; if (l.cantidad <= 0) cart.splice(+b.dataset.i, 1);
      FX.tap(); refrescarOps(); pintarCarrito();
    }));
    // en la barra de abajo: lo que se lleva, con ✕ para quitarlo de la venta
    const bl = $('#vlineas', v);
    if (bl) {
      bl.innerHTML = cart.map((l, i) => {
        const o = opDe(l.opcion_id);
        return `<span class="cob-l"><b>${l.cantidad}×</b> ${esc(o.descripcion)}${o.piezas > 1 ? ' · ' + esc(o.opcion) : ''}${l.promo ? ' 3×2' : ''} <span class="muted">${money0(subLinea(l))}</span>
          <button type="button" data-quitar="${i}" aria-label="Quitar ${esc(o.descripcion)} de la venta" title="Quitar de la venta">✕</button></span>`;
      }).join('');
      $$('[data-quitar]', bl).forEach((b) => b.addEventListener('click', () => { cart.splice(+b.dataset.quitar, 1); FX.tap(); refrescarOps(); pintarCarrito(); }));
    }
    totales();
  }
  function totales() {
    const t = total(), d = descuento(), env = envio();
    const el = $('#vtotal', v);
    if (!el) return;
    el.textContent = money0(t);
    el.closest('.cobrar')?.classList.toggle('vacia', !cart.length);   // celular: sin productos no estorba
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    const com = cart.length ? +perfil.comision_venta : 0;
    const paq = costoPaq();
    const partes = [`Productos ${money0(productos())}`];
    if (env) partes.push(`envío${tipo === 'paqueteria' && mun() ? ` a ${esc(mun().nombre)}` : ''} +${money0(env)}`);
    if (d) partes.push(`descuento −${money0(d)}`);
    const quien = admin ? esc(vend().nombre) : 'tú';
    const ef = efectivoN(t), ex = extraN(), tr = t - ef, ret = Math.min(com, ef), debe = com - ret + ex;
    const mr = $('#mixresto', v);
    if (mr) mr.innerHTML = metodo !== 'mixto' ? '—' : ef > 0 && ef < t ? `<b>${money0(tr)}</b>` : `<span style="color:var(--warn)">el efectivo debe ser menor a ${money0(t)}</span>`;
    const partesPago = [];
    if (ef > 0) partesPago.push(admin ? `💵 ${quien} se queda ${money0(ret)} de comisión y <b>trae ${money0(ef - ret)}</b>` : `💵 te quedas ${money0(ret)} de comisión y <b>traes ${money0(ef - ret)}</b>`);
    if (tr + ex > 0) partesPago.push(`🏦 <b>entran ${money0(tr + ex)} al banco</b>${ex ? ` (${money0(ex)} de extra)` : ''}`);
    const deQue = com - ret > 0 && ex ? ' (comisión + extra)' : ex ? ' (el extra)' : ' de comisión';
    if (debe > 0 && hayTr()) partesPago.push(admin ? `se le deben ${money0(debe)}${deQue} a ${quien}` : `se te deben ${money0(debe)}${deQue}`);
    if (paq && hayTr()) partesPago.push(`${money0(paq)} a la paquetería`);
    if (metodo === 'credito') { partesPago.length = 0; const ab = Math.max(0, +abono || 0); partesPago.push(ab > 0 ? `${abonoCta === 'caja' ? '💵' : '🏦'} paga hoy <b>${money0(ab)}</b> · 💳 <b>queda a deber ${money0(Math.max(0, t - ab))}</b>` : `💳 <b>queda a deber ${money0(t)}</b>`); }
    const linea2 = !cart.length ? '' : !metodo ? `Comisión ${admin ? `de ${quien}` : ''} ${money0(com)}${paq ? ` · paquetería ${money0(paq)}` : ''} · elige cómo paga` : partesPago.join(' · ');
    $('#vdesg', v).innerHTML = partes.join(' · ') + (linea2 ? `<br>${linea2}` : '');
    $('#vguardar', v).textContent = !cart.length ? 'Cobrar' : !metodo ? 'Elige cómo te pagó ↑' : metodo === 'credito' ? `Dar a crédito ${money0(t)}` : `Cobrar ${money0(t)}${extraN() ? ` +${money0(extraN())}` : ''}`;
    $('#vguardar', v).classList.toggle('falta', !metodo);
    // hoja de pago: total grande, lo que se lleva y el teléfono cuando hace falta
    const ht = $('#hp-total', v);
    if (ht) {
      ht.textContent = money0(t);
      $('#hp-lineas', v).innerHTML = cart.map((l) => { const o = opDe(l.opcion_id); return `<span>${l.cantidad}× ${esc(o.descripcion)}${o.piezas > 1 ? ' · ' + esc(o.opcion) : ''}${l.promo ? ' 3×2' : ''}</span>`; }).join('')
        + (env ? `<span>${tipo === 'paqueteria' ? '📦' : '🛵'} envío +${money0(env)}</span>` : '') + (d ? `<span class="hp-dsc">🏷️ −${money0(d)}${admin ? '' : ' · por firmar'}</span>` : '');
      const nt = necesitaTel(), tel = $('#telefono', v).value.replace(/\D/g, '').length >= 10;
      const tb = $('#hp-telbox', v);   // se pide solo si hace falta y no lo escribió arriba; una vez visible, se queda
      tb.classList.toggle('hidden', !nt || (tel && tb.classList.contains('hidden')));
      $('#hp-telnota', v).textContent = metodo === 'credito' ? '(obligatorio para crédito)' : hayTr() ? '(obligatorio por transferencia)' : cart.some((l) => opDe(l.opcion_id)?.paquete) ? '(obligatorio: lleva Pack o 3×2)' : '(obligatorio: lleva descuento)';
    }
    // con descuento la nota se abre sola: «¿por qué?», la leen Luis y Vicente al firmar
    const nb = $('#notabox', v);
    if (nb) {
      const conD = d > 0;
      if (conD && !nb.dataset.auto) { nb.open = true; nb.dataset.auto = 1; }
      if (!conD) delete nb.dataset.auto;
      $('#notasum', v).textContent = conD ? `📝 ¿Por qué el descuento? ${admin ? '(opcional)' : '(obligatorio)'}` : '📝 Agregar nota';
      $('#nota', v).placeholder = conD ? 'Ej. cliente frecuente, compró 5 bolsas' : 'Ej. entregar después de las 5';
    }
    pintarSig();
  }

  async function cobrar(e) {
    const btn = e.currentTarget;
    const cliente = $('#cliente', v).value.trim();
    if (tipo === 'paqueteria' && !mun()) { irA('#pasomun'); return toast('Elige a qué municipio va el envío', true); }
    if (!cart.length) return toast('Agrega al menos un producto', true);
    if (!cliente) { irA('#cliente'); return toast('Escribe el nombre del cliente', true); }
    if (!metodo) return toast('Elige efectivo, transferencia o mixto', true);
    if (!admin && descuento() > 0 && $('#nota', v).value.trim().length < 4) {
      const nb = $('#notabox', v); nb.open = true; $('#nota', v).focus();
      return toast('Escribe por qué hiciste el descuento: lo leen Luis y Vicente al firmar', true);
    }
    if (metodo === 'credito' && $('#telefono', v).value.replace(/\D/g, '').length < 10) {
      pedirTel();
      return toast('Para vender a crédito escribe el teléfono del cliente (10 dígitos)', true);
    }
    // transferencia o mixto: sin teléfono no se puede emparejar el depósito ni avisarle al cliente de su envío
    if ((metodo === 'transferencia' || metodo === 'mixto') && $('#telefono', v).value.replace(/\D/g, '').length < 10) {
      pedirTel();
      return toast('Si paga por transferencia, escribe el teléfono del cliente (10 dígitos)', true);
    }
    if (cart.some((l) => opDe(l.opcion_id)?.paquete) && $('#telefono', v).value.replace(/\D/g, '').length < 10) {
      pedirTel();
      return toast('Para vender Pack 28 g o 3×2 escribe el teléfono del cliente (10 dígitos)', true);
    }
    // con descuento la base pide el teléfono (20261217_1600)
    if (descuento() > 0 && $('#telefono', v).value.replace(/\D/g, '').length < 10) {
      pedirTel();
      return toast('Con descuento, escribe el teléfono del cliente (10 dígitos): así el descuento queda a nombre de alguien', true);
    }
    // en este navegador se entró con otra cuenta en otra pestaña: no registrar a nombre equivocado
    if (await API.usuarioId().catch(() => ME.id) !== ME.id) {
      toast('En este navegador se abrió otra cuenta. Recargando…', true);
      return setTimeout(() => location.reload(), 1500);
    }
    const t = total();
    const ef = efectivoN(t), ex = extraN();
    if (metodo === 'mixto' && !(ef > 0 && ef < t)) { $('#efmix', v).focus(); return toast(`Escribe cuánto pagó en efectivo (menos de ${money0(t)})`, true); }
    // ¿El bot ya le dejó esta venta lista (pedido entregado, venta recomendada)? Entonces no se registra a mano:
    // se confirma la del bot con un toque, para no duplicarla (pedido de Luis, 10 dic).
    if (!pedBot && await ofrecerConfirmarBot(cliente, $('#telefono', v).value)) return;
    // ¿ya hay una venta reciente a este cliente o a este teléfono? (también las que otro registró tarde
    // por ti). Solo avisa: se puede seguir. Si la base aún no tiene ventas_parecidas, usa la de solo hoy.
    const dupArgs = { p_cliente: cliente, p_telefono: $('#telefono', v).value || null };
    const dup = await API.rpc('ventas_parecidas', dupArgs)
      .catch(() => API.rpc('posibles_duplicados', dupArgs)).catch(() => []);
    if (dup && dup.length) {
      const hoyTxt = new Date().toDateString();
      const cuando = (f) => {
        const d = new Date(f);
        const hora = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
        return d.toDateString() === hoyTxt ? `hoy ${hora}` : `${d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })} ${hora}`;
      };
      const lista = dup.slice(0, 4).map((d) => `• ${folio(d.id)} · ${d.cliente} · ${money0(d.total)} · ${cuando(d.fecha)}${d.vendedor ? ` · de ${d.vendedor}` : ''}${d.por === 'telefono' ? ' (mismo teléfono)' : ''}`).join('\n');
      const seguir = await confirmar('⚠️ Esta venta parece ya registrada',
        `${dup.length === 1 ? 'Ya hay una venta' : `Ya hay ${dup.length} ventas`} a este cliente o teléfono:\n${lista}\n\nSi es la misma, NO la registres otra vez (alguien pudo registrarla por ti). Si de verdad es una compra nueva, sigue.`,
        'Sí, es otra venta');
      if (!seguir) return;
    }
    if (metodo === 'credito') {
      const ab = Math.max(0, +abono || 0);
      if (ab >= t) return toast('Si paga todo hoy no es crédito: elige transferencia o efectivo', true);
      if (!(await confirmar('💳 Venta a crédito', `${cliente} se lleva ${money0(t)} y ${ab > 0 ? `paga hoy ${money0(ab)}` : 'no paga nada hoy'}.\nQueda a deber ${money0(t - ab)} y aparecerá en Deudores hasta que pague.`, 'Dar a crédito'))) return;
      let rc = null;
      await run(btn, async () => {
        rc = await API.rpc('vender_a_credito', {
          p_cliente: cliente, p_vendedor: vendId, p_tipo: tipo,
          p_items: cart.map((l) => ({ opcion_id: l.opcion_id, cantidad: l.cantidad, promo: l.promo })),
          p_nota: $('#nota', v).value || null, p_telefono: $('#telefono', v).value || null,
          p_descuento: descuento(), p_municipio: tipo === 'paqueteria' ? munId : null,
          p_abono: ab, p_abono_cuenta: abonoCta,
        });
      });
      if (!rc) return;
      // ¿quién lo respalda?: si se eligió a alguien distinto del de por defecto, se pide (a uno mismo queda al momento; a otro, con su firma)
      const quiere = respaldoCred && respaldoOps.find((o) => o.id === respaldoCred);
      const defecto = respaldoOps.find((o) => o.dueno);
      if (quiere && defecto && quiere.id !== defecto.id) {
        try { const rr = await API.rpc('credito_respaldo_pedir', { p_venta: rc.venta_id, p_admin: quiere.id }); toast(rr.mensaje || 'Listo'); }
        catch (e) { toast(`La venta quedó registrada, pero el respaldo no: ${e.message}`, true); }
      }
      respaldoCred = '';
      cart = []; metodo = ''; ajuste.valor = ''; descV.valor = 0; tipo = 'local'; munId = null; limpiarForm = true; efMix = ''; extra = ''; extraAbierto = false; abono = ''; abonoCta = 'banco';
      Hoja.cerrar($('#hoja-pago', v), { inmediato: true });
      FX.venta();
      toast(`Venta ${folio(rc.venta_id)} a crédito: debe ${money(rc.por_cobrar)}`);
      API.rpc('clientes_lista').then((c) => { clientes = c; }).catch(() => {});
      await cargarTodo();
      return;
    }
    const pbDep = pedBot && pedBot.deposito_verificado && Math.abs(+pedBot.deposito?.monto - (t - ef + ex)) < 0.005;
    if (hayTr() && !pbDep) {
      const r = await alertaTransferencia(t - ef + ex, cliente, ex);
      if (!r) return;
    }
    let r = null;
    await run(btn, async () => {
      r = await API.rpc('registrar_venta', {
        p_cliente: cliente, p_metodo: metodo, p_vendedor: admin ? vendId : null, p_tipo: tipo,
        p_items: cart.map((l) => ({ opcion_id: l.opcion_id, cantidad: l.cantidad, promo: l.promo })),
        p_nota: [pedBot && `Pedido del bot #${pedBot.id}`, $('#nota', v).value.trim()].filter(Boolean).join(' · ') || null,   // así la venta nace con el número del pedido
        p_telefono: $('#telefono', v).value || null,
        p_descuento: descuento(),
        p_efectivo: metodo === 'mixto' ? ef : null, p_extra: ex,
        p_municipio: tipo === 'paqueteria' ? munId : null,
      });
    });
    if (!r) return; // no se registró: el carrito sigue igual para intentar de nuevo
    // la venta ya existe: se limpia el carrito pase lo que pase con la verificación
    const eraTransf = hayTr();
    let ligado = null;
    if (pedBot) {
      const pb = pedBot;
      ligado = await API.rpc('pedido_bot_ligar', { p_pedido: pb.id, p_venta: r.venta_id })
        .catch((e) => ({ ok: false, motivo: e.message || String(e) }));
      if (!ligado.ok) toast(`La venta quedó, pero no pude cerrar el pedido del bot #${pb.id}: ${ligado.motivo}`, true);
      else if (pb.deposito_verificado && !ligado.ligado) toast(`Pedido #${pb.id} cerrado; el depósito no se ligó solo (${ligado.motivo}). Lo revisa un administrador.`, true);
    }
    pedBot = null; pedBotLista = [];
    cart = []; metodo = ''; ajuste.valor = ''; descV.valor = 0; tipo = 'local'; munId = null; limpiarForm = true; efMix = ''; extra = ''; extraAbierto = false;
    Hoja.cerrar($('#hoja-pago', v), { inmediato: true });
    FX.venta();
    if (!ligado || ligado.ok) toast(`Venta ${folio(r.venta_id)} registrada: ${money(r.total)}${ligado?.ligado ? ' · ✅ depósito verificado' : eraTransf ? ' · transferencia por verificar' : ''}`);
    API.rpc('clientes_lista').then((c) => { clientes = c; }).catch(() => {});
    await cargarTodo();
  }

  function alertaTransferencia(monto, cliente, ex = 0) {
    return new Promise((resolve) => {
      modal(`<div class="seg-alert"><div class="seg-ico">🔒</div>
        <h2>Verifica la transferencia</h2>
        <p>Abre tu <b>banca móvil</b> y confirma que llegó la transferencia de <b>${money(monto)}</b> de <b>${esc(cliente)}</b>.</p>
        ${ex ? `<p class="small">Incluye <b>${money(ex)}</b> de extra (propina / servicio) para ${admin ? esc(vend().nombre) : 'ti'}.</p>` : ''}
        <ul class="small muted"><li>No te fíes de capturas de pantalla: revisa el movimiento en tu banco.</li><li>Confirma el monto exacto y el nombre de quien envía.</li>
        <li>Queda <b>por verificar</b>: se confirma con lo que de verdad llegó al banco, en Pedidos o en la Caja.</li></ul>
        <label class="chk big-chk"><input type="checkbox" id="vchk"> Revisé el comprobante con el cliente</label></div>
        <div class="modal-actions">
          <button class="btn" data-r="no">Regresar</button>
          <button class="btn btn-primary" data-r="si" disabled>Registrar venta</button></div>`);
      FX.tap();
      let fin = false;
      const done = (x) => { if (fin) return; fin = true; dlg.close(); resolve(x); };
      $('#vchk', dlg).addEventListener('change', (e) => { $('[data-r=si]', dlg).disabled = !e.target.checked; });
      $('[data-r=no]', dlg).onclick = () => done(null);
      $('[data-r=si]', dlg).onclick = () => done('ok');
      dlg.addEventListener('close', () => done(null), { once: true });
    });
  }

  /* ---------- lado derecho: cómo va el vendedor ---------- */
  function pintarLado(r) {
    const p = panel.find((x) => x.vendedor_id === vendId);
    const box = $('#lado', v);
    if (!p) { box.innerHTML = ''; return; }
    const ue = p.ultima_entrega;
    const pctUe = ue && ue.piezas ? Math.min(100, (ue.vendidas / ue.piezas) * 100) : 0;
    box.innerHTML = `<div class="card lado-card">
      <div class="lado-head"><span class="lado-ava">${avatar(p)}</span><div><div class="muted small">${esc(r.etiqueta)}</div><h2 style="margin:0">${esc(p.nombre)}</h2></div></div>
      <div class="hero-n">${cuenta(p.total)}</div>
      <div class="muted small">${p.num} ${p.num === 1 ? 'venta' : 'ventas'} · ${fnum(p.piezas)} piezas${p.paqueteria ? ` · ${p.paqueteria} por paquetería` : ''}</div>
      <div style="margin:14px 0 4px">${barra2(p.efectivo, p.transferencia)}</div>
      <div class="mini-kpis">
        <div class="mk"><span class="mk-l">${admin ? 'Trae en efectivo' : 'Efectivo por entregar'}</span><b>${money0(p.en_poder)}</b><span class="mk-s">ya sin su comisión</span></div>
        <div class="mk ${+p.comision_pendiente ? 'warn' : ''}"><span class="mk-l">Comisión ganada</span><b>${money0(p.comision)}</b><span class="mk-s">${+p.comision_pendiente ? `le debemos ${money0(p.comision_pendiente)}${+p.extra ? ' (con extras)' : ''}` : 'pagada ✓'}</span></div>
        ${+p.extra ? `<div class="mk"><span class="mk-l">🎁 Extras (propinas)</span><b>${money0(p.extra)}</b><span class="mk-s">${p.extra_num} ${p.extra_num == 1 ? 'venta' : 'ventas'} · son suyos</span></div>` : ''}
        <div class="mk ${+p.transf_pendiente ? 'warn' : ''}"><span class="mk-l">Transf. por verificar</span><b>${money0(p.transf_pendiente)}</b><span class="mk-s">${+p.transf_pendiente ? 'revisar en el banco' : 'todo en orden'}</span></div>
        <div class="mk"><span class="mk-l">Le quedan</span><b>${fnum(p.inventario)} pz</b><span class="mk-s">valen ${money0(p.inventario_valor)}</span></div>
      </div>
      ${p.top ? `<div class="top-p">⭐ Lo que más vende: <b>${esc(p.top.descripcion)}</b> <span class="muted">(${fnum(p.top.piezas)} pz)</span></div>` : ''}
      ${ue ? `<div class="ue"><div class="small"><b>Última entrega</b> · ${fecha(ue.fecha)}</div>
        <div class="bar bar-lg"><i style="width:${pctUe}%"></i></div>
        <div class="small muted">Vendió ${fnum(ue.vendidas)} de ${fnum(ue.piezas)} piezas entregadas</div></div>` : ''}
      ${admin ? `<div class="inline" style="margin-top:14px"><a class="btn btn-sm" href="#/entregar?v=${vendId}">+ Entregarle producto</a>${+p.en_poder > 0 ? `<a class="btn btn-sm" href="#/caja?op=deposito&v=${vendId}">Registrar depósito</a>` : ''}${+p.comision_pendiente ? `<a class="btn btn-sm" href="#/caja?op=pago_comision&v=${vendId}">Pagar comisión${+p.extra ? ' y extras' : ''}</a>` : ''}</div>` : ''}
    </div>`;
    animarNumeros(box);
  }

  /* ---------- pedidos ---------- */
  // filtros de pedidos: tipo de producto, peso total y valor
  const gramosTxt = (t) => {
    t = String(t || '').toLowerCase().replace(',', '.');
    if (/medio\s*kilo|½\s*kg/.test(t)) return 500;
    const promo = t.match(/(\d+)\s*[×x]\s*\d+\s*de\s*(\d+(?:\.\d+)?)\s*g\b/);
    if (promo) return +promo[1] * +promo[2];
    const m = t.match(/(\d+(?:\.\d+)?)\s*(kg|kilo|g)\b/);
    return m ? +m[1] * (m[2] === 'g' ? 1 : 1000) : 0;
  };
  const pfInfo = (x) => {
    const cats = new Set(), skus = new Set(); let g = 0;
    (x.items || []).forEach((it) => {
      const o = catalogo.find((c) => c.presentacion_id === it.presentacion_id);
      if (o) { cats.add(o.categoria); skus.add(o.sku); }
      const gp = gramosTxt(o ? o.presentacion : it.descripcion) || gramosTxt(it.descripcion);
      g += gp * (+it.piezas || 0);
    });
    return { cats: [...cats], skus: [...skus], g };
  };
  async function pintarPedidos(r) {
    const box = $('#pedidos', v);
    const ventas = await API.rpc('ventas_de', { p_desde: r.desde, p_hasta: r.hasta, p_vendedor: admin && !verTodos ? vendId : null, p_pendientes: soloPend });
    const envios = {}; (await API.rpc('envios_de', { p_desde: r.desde, p_hasta: r.hasta }).catch(() => [])).forEach((e) => { envios[e.venta_id] = e; });
    const t = totalesVentas(ventas);
    const pfDe = {}; ventas.forEach((x) => { pfDe[x.id] = pfInfo(x); });
    const pfCats = [...new Set(Object.values(pfDe).flatMap((i) => i.cats))];
    const pfSkus = [...new Set(Object.values(pfDe).flatMap((i) => i.skus))].sort();
    const tb = $('[data-tab="pedidos"]', v);
    if (tb) tb.innerHTML = `Pedidos${t.num ? ` <span class="tab-n">${t.num}</span>` : ''}`;
    box.innerHTML = `<div class="card-head"><h2>Pedidos <span class="muted small">${soloPend ? 'por verificar' : esc(r.etiqueta)}</span></h2>
      <div class="inline">${admin ? `<div class="seg seg-sm" id="ptodos"><button type="button" data-t="0" class="${verTodos ? '' : 'on'}">De ${esc(vend().nombre)}</button><button type="button" data-t="1" class="${verTodos ? 'on' : ''}">Todos</button></div>
        <label class="chk small"><input type="checkbox" id="ppend" ${soloPend ? 'checked' : ''}> Solo por verificar</label>` : ''}
        <input id="pbus" type="search" placeholder="Buscar cliente o folio" style="width:190px;min-height:34px;padding:6px 10px"></div></div>
      ${ventas.length ? `<div class="inline ped-filtros" style="gap:8px;margin:0 0 10px;flex-wrap:wrap">
        <select id="pf-tipo" style="min-height:34px;padding:4px 8px"><option value="">Todos los productos</option>
          <optgroup label="Por tipo">${pfCats.map((k) => `<option value="c:${k}" ${filtroPed.tipo === 'c:' + k ? 'selected' : ''}>${CAT_ICO[k] || '📦'} ${esc(CAT[k] || k)}</option>`).join('')}</optgroup>
          <optgroup label="Por producto">${pfSkus.map((k) => `<option value="s:${esc(k)}" ${filtroPed.tipo === 's:' + k ? 'selected' : ''}>${esc(k)}</option>`).join('')}</optgroup></select>
        <select id="pf-ent" style="min-height:34px;padding:4px 8px" title="Entregas locales o envíos a municipios"><option value="">Todas las entregas</option>${[['local', '🛵 Entregas locales'], ['paqueteria', '📦 Envíos a municipios'], ['tienda', '🏪 En tienda']].map(([k, t]) => `<option value="${k}" ${filtroPed.ent === k ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <span class="inline small" style="gap:6px">Peso: desde <input id="pf-gdesde" type="number" min="0" step="any" inputmode="decimal" placeholder="0" value="${esc(filtroPed.gdesde)}" style="width:80px;min-height:34px;padding:4px 8px"> g
          hasta <input id="pf-ghasta" type="number" min="0" step="any" inputmode="decimal" placeholder="sin límite" value="${esc(filtroPed.ghasta)}" style="width:100px;min-height:34px;padding:4px 8px"> g</span>
        <span class="inline small" style="gap:6px">Valor: desde $<input id="pf-desde" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="${esc(filtroPed.desde)}" style="width:90px;min-height:34px;padding:4px 8px">
          hasta $<input id="pf-hasta" type="number" min="0" step="1" inputmode="numeric" placeholder="sin límite" value="${esc(filtroPed.hasta)}" style="width:100px;min-height:34px;padding:4px 8px"></span>
        <button type="button" class="btn btn-sm" id="pf-limpiar" hidden>✕ Limpiar filtros</button>
        <span class="small muted" id="pf-res"></span></div>` : ''}
      ${ventas.length ? `<div class="ped-tot small muted">${t.num} pedidos · <b>${money(t.total)}</b> · efectivo ${money0(t.efectivo)} · transferencia ${money0(t.transferencia)}${t.extra ? ` · <span class="badge b-extra">🎁 ${money0(t.extra)} de extras en ${t.extraNum} ${t.extraNum === 1 ? 'venta' : 'ventas'}</span>` : ''}${t.pendiente ? ` · <span style="color:var(--warn)">${money0(t.pendiente)} por verificar</span>` : ''}</div>
      <div class="tbl-wrap"><table class="tbl ped"><thead><tr><th>Hora</th><th>Folio</th><th>Cliente</th><th>Producto</th><th class="num">Pz</th><th class="num">Total</th><th>Pago</th><th>Entrega</th><th></th></tr></thead><tbody>
      ${ventas.map((x) => {
        const pz = (x.items || []).reduce((s, i) => s + i.piezas, 0);
        const esTr = pagoTr(x) > 0;
        return `<tr class="${x.anulada ? 'anul' : ''}${+x.extra && !x.anulada ? ' con-extra' : ''}" data-busca="${esc((x.cliente + ' ' + folio(x.id) + ' ' + (x.telefono || '')).toLowerCase())}" data-id="${x.id}">
          <td class="small">${r.hoy ? hora(x.fecha) : fecha(x.fecha)}</td>
          <td><button type="button" class="link" data-ver="${x.id}">${folio(x.id)}</button></td>
          <td>${x.canal === 'revendedor' ? `<b class="cli-rev" title="Venta a revendedor">🏪 ${esc(x.cliente)}</b> <span class="badge b-rev">Revendedor</span>` : `<b>${esc(x.cliente)}</b>`}${x.telefono ? `<div class="small muted">${esc(x.telefono)}</div>` : ''}${verTodos && admin ? `<div class="small muted">${esc(x.vendedor)}</div>` : ''}</td>
          <td class="small">${(x.items || []).map((i) => `${i.cantidad}× ${esc(i.descripcion)}`).join('<br>')}</td>
          <td class="num">${pz}</td>
          <td class="num"><b>${money0(x.total)}</b>${+x.descuento ? `<div class="small muted">−${money0(x.descuento)}</div>` : ''}</td>
          <td>${pagoBadges(x, false)}${x.metodo === 'mixto' && !x.anulada ? `<div class="small muted">💵 ${money0(x.pago_efectivo)} · 🏦 ${money0(x.pago_transfer)}</div>` : ''}</td>
          <td><span class="badge ${x.tipo === 'paqueteria' ? 'b-brand' : ''}">${TIPOS_VENTA[x.tipo]}</span>${x.municipio ? `<div class="small muted">📍 ${esc(x.municipio)}</div>` : ''}${x.tipo === 'paqueteria' && !x.anulada ? envioHTML(x.id, envios[x.id], x.fecha) : ''}</td>
          <td class="actions">${admin && !x.anulada && esTr ? `<label class="chk small" title="Verificada en el banco (${money0(pagoTr(x))})"><input type="checkbox" data-verif="${x.id}" data-esp="${pagoTr(x)}" data-cli="${esc(x.cliente)}" ${x.verificada ? 'checked' : ''}> ok</label>` : ''}
            ${puedeCambiarPago(x, admin) ? `<button class="btn btn-sm btn-ghost" data-cpago="${x.id}" title="Cambiar cómo pagó">💱</button>` : ''}
            ${admin && !x.anulada ? `<button class="btn btn-sm btn-ghost" data-anular="${x.id}" title="Cancelar venta">✕</button>` : ''}</td>
        </tr>`;
      }).join('')}</tbody></table></div>` : `<div class="empty">${soloPend ? 'No hay transferencias por verificar 🎉' : 'Aún no hay pedidos en este periodo'}</div>`}`;
    $$('#ptodos button', box).forEach((b) => b.addEventListener('click', () => { verTodos = b.dataset.t === '1'; pintarPedidos(leer()); }));
    $('#ppend', box)?.addEventListener('change', (e) => { soloPend = e.target.checked; if (soloPend) verTodos = true; pintarPedidos(leer()); });
    const aplicarPed = () => {
      const s = ($('#pbus', box)?.value || '').trim().toLowerCase();
      const gd = filtroPed.gdesde !== '' ? +filtroPed.gdesde : null, gh = filtroPed.ghasta !== '' ? +filtroPed.ghasta : null;
      const vd = filtroPed.desde !== '' ? +filtroPed.desde : null, vh = filtroPed.hasta !== '' ? +filtroPed.hasta : null;
      let n = 0, tot = 0;
      $$('tbody tr', box).forEach((tr) => {
        const x = ventas.find((y) => y.id === +tr.dataset.id), i = pfDe[+tr.dataset.id];
        let ok = !s || tr.dataset.busca.includes(s);
        if (ok && filtroPed.ent) ok = x.tipo === filtroPed.ent;
        if (ok && filtroPed.tipo) ok = filtroPed.tipo.startsWith('c:') ? i.cats.includes(filtroPed.tipo.slice(2)) : i.skus.includes(filtroPed.tipo.slice(2));
        if (ok && (gd !== null || gh !== null)) ok = i.g > 0 && (gd === null || i.g >= gd) && (gh === null || i.g <= gh); // solo ventas con producto en gramos
        if (ok && vd !== null) ok = +x.total >= vd;
        if (ok && vh !== null) ok = +x.total <= vh;
        tr.classList.toggle('hidden', !ok);
        if (ok) { n++; if (!x.anulada) tot += +x.total; }
      });
      const filtrando = s || filtroPed.tipo || filtroPed.ent || gd !== null || gh !== null || vd !== null || vh !== null;
      const r = $('#pf-res', box); if (r) r.innerHTML = filtrando ? `Mostrando <b>${n}</b> de ${ventas.length} · ${money0(tot)}` : '';
      const lb = $('#pf-limpiar', box); if (lb) lb.hidden = !filtrando;
    };
    // un clic: quita todos los filtros y el texto del buscador
    $('#pf-limpiar', box)?.addEventListener('click', () => {
      Object.keys(filtroPed).forEach((k) => { filtroPed[k] = ''; });
      ['#pbus', '#pf-tipo', '#pf-ent', '#pf-gdesde', '#pf-ghasta', '#pf-desde', '#pf-hasta'].forEach((sel) => { const el = $(sel, box); if (el) el.value = ''; });
      aplicarPed();
    });
    $('#pbus', box).addEventListener('input', aplicarPed);
    [['#pf-tipo', 'tipo'], ['#pf-ent', 'ent']].forEach(([sel, k]) => $(sel, box)?.addEventListener('change', (e) => { filtroPed[k] = e.target.value; aplicarPed(); }));
    [['#pf-gdesde', 'gdesde'], ['#pf-ghasta', 'ghasta'], ['#pf-desde', 'desde'], ['#pf-hasta', 'hasta']].forEach(([sel, k]) => $(sel, box)?.addEventListener('input', (e) => { filtroPed[k] = e.target.value.trim(); aplicarPed(); }));
    aplicarPed();
    $$('[data-ver]', box).forEach((b) => b.addEventListener('click', () => {
      const x = ventas.find((y) => y.id === +b.dataset.ver);
      modal(`<h2>Pedido ${folio(x.id)}</h2>${ventaHTML(x, admin)}`, true);
      bindVerificar(dlg, () => { dlg.close(); cargarTodo(); });
      bindAnular(dlg, cargarTodo);
      bindCambiarPago(dlg, ventas, admin, cargarTodo);
    }));
    bindVerificar(box, cargarTodo);
    bindAnular(box, cargarTodo);
    bindCambiarPago(box, ventas, admin, cargarTodo);
    bindEnvio(box, envios, () => pintarPedidos(leer()));
  }

  /* ---------- desempeño (admin) ---------- */
  function pintarDesemp(r) {
    const box = $('#desemp', v);
    if (!box) return;
    const top = panel.filter((p) => +p.total > 0)[0];
    box.innerHTML = `<div class="card"><div class="card-head"><h2>¿Cómo van? <span class="muted small">${esc(r.etiqueta)}</span></h2></div>
      <div class="cmp">${panel.map((p) => `<div class="cmp-i ${top && p.vendedor_id === top.vendedor_id ? 'lider' : ''}">
        ${top && p.vendedor_id === top.vendedor_id ? '<span class="corona" title="Vende más">👑</span>' : ''}
        <span class="cmp-ava">${avatar(p)}</span><b>${esc(p.nombre)}</b>
        <div class="cmp-n">${money0(p.total)}</div><div class="small muted">${p.num} venta${p.num == 1 ? '' : 's'} · ${fnum(p.piezas)} pz</div>
        ${barra2(p.efectivo, p.transferencia, 'Ef.', 'Tr.')}
        <div class="cmp-r"><span>Trae efectivo</span><b>${money0(p.en_poder)}</b></div>
        <div class="cmp-r"><span>Transf. por verificar</span><b>${money0(p.transf_pendiente)}</b></div>
        <div class="cmp-r"><span>Comisión</span><b>${money0(p.comision)}</b></div>
        <div class="cmp-r"><span>🎁 Extras</span><b>${+p.extra ? `${money0(p.extra)} <span class="muted small">(${p.extra_num})</span>` : '—'}</b></div>
        ${+p.comision_pendiente ? `<div class="cmp-r"><span>Le debemos</span><b style="color:var(--warn)">${money0(p.comision_pendiente)}</b></div>` : ''}
        <div class="cmp-r"><span>Top</span><b>${p.top ? esc(p.top.descripcion) : '—'}</b></div>
        <div class="cmp-r"><span>Le quedan</span><b>${fnum(p.inventario)} pz</b></div>
      </div>`).join('')}</div></div>`;
  }

  function pintarInventario() {
    const nombre = vend().nombre;
    $('#invsum', v).textContent = `${fnum(inv.reduce((s, i) => s + i.piezas, 0))} piezas · ${money0(inv.reduce((s, i) => s + +i.valor_publico, 0))} al público`;
    const box = $('#invbody', v);
    box.innerHTML = tablaInventario(inv, { admin, devolver: admin });
    bindDevolver(box, vendId, nombre, cargarTodo);
  }

  let cargaN = 0;
  /* ---------- solicitar producto: recomendaciones de restock ----------
     Con las ventas de las últimas 4 semanas: cuánto vende de cada presentación entre semana (lun–jue) y en fin de
     semana (vie–dom, cuando más se vende), para cuántos días le alcanza lo que trae y cuánto conviene pedir para
     cubrir los próximos 7 días (con 20 % de colchón y descontando lo que ya pidió). */
  async function pintarSolicitar(yo) {
    const box = $('#solic', v);
    if (!box) return;
    const id = vendId, hoy = diaMX(), VENT = 28;
    const [ventas, pend] = await Promise.all([
      API.rpc('ventas_de', { p_desde: isoMX(masDias(hoy, -VENT)), p_hasta: isoMX(masDias(hoy, 1)), p_vendedor: admin ? id : null, p_pendientes: false }).catch(() => []),
      API.rpc('solicitudes_lista').catch(() => []),
    ]);
    if (yo !== cargaN || id !== vendId) return;
    const dow = (d) => new Date(d + 'T12:00:00Z').getUTCDay();          // 0 domingo … 6 sábado
    const esFinde = (d) => [5, 6, 0].includes(dow(d));
    let nFinde = 0, nSemana = 0;
    for (let i = 1; i <= VENT; i++) (esFinde(masDias(hoy, -i)) ? nFinde++ : nSemana++);
    const vtasDe = {}; // presentacion_id -> { finde, semana }
    ventas.filter((x) => !x.anulada && diaMX(x.fecha) < hoy).forEach((x) => (x.items || []).forEach((it) => {
      const g = vtasDe[it.presentacion_id] ||= { finde: 0, semana: 0 };
      g[esFinde(diaMX(x.fecha)) ? 'finde' : 'semana'] += +it.piezas || 0;
    }));
    const pedidas = {};
    pend.filter((x) => x.vendedor_id === id).forEach((x) => { pedidas[x.presentacion_id] = (pedidas[x.presentacion_id] || 0) + x.piezas; });
    const tiene = {}; inv.forEach((i) => { tiene[i.presentacion_id] = +i.piezas || 0; });
    const pres = [...new Map(catalogo.map((o) => [o.presentacion_id, o])).values()];
    const prox = Array.from({ length: 7 }, (_, i) => masDias(hoy, i));
    const filas = pres.map((o) => {
      const vtas = vtasDe[o.presentacion_id] || { finde: 0, semana: 0 };
      const rf = nFinde ? vtas.finde / nFinde : 0, rs = nSemana ? vtas.semana / nSemana : 0;
      const q = tiene[o.presentacion_id] || 0, ya = pedidas[o.presentacion_id] || 0;
      const nec7 = prox.reduce((t, d) => t + (esFinde(d) ? rf : rs), 0);
      let alcanza = 0, resto = q;
      if (rf + rs > 0) { while (alcanza < 30) { const d = masDias(hoy, alcanza); const r = esFinde(d) ? rf : rs; if (resto < r) break; resto -= r; alcanza++; } }
      const pedir = Math.max(0, Math.ceil(nec7 * 1.2 - q - ya));
      const finde = prox.slice(0, Math.max(alcanza, 1)).some(esFinde) || prox.slice(0, 3).some(esFinde);
      const urg = !(rf + rs) ? 9 : alcanza < 2 ? 0 : alcanza < 4 ? 1 : pedir > 0 ? 2 : 3;
      return { o, q, ya, rf, rs, nec7, alcanza, pedir, urg, finde };
    }).filter((f) => f.rf + f.rs > 0 || f.q > 0).sort((a, b) => a.urg - b.urg || b.pedir - a.pedir);
    const d0 = dow(hoy), diasF = [5, 6, 0].includes(d0) ? 0 : (5 - d0 + 7) % 7;
    const intro = diasF === 0 ? '🔥 <b>Es fin de semana</b>: es cuando más se vende. Revisa que no te falte nada para hoy y mañana.'
      : diasF <= 2 ? `📅 <b>En ${diasF === 1 ? '1 día' : `${diasF} días`} empieza el fin de semana</b> (vie–dom), cuando más se vende. Buen momento para pedir.`
      : '📅 Entre semana se vende menos: pide con calma lo que te falte para el próximo fin de semana.';
    const urgTxt = (f) => !(f.rf + f.rs) ? '<span class="muted">sin ventas recientes</span>'
      : f.alcanza >= 30 ? '<span style="color:var(--ok)">más de un mes</span>'
      : `<span style="color:${f.urg === 0 ? 'var(--err)' : f.urg === 1 ? 'var(--warn)' : 'inherit'}">${f.alcanza === 0 ? 'se acaba hoy' : f.alcanza === 1 ? '1 día' : `${f.alcanza} días`}</span>`;
    const quien = admin ? esc(vend().nombre) : 'tú';
    const puedePedir = !admin || ME?.rol === 'vendedor';
    const accion = (f) => !f.pedir ? '<span class="small muted">✓ Bien</span>'
      : puedePedir ? `<button type="button" class="btn btn-sm btn-primary" data-sol="${f.o.presentacion_id}" data-pz="${f.pedir}">Pedir ${f.pedir} ›</button>`
      : `<a class="btn btn-sm btn-primary" href="#/entregar?v=${id}&sku=${encodeURIComponent(f.o.sku)}">Entregar ${f.pedir}</a>`;
    const recs = filas.filter((f) => f.pedir > 0);
    box.innerHTML = `<div class="card-head"><h2>📦 Solicitar producto</h2>${puedePedir ? '<a class="btn btn-sm" href="#/pedir">Pedido a mano</a>' : ''}</div>
      <div class="pp-aviso" style="margin-bottom:12px">${intro}</div>
      ${recs.length ? `<div class="small" style="margin-bottom:10px">🤖 <b>Recomendación para ${quien}:</b> ${recs.slice(0, 4).map((f) => `<b>${f.pedir} × ${esc(f.o.descripcion)}</b>`).join(', ')}${recs.length > 4 ? ` y ${recs.length - 4} más` : ''}. Alcanza para cubrir los próximos 7 días.${puedePedir ? ' Toca «Pedir» y elige cuántas: puedes pedir menos o más.' : ''}</div>`
        : '<div class="small" style="margin-bottom:10px">✓ Con lo que trae y lo que ya pidió, le alcanza para los próximos 7 días.</div>'}
      ${filas.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Producto</th><th class="num">Le quedan</th><th class="num">Vende al día</th><th>Le alcanza</th><th class="num">Sugerido</th><th></th></tr></thead><tbody>
        ${filas.map((f) => `<tr><td><b>${esc(f.o.descripcion)}</b>${f.ya ? `<div class="small muted">ya pidió ${f.ya}</div>` : ''}</td>
          <td class="num">${f.q}</td>
          <td class="num small">${fnum(f.rs, 1)} entre semana<br><b>${fnum(f.rf, 1)} vie–dom</b></td>
          <td>${urgTxt(f)}</td><td class="num"><b>${f.pedir || '—'}</b></td><td class="actions">${accion(f)}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">Todavía no hay ventas para calcular recomendaciones.</div>'}
      <div class="small muted" style="margin-top:8px">Se calcula con las ventas de las últimas 4 semanas, separando lun–jue de vie–dom, más 20 % de colchón.</div>
      <div class="hoja hoja-cat hoja-sol" id="hoja-sol" hidden role="dialog" aria-modal="true" aria-label="¿Cuántas pides?"><div class="hoja-panel"><div class="hoja-asa"></div><div id="hsol"></div></div></div>`;
    // «Pedir N» ya no manda lo sugerido de golpe (Rola, 22 dic): abre una hoja para decidir cuántas, con el sugerido
    // ya puesto, y muestra en vivo hasta qué día le alcanza con esa cantidad.
    const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
    const diasCon = (f, total) => { let n = 0, r = total; while (n < 30) { const d = masDias(hoy, n); const x = esFinde(d) ? f.rf : f.rs; if (r < x) break; r -= x; n++; } return n; };
    const abrirPedir = (f) => {
      const h = $('#hoja-sol', box), c = $('#hsol', box);
      const sug = f.pedir, tope = Math.max(sug * 3, sug + 20);
      let n = sug;
      c.innerHTML = `<div class="hoja-cab hc-cab"><div class="hc-t"><span class="cat-e">📦</span>Pedir producto</div>
          <button type="button" class="hoja-x" data-hoja-cerrar aria-label="Cerrar">✕</button></div>
        <div class="hoja-cuerpo hc-cant"><div class="hc-guia"><b>?</b> ¿Cuántas pides?</div>
          <div class="hc-sel"><span class="cat-e">☕</span><div><b>${esc(f.o.descripcion)}</b>
            <div class="muted small">te quedan ${f.q}${f.ya ? ` · ya pediste ${f.ya}` : ''} · la app sugiere <b>${sug}</b></div></div></div>
          <div class="hc-step"><button type="button" data-n="-1" aria-label="Una menos">−</button><output id="hs-n" aria-live="polite">${n}</output><button type="button" data-n="1" aria-label="Una más">+</button></div>
          <div class="hc-rapidos">${[...new Set([Math.ceil(sug / 4), Math.ceil(sug / 2), Math.ceil(sug * 3 / 4), sug].filter((x) => x > 0))]
            .map((x) => `<button type="button" class="chip" data-fijo="${x}">${x === sug ? `${x} · sugerido` : x}</button>`).join('')}</div>
          <div class="sol-dias" id="hs-dias" aria-hidden="true">${prox.map((d) => `<span class="${esFinde(d) ? 'fin' : ''}"><i></i><small>${DIAS[dow(d)]}</small></span>`).join('')}</div>
          <div class="hc-info small" id="hs-info"></div></div>
        <div class="hoja-pie"><button type="button" class="btn btn-primary btn-lg hp-ok" id="hs-ok">Pedir</button></div>`;
      const pinta = () => {
        const o2 = $('#hs-n', c); o2.textContent = n; o2.classList.toggle('bump', false); void o2.offsetWidth; o2.classList.add('bump');
        const dd = diasCon(f, f.q + f.ya + n);
        $$('#hs-dias span', c).forEach((x, i) => x.classList.toggle('ok', i < dd));
        $('#hs-info', c).innerHTML = n === 0 ? 'Elige al menos 1'
          : dd >= 7 ? `✓ Con ${n} te alcanza <b>toda la semana</b>${dd >= 30 ? ' y más' : ` (${dd} días)`}`
          : `Con ${n} te alcanza <b>${dd === 0 ? 'menos de un día' : dd === 1 ? 'hasta hoy' : `hasta el ${DIAS[dow(masDias(hoy, dd - 1))]} (${dd} días)`}</b>${n < sug ? ' · el sugerido cubre los 7 días' : ''}`;
        $('#hs-ok', c).textContent = n ? `Pedir ${n} ${n === 1 ? 'pieza' : 'piezas'}${n === sug ? '' : n < sug ? ` · ${sug - n} menos` : ` · ${n - sug} más`}` : 'Pedir';
        $('#hs-ok', c).disabled = n < 1;
        $('[data-n="-1"]', c).disabled = n <= 1; $('[data-n="1"]', c).disabled = n >= tope;
        $$('[data-fijo]', c).forEach((b) => b.classList.toggle('on', +b.dataset.fijo === n));
      };
      $$('[data-n]', c).forEach((b) => b.addEventListener('click', () => { n = Math.min(tope, Math.max(1, n + +b.dataset.n)); (+b.dataset.n > 0 ? FX.add : FX.quitar)?.(); pinta(); }));
      $$('[data-fijo]', c).forEach((b) => b.addEventListener('click', () => { n = +b.dataset.fijo; FX.tap(); pinta(); }));
      $('[data-hoja-cerrar]', c).onclick = () => Hoja.cerrar(h);
      $('#hs-ok', c).addEventListener('click', (e) => run(e.currentTarget, async () => {
        await API.rpc('crear_solicitud', { p_presentacion: f.o.presentacion_id, p_piezas: n,
          p_nota: n === sug ? 'Recomendado por la app' : `Recomendado por la app: sugería ${sug}, pidió ${n}` });
        Hoja.cerrar(h); FX.exito(); toast(`Pediste ${n} × ${f.o.descripcion}: le llega a producción`); pintarSolicitar(cargaN);
      }));
      pinta();
      Hoja.abrir(h);
    };
    $$('[data-sol]', box).forEach((b) => b.addEventListener('click', () => { FX.tap(); abrirPedir(filas.find((f) => f.o.presentacion_id === +b.dataset.sol)); }));
  }

  async function cargarTodo() {
    const yo = ++cargaN, id = vendId;
    const r = leer();
    const [inv2, panel2, perf2] = await Promise.all([
      API.rpc('inventario_de', { p_vendedor: admin ? id : null }),
      API.rpc('ventas_panel', { p_desde: r.desde, p_hasta: r.hasta }),
      API.rpc('mi_perfil').catch(() => perfil),
    ]);
    if (yo !== cargaN || id !== vendId) return; // ya se pidió otra cosa: esta respuesta es vieja
    inv = inv2; panel = panel2;
    promoHoy = perf2.dia_promo; // si cambia el día (domingo → lunes) el 3×2 se apaga solo
    if (admin) panel.forEach((p) => { const s = $(`[data-sub="${p.vendedor_id}"]`, v); if (s) s.textContent = `${money0(p.total)} · ${p.num} venta${p.num == 1 ? '' : 's'}`; });
    pintarNueva();
    pintarBotMios(yo).catch((e) => console.error(e));
    pintarLado(r);
    pintarDesemp(r);
    if (admin) pintarControlPaquetes($('#control-paq', v), r, { vigente: () => yo === cargaN }).catch((e) => console.error(e));
    pintarInventario();
    pintarSolicitar(yo).catch((e) => console.error(e));
    tableroVendedor($('#dash', v), { vendId, r, p: panel.find((x) => x.vendedor_id === vendId), inv, admin, recargar: cargarTodo, vigente: () => yo === cargaN }).catch((e) => console.error(e));
    if (admin) pintarDepositos($('#depos', v), () => pintarPedidos(leer())).catch((e) => console.error(e));
    await pintarPedidos(r);
  }

  $$('#avas .ava-pick', v).forEach((b) => b.addEventListener('click', (e) => {
    if (e.target.closest('[data-vender]')) { // botón «Vender»: abre la venta de ese vendedor
      irTab('vender');
      setTimeout(() => $('#nueva', v)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
    if (b.dataset.v === vendId) return;
    vendId = b.dataset.v; store.set('ventas.vend', vendId);
    cart = []; ajuste.valor = ''; tipo = 'local'; munId = null; metodo = ''; efMix = ''; extra = ''; extraAbierto = false;
    $$('#avas .ava-pick', v).forEach((x) => x.classList.toggle('on', x === b));
    cargarTodo();
  }));
  // ir al almacén desde la venta: guardar lo que se lleva para regresar al mismo punto
  $('#nueva', v)?.addEventListener('click', (e) => { if (e.target.closest('a[href*="volver=1"]')) guardarBorrador(); });
  leer = bindRango(v, () => cargarTodo());
  await cargarTodo();
};

/* =====================================================================
   MI PANEL (vendedor)
   ===================================================================== */
VIEWS['inicio'] = async (v) => {
  const now = new Date();
  const rh = rangoHoy();
  const [perfil, inv, ventas, panel, sols] = await Promise.all([
    API.rpc('mi_perfil'), API.rpc('inventario_de'),
    API.rpc('ventas_de', { p_desde: rh.desde, p_hasta: rh.hasta }),
    API.rpc('ventas_panel', { p_desde: rh.desde, p_hasta: rh.hasta }),
    API.rpc('solicitudes_lista'),
  ]);
  const t = totalesVentas(ventas);
  const p = panel[0] || {};
  const valor = inv.reduce((s, i) => s + +i.valor_publico, 0);
  v.innerHTML = `
    <div class="hola card"><span class="hola-ava">${avatar(perfil)}</span>
      <div><h1>¡Hola, ${esc(perfil.nombre)}!</h1><div class="muted">${hoyTxt()}</div></div>
      <a class="btn btn-primary btn-lg" href="#/ventas">+ Nueva venta</a></div>
    <div class="kpis">
      ${kpi('Vendí hoy', cuenta(t.total), `${t.num} venta${t.num == 1 ? '' : 's'} · ${fnum(t.piezas)} pz`, 'hl')}
      ${kpi('Mi comisión', cuenta(t.comision), +p.comision_pendiente ? `me deben ${money0(p.comision_pendiente)}${t.extra ? ' (con extras)' : ' de transferencias'}` : `${money0(perfil.comision_venta)} por venta · todo pagado ✓`, +p.comision_pendiente ? 'warn' : '')}
      ${kpi('Efectivo que traigo', cuenta(p.en_poder || 0), 'ya sin mi comisión · hasta depositarlo al banco')}
      ${kpi('Transferencias', cuenta(t.transferencia), t.pendiente ? `${money0(t.pendiente)} por verificar` : 'todo verificado')}
    </div>
    ${+p.comision_pendiente ? `<div class="card pp-vend"><div><b>🎁 Te debemos ${money0(p.comision_pendiente)} de comisiones y extras</b>
      <div class="small muted">Son comisiones de ventas por transferencia y extras (propinas) que cayeron al banco. Puedes tomarlas del efectivo que traes${+p.en_poder > 0 ? ` (traes ${money0(p.en_poder)})` : ''}, o te las pagan del banco.</div></div>
      ${+p.en_poder > 0 ? `<button class="btn btn-primary" id="tomar">Tomar ${money0(Math.min(+p.comision_pendiente, +p.en_poder))} de mi efectivo</button>` : ''}</div>` : ''}
    ${+p.en_poder > 0 ? `<div class="card pp-vend"><div><b>🏧 ¿Ya depositaste tu efectivo?</b>
      <div class="small muted">Traes ${money0(p.en_poder)} de la empresa. Avísale a Luis con la foto del comprobante y él lo confirma contra el banco.</div></div>
      <button class="btn btn-primary" id="midep">Ya deposité</button></div>` : ''}
    ${sols.length ? `<div class="alert alert-warn">Tienes ${sols.length} ${sols.length === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'} con producción · <a href="#/pedir">ver</a></div>` : ''}
    <div id="dash"></div>
    <details class="card fold"><summary><h2 style="display:inline">Lo que traigo (tabla)</h2> <span class="muted small">Valor al público: <b>${money(valor)}</b></span></summary>
      ${tablaInventario(inv)}<div style="margin-top:10px"><a class="btn btn-sm" href="#/pedir">Pedir más</a></div></details>
    <div class="card"><div class="card-head"><h2>Mis ventas de hoy</h2></div>
      ${ventas.length ? ventas.map((x) => ventaHTML(x, false)).join('') : '<div class="empty">Aún no hay ventas hoy. ¡A vender! ☕</div>'}</div>`;
  bindCambiarPago(v, ventas, false, route);
  animarNumeros(v);
  tableroVendedor($('#dash', v), { vendId: perfil.id, r: rh, p: { ...p, nombre: perfil.nombre, usuario: perfil.usuario }, inv, admin: false, recargar: route }).catch((e) => console.error(e));
  $('#midep', v)?.addEventListener('click', () => window.avisarMiDeposito(p.en_poder, route));
  $('#tomar', v)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const m = Math.min(+p.comision_pendiente, +p.en_poder);
    if (!(await confirmar('Tomar mi comisión', `Tomas ${money0(m)} del efectivo que traes como pago de tus comisiones y extras. Ya no se te deberán.`, 'Tomar'))) return;
    await run(btn, async () => { await API.rpc('tomar_comision', { p_monto: m }); FX.caja(); toast('Listo, comisión cobrada'); route(); });
  });
};

/* ---------- pedir producto (vendedor) ---------- */
VIEWS['pedir'] = async (v) => {
  const [catalogo, pend, todas] = await Promise.all([API.rpc('catalogo_venta'), API.rpc('solicitudes_lista'), API.rpc('solicitudes_lista', { p_estado: null })]);
  const pres = [];
  catalogo.forEach((o) => { if (!pres.some((p) => p.presentacion_id === o.presentacion_id)) pres.push(o); });
  const grupos = {};
  pres.forEach((o) => (grupos[o.producto] ||= []).push(o));
  const hist = todas.filter((s) => s.estado !== 'pendiente');
  v.innerHTML = `<div class="page-head"><h1>Pedir producto</h1></div>
    <form class="card" id="fped">
      <div class="muted" style="margin-bottom:14px">Avisa a producción qué te hace falta. Te lo preparan y te llega a tu inventario.</div>
      <div class="row">
        <label class="field"><span>Producto</span><select name="p" required><option value="">Elige…</option>
          ${Object.entries(grupos).map(([g, ops]) => `<optgroup label="${esc(g)}">${ops.map((o) => `<option value="${o.presentacion_id}">${esc(o.descripcion)}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label class="field"><span>Piezas</span><input name="n" type="number" min="1" step="1" required inputmode="numeric"></label>
      </div>
      <label class="field" style="margin-top:12px"><span>Nota (opcional)</span><input name="nota" placeholder="Ej. lo necesito para el viernes"></label>
      <button class="btn btn-primary" style="margin-top:14px">Enviar solicitud</button>
    </form>
    <div class="card"><h2>Pendientes</h2>${pend.length ? `<div class="tbl-wrap"><table class="tbl"><tbody>
      ${pend.map((s) => `<tr><td><b>${esc(s.descripcion)}</b><div class="small muted">${fecha(s.fecha)}${s.nota ? ' · ' + esc(s.nota) : ''}</div></td><td class="num">${s.piezas} pz</td>
        <td class="actions"><button class="btn btn-sm btn-danger" data-cancel="${s.id}">Cancelar</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">No tienes solicitudes pendientes</div>'}</div>
    ${hist.length ? `<div class="card"><h2>Últimos 30 días</h2><div class="tbl-wrap"><table class="tbl"><tbody>
      ${hist.map((s) => `<tr><td>${esc(s.descripcion)}<div class="small muted">${fecha(s.fecha)}</div></td><td class="num">${s.piezas} pz</td>
        <td><span class="badge ${s.estado === 'atendida' ? 'b-ok' : 'b-err'}">${s.estado === 'atendida' ? 'Atendida' : 'Cancelada'}</span></td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  $('#fped', v).addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    await run($('button', f), async () => {
      await API.rpc('crear_solicitud', { p_presentacion: +f.p.value, p_piezas: +f.n.value, p_nota: f.nota.value || null });
      FX.exito(); toast('Solicitud enviada a producción'); route();
    });
  });
  $$('[data-cancel]', v).forEach((b) => b.addEventListener('click', async () => {
    await run(b, async () => { await API.rpc('cambiar_solicitud', { p_id: +b.dataset.cancel, p_estado: 'cancelada' }); toast('Solicitud cancelada'); route(); });
  }));
};

/* =====================================================================
   TABLERO DEL VENDEDOR — efectivo, stock, transferencias (con foquito),
   depósitos, recargas de producción y cuándo vende más
   ===================================================================== */
const DIAS_SEM = ['', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const horaTxt = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
async function tableroVendedor(box, { vendId, r, p, inv, admin, recargar, vigente = () => true }) {
  if (!box || !p) return;
  const d = await API.rpc('vendedor_dashboard', { p_desde: r.desde, p_hasta: r.hasta, p_vendedor: vendId });
  if (!vigente()) return;
  const per = r.hoy ? 'hoy' : r.etiqueta.toLowerCase();
  const tr = d.transferencias, dep = d.depositos;
  const trPend = tr.filter((x) => !x.verificada);
  const trTot = tr.reduce((s, x) => s + (+x.pago_transfer || 0) + (+x.extra || 0), 0);
  const depTot = dep.reduce((s, x) => s + +x.monto, 0);
  const ticket = p.num ? p.total / p.num : 0;
  const stock = inv.filter((i) => i.piezas > 0);
  const stockPz = stock.reduce((s, i) => s + i.piezas, 0);
  const stockVal = stock.reduce((s, i) => s + +i.valor_publico, 0);
  // hora pico (últimos 30 días)
  const horas = d.por_hora.filter((x) => x.h >= 7 && x.h <= 22);
  const maxH = Math.max(1, ...horas.map((x) => x.num));
  const pico = d.por_hora.reduce((a, x) => (x.num > a.num ? x : a), { num: 0 });
  const mejorDia = d.por_dia.reduce((a, x) => (x.num > a.num ? x : a), { num: 0 });
  const maxS = Math.max(1, ...d.serie.map((x) => +x.total));
  const ICO = CAT_ICO;
  const quien = admin ? p.nombre : 'Tú';
  box.innerHTML = `<div class="card dash">
    <div class="card-head"><h2><span class="dash-ava">${avatar(p)}</span> Tablero de ${esc(p.nombre)} <span class="muted small">· ${esc(r.etiqueta)}</span></h2>
      ${admin ? `<div class="inline"><a class="btn btn-sm" href="#/entregar?v=${vendId}">📦 Recargar</a>${+p.en_poder > 0 ? `<a class="btn btn-sm" href="#/caja?op=deposito&v=${vendId}">🏧 Depósito</a>` : ''}${+p.comision_pendiente ? `<a class="btn btn-sm btn-primary" href="#/caja?op=pago_comision&v=${vendId}">🎁 Pagar comisión</a>` : ''}</div>` : ''}</div>
    <div class="dk">
      <div class="dk-i dk-ef"><span class="dk-e">💵</span><span class="dk-l">Efectivo que ${admin ? 'trae' : 'traigo'}</span><b>${money0(p.en_poder)}</b><span class="dk-s">cobros en efectivo, ya sin comisión</span></div>
      <div class="dk-i"><span class="dk-e">📦</span><span class="dk-l">Stock en mano</span><b>${fnum(stockPz)} pz</b><span class="dk-s">vale ${money0(stockVal)} al público</span></div>
      <div class="dk-i ${trPend.length ? 'warn' : ''}"><span class="dk-e">🔁</span><span class="dk-l">Transferencias ${esc(per)}</span><b>${money0(trTot)}</b><span class="dk-s">${tr.length} ${tr.length === 1 ? 'venta' : 'ventas'}${trPend.length ? ` · <span class="foco foco-am"></span> ${trPend.length} por verificar` : tr.length ? ' · <span class="foco foco-ok"></span> verificadas' : ''}</span></div>
      <div class="dk-i"><span class="dk-e">🏧</span><span class="dk-l">Depósitos ${esc(per)}</span><b>${money0(depTot)}</b><span class="dk-s">${dep.length} al banco de su efectivo</span></div>
      <div class="dk-i ${+p.comision_pendiente ? 'warn' : ''}"><span class="dk-e">🎁</span><span class="dk-l">Comisión ${esc(per)}</span><b>${money0(p.comision)}</b><span class="dk-s">${+p.comision_pendiente ? `${admin ? 'le debemos' : 'me deben'} ${money0(p.comision_pendiente)}` : 'todo pagado ✓'}${+d.comision_tomada ? ` · tomó ${money0(d.comision_tomada)} del efectivo` : ''}</span></div>
      <div class="dk-i"><span class="dk-e">🧾</span><span class="dk-l">Ventas ${esc(per)}</span><b>${p.num}</b><span class="dk-s">${fnum(p.piezas)} pz · ticket promedio ${money0(ticket)}</span></div>
    </div>
    <div class="dash-g">
      <div class="dash-b"><div class="dash-t">📦 Lo que ${admin ? 'trae' : 'traigo'} ahora</div>
        ${stock.length ? `<div class="mstk">${stock.map((i) => `<div class="mstk-i stk-${i.categoria || 'cafe'}"><span class="mstk-e">${ICO[i.categoria] || '☕'}</span><b>${i.piezas}</b><span class="mstk-s">${esc(i.sku)}</span><span class="mstk-p">${esc(i.presentacion)}</span><span class="mstk-v">${money0(i.valor_publico)}</span></div>`).join('')}</div>`
          : `<div class="empty">Sin piezas. ${admin ? 'Recárgale producto.' : 'Pide producto.'}</div>`}
        ${d.recargas.length ? `<div class="dash-t" style="margin-top:14px">🚚 Recargas de producción</div><div class="rec">${d.recargas.slice(0, 5).map((x) => `<div class="rec-i"><span class="rec-f">${fecha(x.fecha)}</span><span>${esc(x.detalle || x.sku)}</span><b>${x.piezas} pz</b></div>`).join('')}</div>` : ''}
      </div>
      <div class="dash-b"><div class="dash-t">⏰ ¿Cuándo vende más? <span class="muted small">últimos 30 días</span></div>
        ${pico.num ? `<div class="pico"><b>Hora pico: ${horaTxt(pico.h)}</b> · ${pico.num} ventas${mejorDia.num ? ` · mejor día: <b>${DIAS_SEM[mejorDia.d]}</b>` : ''}</div>` : '<div class="small muted">Aún no hay suficientes ventas para ver un patrón.</div>'}
        <div class="hbars">${horas.map((x) => `<div class="hb ${x.h === pico.h && pico.num ? 'top' : ''}" title="${horaTxt(x.h)}: ${x.num} ventas · ${money0(x.total)}"><i style="height:${(x.num / maxH) * 100}%"></i><span>${x.h % 3 === 0 ? horaTxt(x.h).replace(' ', '') : ''}</span></div>`).join('')}</div>
        <div class="dash-t" style="margin-top:14px">📈 Últimos 14 días</div>
        <div class="sbars">${d.serie.map((x, k) => `<div class="sb ${k === d.serie.length - 1 ? 'hoy' : ''}" title="${x.dia}: ${money0(x.total)} · ${x.num} ventas"><i style="height:${(+x.total / maxS) * 100}%"></i></div>`).join('')}</div>
      </div>
      <div class="dash-b"><div class="dash-t">🔁 Transferencias ${esc(per)} <span class="muted small">${admin ? 'enciende el foco cuando la veas en tu banca móvil' : 'el foco se pone verde cuando el admin la confirma'}</span></div>
        ${tr.length ? `<div class="trl">${tr.map((x) => `<div class="tr-i ${x.verificada ? 'ok' : 'pend'}">
          <span class="foco ${x.verificada ? 'foco-ok' : 'foco-am'}" title="${x.verificada ? 'Verificada en el banco' : 'Por verificar'}"></span>
          <div><b>${esc(x.cliente)}</b><div class="small muted">${folio(x.id)} · ${r.hoy ? hora(x.fecha) : fecha(x.fecha)}${x.tipo === 'paqueteria' ? ` · 📦 ${x.municipio ? esc(x.municipio) : 'paquetería'}` : ''}${x.referencia ? ` · ref ${esc(x.referencia)}` : ''}</div></div>
          <b>${money0((+x.pago_transfer || 0) + (+x.extra || 0))}${x.metodo === 'mixto' ? ' <span class="badge b-brand">mixto</span>' : ''}${+x.extra ? ` <span class="badge b-extra">+${money0(x.extra)} extra</span>` : ''}</b>
          ${admin ? `<label class="sw" title="${x.verificada ? 'Verificada' : 'Marcar verificada'}"><input type="checkbox" data-verif="${x.id}" data-esp="${pagoTr(x)}" data-cli="${esc(x.cliente)}" ${x.verificada ? 'checked' : ''}><i></i></label>` : `<span class="small ${x.verificada ? '' : 'warn-t'}">${x.verificada ? 'verificada' : 'por verificar'}</span>`}
        </div>`).join('')}</div>` : `<div class="empty">Sin transferencias ${esc(per)}</div>`}
      </div>
      <div class="dash-b"><div class="dash-t">🏧 Depósitos al banco ${esc(per)} <span class="muted small">retiro de caja de su efectivo</span></div>
        ${dep.length ? `<div class="rec">${dep.map((x) => `<div class="rec-i"><span class="rec-f">${r.hoy ? hora(x.fecha) : fecha(x.fecha)}</span><span>${esc(x.concepto || 'Depósito')}</span><b>${money0(x.monto)}</b></div>`).join('')}</div>` : `<div class="empty">${quien === 'Tú' ? 'No has' : 'No ha'} depositado ${esc(per)}${+p.en_poder > 0 ? ` · ${admin ? 'trae' : 'traes'} ${money0(p.en_poder)}` : ''}</div>`}
        ${p.ultima_entrega ? `<div class="dash-t" style="margin-top:14px">🎯 Última recarga</div>
          <div class="bar bar-lg"><i style="width:${p.ultima_entrega.piezas ? Math.min(100, (p.ultima_entrega.vendidas / p.ultima_entrega.piezas) * 100) : 0}%"></i></div>
          <div class="small muted">${fecha(p.ultima_entrega.fecha)} · vendió ${fnum(p.ultima_entrega.vendidas)} de ${fnum(p.ultima_entrega.piezas)} piezas</div>` : ''}
      </div>
    </div></div>`;
  animarNumeros(box);
  bindVerificar(box, recargar);
}
