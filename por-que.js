// «¿Por qué no me deja?» (Luis, 17 dic 2026): cuando la base frena algo por una regla de dinero, en vez del aviso rojo
// de 6 segundos aparece una tarjeta pegada al botón que se tocó: qué pasó, POR QUÉ (con números reales del negocio)
// y qué sí se puede hacer. La idea es que la regla se explique sola y nadie tenga que defenderla en persona.
// Cifras: promedios reales de los últimos 30 días (90 en revendedores), sacadas el 17 dic 2026. Si cambian mucho, actualízalas aquí.
// Cómo escribir una regla nueva: el mensaje de error de la base se compara con `re`; `x(m)` arma la tarjeta con lo que capturó.
(function () {
  const N = {
    local: 444, localTicket: 897, localVentas: 295, comision: 100,   // venta local: lo que le queda al negocio después del producto y la comisión
    paquete: 823,                                                    // venta por paquetería
    revendedor: 273, fuga90: 3600,                                   // venta a revendedor y lo que se dejó de cobrar en 90 días con descuentos de hasta 62 %
    gramosDia: '330 a 430', diasReserva: '12 a 15',                  // ritmo de los cafés que más se venden; lo que duran 5 kg
    surtido: 15000,
  };
  const FIRMA = 'Regla propuesta por Claude con las cifras reales del negocio (17 dic 2026). Aplica igual para todos los administradores, Luis incluido.';
  const $m = (n) => '$' + Math.round(n).toLocaleString('es-MX');

  // Cada regla: re (el mensaje de la base), y x(m) → { i: ícono, t: título, p: [por qué…], h: qué sí puedes hacer }
  const REGLAS = [
    { re: /envíos locales no llevan gasolina/i, x: () => ({ i: '⛽', t: 'En las ventas locales no se paga gasolina',
      p: [`Cada venta local ya paga <b>${$m(N.comision)} de comisión</b> a quien la entrega, y esa comisión es justo para cubrir el traslado. Si además se paga gasolina, el negocio paga <b>dos veces el mismo viaje</b>.`,
        `Una venta local deja en promedio <b>${$m(N.local)}</b> (ticket de ${$m(N.localTicket)} menos producto y comisión). $200 de gasolina se comerían el <b>45 %</b> de esa ganancia, y esa ganancia es la que se reparte entre los socios: también es la tuya.`],
      h: 'Si fue un encargo del negocio y no una entrega, usa 🚗 Mandado. La gasolina de paquetería se paga sola: $50 por paquete con guía.' }) },
    { re: /se paga sola al cierre del día/i, x: (m) => ({ i: '⛽', t: 'Tu gasolina ya se paga sola',
      p: ['Al cierre de cada día el sistema cuenta tus paquetes con guía y te paga su gasolina sin que la pidas.',
        'Si además la metes a mano, se pagaría <b>dos veces</b>. El pago automático te ahorra trámite y firmas.', esc(m[0])],
      h: 'Si el gasto fue un encargo del negocio, usa 🚗 Mandado.' }) },
    { re: /paquetes? hoy: el tope es/i, x: (m) => ({ i: '⛽', t: 'Llegaste al tope de gasolina de hoy',
      p: [esc(m.input.split(' (')[0]) + '.',
        `La gasolina va <b>por paquete con guía</b> ($50 cada uno), con un techo de $300 al día y $600 a la semana. Así el gasto crece solo cuando crecen las ventas que lo justifican.`,
        `Un paquete deja en promedio <b>${$m(N.paquete)}</b>, y $50 son el 6 %. Sin techo, un día con poca venta y mucha gasolina se come lo que dejaron varios días buenos.`],
      h: 'Si el viaje fue por otra cosa del negocio, va en 🚗 Mandado.' }) },
    { re: /Mandados: el tope es/i, x: (m) => ({ i: '🚗', t: 'Llegaste al tope de mandados de la semana',
      p: [esc(m.input) + '.', 'El tope semanal evita que los mandados se vuelvan una segunda gasolina sin control: un gasto chico repetido muchas veces termina siendo grande y nadie lo ve llegar.'],
      h: 'Si de verdad hace falta más esta semana, háblalo con el otro administrador: un gasto con doble firma siempre se puede proponer.' }) },
    { re: /no (se pagan )?de (tu|la) bolsa/i, x: () => ({ i: '👛', t: 'La gasolina y los mandados no se pagan de tu bolsa',
      p: ['Lo que sale de tu bolsa no se puede cotejar contra el banco ni contra la caja, y al devolvértelo después se saltaría el tope de gasolina.',
        'Con el dinero del negocio cada peso queda registrado una vez y cuadra solo.'],
      h: 'Elige banco o efectivo del negocio.' }) },
    { re: /ni tú ni Padawan traen efectivo/i, x: () => ({ i: '👛', t: 'Primero el efectivo del negocio que traes',
      p: ['Si traes efectivo del negocio y pagas de tu bolsa, ese efectivo se queda sin cuadrar y luego parece faltante.',
        'Usar primero lo del negocio mantiene tu cuenta limpia en el corte.'],
      h: 'Paga con el efectivo del negocio que traes (o entrégalo y luego paga de tu bolsa).' }) },
    { re: /Precio de revendedor fijo para (.+?): (\$[\d,]+(?:\.\d+)?)/, x: (m) => ({ i: '🔒', t: `El precio mínimo para revendedor es ${esc(m[2])}`,
      p: [`El precio de revendedor (<b>${esc(m[1])}</b>) ya lleva <b>25 % menos</b> que el precio al público y nunca baja de costo + 35 %. Por debajo de eso el negocio casi no gana.`,
        `Hoy una venta a revendedor deja en promedio <b>${$m(N.revendedor)}</b>, y una venta local <b>${$m(N.local)}</b>. Antes de este candado hubo descuentos de hasta 62 %: en 90 días se dejaron de cobrar cerca de <b>${$m(N.fuga90)}</b>.`,
        'Vender muy barato a un revendedor es venderle al que después le vende a nuestros mismos clientes.'],
      h: 'Puedes cobrar más que ese precio, nunca menos.' }) },
    { re: /Ya no hay descuento extra/i, x: () => ({ i: '🔒', t: 'El precio de revendedor ya trae su descuento',
      p: ['El precio de revendedor ya es <b>25 % menos</b> que el público. Un descuento encima es un descuento sobre otro, y ahí se fue la ganancia.',
        `En 90 días los descuentos extra se llevaron cerca de <b>${$m(N.fuga90)}</b>.`],
      h: 'Usa el precio fijo que aparece. Si el cliente lo vale, puedes cobrarle más, nunca menos.' }) },
    { re: /Quedan (.+?) de este producto \((.+?)\) y con esta venta quedarían (.+?):/, x: (m) => ({ i: '📦', t: 'Este producto se guarda para el menudeo',
      p: [`Quedan <b>${esc(m[1])}</b> de ${esc(m[2])}; con esta venta quedarían <b>${esc(m[3])}</b>.`,
        `Los cafés que más se venden salen a <b>${N.gramosDia} g al día</b>, así que 5 kg alcanzan para unos <b>${N.diasReserva} días</b> de menudeo, más o menos lo que tarda en llegar un surtido nuevo.`,
        `Si se lo lleva un revendedor ahora, en unos días él va a tener producto y el negocio no. Nuestros clientes de siempre le compran a él, y cada venta nos deja ${$m(N.revendedor)} en lugar de ${$m(N.local)}.`],
      h: 'Véndele de un producto que sobre, o espera al siguiente surtido.' }) },
    { re: /Cupo de crédito: (.+?) ya respaldaría (\S+) fiado y el tope es (\S+?) por/, x: (m) => ({ i: '💳', t: 'Se llenó el cupo de crédito',
      p: [`<b>${esc(m[1])}</b> ya respaldaría <b>${esc(m[2])}</b> fiado, y el cupo es de ${esc(m[3])} por administrador.`,
        `Cada peso fiado es producto que ya salió y dinero que todavía no entra. Con este cupo, lo fiado nunca pasa de lo que el negocio aguanta sin quedarse sin con qué resurtir (un surtido grande cuesta unos ${$m(N.surtido)}).`,
        'Además, quien respalda un crédito lo cubre si el cliente no paga, así que el cupo también te cuida a ti.'],
      h: 'Cobra algo de lo que ya respaldas (en Deudores) y el cupo se libera en ese momento.' }) },
    { re: /ya no se da por perdida/i, x: () => ({ i: '🫵', t: 'Este crédito lo cubre quien lo respaldó',
      p: ['Antes, un crédito perdido lo pagaba el negocio completo, y la próxima vez nadie fiaba con más cuidado.',
        'Ahora quien autoriza un crédito lo respalda: si el cliente no paga, lo cubre <b>al precio que se le dio</b> (no al costo) y pasa a su préstamo, que se paga con su utilidad. Así cada quien fía a quien de verdad conoce.'],
      h: 'Si tú lo respaldas, toca 🫵 Me lo cargo en Deudores.' }) },
    { re: /lo respalda (.+?): solo esa persona/i, x: (m) => ({ i: '🫵', t: `Este crédito lo respalda ${esc(m[1])}`,
      p: ['El que autorizó el crédito es quien responde por él. Si otra persona pudiera cargárselo, la responsabilidad se diluye y nadie cuida a quién se le fía.'],
      h: `Pídele a ${esc(m[1])} que cobre o que toque 🫵 Me lo cargo.` }) },
    { re: /Llegó surtido nuevo del proveedor \((\S+)/, x: (m) => ({ i: '✂️', t: 'Primero se firma el Corte de lote',
      p: [`Entraron <b>${esc(m[1])}</b> de surtido nuevo. Antes de repartirlo se cierra el lote anterior con las cuentas limpias: nadie debiendo, préstamos cortados y firmas al día.`,
        'Si se reparte antes, las deudas viejas se mezclan con el producto nuevo y ya no se sabe cuánto dejó cada lote ni quién debe qué. Es como cerrar la caja antes de abrir el día.'],
      h: 'Abre ✂️ Corte de lote en Home: te marca en verde o rojo qué falta. Las ventas siguen normales mientras tanto.' }) },
    { re: /Todavía no se puede hacer el corte: (.+)/, x: (m) => ({ i: '✂️', t: 'Al corte todavía le falta',
      p: [`<ul style="margin:0;padding-left:18px">${m[1].split('; ').map((s) => `<li>${esc(s)}</li>`).join('')}</ul>`,
        'El corte sirve para empezar el lote nuevo en ceros: si se firmara con pendientes, esos pendientes se arrastrarían y nadie sabría de qué lote son.'],
      h: 'Resuelve lo que está en rojo y vuelve a firmar.' }) },
    { re: /ya no es proveedor del negocio/i, x: () => ({ i: '🏷️', t: 'Un socio no le vende al negocio',
      p: ['Si un socio también le vende al negocio, él mismo pone el precio que el negocio le paga. Aunque sea con la mejor intención, nadie lo puede comprobar, y es lo primero que revisa cualquier auditor.',
        'Lo del negocio se compra al proveedor real. Lo que aporta Vicente va por su utilidad o por sus préstamos, donde queda claro y a su favor.'],
      h: 'Registra la compra a nombre del proveedor real.' }) },
    { re: /Con este préstamo deberías (\S+) \(tope (\S+)\)/, x: (m) => ({ i: '🤝', t: 'Ese préstamo pasa del tope',
      p: [`Con este préstamo deberías <b>${esc(m[1])}</b>, y el tope es ${esc(m[2])}.`,
        'Un préstamo sale de la caja con la que se resurte. Con el tope, ningún préstamo deja al negocio sin producto, y se paga solo con ✂️ Corte contra tu utilidad.'],
      h: 'Para pasar del tope, pídelo del banco y lo aprueba Luis.' }) },
    { re: /El descuento máximo para esta venta es de (\S+)/, x: (m) => ({ i: '🏷️', t: `El descuento máximo aquí es ${esc(m[1])}`,
      p: ['El máximo se calcula con la ganancia real de esta venta: más descuento haría que el negocio pague por vender.'],
      h: 'Ajusta el descuento a ese máximo o menos.' }) },
    { re: /no permite descuento: la ganancia no alcanza/i, x: () => ({ i: '🏷️', t: 'Esta venta no alcanza para descuento',
      p: ['Después del producto, la comisión y el envío, a esta venta casi no le queda ganancia. Cualquier descuento sale de la bolsa del negocio.'],
      h: 'Véndela a precio normal u ofrece otra presentación.' }) },
    { re: /hacen falta dos administradores activos/i, x: () => ({ i: '🔑', t: 'Esto necesita dos firmas',
      p: ['Las decisiones que mueven dinero las firman los dos administradores. Hoy no hay dos activos para firmar, así que esperar es más seguro que hacerlo a ciegas.'],
      h: 'Inténtalo cuando el otro administrador esté activo.' }) },
    { re: /10 gastos esperando la otra firma/i, x: () => ({ i: '🔑', t: 'Tienes 10 gastos esperando firma',
      p: ['Con muchos gastos en fila, el otro administrador termina firmando sin revisar. El límite mantiene las firmas con sentido.'],
      h: 'Pide que firmen (o rechacen) los que ya están y luego mete el siguiente.' }) },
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
    el.innerHTML = `<div class="porque-t"><span class="porque-i" aria-hidden="true">${tarjeta.i}</span><b>${esc(tarjeta.t)}</b></div>
      <div class="porque-b"><small class="porque-k">¿Por qué?</small>${tarjeta.p.map((x) => `<p>${x}</p>`).join('')}</div>
      ${tarjeta.h ? `<div class="porque-h"><small class="porque-k">Lo que sí puedes hacer</small><p>${esc(tarjeta.h)}</p></div>` : ''}
      <div class="porque-f"><small>${esc(FIRMA)}</small><button type="button" class="btn btn-sm btn-primary">Entendido</button></div>`;
    $('button', el).onclick = cerrar;
    const ancla = boton && boton.isConnected && Date.now() - cuando < 15000 ? boton : null;
    // dentro de la ventana abierta (si la hay) para que no quede inerte; con popover sube a la capa de arriba
    (dlg.open ? dlg : document.body).append(el);
    if ('popover' in HTMLElement.prototype) { el.popover = 'manual'; el.showPopover(); }
    // se acomoda debajo del botón (o arriba si no cabe); sin botón, abajo al centro
    const w = Math.min(380, innerWidth - 24);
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
    setTimeout(() => $('button', el)?.focus(), 50);
    return true;
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierta) cerrar(); });

  window.PorQue = { mostrar, cerrar, REGLAS };
})();
