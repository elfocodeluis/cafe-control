// «¿Por qué no me deja?» (Luis, 17 dic 2026): cuando la base frena algo por una regla de dinero, en vez del aviso rojo
// de 6 segundos aparece una tarjeta pegada al botón que se tocó: qué pasó, POR QUÉ (con números reales del negocio)
// con una sola razón corta. La idea es que la regla se explique sola y nadie tenga que defenderla en persona.
// Cifras: promedios reales de los últimos 30 días (90 en revendedores), sacadas el 17 dic 2026. Si cambian mucho, actualízalas aquí.
// Cómo escribir una regla nueva: el mensaje de error de la base se compara con `re`; `x(m)` arma la tarjeta con lo que capturó.
(function () {
  // Cifras reales del negocio (17 dic 2026): venta local deja $444 después de producto y $100 de comisión; revendedor $273;
  // en 90 días se dejaron de cobrar ~$3,600 con descuentos a revendedores; los cafés que más salen, 330–430 g al día.
  const FIRMA = 'Cómo funciona';

  // Cada regla: re (mensaje de la base) → x(m) = { i: ícono, t: lo que no se puede (corto), r: la razón en una o dos frases }
  // Tono (Luis y Vicente, 17 dic): la regla, el número y la salida. Sin nombres y sin suponer que alguien hace trampa.
  const REGLAS = [
    { re: /envíos locales no llevan gasolina/i, x: () => ({ i: '⛽', t: 'En ventas locales no se paga gasolina',
      r: 'Ya llevan $100 de comisión para el traslado: pagar gasolina sería pagar dos veces el mismo viaje.' }) },
    { re: /se paga sola al cierre del día/i, x: () => ({ i: '⛽', t: 'Tu gasolina ya se paga sola',
      r: 'Al cierre se pagan $50 por paquete con guía. Meterla a mano la pagaría doble.' }) },
    { re: /hoy: el tope es (\$[\d,]+)/i, x: (m) => ({ i: '⛽', t: `Tope de gasolina de hoy: ${esc(m[1])}`,
      r: 'Son $50 por paquete con guía: el gasto crece solo cuando crecen los envíos.' }) },
    { re: /Mandados: el tope es (\$[\d,]+)/i, x: (m) => ({ i: '🚗', t: `Tope de mandados: ${esc(m[1])} por semana`,
      r: 'Es el tope de la semana (lunes a domingo). El lunes se libera solo.' }) },
    { re: /no (se pagan )?de (tu|la) bolsa/i, x: () => ({ i: '👛', t: 'Esto no se paga de tu bolsa',
      r: 'Se paga con dinero del negocio: así queda en el banco o en el efectivo y cuadra solo.' }) },
    { re: /ni tú ni Padawan traen efectivo/i, x: () => ({ i: '👛', t: 'Primero el efectivo del negocio',
      r: 'Primero se usa el efectivo del negocio que traes; así tu cuenta de efectivo cuadra.' }) },
    { re: /Precio de revendedor fijo para .+?: (\$[\d,]+(?:\.\d+)?)/, x: (m) => ({ i: '🔒', t: `Lo mínimo para revendedor: ${esc(m[1])}`,
      r: 'Ya es 25 % menos que el público. Debajo de eso la venta casi no deja ganancia.' }) },
    { re: /Ya no hay descuento extra/i, x: () => ({ i: '🔒', t: 'Sin descuento extra a revendedores',
      r: 'Su precio ya trae 25 % menos; un descuento encima se come la ganancia.' }) },
    { re: /Quedan (.+?) de este producto \((.+?)\)/, x: (m) => ({ i: '📦', t: `Quedan ${esc(m[1])} de ${esc(m[2])}: es para menudeo`,
      r: 'Es lo que se vende en unos 12 días, lo que tarda el surtido; se guarda para menudeo hasta que llegue más.' }) },
    { re: /Cupo de crédito: (.+?) ya respaldaría/, x: (m) => ({ i: '💳', t: `El cupo de crédito de ${esc(m[1])} está lleno`,
      r: 'Máximo $10,000 fiado por persona, para que siempre alcance para resurtir. Cobra algo y se libera.' }) },
    { re: /ya no se da por perdida/i, x: () => ({ i: '🫵', t: 'Un crédito no se da por perdido',
      r: 'Lo cubre quien lo autorizó, al precio que se dio (🫵 Me lo cargo).' }) },
    { re: /lo respalda (.+?): solo esa persona/i, x: (m) => ({ i: '🫵', t: `Solo ${esc(m[1])} puede cargárselo`,
      r: 'Quien autoriza un crédito es quien responde por él.' }) },
    { re: /Llegó surtido nuevo del proveedor/, x: () => ({ i: '✂️', t: 'Primero se firma el Corte de lote',
      r: 'El surtido nuevo se reparte cuando el lote anterior cierra en ceros. Las ventas siguen normales.' }) },
    { re: /Todavía no se puede hacer el corte: (.+)/, x: (m) => ({ i: '✂️', t: 'Al corte todavía le falta',
      r: esc(m[1].split('; ').join(' · ')) }) },
    { re: /ya no es proveedor del negocio/i, x: () => ({ i: '🏷️', t: 'Las compras van por proveedores',
      r: 'Las compras al negocio van por la lista de proveedores; lo de los socios va por utilidad o préstamo.' }) },
    { re: /Con este préstamo deberías \S+ \(tope (\S+)\)/, x: (m) => ({ i: '🤝', t: `El tope de préstamo es ${esc(m[1])}`,
      r: 'Es el tope para que siempre alcance para resurtir. Para más, se pide del banco con la firma del otro administrador.' }) },
    { re: /El descuento máximo para esta venta es de (\S+)/, x: (m) => ({ i: '🏷️', t: `Descuento máximo aquí: ${esc(m[1])}`,
      r: 'Más descuento haría que el negocio pague por vender.' }) },
    { re: /no permite descuento: la ganancia no alcanza/i, x: () => ({ i: '🏷️', t: 'Esta venta no alcanza para descuento',
      r: 'Después del producto y la comisión casi no le queda ganancia.' }) },
    { re: /hacen falta dos administradores activos/i, x: () => ({ i: '🔑', t: 'Esto necesita las dos firmas',
      r: 'Hoy no hay dos administradores activos. Queda pendiente hasta que haya dos.' }) },
    { re: /10 gastos esperando la otra firma/i, x: () => ({ i: '🔑', t: 'Ya hay 10 gastos esperando firma',
      r: 'El tope es 10 en espera. Se libera en cuanto se firme o rechace alguno.' }) },
    { re: /El banco se movió desde que se pidió el cuadre/i, x: () => ({ i: '🏦', t: 'El banco cambió: cuadra otra vez',
      r: 'Entró o salió dinero mientras esperaba firma. Pídelo otra vez con la cifra nueva.' }) },
    { re: /Cambiaron los pagos de su bolsa/i, x: () => ({ i: '👛', t: 'Cambiaron los pagos: pídelo otra vez',
      r: 'Se firma exactamente lo que se pidió; con el cambio, hay que pedirlo de nuevo.' }) },
    { re: /ya espera la firma del otro administrador/i, x: () => ({ i: '🔑', t: 'Eso ya espera firma',
      r: 'Ya está en «Esperando firma». Pedirlo dos veces podría pagarse dos veces.' }) },
    // blindaje de depósitos y proveedores (20261217_1500)
    { re: /no está en la lista de proveedores/i, x: () => ({ i: '🏷️', t: 'Proveedor nuevo: lo firman los dos',
      r: 'Proveedor nuevo: lo dan de alta los dos, como toda deuda del negocio.' }) },
    // revendedor = mayoreo de verdad (20261217_1600)
    { re: /Eso es menudeo/, x: () => ({ i: '🧺', t: 'Eso es menudeo, no mayoreo',
      r: 'Revendedor es desde 125 g de café o 5 accesorios. Lo chico va a precio público.' }) },
    { re: /Con descuento, escribe el teléfono/, x: () => ({ i: '📱', t: 'Con descuento, falta el teléfono',
      r: 'Cada descuento queda a nombre del cliente, en su historial.' }) },
    { re: /ya es de otro revendedor \((.+?)\)/, x: (m) => ({ i: '📱', t: 'Ese teléfono ya tiene revendedor',
      r: `Es de ${esc(m[1])}. Cada revendedor con su propio teléfono, para que su historial y su precio queden a su nombre.` }) },
    { re: /ya compró como cliente normal/, x: () => ({ i: '🔑', t: 'Cliente de menudeo: firman los dos',
      r: 'Ese teléfono ya compró a precio público. Para pasarlo a mayoreo, con la otra firma queda listo.' }) },
    { re: /revendedor.*(teléfono \(10 dígitos\)|10 dígitos)|necesita un teléfono de 10 dígitos/i, x: () => ({ i: '📱', t: 'El revendedor necesita su teléfono',
      r: 'Con su teléfono, su historial y su precio quedan a su nombre.' }) },
    { re: /Monto inválido|_finito/i, x: () => ({ i: '🔢', t: 'Ese monto no es válido',
      r: 'Escribe una cantidad normal en pesos, mayor que cero.' }) },
  ];

  // el último botón que se tocó: ahí se pega la tarjeta
  let boton = null, cuando = 0;
  const marcar = (e) => { const b = e.target.closest?.('button, [role=button], input[type=submit]'); if (b) { boton = b; cuando = Date.now(); } };
  document.addEventListener('pointerdown', marcar, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') marcar(e); }, true);

  let abierta = null;
  function cerrar() { if (!abierta) return; try { abierta.hidePopover?.(); } catch {} abierta.remove(); abierta = null; }

  function mostrar(msg) {
    let tarjeta = null;
    for (const r of REGLAS) { const m = String(msg).match(r.re); if (m) { tarjeta = r.x(m); break; } }
    if (!tarjeta) return false;
    cerrar();
    const el = document.createElement('div');
    el.className = 'porque';
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-label', tarjeta.t);
    // 🧭 con pasos (guias.js, 20 dic): «No puedes hacerlo así» + «Se hace así» y un botón que lleva al lugar correcto
    const guia = Array.isArray(tarjeta.pasos) && tarjeta.pasos.length;
    el.innerHTML = `<div class="porque-t"><span class="porque-i" aria-hidden="true">${tarjeta.i}</span><b>${esc(tarjeta.t)}</b></div>
      <p class="porque-r">${guia ? '<b class="porque-no">❌ No puedes hacerlo así:</b> ' : ''}${tarjeta.r}</p>
      ${guia ? `<div class="porque-pasos"><b class="porque-si">✅ Se hace así:</b><ol>${tarjeta.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div>` : ''}
      <div class="porque-f"><small>${guia ? (tarjeta.ir ? '' : '🧭 Se hace así') : `✦ ${esc(FIRMA)}`}</small>
        ${guia && tarjeta.ir ? `<button type="button" class="porque-ir">${esc(tarjeta.ir.texto)}</button>` : ''}
        <button type="button" class="porque-ok">Entendido</button></div>`;
    $('.porque-ok', el).onclick = cerrar;
    const irBtn = $('.porque-ir', el);
    if (irBtn) irBtn.onclick = () => { cerrar(); if (dlg.open) dlg.close(); window.Hoja?.cerrarTodas?.({ inmediato: true }); tarjeta.ir.hacer(); };
    const ancla = boton && boton.isConnected && Date.now() - cuando < 15000 ? boton : null;
    // dentro de la ventana abierta (si la hay) para que no quede inerte; con popover sube a la capa de arriba
    (dlg.open ? dlg : document.body).append(el);
    if ('popover' in HTMLElement.prototype) { el.popover = 'manual'; el.showPopover(); }
    // se acomoda debajo del botón (o arriba si no cabe); sin botón, abajo al centro
    const w = Math.min(330, innerWidth - 24);
    el.style.width = w + 'px';
    const h = el.offsetHeight;   // el alto ya con su ancho final
    if (ancla) {
      const r = ancla.getBoundingClientRect();
      const top = r.bottom + 10 + h < innerHeight ? r.bottom + 10 : Math.max(12, r.top - 10 - h);
      el.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
      el.style.top = top + 'px';
      ancla.classList.add('porque-ancla'); setTimeout(() => ancla.classList.remove('porque-ancla'), 1200);
    } else {
      el.style.left = (innerWidth - w) / 2 + 'px';
      el.style.top = Math.max(12, innerHeight - h - 24) + 'px';
    }
    abierta = el;
    if (window.FX) FX.error();
    setTimeout(() => $('.porque-ok', el)?.focus(), 50);
    return true;
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierta) cerrar(); });

  window.PorQue = { mostrar, cerrar, REGLAS };
})();
