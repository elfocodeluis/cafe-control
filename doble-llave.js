// Doble llave: botón para decisiones críticas que solo se ejecutan cuando firman los DOS administradores.
// Un anillo partido en dos (V / L). Cada quien enciende su mitad desde su app; no pasa nada hasta que firma el otro.
// Con la segunda firma el anillo se completa (animación + sonido) y la base ejecuta la acción en la misma transacción
// (doble_llave_firmar, migración 20261211_2100). Para usarlo en otra sección:
//   const el = DobleLlave.crear({ accion, clave, params, resumen, etiqueta, pendiente, validar, alHecho, firmar });
//   (firmar: opcional, async (params) => decisión; para las acciones que se PROPONEN con su propia función, p. ej. proponer_gasto)
//   contenedor.append(el);
// y agregar la acción en _doble_clave / _doble_validar / _doble_ejecutar de la base.
(function () {
  const ESPERA_MS = 5000;
  // V a la izquierda, L a la derecha (como lo pidió Luis: «V/L»). Cualquier otro admin toma su inicial.
  const esV = (a) => /mclov|vicente/i.test(`${a.usuario || ''} ${a.nombre || ''}`);
  const corto = (a) => (esV(a) ? 'Vicente' : String(a.nombre || '').split(' (')[0]);
  const ini = (a) => (esV(a) ? 'V' : String(a.nombre || '?').trim()[0].toUpperCase());
  const ordenar = (admins) => admins.slice().sort((a, b) => (esV(b) ? 1 : 0) - (esV(a) ? 1 : 0));
  const COLOR = (a) => (esV(a) ? '#ff3fd8' : '#8f6bff');

  let admins0 = null;
  const vivas = new Map();   // varios anillos en pantalla comparten la misma consulta (1.5 s)
  function lista(accion) {
    const k = accion || '*', v = vivas.get(k);
    if (v && Date.now() - v.t < 1500) return v.p;
    const p = API.rpc('doble_llave_lista', accion ? { p_accion: accion } : {}).then((r) => { admins0 = r.admins; return r; });
    p.catch(() => vivas.delete(k));
    vivas.set(k, { t: Date.now(), p });
    return p;
  }

  function crear({ accion, clave, params = {}, resumen, etiqueta = 'Doble llave', pendiente = null, admins = admins0 || [], validar, alHecho, firmar, alDesaparecer }) {
    let estado = pendiente, sondeo = null, ocupado = false;
    const el = document.createElement('div');
    el.className = 'dll';
    el.innerHTML = `<button type="button" class="dll-btn" aria-live="polite">
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="dll-pista" cx="50" cy="50" r="43"/>
          <path class="dll-arco" data-i="0" d="M50 7 A43 43 0 0 0 50 93"/><path class="dll-arco" data-i="1" d="M50 7 A43 43 0 0 1 50 93"/></svg>
        <span class="dll-ini"><b data-i="0"></b><i></i><b data-i="1"></b></span>
      </button>
      <div class="dll-txt"><strong>${esc(etiqueta)}</strong><small data-msg></small></div>`;
    const btn = $('.dll-btn', el), msg = $('[data-msg]', el);

    function pintar() {
      const ad = ordenar(estado?.admins || admins.map((a) => ({ ...a, firmo: false })));
      ad.slice(0, 2).forEach((a, i) => {
        const arco = $(`.dll-arco[data-i="${i}"]`, el), letra = $(`.dll-ini b[data-i="${i}"]`, el);
        arco.style.setProperty('--c', COLOR(a)); letra.style.setProperty('--c', COLOR(a));
        letra.textContent = ini(a);
        arco.classList.toggle('on', !!a.firmo); letra.classList.toggle('on', !!a.firmo);
      });
      const firmaron = ad.filter((a) => a.firmo), faltan = ad.filter((a) => !a.firmo);
      const yo = ad.find((a) => a.id === ME?.id);
      el.dataset.n = firmaron.length;
      el.classList.toggle('mia', !!yo?.firmo);
      if (estado?.estado === 'ejecutado') msg.textContent = `Firmaron ${ad.map(corto).join(' y ')} · hecho`;
      else if (!firmaron.length) msg.textContent = 'Toca para poner tu firma. Se hace cuando firmen los dos.';
      else if (yo?.firmo) msg.textContent = `Ya firmaste · falta ${faltan.map(corto).join(' y ')} (toca para quitar tu firma)`;
      else msg.textContent = `${firmaron.map(corto).join(' y ')} ya firmó${estado?.params?.motivo ? ` · «${estado.params.motivo}»` : ''} · falta tu firma`;
      if (estado?.params?.regla && estado.estado === 'pendiente') msg.textContent = `⚠ Fuera de regla: ${estado.params.regla}. ` + msg.textContent;
      el.classList.toggle('fuera', !!(estado?.params?.regla && estado.estado === 'pendiente'));
      btn.setAttribute('aria-label', `${etiqueta}: ${msg.textContent}`);
    }

    // La otra pantalla: mientras haya una firma esperando, revisa cada 5 s si ya firmó el otro.
    function esperar() {
      clearTimeout(sondeo);
      if (!estado || estado.estado !== 'pendiente') return;
      sondeo = setTimeout(async () => {
        if (!el.isConnected) return;
        const r = await lista(accion).catch(() => null);
        const x = r?.lista.find((d) => d.id === estado.id);
        if (x && x.estado === 'ejecutado') { estado = x; completar(); return; }
        if (x) { const antes = el.dataset.n; estado = x; pintar(); if (el.dataset.n !== antes) FX.llaveMedia?.(); }
        else if (!x) { estado = null; pintar(); alDesaparecer?.(); return; }   // la cancelaron (p. ej. «No lo apruebo»)
        esperar();
      }, ESPERA_MS);
    }

    function completar() {
      clearTimeout(sondeo);
      pintar();
      el.classList.add('lista');
      FX.llaveCompleta?.();
      navigator.vibrate?.([18, 60, 30, 40, 70]);
      setTimeout(() => alHecho?.(estado), 1300);
    }

    btn.addEventListener('click', async () => {
      if (ocupado || estado?.estado === 'ejecutado') return;
      const yo = estado?.admins?.find((a) => a.id === ME?.id);
      ocupado = true; btn.classList.add('cargando');
      try {
        if (yo?.firmo) {
          if (!confirm('¿Quitar tu firma? La decisión queda sin hacer.')) return;
          estado = await API.rpc('doble_llave_retirar', { p_id: estado.id });
          FX.quitar();
          if (estado.estado === 'cancelado') estado = null;
          pintar(); esperar();
          return;
        }
        const extra = validar ? validar() : {};
        if (extra === false) return;
        const p = { ...params, ...(extra || {}) };
        estado = !estado && firmar ? await firmar(p) : await API.rpc('doble_llave_firmar', { p_accion: accion, p_params: estado?.params || p, p_resumen: resumen });
        if (estado.estado === 'ejecutado') { completar(); return; }
        pintar();
        el.classList.add('pulso'); setTimeout(() => el.classList.remove('pulso'), 700);
        FX.llaveMedia?.(); navigator.vibrate?.(20);
        esperar();
      } catch (e) { FX.error(); toast(e.message, true); }
      finally { ocupado = false; btn.classList.remove('cargando'); }
    });

    pintar(); esperar();
    return el;
  }

  // «Confirmar venta» de un pedido del bot falló porque el cliente pagó menos que el catálogo (p. ej. el bot no cobró
  // el envío): ofrece pedir el descuento con doble llave (pedido_descuento_proponer, migración 20261211_2350).
  // Devuelve true si ya se encargó del aviso (propuso, ya estaba o el usuario regresó); false si el error es otro.
  async function descuentoPedido(id, motivo) {
    if (!/sumar[ií]a/.test(String(motivo || ''))) return false;
    const nota = await pedirTexto(`Pedido #${id}: el cliente pagó menos`,
      `${motivo}.\nSi el bot no cobró el envío o se le hizo un descuento, pídelo con doble llave: la venta se registra sola cuando firmen los dos administradores (Caja y pagos → Esperando firma).`,
      'Motivo (opcional)', 'Pedir descuento 🔑', { opcional: true });
    if (nota === null) return true;
    try {
      const r = await API.rpc('pedido_descuento_proponer', { p_pedido: id, p_motivo: nota || null });
      FX.llaveMedia?.();
      toast(r.ya_estaba ? r.mensaje : `🔑 ${r.resumen?.split('. Al firmar')[0] || 'Descuento pedido'} · ${r.mensaje}`);
    } catch (e) { FX.error?.(); toast(e.message, true); }
    return true;
  }

  window.DobleLlave = { crear, lista, nombre: (n) => corto({ nombre: n }), descuentoPedido };
})();
