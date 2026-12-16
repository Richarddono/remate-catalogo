(function () {
  "use strict";
  var CFG = window.CONFIG || {};
  var CLAVE_CARRITO = "donoso_pedido_v1";
  var CLAVE_NOMBRE = "donoso_nombre_v1";
  var LIMITE_ENLACE = 1700; // si el mensaje es mas largo, se copia en vez de ir en el enlace

  var productos = [];
  var porCodigo = {};
  var carrito = {};
  var categoriaActiva = "Todas";
  var texto = "";

  function $(id) { return document.getElementById(id); }
  function clp(n) { return "$" + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
  function normalizar(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function guardar(clave, valor) { try { localStorage.setItem(clave, valor); } catch (e) {} }
  function leer(clave) { try { return localStorage.getItem(clave); } catch (e) { return null; } }

  /* ---------- Datos del negocio ---------- */
  function pintarNegocio() {
    document.title = (CFG.nombre || "Catálogo") + " | Catálogo";
    $("nombre").textContent = CFG.nombre || "";
    $("eslogan").textContent = CFG.eslogan || "";
    var logo = $("logo");
    if (CFG.logo) { logo.src = CFG.logo; logo.alt = "Logo de " + (CFG.nombre || ""); } else { logo.hidden = true; }
    if (CFG.portada) {
      var img = new Image();
      img.onload = function () {
        var h = $("sitio");
        h.style.setProperty("--portada", 'url("' + CFG.portada.replace(/"/g, '\\"') + '")');
        h.classList.add("sitio--portada");
      };
      img.src = CFG.portada;
    }
    var tel = $("lnkTel");
    var num = String(CFG.whatsapp || "").replace(/\D/g, "");
    $("txtTel").textContent = String(CFG.telefono || "").trim();
    tel.href = num ? "https://wa.me/" + num : "tel:" + String(CFG.telefono || "").replace(/[^\d+]/g, "");
    tel.setAttribute("aria-label", "Escríbenos por WhatsApp al " + String(CFG.telefono || "").trim());
    var dir = $("lnkDir");
    var lugar = [CFG.direccion, CFG.ciudad].filter(Boolean).join(", ");
    $("txtDir").textContent = lugar;
    dir.href = CFG.mapa ? CFG.mapa : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(lugar);
    dir.setAttribute("aria-label", "Ver ubicación en el mapa: " + lugar);
  }

  /* ---------- Carga ---------- */
  function cargar() {
    fetch("productos.json", { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (datos) {
        productos = (datos.productos || []).filter(function (p) { return p.stock > 0; });
        productos.forEach(function (p) { porCodigo[p.codigo] = p; });
        if (datos.actualizado) {
          var f = new Date(datos.actualizado);
          if (!isNaN(f)) {
            $("actualizado").textContent = "Catálogo actualizado el " +
              f.toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });
          }
        }
        restaurarCarrito();
        pintarCategorias();
        pintarLista();
        pintarPedido();
      })
      .catch(function () {
        $("estado").hidden = false;
        $("estado").textContent = "No se pudo cargar el catálogo. Revisa tu conexión y recarga la página.";
      });
  }

  /* ---------- Filtros ---------- */
  function pasaFiltro(p) {
    if (categoriaActiva !== "Todas" && p.categoria !== categoriaActiva) return false;
    if (!texto) return true;
    var base = normalizar(p.nombre + " " + (p.descripcion || "") + " " + (p.categoria || ""));
    return texto.split(" ").every(function (t) { return base.indexOf(t) !== -1; });
  }
  function pintarCategorias() {
    var cuenta = {};
    productos.forEach(function (p) { var c = p.categoria || "General"; cuenta[c] = (cuenta[c] || 0) + 1; });
    var nombres = Object.keys(cuenta).sort(function (a, b) { return a.localeCompare(b, "es"); });
    if (categoriaActiva !== "Todas" && !cuenta[categoriaActiva]) categoriaActiva = "Todas";
    var html = opcion("Todas", "Todas las categorías", productos.length);
    nombres.forEach(function (c) { html += opcion(c, c, cuenta[c]); });
    $("categorias").innerHTML = html;
    $("categorias").value = categoriaActiva;
  }
  function opcion(valor, texto, n) {
    return '<option value="' + esc(valor) + '">' + esc(texto) + " (" + n + ")</option>";
  }

  /* ---------- Tarjetas ---------- */
  var ICONO_CAJA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 3 7.5v9L12 21l9-4.5v-9z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/></svg>';

  var ICONO_LUPA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/></svg>';

  function controlTarjeta(p) {
    var q = carrito[p.codigo] || 0;
    if (!q) return '<button type="button" class="btn btn--agregar" data-accion="agregar" data-cod="' + esc(p.codigo) + '">Agregar al pedido</button>';
    return '<div class="paso" role="group" aria-label="Cantidad de ' + esc(p.nombre) + '">' +
      '<button type="button" data-accion="menos" data-cod="' + esc(p.codigo) + '" aria-label="Quitar uno">&minus;</button>' +
      "<output>" + q + "</output>" +
      '<button type="button" data-accion="mas" data-cod="' + esc(p.codigo) + '" aria-label="Agregar uno"' + (q >= p.stock ? " disabled" : "") + ">+</button></div>";
  }
  function tarjeta(p) {
    var foto = p.foto
      ? '<img src="fotos/' + esc(p.foto) + '" alt="' + esc(p.nombre) + '" loading="lazy" decoding="async" width="400" height="300" data-accion="foto" data-cod="' + esc(p.codigo) + '" role="button" tabindex="0" title="Ver foto en grande">' +
        '<span class="tarjeta__lupa" aria-hidden="true">' + ICONO_LUPA + "</span>"
      : '<div class="tarjeta__sinfoto">' + ICONO_CAJA + "<span>Sin foto</span></div>";
    var estado = p.estado ? '<span class="tarjeta__estado">' + esc(p.estado) + "</span>" : "";
    var poco = p.stock <= 3;
    var stock = poco ? (p.stock === 1 ? "Última unidad" : "Quedan " + p.stock) : "Stock: " + p.stock;
    var desc = p.descripcion ? '<p class="tarjeta__desc">' + esc(p.descripcion) + "</p>" : "";
    var mas = (p.descripcion && p.descripcion.length > 90) ? '<button type="button" class="vermas" data-accion="vermas">Ver más</button>' : "";
    return '<article class="tarjeta" data-cod="' + esc(p.codigo) + '">' +
      '<div class="tarjeta__foto">' + foto + estado + "</div>" +
      '<div class="tarjeta__cuerpo"><p class="tarjeta__cat">' + esc(p.categoria) + "</p>" +
      '<h3 class="tarjeta__nombre">' + esc(p.nombre) + "</h3>" + desc + mas +
      '<div class="tarjeta__pie"><div><div class="precio">' + clp(p.precio) + '</div><div class="stock' + (poco ? " poco" : "") + '">' + stock + "</div></div>" +
      '<div class="control">' + controlTarjeta(p) + "</div></div></div></article>";
  }
  function pintarLista() {
    var vis = productos.filter(pasaFiltro);
    $("lista").innerHTML = vis.map(tarjeta).join("");
    $("contador").textContent = vis.length + (vis.length === 1 ? " producto" : " productos");
    var e = $("estado");
    if (!productos.length) { e.hidden = false; e.textContent = "Por ahora no hay productos publicados."; }
    else if (!vis.length) { e.hidden = false; e.textContent = "No encontramos productos con esa búsqueda."; }
    else { e.hidden = true; }
  }
  function refrescarTarjeta(cod) {
    var t = document.querySelector('.tarjeta[data-cod="' + (window.CSS && CSS.escape ? CSS.escape(cod) : cod) + '"] .control');
    if (t) t.innerHTML = controlTarjeta(porCodigo[cod]);
  }

  /* ---------- Pedido ---------- */
  function restaurarCarrito() {
    var cambios = false;
    try { carrito = JSON.parse(leer(CLAVE_CARRITO) || "{}") || {}; } catch (e) { carrito = {}; }
    Object.keys(carrito).forEach(function (cod) {
      var p = porCodigo[cod];
      if (!p) { delete carrito[cod]; cambios = true; return; }
      if (carrito[cod] > p.stock) { carrito[cod] = p.stock; cambios = true; }
      if (!(carrito[cod] > 0)) { delete carrito[cod]; }
    });
    if (cambios) { guardarCarrito(); avisar("Tu pedido se ajustó porque cambió el stock de algunos productos."); }
    $("nombreCliente").value = leer(CLAVE_NOMBRE) || "";
  }
  function guardarCarrito() { guardar(CLAVE_CARRITO, JSON.stringify(carrito)); }
  function cambiar(cod, delta) {
    var p = porCodigo[cod]; if (!p) return;
    var q = (carrito[cod] || 0) + delta;
    if (q > p.stock) { q = p.stock; avisar("Solo quedan " + p.stock + " de este producto."); }
    if (q <= 0) delete carrito[cod]; else carrito[cod] = q;
    guardarCarrito(); refrescarTarjeta(cod); pintarPedido();
  }
  function totales() {
    var n = 0, total = 0;
    Object.keys(carrito).forEach(function (c) { n += carrito[c]; total += carrito[c] * porCodigo[c].precio; });
    return { n: n, total: total };
  }
  function pintarPedido() {
    var t = totales();
    var btn = $("btnPedido");
    btn.hidden = t.n === 0;
    $("pedidoN").textContent = t.n;
    $("pedidoTotal").textContent = clp(t.total);
    $("hojaTotal").textContent = clp(t.total);
    var cods = Object.keys(carrito);
    $("hojaLista").innerHTML = cods.length ? cods.map(function (c) {
      var p = porCodigo[c], q = carrito[c];
      return '<div class="item"><div><div class="item__nombre">' + esc(p.nombre) + '</div><div class="item__det">' + clp(p.precio) + " c/u</div></div>" +
        '<div class="item__sub">' + clp(p.precio * q) + "</div>" +
        '<div class="paso"><button type="button" data-accion="menos" data-cod="' + esc(c) + '" aria-label="Quitar uno">&minus;</button><output>' + q +
        '</output><button type="button" data-accion="mas" data-cod="' + esc(c) + '" aria-label="Agregar uno"' + (q >= p.stock ? " disabled" : "") + ">+</button></div>" +
        '<button type="button" class="item__quitar" data-accion="quitar" data-cod="' + esc(c) + '">Quitar</button></div>';
    }).join("") : '<p class="vacio">Tu pedido está vacío.</p>';
    if (!cods.length && $("dlgPedido").open) $("dlgPedido").close();
  }
  function mensaje() {
    var lineas = ["Hola, quiero hacer este pedido en " + (CFG.nombre || "su tienda") + ":", ""];
    Object.keys(carrito).forEach(function (c) {
      var p = porCodigo[c], q = carrito[c];
      lineas.push("• " + q + " x " + p.nombre + " (" + clp(p.precio) + " c/u) = " + clp(p.precio * q));
    });
    lineas.push("", "*Total: " + clp(totales().total) + "*");
    var nombre = $("nombreCliente").value.trim();
    if (nombre) lineas.push("Nombre: " + nombre);
    lineas.push("", "¿Está disponible?");
    return lineas.join("\n");
  }
  function copiar(txt) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(txt);
    return new Promise(function (ok, fallo) {
      var a = document.createElement("textarea"); a.value = txt; a.style.position = "fixed"; a.style.opacity = "0";
      document.body.appendChild(a); a.select();
      try { document.execCommand("copy") ? ok() : fallo(); } catch (e) { fallo(e); }
      document.body.removeChild(a);
    });
  }
  function enviarWhatsApp() {
    var num = String(CFG.whatsapp || "").replace(/\D/g, "");
    if (!/^\d{8,15}$/.test(num)) { avisar("Falta configurar el número de WhatsApp en config.js"); return; }
    if (!totales().n) return;
    var msg = mensaje();
    if (msg.length > LIMITE_ENLACE) {
      copiar(msg).then(function () {
        avisar("Tu pedido es largo: ya lo copiamos. Pégalo en el chat de WhatsApp.");
      }, function () { avisar("Pedido largo: usa el botón Copiar pedido y pégalo en WhatsApp."); });
      window.open("https://wa.me/" + num, "_blank", "noopener");
      return;
    }
    window.open("https://wa.me/" + num + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
  }

  /* ---------- Visor de fotos con zoom ---------- */
  var visor = { s: 1, x: 0, y: 0, punteros: {}, inicio: null, movido: false, pinza: null };
  var ZOOM_TOQUE = 2.5, ZOOM_MAX = 5;
  function abrirFoto(cod) {
    var p = porCodigo[cod]; if (!p || !p.foto) return;
    var img = $("visorImg");
    img.src = "fotos/" + p.foto; img.alt = p.nombre;
    $("visorTitulo").textContent = p.nombre;
    $("dlgFoto").showModal();
    reiniciarZoom();
    if (!img.complete) img.onload = reiniciarZoom;
  }
  function reiniciarZoom() { visor.s = 1; visor.x = 0; visor.y = 0; aplicarZoom(); }
  function aplicarZoom() {
    var img = $("visorImg"), marco = $("visorMarco");
    if (visor.s <= 1.001) { visor.s = 1; visor.x = 0; visor.y = 0; }
    else {
      // que la foto no se salga del marco
      var m = marco.getBoundingClientRect();
      var w = img.offsetWidth * visor.s, h = img.offsetHeight * visor.s;
      var bx = img.offsetLeft, by = img.offsetTop; // posicion sin zoom dentro del marco
      visor.x = w <= m.width ? (m.width - w) / 2 - bx : Math.min(-bx, Math.max(m.width - bx - w, visor.x));
      visor.y = h <= m.height ? (m.height - h) / 2 - by : Math.min(-by, Math.max(m.height - by - h, visor.y));
    }
    img.style.transform = "translate(" + visor.x + "px," + visor.y + "px) scale(" + visor.s + ")";
    marco.classList.toggle("zoom", visor.s > 1);
    $("visorAyuda").textContent = visor.s > 1 ? "Arrastra para moverte. Toca de nuevo para alejar." : "Toca la foto para hacer zoom";
  }
  function zoomEn(clienteX, clienteY, nuevaS) {
    var img = $("visorImg"), m = $("visorMarco").getBoundingClientRect();
    nuevaS = Math.max(1, Math.min(ZOOM_MAX, nuevaS));
    // punto tocado, relativo a la esquina de la foto sin zoom
    var px = clienteX - m.left - img.offsetLeft, py = clienteY - m.top - img.offsetTop;
    visor.x = px - (px - visor.x) * (nuevaS / visor.s);
    visor.y = py - (py - visor.y) * (nuevaS / visor.s);
    visor.s = nuevaS;
    aplicarZoom();
  }
  (function () {
    var marco = $("visorMarco");
    function lista() { return Object.keys(visor.punteros).map(function (k) { return visor.punteros[k]; }); }
    marco.addEventListener("pointerdown", function (e) {
      try { marco.setPointerCapture(e.pointerId); } catch (er) {}
      visor.punteros[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ps = lista();
      if (ps.length === 1) { visor.inicio = { x: e.clientX, y: e.clientY }; visor.movido = false; }
      if (ps.length === 2) {
        visor.movido = true;
        visor.pinza = { d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) || 1, s: visor.s };
      }
    });
    marco.addEventListener("pointermove", function (e) {
      var prev = visor.punteros[e.pointerId]; if (!prev) return;
      var ps = lista();
      if (ps.length >= 2 && visor.pinza) {
        prev.x = e.clientX; prev.y = e.clientY; ps = lista();
        var d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
        zoomEn((ps[0].x + ps[1].x) / 2, (ps[0].y + ps[1].y) / 2, visor.pinza.s * d / visor.pinza.d);
        return;
      }
      if (visor.inicio && Math.hypot(e.clientX - visor.inicio.x, e.clientY - visor.inicio.y) > 6) visor.movido = true;
      if (visor.s > 1 && visor.movido) {
        visor.x += e.clientX - prev.x; visor.y += e.clientY - prev.y;
        marco.classList.add("arrastrando");
        aplicarZoom();
      }
      prev.x = e.clientX; prev.y = e.clientY;
    });
    function soltar(e) {
      if (!visor.punteros[e.pointerId]) return;
      var eraToque = lista().length === 1 && !visor.movido && e.type === "pointerup";
      delete visor.punteros[e.pointerId];
      if (lista().length < 2) visor.pinza = null;
      if (!lista().length) marco.classList.remove("arrastrando");
      if (eraToque) {
        if (visor.s > 1) reiniciarZoom(); else zoomEn(e.clientX, e.clientY, ZOOM_TOQUE);
      }
    }
    marco.addEventListener("pointerup", soltar);
    marco.addEventListener("pointercancel", soltar);
    marco.addEventListener("wheel", function (e) {
      e.preventDefault();
      zoomEn(e.clientX, e.clientY, visor.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
    }, { passive: false });
    window.addEventListener("resize", function () { if ($("dlgFoto").open) aplicarZoom(); });
    $("cerrarFoto").addEventListener("click", function () { $("dlgFoto").close(); });
    $("dlgFoto").addEventListener("close", function () { visor.punteros = {}; visor.pinza = null; });
  })();

  var tAviso;
  function avisar(t) {
    var a = $("aviso"); a.textContent = t; a.hidden = false;
    clearTimeout(tAviso); tAviso = setTimeout(function () { a.hidden = true; }, 4500);
  }

  /* ---------- Eventos ---------- */
  function accion(e) {
    var b = e.target.closest("[data-accion]"); if (!b) return;
    var a = b.getAttribute("data-accion"), cod = b.getAttribute("data-cod");
    if (a === "agregar" || a === "mas") cambiar(cod, 1);
    else if (a === "menos") cambiar(cod, -1);
    else if (a === "quitar") cambiar(cod, -carrito[cod]);
    else if (a === "foto") abrirFoto(cod);
    else if (a === "vermas") {
      var d = b.parentNode.querySelector(".tarjeta__desc");
      var abierta = d.classList.toggle("abierta");
      b.textContent = abierta ? "Ver menos" : "Ver más";
    }
  }
  document.addEventListener("click", accion);
  document.addEventListener("keydown", function (e) {
    if ((e.key === "Enter" || e.key === " ") && e.target.getAttribute && e.target.getAttribute("data-accion") === "foto") {
      e.preventDefault(); abrirFoto(e.target.getAttribute("data-cod"));
    }
  });
  $("categorias").addEventListener("change", function () {
    categoriaActiva = this.value;
    pintarLista();
    window.scrollTo({ top: Math.max(0, $("barra").offsetTop - 0), behavior: "auto" });
  });
  $("buscar").addEventListener("input", function () { texto = normalizar(this.value).trim(); pintarLista(); });
  $("btnPedido").addEventListener("click", function () { pintarPedido(); $("dlgPedido").showModal(); });
  $("cerrarPedido").addEventListener("click", function () { $("dlgPedido").close(); });
  $("dlgPedido").addEventListener("click", function (e) { if (e.target === this) this.close(); });
  $("nombreCliente").addEventListener("input", function () { guardar(CLAVE_NOMBRE, this.value); });
  $("btnWsp").addEventListener("click", enviarWhatsApp);
  $("btnCopiar").addEventListener("click", function () {
    if (!totales().n) return;
    copiar(mensaje()).then(function () { avisar("Pedido copiado."); }, function () { avisar("No se pudo copiar."); });
  });
  $("btnVaciar").addEventListener("click", function () {
    if (!totales().n) return;
    if (!confirm("¿Vaciar todo tu pedido?")) return;
    var cods = Object.keys(carrito); carrito = {}; guardarCarrito();
    cods.forEach(refrescarTarjeta); pintarPedido();
  });

  pintarNegocio();
  cargar();
})();
