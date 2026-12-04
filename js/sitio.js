/* =========================================================
   MILITARY AWARDS — funciones compartidas por todas las páginas
   - Modo claro / oscuro
   - Avisos (reemplazan a los alert)
   - Iniciar / cerrar sesión
   - Modo edición para administradores (se guarda en la base)

   Cómo marcar un texto como editable:
     <h2 data-edit="categorias-titulo">Las categorías</h2>
   La clave tiene que ser única dentro de la página y el
   elemento no puede tener otras etiquetas adentro.
   ========================================================= */
(function () {
    'use strict';

    const CLAVE_TEMA = 'ma-tema';
    const pagina = document.body.dataset.pagina || 'index';
    const CLAVE_CACHE = 'ma-contenido:' + pagina;

    const estado = {
        sesion: { logueado: false },
        editando: false,
        guardando: false,
        contenidoListo: false,
        originales: {},       // texto que trae el HTML
        guardado: {},         // cambios guardados en la base para esta página
        pendientesExtra: {},  // cambios sin guardar de módulos (por ejemplo, las ternas)
        modulos: {},
    };

    /* ---------- utilidades ---------- */

    const $ = (selector, raiz = document) => raiz.querySelector(selector);
    const $$ = (selector, raiz = document) => Array.from(raiz.querySelectorAll(selector));
    const normalizar = (texto) => String(texto == null ? '' : texto).replace(/\s+/g, ' ').trim();

    function leerStorage(clave) {
        try { return localStorage.getItem(clave); } catch (e) { return null; }
    }

    function escribirStorage(clave, valor) {
        try {
            if (valor === null) localStorage.removeItem(clave);
            else localStorage.setItem(clave, valor);
        } catch (e) { /* modo privado o almacenamiento bloqueado */ }
    }

    function crear(etiqueta, atributos = {}, hijos = []) {
        const el = document.createElement(etiqueta);
        for (const [nombre, valor] of Object.entries(atributos)) {
            if (valor === false || valor == null) continue;
            if (nombre === 'class') el.className = valor;
            else if (nombre === 'text') el.textContent = valor;
            else if (nombre.startsWith('on') && typeof valor === 'function') el.addEventListener(nombre.slice(2), valor);
            else el.setAttribute(nombre, valor === true ? '' : valor);
        }
        for (const hijo of [].concat(hijos)) {
            if (hijo == null || hijo === false) continue;
            el.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
        }
        return el;
    }

    async function api(ruta, opciones = {}) {
        const init = {
            method: opciones.method || 'GET',
            headers: { Accept: 'application/json' },
            credentials: 'same-origin',
            cache: 'no-store',
        };
        if (opciones.body !== undefined) {
            init.headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(opciones.body);
        }

        let respuesta;
        try {
            respuesta = await fetch(ruta, init);
        } catch (e) {
            const error = new Error('Error de conexión. Revisá tu internet y probá de nuevo.');
            error.estado = 0;
            throw error;
        }

        let datos = {};
        try { datos = await respuesta.json(); } catch (e) { /* respuesta sin JSON */ }

        if (!respuesta.ok) {
            // El error puede venir como texto (nuestra API) o como objeto { code, message } (plataforma).
            const crudo = datos.error != null ? datos.error : datos.message;
            let mensaje = typeof crudo === 'string' ? crudo : (crudo && crudo.message) || '';
            if (!mensaje) mensaje = 'Algo salió mal (' + respuesta.status + ').';
            else if (typeof crudo === 'object' && crudo.code) mensaje += ' [' + crudo.code + ']';
            const error = new Error(mensaje);
            error.estado = respuesta.status;
            throw error;
        }
        return datos;
    }

    /* ---------- avisos ---------- */

    function toast(mensaje, tipo = 'info', duracion = 3800) {
        let contenedor = $('.ma-toasts');
        if (!contenedor) {
            contenedor = crear('div', { class: 'ma-toasts', 'aria-live': 'polite' });
            document.body.append(contenedor);
        }
        const aviso = crear('div', {
            class: 'ma-toast ma-toast-' + tipo,
            role: tipo === 'error' ? 'alert' : 'status',
            text: mensaje,
        });
        contenedor.append(aviso);
        requestAnimationFrame(() => aviso.classList.add('visible'));
        setTimeout(() => {
            aviso.classList.remove('visible');
            setTimeout(() => aviso.remove(), 300);
        }, duracion);
    }

    /* ---------- tema claro / oscuro ---------- */

    const ICONOS_TEMA =
        '<svg class="icono-sol" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>' +
        '<svg class="icono-luna" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/></svg>';

    function temaActual() {
        return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    }

    function aplicarTema(tema, animar) {
        const raiz = document.documentElement;
        if (animar) {
            raiz.classList.add('tema-transicion');
            clearTimeout(aplicarTema.timer);
            aplicarTema.timer = setTimeout(() => raiz.classList.remove('tema-transicion'), 450);
        }
        raiz.setAttribute('data-theme', tema);

        const etiqueta = tema === 'light' ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro';
        $$('[data-tema-boton]').forEach((boton) => {
            if (!boton.innerHTML.trim()) boton.innerHTML = ICONOS_TEMA;
            boton.setAttribute('aria-label', etiqueta);
            boton.title = etiqueta;
        });

        const metaColor = $('meta[name="theme-color"]');
        if (metaColor) metaColor.setAttribute('content', tema === 'light' ? '#f6f1e7' : '#080808');
    }

    function alternarTema() {
        const nuevo = temaActual() === 'light' ? 'dark' : 'light';
        escribirStorage(CLAVE_TEMA, nuevo);
        aplicarTema(nuevo, true);
    }

    /* ---------- sesión ---------- */

    function esAdmin() {
        return Boolean(estado.sesion.logueado && estado.sesion.rol === 'admin');
    }

    async function cargarSesion() {
        try {
            estado.sesion = await api('/api/sesion');
        } catch (e) {
            estado.sesion = { logueado: false };
        }
        actualizarUISesion();
    }

    function actualizarUISesion() {
        $$('[data-sesion-boton]').forEach((boton) => {
            boton.textContent = estado.sesion.logueado ? 'Cerrar sesión' : 'Iniciar sesión';
            boton.classList.toggle('is-logged', Boolean(estado.sesion.logueado));
            boton.title = estado.sesion.logueado ? 'Conectado como ' + estado.sesion.usuario : '';
        });

        if (esAdmin()) {
            actualizarBarra();
        } else {
            if (estado.editando) salirEdicion();
            quitarBarra();
        }
    }

    function construirLogin() {
        let modal = $('#loginModal');
        if (modal) return modal;

        modal = crear('div', {
            class: 'ma-modal',
            id: 'loginModal',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': 'loginTitulo',
        });
        modal.innerHTML = `
            <div class="ma-login">
                <button type="button" class="ma-close" aria-label="Cerrar">&times;</button>
                <h2 id="loginTitulo">Bienvenido</h2>
                <div class="ma-login-subtitle">MILITARY AWARDS</div>
                <form novalidate>
                    <input class="ma-input" type="text" name="usuario" placeholder="Nombre de usuario" autocomplete="username" required>
                    <input class="ma-input" type="password" name="password" placeholder="Contraseña" autocomplete="current-password" required>
                    <p class="ma-login-error" role="alert" hidden></p>
                    <button type="submit" class="ma-btn ma-btn-gold">Iniciar sesión</button>
                </form>
                <div class="ma-login-note">Acceso exclusivo para miembros autorizados.</div>
            </div>`;
        document.body.append(modal);

        const form = $('form', modal);
        const error = $('.ma-login-error', modal);
        const boton = $('button[type="submit"]', modal);

        $('.ma-close', modal).addEventListener('click', cerrarLogin);
        modal.addEventListener('click', (evento) => {
            if (evento.target === modal) cerrarLogin();
        });

        form.addEventListener('submit', async (evento) => {
            evento.preventDefault();
            const usuario = form.usuario.value.trim();
            const password = form.password.value;
            error.hidden = true;

            if (!usuario || !password) {
                error.textContent = 'Completá usuario y contraseña.';
                error.hidden = false;
                return;
            }

            boton.disabled = true;
            boton.textContent = 'Ingresando…';
            try {
                const datos = await api('/api/login', { method: 'POST', body: { usuario, password } });
                estado.sesion = { logueado: true, usuario: datos.usuario, rol: datos.rol };
                form.reset();
                cerrarLogin();
                actualizarUISesion();
                toast(
                    datos.rol === 'admin'
                        ? 'Bienvenido, ' + datos.usuario + '. Tocá «Editar página» abajo para cambiar textos.'
                        : 'Bienvenido, ' + datos.usuario + '.',
                    'ok',
                    5000
                );
            } catch (err) {
                error.textContent = err.message;
                error.hidden = false;
                form.password.select();
            } finally {
                boton.disabled = false;
                boton.textContent = 'Iniciar sesión';
            }
        });

        return modal;
    }

    let focoAntesDelLogin = null;

    function abrirLogin(mensaje) {
        const modal = construirLogin();
        focoAntesDelLogin = document.activeElement;
        const error = $('.ma-login-error', modal);
        error.hidden = !mensaje;
        error.textContent = mensaje || '';
        modal.classList.add('ma-activo');
        const campoUsuario = $('input[name="usuario"]', modal);
        (campoUsuario.value ? $('input[name="password"]', modal) : campoUsuario).focus();
    }

    function cerrarLogin() {
        const modal = $('#loginModal');
        if (!modal) return;
        modal.classList.remove('ma-activo');
        if (focoAntesDelLogin && focoAntesDelLogin.focus) focoAntesDelLogin.focus();
    }

    async function cerrarSesion() {
        if (estado.editando && hayCambiosPendientes() &&
            !confirm('Tenés cambios sin guardar. Si cerrás sesión se pierden. ¿Seguir?')) {
            return;
        }
        try {
            await api('/api/logout', { method: 'POST' });
        } catch (err) {
            toast(err.message, 'error');
            return;
        }
        if (estado.editando) descartar(true);
        estado.sesion = { logueado: false };
        actualizarUISesion();
        toast('Sesión cerrada.');
    }

    /* ---------- contenido editable ---------- */

    function registrarOriginales() {
        $$('[data-edit]').forEach((el) => {
            const clave = el.dataset.edit;
            const texto = normalizar(el.textContent);
            // Saca los saltos de línea y sangrías del HTML (al editar se verían).
            if (el.textContent !== texto) el.textContent = texto;
            if (!(clave in estado.originales)) estado.originales[clave] = texto;
        });
    }

    function valorClave(clave) {
        return Object.prototype.hasOwnProperty.call(estado.guardado, clave)
            ? estado.guardado[clave]
            : estado.originales[clave];
    }

    function pintarTextos() {
        $$('[data-edit]').forEach((el) => {
            const valor = valorClave(el.dataset.edit);
            if (valor !== undefined && normalizar(el.textContent) !== valor) el.textContent = valor;
            el.classList.remove('ma-modificado');
        });
    }

    function aplicarModulo(clave, forzar) {
        const modulo = estado.modulos[clave];
        if (!modulo) return;
        const valor = estado.guardado[clave]; // undefined = versión original
        if (!forzar && modulo.aplicado && modulo.ultimo === valor) return;
        modulo.aplicado = true;
        modulo.ultimo = valor;
        try {
            modulo.aplicar(valor);
        } catch (e) {
            console.error('No se pudo aplicar «' + clave + '»:', e);
            modulo.aplicar(undefined);
        }
    }

    function aplicarContenido(mapa) {
        estado.guardado = mapa && typeof mapa === 'object' ? mapa : {};
        pintarTextos();
        Object.keys(estado.modulos).forEach((clave) => aplicarModulo(clave));
    }

    async function cargarContenido() {
        try {
            const datos = await api('/api/contenido?pagina=' + encodeURIComponent(pagina));
            const contenido = datos.contenido || {};
            escribirStorage(CLAVE_CACHE, JSON.stringify(contenido));
            if (!estado.editando) aplicarContenido(contenido);
        } catch (e) {
            // Sin API (por ejemplo, abriendo el HTML suelto): se queda el contenido del HTML.
        }
        estado.contenidoListo = true;
        window.maContenidoListo = true;
        document.dispatchEvent(new CustomEvent('ma:contenido-listo'));
        actualizarBarra();
    }

    function cambiosDeTexto() {
        const cambios = {};
        const vistas = new Set();
        $$('[data-edit]').forEach((el) => {
            const clave = el.dataset.edit;
            if (vistas.has(clave)) return;
            vistas.add(clave);
            const valor = normalizar(el.textContent);
            if (valor === valorClave(clave)) return;
            // Si volvió al texto original, se borra el cambio guardado.
            cambios[clave] = valor === estado.originales[clave] ? null : valor;
        });
        return cambios;
    }

    function cantidadDeCambios() {
        return Object.keys(cambiosDeTexto()).length + Object.keys(estado.pendientesExtra).length;
    }

    function hayCambiosPendientes() {
        return cantidadDeCambios() > 0;
    }

    /* ---------- modo edición ---------- */

    const SOPORTA_TEXTO_PLANO = (() => {
        try {
            const prueba = document.createElement('div');
            prueba.contentEditable = 'plaintext-only';
            return prueba.contentEditable === 'plaintext-only';
        } catch (e) {
            return false;
        }
    })();

    function entrarEdicion() {
        if (!esAdmin() || estado.editando) return;
        estado.editando = true;
        document.body.classList.add('ma-editando');
        $$('[data-edit]').forEach((el) => {
            el.contentEditable = SOPORTA_TEXTO_PLANO ? 'plaintext-only' : 'true';
            el.setAttribute('spellcheck', 'true');
        });
        actualizarBarra();

        if (!leerStorage('ma-ayuda-edicion')) {
            toast('Hacé clic en cualquier texto con borde punteado para cambiarlo. Cuando termines, tocá «Guardar».', 'info', 7000);
            escribirStorage('ma-ayuda-edicion', '1');
        }
    }

    function salirEdicion() {
        estado.editando = false;
        document.body.classList.remove('ma-editando');
        $$('[data-edit]').forEach((el) => {
            el.removeAttribute('contenteditable');
            el.removeAttribute('spellcheck');
            el.classList.remove('ma-modificado');
        });
        if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
        actualizarBarra();
    }

    function descartar(silencioso) {
        pintarTextos();
        const extras = Object.keys(estado.pendientesExtra);
        estado.pendientesExtra = {};
        extras.forEach((clave) => aplicarModulo(clave, true));
        salirEdicion();
        if (!silencioso) toast('Cambios descartados.');
    }

    async function guardar() {
        if (estado.guardando) return;
        const cambios = Object.assign(cambiosDeTexto(), estado.pendientesExtra);

        if (!Object.keys(cambios).length) {
            salirEdicion();
            toast('No había cambios para guardar.');
            return;
        }

        estado.guardando = true;
        actualizarBarra();
        try {
            const datos = await api('/api/contenido', { method: 'POST', body: { pagina, cambios } });
            estado.pendientesExtra = {};
            estado.guardado = datos.contenido || {};
            // Los módulos ya muestran lo que se guardó: no hace falta volver a dibujarlos.
            Object.entries(estado.modulos).forEach(([clave, modulo]) => {
                modulo.aplicado = true;
                modulo.ultimo = estado.guardado[clave];
            });
            escribirStorage(CLAVE_CACHE, JSON.stringify(estado.guardado));
            salirEdicion();
            pintarTextos();
            toast('¡Listo! Los cambios ya están publicados.', 'ok');
        } catch (err) {
            if (err.estado === 401) {
                abrirLogin('Tu sesión venció. Volvé a entrar y tocá «Guardar» otra vez (tus cambios siguen acá).');
            } else {
                toast(err.message, 'error', 6000);
            }
        } finally {
            estado.guardando = false;
            actualizarBarra();
        }
    }

    async function restablecerPagina() {
        const ok = confirm(
            '¿Volver esta página a sus textos originales?\n\n' +
            'Se borran todos los cambios guardados de esta página. No se puede deshacer.'
        );
        if (!ok) return;

        try {
            await api('/api/contenido', { method: 'POST', body: { pagina, restablecer: true } });
        } catch (err) {
            if (err.estado === 401) abrirLogin('Tu sesión venció. Volvé a entrar.');
            else toast(err.message, 'error', 6000);
            return;
        }

        estado.pendientesExtra = {};
        estado.guardado = {};
        escribirStorage(CLAVE_CACHE, '{}');
        $$('[data-edit]').forEach((el) => {
            const original = estado.originales[el.dataset.edit];
            if (original !== undefined) el.textContent = original;
        });
        Object.keys(estado.modulos).forEach((clave) => aplicarModulo(clave, true));
        salirEdicion();
        toast('La página volvió a su versión original.', 'ok');
    }

    /* ---------- barra de administrador ---------- */

    function quitarBarra() {
        const barra = $('.ma-admin-bar');
        if (barra) barra.remove();
        document.body.classList.remove('ma-con-barra');
    }

    function actualizarBarra() {
        if (!esAdmin()) {
            quitarBarra();
            return;
        }

        let barra = $('.ma-admin-bar');
        if (!barra) {
            barra = crear('div', { class: 'ma-admin-bar', role: 'region', 'aria-label': 'Herramientas de administrador' });
            document.body.append(barra);
            document.body.classList.add('ma-con-barra');
        }

        const partes = [
            crear('span', { class: 'ma-admin-badge', text: 'ADMIN' }),
            crear('span', { class: 'ma-admin-user', text: estado.sesion.usuario || '' }),
            crear('span', { class: 'ma-admin-sep', 'aria-hidden': 'true' }),
        ];

        if (!estado.editando) {
            partes.push(crear('button', {
                type: 'button',
                class: 'ma-btn ma-btn-gold',
                disabled: !estado.contenidoListo,
                onclick: entrarEdicion,
            }, ['✎ Editar página']));
        } else {
            const cantidad = cantidadDeCambios();
            partes.push(crear('span', {
                class: 'ma-admin-info',
                text: cantidad ? cantidad + (cantidad === 1 ? ' cambio sin guardar' : ' cambios sin guardar') : 'Modo edición',
            }));

            Object.values(estado.modulos).forEach((modulo) => {
                if (!modulo.boton || !modulo.abrir) return;
                partes.push(crear('button', { type: 'button', class: 'ma-btn', onclick: () => modulo.abrir() }, [modulo.boton]));
            });

            partes.push(
                crear('button', {
                    type: 'button',
                    class: 'ma-btn ma-btn-danger',
                    title: 'Borra todos los cambios guardados de esta página',
                    onclick: restablecerPagina,
                }, ['Restaurar original']),
                crear('button', {
                    type: 'button',
                    class: 'ma-btn',
                    onclick: () => {
                        if (hayCambiosPendientes() && !confirm('¿Descartar los cambios sin guardar?')) return;
                        descartar();
                    },
                }, ['Descartar']),
                crear('button', {
                    type: 'button',
                    class: 'ma-btn ma-btn-gold',
                    disabled: estado.guardando,
                    onclick: guardar,
                }, [estado.guardando ? 'Guardando…' : 'Guardar'])
            );
        }

        barra.replaceChildren(...partes);
    }

    /* ---------- API para otros scripts (ternas, etc.) ---------- */

    function registrarModulo(clave, modulo) {
        estado.modulos[clave] = Object.assign({}, modulo, { aplicado: false, ultimo: undefined });
        aplicarModulo(clave);
        if (esAdmin()) actualizarBarra();
    }

    // valor: texto a guardar, o null para volver a la versión original.
    function marcarCambio(clave, valor) {
        const guardado = estado.guardado[clave];
        const sinCambios = valor === null ? guardado === undefined : valor === guardado;
        if (sinCambios) delete estado.pendientesExtra[clave];
        else estado.pendientesExtra[clave] = valor;
        actualizarBarra();
    }

    /* ---------- eventos ---------- */

    document.addEventListener('click', (evento) => {
        const botonTema = evento.target.closest('[data-tema-boton]');
        if (botonTema) {
            evento.preventDefault();
            alternarTema();
            return;
        }

        const botonSesion = evento.target.closest('[data-sesion-boton]');
        if (botonSesion) {
            evento.preventDefault();
            if (estado.sesion.logueado) cerrarSesion();
            else abrirLogin();
            return;
        }

        // Mientras se edita, los links no navegan (así se puede hacer clic en sus textos).
        if (estado.editando) {
            const link = evento.target.closest('a[href]');
            if (link && !link.closest('.ma-admin-bar, .ma-modal')) {
                evento.preventDefault();
                return;
            }
        }

        const proximamente = evento.target.closest('[data-proximamente]');
        if (proximamente) {
            evento.preventDefault();
            toast(proximamente.dataset.proximamente);
        }
    });

    document.addEventListener('input', (evento) => {
        const el = evento.target.closest && evento.target.closest('[data-edit]');
        if (!el || !estado.editando) return;
        el.classList.toggle('ma-modificado', normalizar(el.textContent) !== valorClave(el.dataset.edit));
        actualizarBarra();
    });

    document.addEventListener('keydown', (evento) => {
        const tecla = evento.key || '';
        const el = evento.target.closest && evento.target.closest('[data-edit]');

        if (el && estado.editando && (tecla === 'Enter' || tecla === 'Escape')) {
            evento.preventDefault();
            el.blur();
            return;
        }

        if (estado.editando && (evento.ctrlKey || evento.metaKey) && tecla.toLowerCase() === 's') {
            evento.preventDefault();
            guardar();
            return;
        }

        if (tecla === 'Escape') {
            const modal = $('#loginModal.ma-activo');
            if (modal) cerrarLogin();
        }
    });

    // En navegadores sin "plaintext-only", pegar siempre como texto plano.
    document.addEventListener('paste', (evento) => {
        const el = evento.target.closest && evento.target.closest('[data-edit]');
        if (!el || !estado.editando || SOPORTA_TEXTO_PLANO) return;
        evento.preventDefault();
        const texto = (evento.clipboardData || window.clipboardData).getData('text');
        document.execCommand('insertText', false, normalizar(texto));
    });

    window.addEventListener('beforeunload', (evento) => {
        if (estado.editando && hayCambiosPendientes()) {
            evento.preventDefault();
            evento.returnValue = '';
        }
    });

    // Header con sombra al bajar (lo usa el inicio).
    const marcarScroll = () => document.body.classList.toggle('ma-scrolled', window.scrollY > 10);
    window.addEventListener('scroll', marcarScroll, { passive: true });

    /* ---------- arranque ---------- */

    aplicarTema(temaActual(), false);
    marcarScroll();
    registrarOriginales();

    const cache = leerStorage(CLAVE_CACHE);
    if (cache) {
        try { aplicarContenido(JSON.parse(cache)); } catch (e) { escribirStorage(CLAVE_CACHE, null); }
    }

    cargarContenido();
    cargarSesion();

    window.Sitio = {
        pagina,
        toast,
        esAdmin,
        estaEditando: () => estado.editando,
        registrarModulo,
        marcarCambio,
    };
})();
