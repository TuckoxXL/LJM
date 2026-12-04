/* =========================================================
   MILITARY AWARDS — pantalla de carga y detalles de vida
   ========================================================= */
(function () {
    'use strict';

    var raiz = document.documentElement;
    var loader = document.getElementById('loader');

    /* ---------- pantalla de carga ---------- */
    // La clase "cargando" la pone el script del <head> (solo en la primera visita
    // de la sesión a las ediciones, y siempre en el inicio).
    if (loader && raiz.classList.contains('cargando')) {
        var num = loader.querySelector('.loader-num');
        var MINIMO = 2400;          // ms que dura como mínimo, para que se vea el logo
        var inicio = performance.now();
        var cargado = document.readyState === 'complete';
        var p = 0;

        try { sessionStorage.setItem('ma-loader', '1'); } catch (e) { /* sin storage */ }

        window.addEventListener('load', function () { cargado = true; });
        setTimeout(function () { cargado = true; }, 7000); // por si algo tarda de más

        var salir = function () {
            loader.classList.add('saliendo');
            document.body.classList.add('con-sello');
            setTimeout(function () {
                raiz.classList.remove('cargando');
                loader.remove();
            }, 1000);
        };

        var cuadro = function (t) {
            var meta = Math.min(100, ((t - inicio) / MINIMO) * 100);
            if (!cargado) meta = Math.min(meta, 90);   // espera a que cargue todo
            p += (meta - p) * 0.12;
            if (meta >= 100 && p > 99.5) p = 100;

            loader.style.setProperty('--p', p + '%');
            num.textContent = Math.round(p);

            if (p >= 100) setTimeout(salir, 250);
            else requestAnimationFrame(cuadro);
        };
        requestAnimationFrame(cuadro);
    } else if (loader) {
        loader.remove();
    }

    /* ---------- luz de las tarjetas de ediciones ---------- */
    document.addEventListener('pointermove', function (e) {
        var tarjeta = e.target.closest && e.target.closest('.edition-card');
        if (!tarjeta) return;
        var r = tarjeta.getBoundingClientRect();
        tarjeta.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        tarjeta.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
})();
