/* Mejoras (pedido de Vicente, 15 dic 2026): una pantalla en el menú, abajo de «Bot», con lo nuevo del sistema y una
   reseña corta de cómo usarlo. No guarda nada en la base: la lista vive aquí abajo (MEJORAS).
   PARA AGREGAR UNA MEJORA: pon un renglón nuevo ARRIBA de la lista con fecha, título, dónde está, para qué sirve y los
   pasos. «ir» es la pantalla a la que lleva el botón; «ver» (opcional) limita quién la ve.
   Lo «nuevo» se marca por dispositivo: lo que salió después de tu última visita a esta pantalla. */
(() => {
  ICON.mejoras = '<path d="M12 3l2.6 5.6L20 9.5l-4 4 1 5.5-5-2.8-5 2.8 1-5.5-4-4 5.4-.9z"/>';
  const ES_MC = (x) => /mclov/i.test(`${x?.usuario || ''} ${x?.nombre || ''}`);
  const crib = () => ME?.rol === 'admin' && (ME.dueno || ES_MC(ME));
  NAV_ADMIN.splice(NAV_ADMIN.findIndex(([k]) => k === 'bot') + 1, 0, ['mejoras', 'Mejoras', 'mejoras']);

  // fecha (AAAA-MM-DD), titulo, donde, que (para qué sirve), pasos [], ir (#/pantalla), ver (quién la ve; sin él, todos los admins)
  const MEJORAS = [
    { fecha: '2026-12-22', titulo: 'Reparto por bolsas: 🟤 Leftovers y 🟢 Lote 2', donde: 'Home › Utilidad socios · McLovin Crib › Utilidades no pagadas', ir: '#/crib', ver: crib,
      que: 'Cada venta se reparte según sus piezas. 🟤 Leftovers, lo que ya traían los vendedores el 21 dic a las 16:29: 80 % Luis y 20 % Vicente. 🟢 Lote 2, lo que sale de la recarga 2: 70 % Luis, 25 % Vicente y 5 % al contador de Vicente. De un mismo producto, la pieza vieja se vende primero y cada una va a su propio costo.',
      pasos: ['En McLovin Crib, «Utilidades no pagadas» trae dos columnas que no se suman entre sí: a la izquierda el lote 1 con sus Leftovers y a la derecha el lote 2, cada una con sus cortes ✂️ y lo que falta pagar. El contador del 5 % va aparte.', 'Ahí mismo dice cuántos Leftovers quedan por vender.', 'En «📜 Desglose» ves mes por mes tu parte y de qué bolsa sale.', 'En Caja › lista de gastos, ⚖️ dice en qué bolsa va cada gasto. Los generales se parten según lo que dejaron las ventas de cada una y son provisionales hasta el ✂️ corte de lote. La recolección va toda al Lote 2.'] },
    { fecha: '2026-12-15', titulo: 'Menú «Mejoras»', donde: 'Menú de la izquierda › Mejoras', ir: '#/mejoras',
      que: 'Aquí se juntan las cosas nuevas del sistema con una reseña corta de cómo usarlas.',
      pasos: ['Lo que salió desde tu última visita lleva la etiqueta «Nuevo».', 'Usa el buscador para encontrar una función por nombre o pantalla.', 'El botón «Ir ›» te lleva a la pantalla donde está.'] },
    { fecha: '2026-12-15', titulo: 'Descartar avisos de la campanita', donde: '🔔 Campanita › «Ver los N uno por uno»',
      que: 'Esconde un aviso que ya revisaste para que no estorbe. Si el aviso cambia (otro depósito, otro pedido, más stock bajo), vuelve a salir.',
      pasos: ['Abre la campanita 🔔 y toca «Ver los N uno por uno».', 'En el aviso, toca «Descartar»: baja el número de la campanita.', 'Para regresarlo: «Ver descartados» › «Mostrar».', 'Solo se esconde en ese dispositivo; los demás lo siguen viendo.'] },
    { fecha: '2026-12-15', titulo: 'Desglose de «Utilidades no pagadas»', donde: 'McLovin Crib › Utilidades no pagadas › 📜 Desglose', ir: '#/crib', ver: crib,
      que: 'Muestra de dónde sale la utilidad: mes por mes, por producto y en qué se fueron los gastos. Comprueba que cuadre con la tarjeta.',
      pasos: ['Entra a McLovin Crib.', 'En «Utilidades no pagadas», toca «📜 Desglose».', 'Arriba dice «✓ Cuadra» si la suma de los meses da lo mismo que la tarjeta; si no, avísale a Luis.'] },
    { fecha: '2026-12-15', titulo: 'Desglose del efectivo que traigo', donde: 'McLovin Crib › Debo › Efectivo de la empresa que traigo › 📜 Desglose', ir: '#/crib', ver: crib,
      que: 'Cada peso del efectivo de la empresa que traes: ventas cobradas, lo que entregaste al banco, comisiones, envíos y gastos, y cuánto traías después de cada movimiento.',
      pasos: ['En McLovin Crib, sección «Debo», toca «📜 Desglose» junto al efectivo.', 'Arriba ves el resumen en 4 cuadros; abajo, uno por uno, lo más nuevo primero.'] },
    { fecha: '2026-12-15', titulo: '«🏧 Ya deposité» mi efectivo', donde: 'Mi panel (vendedores) y McLovin Crib', ir: '#/crib',
      que: 'Quien trae efectivo de la empresa avisa que ya lo depositó, con monto y foto o referencia. Luis lo confirma con un toque cuando llega a Mercado Pago.',
      pasos: ['Toca «🏧 Ya deposité», escribe el monto y agrega la foto o la referencia.', 'Luis lo ve en su campanita y en Depósitos sin venta como «Parece efectivo de…» › «✓ Confirmar».', 'Al confirmarlo, se descuenta de lo que traes y entra al banco.'] },
    { fecha: '2026-12-15', titulo: 'Vender: 3×2 automático y sin paquetes', donde: 'Ventas › Vender', ir: '#/ventas',
      que: 'Ya no se dan paquetes (Pack 28 g ni 3×2 de 14 g) a los vendedores: todo se vende con bolsas de 14 g. De viernes a domingo, el 3×2 se arma solo.',
      pasos: ['Agrega bolsas de 14 g del mismo café como siempre.', 'Viernes, sábado y domingo: al llegar a 3 bolsas, la app las cobra como 2 y avisa «3×2: 3 bolsas de … por $…».', 'Si un pedido del bot trae 3×2 y no tienes el paquete, se llena con 3 bolsas de 14 g.'] },
    { fecha: '2026-12-14', titulo: 'Pedidos del bot: «Cambiar producto»', donde: 'Ventas › Pedidos del bot', ir: '#/ventas',
      que: 'Cambia el producto de un pedido del bot (por ejemplo, el cliente quiso otro café) sin que cambie el total. Va con doble firma.',
      pasos: ['Abre el pedido y toca «Cambiar producto».', 'Elige el producto nuevo y manda la propuesta.', 'El otro administrador la firma y entonces se aplica.'] },
    { fecha: '2026-12-14', titulo: 'Pedidos del bot: «❌ Cancelar»', donde: 'Ventas › Pedidos del bot', ir: '#/ventas',
      que: 'Cancela un pedido del bot que el cliente ya no quiere. Pide un motivo y la firma del otro administrador. No mueve dinero ni inventario.',
      pasos: ['Abre el pedido y toca «❌ Cancelar».', 'Escribe el motivo.', 'El otro administrador firma y el pedido queda cancelado.'] },
    { fecha: '2026-12-14', titulo: 'Almacén: «¿Quién nos lo vendió?»', donde: 'Almacén › Entrada', ir: '#/almacen',
      que: 'Al registrar mercancía nueva eliges el proveedor; para Chinese el costo se calcula solo a $600 por unidad.',
      pasos: ['En Almacén › Entrada, elige el producto y las piezas.', 'En «¿Quién nos lo vendió?», elige el proveedor.', 'La entrada se firma con doble llave.'] },
    { fecha: '2026-12-14', titulo: 'Préstamo personal: del banco o del efectivo', donde: 'Caja y pagos', ir: '#/caja',
      que: 'Al tomar un préstamo personal eliges si sale del banco o del efectivo que traes. Las solicitudes esperan a Luis en «Esperan a Luis».',
      pasos: ['En Caja y pagos, registra el préstamo.', 'Elige «Banco» o «Efectivo».', 'Luis lo aprueba o lo rechaza en «Esperan a Luis».'] },
    { fecha: '2026-12-14', titulo: 'Créditos con doble firma', donde: 'Vender › a crédito · firmas en Home o McLovin Crib', ir: '#/ventas',
      que: 'Una venta a crédito queda a nombre de quien la autoriza y la firma el otro administrador.',
      pasos: ['Registra la venta como crédito.', 'El otro administrador la ve en sus firmas pendientes y firma o rechaza.'] },
    { fecha: '2026-12-13', titulo: 'Mover inventario de otra persona y pase directo', donde: 'Almacén · Inventario de vendedores', ir: '#/almacen',
      que: 'Mover piezas que trae otra persona pide doble firma. El pase directo entre vendedores queda registrado.',
      pasos: ['Elige de quién y a quién pasa el producto.', 'Si no es tuyo, el otro administrador firma antes de que se mueva.'] },
    { fecha: '2026-12-13', titulo: 'Campanita de avisos', donde: '🔔 junto al chat · tarjeta roja arriba de Home',
      que: 'Junta todo lo pendiente de verdad: depósitos sin venta, efectivo arriba del tope, pedidos atorados, stock bajo, firmas y más. Cada aviso se quita solo cuando se resuelve.',
      pasos: ['Toca la 🔔 o la tarjeta roja de Home.', '«Ver los N uno por uno» explica qué significa cada aviso y qué hacer.', '«Ir ›» te lleva a la pantalla para resolverlo.'] },
    { fecha: '2026-12-13', titulo: 'Depósitos sin venta con más datos', donde: 'Ventas › Pedidos › Depósitos sin venta', ir: '#/ventas',
      que: 'Cada depósito sin venta muestra el número de pedido del bot, la venta del panel ligada, el cliente y su teléfono.',
      pasos: ['Revisa si alguien vendió y no lo registró antes de darlo por bueno.', 'Al cobrar una transferencia, la app sugiere el depósito del mismo monto y lo liga.'] },
    { fecha: '2026-12-12', titulo: 'Desglose de préstamos e historial de proveedores', donde: 'Caja y pagos › Nos deben · Proveedores', ir: '#/caja',
      que: '«Desglose» en Nos deben: qué día fue cada préstamo, de dónde salió y cuánto iba debiendo. «Historial» por proveedor: deuda inicial, cada pago o descuento y lo que fue quedando.',
      pasos: ['En Caja y pagos, toca «Desglose» junto a la persona que debe.', 'O «Historial» junto al proveedor.'] },
    { fecha: '2026-12-12', titulo: 'Controles del almacén', donde: 'Almacén', ir: '#/almacen',
      que: 'Ajustes con tipo y destino, «Regalo», «Cambio por defecto» y conteo del almacén cada 15 días.',
      pasos: ['En Almacén, usa «Ajuste» y elige el tipo.', 'Para el conteo: captura lo que contaste y la app lo compara con lo que dice el sistema.'] },
    { fecha: '2026-12-12', titulo: 'Gastos de Taxi/Uber y Propinas', donde: 'Caja y pagos › Gastos', ir: '#/caja',
      que: 'Categorías nuevas aparte de la gasolina, con doble llave como todo gasto.',
      pasos: ['Registra el gasto y elige «Taxi/Uber» o «Propinas».', 'El otro administrador firma.'] },
    { fecha: '2026-12-11', titulo: 'Surtir a vendedores', donde: 'Producir y entregar › Surtir a vendedores', ir: '#/entregar',
      que: 'Una línea por vendedor con lo que necesita para 7 días según lo que vende. Un toque y confirmar.',
      pasos: ['En Producir y entregar, revisa el panel «🚚 Surtir a vendedores».', 'Toca la línea del vendedor y confirma la entrega.'] },
    { fecha: '2026-12-11', titulo: 'Bitácora de entregas con filtros', donde: 'Producir y entregar › Bitácora de entregas', ir: '#/entregar',
      que: 'Filtra por quién entregó, a quién, producto y fecha, con el total de piezas por persona y tipo.',
      pasos: ['Abre la bitácora y elige los filtros.', 'Abajo salen los totales.'] },
    { fecha: '2026-12-11', titulo: 'Pedir descuento 🔑 en pedidos del bot', donde: 'Ventas › Pedidos del bot', ir: '#/ventas',
      que: 'Cuando el cliente pagó menos (por ejemplo, el bot no cobró el envío), se pide el descuento con doble llave.',
      pasos: ['En el pedido, toca «Pedir descuento 🔑».', 'El otro administrador firma.'] },
    { fecha: '2026-12-10', titulo: 'Doble llave', donde: 'En todo el sistema (anillo V/L)', ver: () => true,
      que: 'Las decisiones importantes (gastos, entradas al almacén, créditos, cancelar o cambiar pedidos) se ejecutan solo cuando firman los dos administradores.',
      pasos: ['Quien propone llena el formulario y manda la propuesta.', 'El otro la ve en sus firmas pendientes (Home o McLovin Crib) y firma o rechaza.'] },
  ];

  const css = `
  .mej-h { display: flex; flex-wrap: wrap; gap: 10px 16px; align-items: end; justify-content: space-between; margin-bottom: 14px; }
  .mej-h input { min-width: 220px; flex: 0 1 320px; }
  .mej-dia { margin: 18px 0 8px; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
  .mej { display: flex; gap: 14px; align-items: flex-start; padding: 14px 16px; margin-bottom: 10px; }
  .mej-i { flex: none; width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; background: var(--surface-2); color: var(--accent, inherit); }
  .mej-t { flex: 1; min-width: 0; }
  .mej-t h3 { margin: 0; font-size: 15.5px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .mej-t .mej-donde { color: var(--muted); font-size: 12.5px; margin: 2px 0 6px; }
  .mej-t p { margin: 0 0 6px; font-size: 13.5px; }
  .mej-t ol { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.55; }
  .mej-nuevo { font-size: 10.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; padding: 2px 7px; border-radius: 99px; background: var(--accent, #2b7); color: #fff; }
  .mej .btn { flex: none; }
  @media (max-width: 560px) { .mej { flex-wrap: wrap; } .mej .btn { margin-left: 50px; } }`;

  const fechaLarga = (f) => { const [a, m, d] = f.split('-').map(Number); return `${d} de ${['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][m - 1]} de ${a}`; };
  const sinAcento = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  VIEWS.mejoras = async (v) => {
    if (!document.getElementById('mej-css')) { const s = document.createElement('style'); s.id = 'mej-css'; s.textContent = css; document.head.append(s); }
    const llave = `mejoras-visto:${ME?.usuario || ME?.id || ''}`;
    const visto = store.get(llave, '');
    const lista = MEJORAS.filter((m) => !m.ver || m.ver());
    const nuevas = lista.filter((m) => visto && m.fecha > visto).length;
    store.set(llave, lista.reduce((x, m) => (m.fecha > x ? m.fecha : x), ''));
    v.innerHTML = `<div class="page-head mej-h"><div><h1>✨ Mejoras</h1>
        <div class="muted small">Lo nuevo del sistema y cómo usarlo · ${lista.length} mejoras${nuevas ? ` · <b>${nuevas} nueva${nuevas === 1 ? '' : 's'} desde tu última visita</b>` : ''}</div></div>
        <input type="search" class="input" data-buscar placeholder="Buscar: crédito, almacén, depósito…" aria-label="Buscar mejoras"></div>
      <div data-lista></div>`;
    const caja = $('[data-lista]', v);
    const pintar = (q = '') => {
      const t = sinAcento(q.trim());
      const ok = lista.filter((m) => !t || sinAcento(`${m.titulo} ${m.donde} ${m.que} ${m.pasos.join(' ')}`).includes(t));
      let dia = null, h = '';
      for (const m of ok) {
        if (m.fecha !== dia) { dia = m.fecha; h += `<div class="mej-dia">${fechaLarga(dia)}</div>`; }
        h += `<article class="card mej"><span class="mej-i">${ico('mejoras', 18)}</span><div class="mej-t">
          <h3>${esc(m.titulo)}${visto && m.fecha > visto ? '<span class="mej-nuevo">Nuevo</span>' : ''}</h3>
          <div class="mej-donde">📍 ${esc(m.donde)}</div><p>${esc(m.que)}</p>
          <ol>${m.pasos.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div>
          ${m.ir && m.ir !== '#/mejoras' ? `<a class="btn btn-sm" href="${esc(m.ir)}">Ir ›</a>` : ''}</article>`;
      }
      caja.innerHTML = h || `<div class="empty">No hay mejoras con «${esc(q)}».</div>`;
    };
    pintar();
    $('[data-buscar]', v).addEventListener('input', (e) => pintar(e.target.value));
  };
})();
