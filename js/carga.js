/* =========================================================
   MILITARY AWARDS — pantalla de carga
   - La primera visita de la sesión muestra la animación completa;
     al pasar de una página a otra es una versión corta.
   - Se cierra cuando la página terminó de cargar Y llegó el
     contenido editable (así no se ve el texto cambiar de golpe).
   - Si algo tarda de más, se cierra igual (tope de seguridad).
   ========================================================= */
(function () {
    'use strict';

    const pantalla = document.getElementById('ma-carga');
    if (!pantalla) return;

    const MENSAJES = [
        'Estableciendo conexión',
        'Cargando archivos',
        'Asegurando el perímetro',
        'Bienvenido, soldado',
    ];

    const reducir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let primera = true;
    try {
        primera = !sessionStorage.getItem('ma-carga-vista');
        sessionStorage.setItem('ma-carga-vista', '1');
    } catch (e) { /* almacenamiento bloqueado: se muestra completa */ }

    const MINIMO = reducir ? 400 : (primera ? 2600 : 800);   // ms que se ve como mínimo
    const MAXIMO = 7000;                                      // tope de seguridad
    const ESPERA_CONTENIDO = 4000;                            // cuánto se espera a la API

    const barra = pantalla.querySelector('.ma-carga-barra span');
    const texto = pantalla.querySelector('[data-carga-texto]');
    const porcentaje = pantalla.querySelector('[data-carga-pct]');

    const inicio = performance.now();
    let paginaLista = document.readyState === 'complete';
    let contenidoListo = Boolean(window.maContenidoListo);
    let cerrando = false;
    let valor = 0;

    if (!paginaLista) window.addEventListener('load', () => { paginaLista = true; });
    if (!contenidoListo) {
        document.addEventListener('ma:contenido-listo', () => { contenidoListo = true; }, { once: true });
        setTimeout(() => { contenidoListo = true; }, ESPERA_CONTENIDO);
    }

    function pintar(v) {
        valor = v;
        const entero = Math.round(v * 100);
        pantalla.style.setProperty('--p', v.toFixed(3));
        if (barra) barra.style.transform = 'scaleX(' + v.toFixed(3) + ')';
        if (porcentaje) porcentaje.textContent = entero + '%';
        if (texto) {
            const i = Math.min(MENSAJES.length - 1, Math.floor(v * MENSAJES.length));
            if (texto.textContent !== MENSAJES[i]) texto.textContent = MENSAJES[i];
        }
    }

    function salir() {
        if (cerrando) return;
        cerrando = true;
        pintar(1);
        pantalla.classList.add('ma-saliendo');
        pantalla.setAttribute('aria-hidden', 'true');
        setTimeout(() => pantalla.remove(), 900);
    }

    function cuadro(ahora) {
        if (cerrando) return;
        const t = ahora - inicio;
        const lista = paginaLista && contenidoListo && t >= MINIMO;

        // Sube con suavidad hasta ~92% mientras espera; al estar todo listo, completa.
        const objetivo = lista ? 1 : Math.min(0.92, 0.92 * (1 - Math.pow(1 - Math.min(t / MINIMO, 1), 2)));
        const siguiente = valor + (objetivo - valor) * (lista ? 0.25 : 0.12);
        pintar(lista && siguiente > 0.985 ? 1 : siguiente);

        if (lista && valor >= 1) return setTimeout(salir, 250);
        if (t > MAXIMO) return salir();
        requestAnimationFrame(cuadro);
    }

    // Si vuelve con "atrás" desde la caché del navegador, no se vuelve a mostrar.
    window.addEventListener('pageshow', (evento) => {
        if (evento.persisted) pantalla.remove();
    });

    pintar(0);
    requestAnimationFrame(cuadro);
})();
