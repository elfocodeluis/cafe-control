// 🧭 «No puedes hacerlo así · Se hace así» (pedido de Luis, 20 dic 2026). Cuando la base rechaza algo, la tarjeta de
// por-que.js dice además QUÉ HACER: los pasos y un botón que lleva al lugar correcto. Nunca hace la acción por nadie:
// solo explica y lleva. Se agregan al principio de PorQue.REGLAS, así que ganan a la regla corta que tenga el mismo error.
// Cada guía: re (mensaje de la base) → x(m) = { i, t, r, pasos: [..], ir: { texto, hacer } }. Lo capturado va con esc().
(function () {
  if (!window.PorQue) return;
  const chat = { texto: '💬 Avisar a Luis en el chat', hacer: () => document.querySelector('[data-chat-top]')?.click() };
  const ir = (hash, texto) => ({ texto, hacer: () => { location.hash = hash; } });
  const esAdmin = () => window.ME?.rol === 'admin';
  const firmas = () => (esAdmin() ? ir('#/caja', '🔑 Ir a Esperando firma') : chat);

  // los pasos para cuando en la app faltan piezas (bolsa o venta)
  const sinPiezas = (prod, hay) => ({
    i: '📦', t: `En tu bolsa de la app no hay ${prod}`,
    r: `La app marca ${esc(hay)}. Cada venta descuenta piezas de tu bolsa: si la app no las tiene, no la deja registrar.`,
    pasos: [
      'Cuenta en la mano cuántas traes de ese producto.',
      'Si entregaste otro producto, usa «☕ Cambiar producto» en el pedido.',
      'Si sí lo entregaste y la app no lo tiene, pídele a Luis la corrección de tu bolsa (o una entrega del almacén).',
      'Cuando quede, vuelve a tocar «Confirmar venta».',
    ],
    ir: chat,
  });

  const GUIAS = [
    // 1. Sin piezas en la bolsa
    { re: /No hay suficientes piezas de (.+?) \(disponibles: ([\d.]+)/i, x: (m) => sinPiezas(m[1], m[2]) },
    { re: /No traes tantas piezas de (.+?) \(tienes ([\d.]+)\)/i, x: (m) => sinPiezas(m[1], m[2]) },

    // 2. Pedido pagado que no se puede cancelar
    { re: /Solo se cancelan los de efectivo/i, x: () => ({
      i: '💳', t: 'Un pedido ya pagado no se cancela aquí',
      r: 'Por transferencia el dinero ya entró al banco: si se cancela sin devolverlo, el cliente se queda sin café y sin dinero.',
      pasos: [
        'Si se puede entregar, entrégalo (aunque sea al día siguiente) y vota en el grupo.',
        'Si no se puede, avísale a Luis: él le devuelve el dinero al cliente.',
        'Luis cancela el pedido y descarta el depósito; tú firmas en «Esperando firma».',
      ],
      ir: chat }) },
    { re: /(marcado como entregado y cobrado|ya lo tomó un vendedor): lo cancela un administrador/i, x: () => ({
      i: '🛵', t: 'Ese pedido ya lo tiene un vendedor',
      r: 'Ya está asignado o entregado: cancelarlo mueve dinero o producto, así que lo decide un administrador con doble firma.',
      pasos: ['Avisa a un administrador qué pasó con el pedido.', 'El administrador pide la cancelación y el otro firma.'],
      ir: chat }) },

    // 3. Depósito ya ligado / venta ya pagada
    { re: /Esa venta ya tiene su depósito ligado|Esa venta ya está pagada/i, x: () => ({
      i: '🔗', t: 'Esa venta ya tiene su pago',
      r: 'Ligarle otro depósito contaría el mismo dinero dos veces.',
      pasos: [
        'Revisa si el depósito que quieres ligar es de otra venta (busca por monto, fecha y cliente).',
        'Si no es de ninguna venta, déjalo en «sin venta» y avísale a Luis.',
        'Si la venta quedó ligada al depósito equivocado, Luis lo corrige con doble firma.',
      ],
      ir: esAdmin() ? ir('#/caja', '🏦 Ir a Caja y pagos') : chat }) },

    // 4. El dinero sale de otro lado (banco, efectivo o tu bolsa)
    { re: /(\S+) solo trae (\$?[\d,.]+) en efectivo|No traes tanto efectivo|Elige de qué efectivo sale/i, x: (m) => ({
      i: '💵', t: 'Ese dinero no sale de ahí',
      r: m[2] ? `${esc(m[1])} solo trae ${esc(m[2])} en efectivo del negocio.` : 'Ese efectivo no alcanza o falta decir de dónde sale.',
      pasos: [
        'Elige de dónde salió de verdad: 🏦 banco (salió de Mercado Pago), 💵 efectivo del negocio que traías o 👛 tu bolsa (dinero tuyo).',
        'Si salió del banco, revisa que la salida esté en Mercado Pago antes de registrarla.',
        'Si lo pagaste con tu dinero, va «De mi bolsa» y se te reembolsa.',
      ],
      ir: null }) },

    // 5. Doble llave pendiente
    { re: /ya espera la firma del otro administrador|todavía espera firma|Esto ya se (firma|decide) con la doble llave|Ya tienes \S+ cosas esperando/i, x: () => ({
      i: '🔑', t: 'Eso ya espera firma',
      r: 'Ya está en «Esperando firma». Pedirlo otra vez podría pagarse o moverse dos veces.',
      pasos: [
        'Abre Caja y pagos → Esperando firma y busca la que ya está.',
        'Si está bien, que la firme el otro administrador; si está mal, recházala y pídela de nuevo.',
      ],
      ir: firmas() }) },
  ];

  PorQue.REGLAS.unshift(...GUIAS);
  window.Guias = { GUIAS };
})();
