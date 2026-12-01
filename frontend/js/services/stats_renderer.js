/**
 * @file stats_renderer.js
 * @brief Renderizador compartido de estadísticas (KPIs, tablas y gráficos Chart.js).
 * @project Consultora Médica
 */

const statsRenderer = {
    charts: {},

    destroyChart(id) {
        if (this.charts[id]) {
            this.charts[id].destroy();
            delete this.charts[id];
        }
    },

    /**
     * @brief Dibuja KPIs y tabla descriptiva.
     */
    renderDescriptiva(descData, regData, unidad1 = null) {
        const kpis = document.getElementById('kpis');
        if (kpis) {
            UI.clear(kpis);
            const items = [
                ['Consultas (n)', descData.n_total],
                ['Media global (min)', Number(descData.general.media).toFixed(2)],
                ['CV global (%)', Number(descData.general.cv).toFixed(2)],
                ['Riesgo según CV global', descData.nivel_riesgo_general || 'N/D']
            ];
            items.forEach(([label, value]) => {
                const card = UI.el('div', 'cm-kpi');
                card.appendChild(UI.el('div', 'kpi-label', label));
                card.appendChild(UI.el('div', 'kpi-value', value));
                kpis.appendChild(card);
            });
        }

        const container = document.getElementById('tablaDescriptiva');
        if (container) {
            UI.clear(container);
            const rows = descData.doctores.map(d => [
                d.medico,
                d.especialidad,
                d.anios_experiencia,
                d.n,
                Number(d.media).toFixed(2),
                Number(d.mediana).toFixed(2),
                Number(d.desviacion).toFixed(2),
                Number(d.cv).toFixed(2) + '%',
                Number(d.iqr).toFixed(2),
                UI.badge(d.nivel_riesgo, d.nivel_riesgo),
                d.diagnostico
            ]);
            container.appendChild(UI.buildTable(
                ['Médico', 'Especialidad', 'Exp. (años)', 'n', 'Media (min)', 'Mediana', 'Desvío', 'CV', 'IQR', 'Riesgo', 'Diagnóstico'],
                rows
            ));
        }

        const posContainer = document.getElementById('tablaMedidasPosicion');
        if (posContainer && descData.medidas_posicion && descData.general) {
            UI.clear(posContainer);
            const mp = descData.medidas_posicion;
            const g = descData.general;
            const fila = (campo, valor) => {
                const tr = document.createElement('tr');
                tr.appendChild(UI.el('td', null, campo));
                tr.appendChild(UI.el('td', null, valor));
                return tr;
            };

            const tabla = UI.el('table', 'cm-table');
            const tbody = document.createElement('tbody');

            const modaInfo = (unidad1 && unidad1.forma) ? unidad1.forma : null;

            const filas = [];

            // Medidas de tendencia central primero: media, mediana y moda
            filas.push(['Media (min)', Number(g.media).toFixed(2)]);
            filas.push(['Mediana (min)', Number(mp.mediana).toFixed(2)]);
            if (modaInfo) {
                const modasTexto = modaInfo.modas.map(v => Number(v).toFixed(2)).join(', ');
                filas.push(['Moda (min)', `${modasTexto} — frecuencia ${modaInfo.moda_frecuencia}`]);
            }

            // Medidas de posición
            filas.push(
                ['n (tamaño muestral)', mp.n],
                ['Mínimo (min)', Number(mp.min).toFixed(2)],
                ['Percentil 10 — P10 muestral (min)', mp.p10 !== undefined ? Number(mp.p10).toFixed(2) : '-'],
                ['Primer cuartil Q1 (min)', Number(mp.q1).toFixed(2)],
                ['Tercer cuartil Q3 (min)', Number(mp.q3).toFixed(2)],
                ['Percentil 90 — P90 muestral (min)', mp.p90 !== undefined ? Number(mp.p90).toFixed(2) : '-'],
                ['Máximo (min)', Number(mp.max).toFixed(2)],
                ['Rango intercuartílico IQR (min)', Number(mp.iqr).toFixed(2)]
            );

            // Medidas de dispersión
            filas.push(
                ['Varianza muestral s²', Number(g.varianza).toFixed(2)],
                ['Desvío estándar muestral s (min)', Number(g.desviacion).toFixed(2)],
                ['Varianza poblacional σ²', Number(g.varianza * (g.n - 1) / g.n).toFixed(2)],
                ['Desvío estándar poblacional σ (min)', Number(Math.sqrt(g.varianza * (g.n - 1) / g.n)).toFixed(2)],
                ['Coeficiente de Variación', Number(g.cv).toFixed(2) + '%']
            );

            filas.forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
            tabla.appendChild(tbody);
            posContainer.appendChild(tabla);
        }
    },

    /**
     * @brief Dibuja los dos gráficos de regresión (scatter + recta + centroide).
     */
    renderRegresion(regData) {
        this.renderAsociacion(regData);
        this.destroyChart('chartEdad');
        this.destroyChart('chartExp');

        const scatterPoints = (xs, ys) => xs.map((x, i) => ({ x, y: ys[i] }));

        const canvasEdad = document.getElementById('chartEdad');
        if (canvasEdad && regData.registros.length >= 3) {
            const m = regData.modelo_edad;
            const edades = regData.registros.map(r => r.edad);
            const tiempos = regData.registros.map(r => r.tiempo);
            const xMin = Math.min(...edades);
            const xMax = Math.max(...edades);

            this.charts.chartEdad = new Chart(canvasEdad, {
                type: 'scatter',
                data: {
                    datasets: [
                        {
                            label: `Turnos observados (n=${edades.length})`,
                            data: scatterPoints(edades, tiempos),
                            backgroundColor: '#1F77B4'
                        },
                        {
                            label: `Recta: ŷ = ${m.a.toFixed(2)} + ${m.b.toFixed(2)}x`,
                            data: [{ x: xMin, y: m.a + m.b * xMin }, { x: xMax, y: m.a + m.b * xMax }],
                            type: 'line',
                            borderColor: '#D62728',
                            borderWidth: 2,
                            pointRadius: 0,
                            fill: false
                        },
                        {
                            label: 'Centro de Medias',
                            data: [{ x: m.mean_x, y: m.mean_y }],
                            backgroundColor: '#2CA02C',
                            pointRadius: 8
                        }
                    ]
                },
                options: {
                    scales: {
                        x: { title: { display: true, text: 'Edad del Paciente (años)' } },
                        y: { title: { display: true, text: 'Tiempo de Atención (min)' } }
                    }
                }
            });
        }

        const canvasExp = document.getElementById('chartExp');
        if (canvasExp && regData.registros.length >= 3) {
            const m = regData.modelo_exp;
            const exps = regData.registros.map(r => r.experiencia);
            const tiempos = regData.registros.map(r => r.tiempo);
            const xMin = Math.min(...exps);
            const xMax = Math.max(...exps);

            this.charts.chartExp = new Chart(canvasExp, {
                type: 'scatter',
                data: {
                    datasets: [
                        {
                            label: `Turnos observados (n=${exps.length})`,
                            data: scatterPoints(exps, tiempos),
                            backgroundColor: '#9467BD'
                        },
                        {
                            label: `Recta: ŷ = ${m.a.toFixed(2)} + ${m.b.toFixed(2)}x`,
                            data: [{ x: xMin, y: m.a + m.b * xMin }, { x: xMax, y: m.a + m.b * xMax }],
                            type: 'line',
                            borderColor: '#D62728',
                            borderWidth: 2,
                            pointRadius: 0,
                            fill: false
                        },
                        {
                            label: 'Centro de Medias',
                            data: [{ x: m.mean_x, y: m.mean_y }],
                            backgroundColor: '#2CA02C',
                            pointRadius: 8
                        }
                    ]
                },
                options: {
                    scales: {
                        x: { title: { display: true, text: 'Años de Experiencia' } },
                        y: { title: { display: true, text: 'Tiempo de Atención (min)' } }
                    }
                }
            });
        }

        const container = document.getElementById('tablaOutliers');
        if (container) {
            UI.clear(container);
            if (regData.outliers.length === 0) {
                container.appendChild(UI.el('p', null, 'No se detectaron casos atípicos.'));
            } else {
                const rows = regData.outliers.map(o => [
                    o.info.medico || '-',
                    o.x,
                    o.y_real,
                    Number(o.y_pred).toFixed(2),
                    Number(o.residuo).toFixed(2),
                    Number(regData.modelo_edad.se).toFixed(2)
                ]);
                container.appendChild(UI.buildTable(
                    ['Médico', 'Edad', 'Tiempo real', 'Tiempo predicho', 'Residuo', 'se'],
                    rows
                ));
            }
        }

        // Inferencia: test de hipótesis, intervalos y ANOVA
        this.renderInferencia('tablaInferencia', regData.inferencia_edad, regData.modelo_edad);
        this.renderAnova('tablaAnova', regData.inferencia_edad);

        // Gráfico de residuos vs valores predichos
        this.destroyChart('chartResiduos');
        const canvasRes = document.getElementById('chartResiduos');
        if (canvasRes && regData.registros.length >= 3) {
            const m = regData.modelo_edad;
            this.charts.chartResiduos = new Chart(canvasRes, {
                type: 'scatter',
                data: {
                    datasets: [
                        {
                            label: 'Residuos e = y - ŷ',
                            data: m.y_pred.map((yp, i) => ({ x: yp, y: m.residuos[i] })),
                            backgroundColor: '#1F77B4'
                        },
                        {
                            label: 'Línea de referencia e = 0',
                            data: [{ x: Math.min(...m.y_pred), y: 0 }, { x: Math.max(...m.y_pred), y: 0 }],
                            type: 'line',
                            borderColor: '#D62728',
                            borderWidth: 2,
                            pointRadius: 0,
                            fill: false
                        }
                    ]
                },
                options: {
                    scales: {
                        x: { title: { display: true, text: 'Valores predichos ŷ (min)' } },
                        y: { title: { display: true, text: 'Residuo e (min)' } }
                    }
                }
            });
        }
    },

    /**
     * @brief Tabla consolidada de asociación lineal: covarianza, Pearson, R² y Spearman.
     */
    renderAsociacion(regData, containerId = 'tablaAsociacion') {
        const container = document.getElementById(containerId);
        if (!container || !regData || !regData.modelo_edad) return;
        UI.clear(container);
        const m = regData.modelo_edad;
        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };
        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Covarianza muestral sxy (edad, tiempo)', Number(m.cov_xy).toFixed(2)],
            ['Coeficiente de Pearson r (edad, tiempo)', Number(m.r).toFixed(4)],
            ['Fuerza de la asociación', regData.fuerza_edad],
            ['Sentido de la asociación', regData.sentido_edad],
            ['Coeficiente de determinación R²', Number(m.r2).toFixed(4) + ' — el ' + (Number(m.r2) * 100).toFixed(2) + '% de la variabilidad del tiempo se explica por la edad'],
            ['Coeficiente de Spearman ρ (correlación por rangos)', Number(regData.spearman_edad).toFixed(4)]
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Tabla de inferencia: test t de la pendiente, IC 95% y métricas del modelo.
     */
    renderInferencia(containerId, inf, modelo) {
        const container = document.getElementById(containerId);
        if (!container) return;
        UI.clear(container);

        if (!inf || inf.p_valor === null) {
            container.appendChild(UI.el('p', null, 'Datos insuficientes para inferencia (n < 3).'));
            return;
        }

        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };

        const pTexto = inf.p_valor < 0.0001
            ? '< 0.0001'
            : Number(inf.p_valor).toFixed(4);

        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['R² ajustado', Number(inf.r2_ajustado).toFixed(4)],
            ['Error estándar de la estimación se', Number(modelo.se).toFixed(3)],
            ['Error estándar de la pendiente se(b)', Number(inf.se_b).toFixed(4)],
            ['Estadístico t (pendiente)', Number(inf.t).toFixed(3)],
            ['Grados de libertad', inf.gl],
            ['Valor p (bilateral)', pTexto],
            ['Decisión (α = 0.05)', inf.significativo ? 'H0 RECHAZADA: la relación es estadísticamente significativa' : 'H0 NO rechazada: sin evidencia suficiente'],
            ['IC 95% de la pendiente b', `[${Number(inf.ic_pendiente[0]).toFixed(3)} ; ${Number(inf.ic_pendiente[1]).toFixed(3)}]`]
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Tabla ANOVA de la regresión (descomposición de la varianza).
     */
    renderAnova(containerId, inf) {
        const container = document.getElementById(containerId);
        if (!container) return;
        UI.clear(container);

        if (!inf || !inf.anova || inf.anova.sct === null) {
            container.appendChild(UI.el('p', null, 'Datos insuficientes para la tabla ANOVA.'));
            return;
        }

        const a = inf.anova;
        const rows = [
            ['Regresión (explicada)', Number(a.sce).toFixed(2), a.gl_reg, Number(a.cm_reg).toFixed(2), Number(a.F).toFixed(2), a.p < 0.0001 ? '< 0.0001' : Number(a.p).toFixed(4)],
            ['Residuos (no explicada)', Number(a.scr).toFixed(2), a.gl_res, Number(a.cm_res).toFixed(2), '-', '-'],
            ['Total', Number(a.sct).toFixed(2), a.gl_tot, '-', '-', '-']
        ];
        container.appendChild(UI.buildTable(
            ['Fuente de variación', 'Suma de cuadrados', 'gl', 'Cuadrado medio', 'F', 'Valor p'],
            rows
        ));
    },

    /**
     * @brief Dispersión en vivo: edad vs tiempo real con recta de regresión y centroide.
     */
    renderDispersionReal(data) {
        this.destroyChart('chartDispersionReal');
        const canvas = document.getElementById('chartDispersionReal');
        if (!canvas || !data || !data.regresion_edad_real || !data.registros || data.registros.length < 3) return;
        const m = data.regresion_edad_real.modelo;
        const puntos = data.registros.map(r => ({ x: r.edad, y: r.real }));
        const edades = data.registros.map(r => r.edad);
        const xMin = Math.min(...edades);
        const xMax = Math.max(...edades);
        this.charts.chartDispersionReal = new Chart(canvas, {
            type: 'scatter',
            data: {
                datasets: [
                    {
                        label: `Turnos reales (n=${data.registros.length})`,
                        data: puntos,
                        backgroundColor: '#1F77B4'
                    },
                    {
                        label: `Recta: ŷ = ${Number(m.a).toFixed(2)} + ${Number(m.b).toFixed(2)}x`,
                        data: [{ x: xMin, y: m.a + m.b * xMin }, { x: xMax, y: m.a + m.b * xMax }],
                        type: 'line',
                        borderColor: '#D62728',
                        borderWidth: 2,
                        pointRadius: 0,
                        fill: false
                    },
                    {
                        label: 'Centro de Medias',
                        data: [{ x: m.mean_x, y: m.mean_y }],
                        backgroundColor: '#2CA02C',
                        pointRadius: 8
                    }
                ]
            },
            options: {
                scales: {
                    x: { title: { display: true, text: 'Edad del Paciente (años)' } },
                    y: { title: { display: true, text: 'Tiempo Real de Atención (min)' } }
                }
            }
        });
    },

    /**
     * @brief Tabla de casos atípicos por residuos (|e| > 2·se) del modelo en vivo.
     */
    renderOutliersResiduos(modelo, containerId) {
        const container = document.getElementById(containerId);
        if (!container || !modelo) return;
        UI.clear(container);
        if (modelo.outliers.length === 0) {
            container.appendChild(UI.el('p', null, 'No se detectaron casos atípicos en la operación en vivo.'));
            return;
        }
        const rows = modelo.outliers.map(o => [
            (o.info && o.info.medico) || '-',
            o.x,
            o.y_real,
            Number(o.y_pred).toFixed(2),
            Number(o.residuo).toFixed(2),
            Number(modelo.se).toFixed(2)
        ]);
        container.appendChild(UI.buildTable(
            ['Médico', 'Edad', 'Tiempo real', 'Tiempo predicho', 'Residuo', 'se'],
            rows
        ));
    },

    /**
     * @brief Predicción y calibración del modelo: tiempo estimado vs tiempo real.
     */
    renderCalibracion(data, containerId = 'tablaCalibracion') {
        const container = document.getElementById(containerId);
        if (!container || !data || !data.regresion_calibracion) return;
        UI.clear(container);
        const cal = data.regresion_calibracion;
        const m = cal.modelo;
        const calidad = cal.r >= 0.8 ? 'Calibración alta: el modelo predice muy bien el tiempo real.'
            : cal.r >= 0.5 ? 'Calibración media: aceptable pero mejorable.'
                : 'Calibración baja: conviene reestimar el modelo de predicción.';
        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };
        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Recta de calibración', `Real = ${Number(m.a).toFixed(2)} + ${Number(m.b).toFixed(4)} · Estimado`],
            ['Coeficiente de Pearson (estimado vs real)', Number(cal.r).toFixed(4)],
            ['Coeficiente de determinación R²', Number(cal.r2).toFixed(4)],
            ['Fuerza y sentido', `${cal.fuerza} — ${cal.sentido}`],
            ['ρ de Spearman (estimado vs real)', data.spearman_calibracion !== undefined && data.spearman_calibracion !== null ? Number(data.spearman_calibracion).toFixed(4) : '-'],
            ['Interpretación (predicción)', calidad]
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Renderiza el análisis de turnos reales: KPIs, tabla por doctor,
     *        gráfico de espera/demora y detalle de atendidos.
     */
    renderTurnosAnalisis(data) {
        // --- Bivariada sobre datos en vivo (Segundo Cuatrimestre) ---
        if (data.contingencia) {
            this.renderContingencia(data.contingencia, 'tablaContingencia');
        }
        if (data.regresion_edad_real) {
            this.renderAsociacion({
                modelo_edad: data.regresion_edad_real.modelo,
                fuerza_edad: data.regresion_edad_real.fuerza,
                sentido_edad: data.regresion_edad_real.sentido,
                spearman_edad: data.spearman_real
            }, 'tablaAsociacion');
            this.renderDispersionReal(data);
            this.renderOutliersResiduos(data.regresion_edad_real.modelo, 'tablaOutliersResiduos');
            this.renderAnova('tablaAnovaReal', data.inferencia_real);
        }
        if (data.inversa_real) {
            this.renderRegresionInversa(data.inversa_real, 'tablaRegresionInversa', 'chartRegresionInversa');
        }
        this.renderCalibracion(data, 'tablaCalibracion');

        const kpis = document.getElementById('kpisTurnos');
        if (kpis) {
            UI.clear(kpis);
            const items = [
                ['Turnos totales', data.n_total_turnos],
                ['Atendidos', data.n_atendidos],
                ['Media tiempo real (min)', data.general.media_real],
                ['CV tiempo real (%)', data.general.cv_real],
                ['Media espera (min)', data.general.media_espera !== null ? data.general.media_espera : '-'],
                ['Media demora (min)', data.general.media_demora !== null ? data.general.media_demora : '-'],
                ['r calibración (est vs real)', Number(data.regresion_calibracion.r).toFixed(4)],
                ['ρ Spearman (edad vs real)', Number(data.spearman_real).toFixed(4)]
            ];
            items.forEach(([label, value]) => {
                const card = UI.el('div', 'cm-kpi');
                card.appendChild(UI.el('div', 'kpi-label', label));
                card.appendChild(UI.el('div', 'kpi-value', value));
                kpis.appendChild(card);
            });
        }

        const container = document.getElementById('tablaAnalisisTurnos');
        if (container) {
            UI.clear(container);
            const rows = data.doctores.map(d => [
                d.medico,
                d.especialidad,
                d.n_atendidos,
                d.media_real,
                d.desviacion_real,
                d.cv_real + '%',
                UI.badge(d.nivel_riesgo, d.nivel_riesgo),
                d.media_demora !== null ? d.media_demora : '-',
                d.media_espera !== null ? d.media_espera : '-',
                d.n_esperas
            ]);
            container.appendChild(UI.buildTable(
                ['Médico', 'Especialidad', 'n atendidos', 'Media real (min)', 'Desvío real', 'CV real', 'Riesgo', 'Demora media', 'Espera media', 'n esperas'],
                rows
            ));
        }

        this.destroyChart('chartEspera');
        const canvas = document.getElementById('chartEspera');
        if (canvas && data.doctores.length > 0) {
            this.charts.chartEspera = new Chart(canvas, {
                type: 'bar',
                data: {
                    labels: data.doctores.map(d => d.medico),
                    datasets: [
                        {
                            label: 'Espera media (min)',
                            data: data.doctores.map(d => d.media_espera),
                            backgroundColor: '#1F77B4'
                        },
                        {
                            label: 'Demora media (min)',
                            data: data.doctores.map(d => d.media_demora),
                            backgroundColor: '#D62728'
                        }
                    ]
                },
                options: {
                    scales: {
                        y: { title: { display: true, text: 'Minutos' } }
                    }
                }
            });
        }

        const detalle = document.getElementById('tablaRegistrosTurnos');
        if (detalle) {
            UI.clear(detalle);
            if (data.registros.length === 0) {
                detalle.appendChild(UI.el('p', null, 'Aún no hay turnos atendidos con tiempo real cargado.'));
            } else {
                const rows = data.registros.map(r => [
                    r.fecha,
                    r.hora,
                    r.paciente,
                    r.edad !== null ? r.edad : '-',
                    r.medico,
                    Number(r.estimado).toFixed(2),
                    r.real,
                    r.demora,
                    r.espera !== null ? r.espera : '-'
                ]);
                detalle.appendChild(UI.buildTable(
                    ['Fecha', 'Hora', 'Paciente', 'Edad', 'Médico', 'Estimado', 'Real', 'Demora', 'Espera'],
                    rows
                ));
            }
        }

        // Inferencia del modelo real y residuos reales
        this.renderInferencia('tablaInferenciaReal', data.inferencia_real, data.regresion_edad_real.modelo);

        this.destroyChart('chartResiduosReales');
        const canvasResReal = document.getElementById('chartResiduosReales');
        if (canvasResReal && data.registros.length >= 3) {
            const m = data.regresion_edad_real.modelo;
            this.charts.chartResiduosReales = new Chart(canvasResReal, {
                type: 'scatter',
                data: {
                    datasets: [
                        {
                            label: 'Residuos reales e = y - ŷ',
                            data: m.y_pred.map((yp, i) => ({ x: yp, y: m.residuos[i] })),
                            backgroundColor: '#1F77B4'
                        },
                        {
                            label: 'Línea de referencia e = 0',
                            data: [{ x: Math.min(...m.y_pred), y: 0 }, { x: Math.max(...m.y_pred), y: 0 }],
                            type: 'line',
                            borderColor: '#D62728',
                            borderWidth: 2,
                            pointRadius: 0,
                            fill: false
                        }
                    ]
                },
                options: {
                    scales: {
                        x: { title: { display: true, text: 'Valores predichos ŷ (min)' } },
                        y: { title: { display: true, text: 'Residuo e (min)' } }
                    }
                }
            });
        }
    },

    /**
     * @brief Diagrama de caja (box-plot) dibujado con un plugin propio de Chart.js
     *        (caja Q1-Q3, mediana, bigotes y outliers de Tukey como puntos rojos).
     * @param {string} canvasId - Id del canvas.
     * @param {Array<{label:string, valores:number[]}>} items
     * @param {string} unidad - Etiqueta del eje Y.
     */
    renderBoxplot(canvasId, items, unidad) {
        this.destroyChart(canvasId);
        const canvas = document.getElementById(canvasId);
        if (!canvas || !items || items.length === 0) return;

        const cuantil = (ordenados, q) => {
            const pos = q * (ordenados.length - 1);
            const base = Math.floor(pos);
            const resto = pos - base;
            return ordenados[base] + (ordenados[base + 1] !== undefined ? (ordenados[base + 1] - ordenados[base]) * resto : 0);
        };

        const boxPlugin = {
            id: 'cmBoxplot',
            afterDatasetsDraw(chart) {
                const { ctx, scales } = chart;
                const x = scales.x;
                const y = scales.y;
                const bw = 22;

                items.forEach((item, i) => {
                    const v = [...item.valores].sort((a, b) => a - b);
                    if (v.length < 2) return;
                    const q1 = cuantil(v, 0.25);
                    const med = cuantil(v, 0.5);
                    const q3 = cuantil(v, 0.75);
                    const iqr = q3 - q1;
                    const cercoInf = q1 - 1.5 * iqr;
                    const cercoSup = q3 + 1.5 * iqr;

                    const xp = x.getPixelForValue(i);
                    const y1 = y.getPixelForValue(q1);
                    const y3 = y.getPixelForValue(q3);

                    // Caja
                    ctx.fillStyle = 'rgba(34, 44, 103, 0.12)';
                    ctx.fillRect(xp - bw / 2, y3, bw, y1 - y3);
                    ctx.strokeStyle = '#222c67';
                    ctx.lineWidth = 1.5;
                    ctx.strokeRect(xp - bw / 2, y3, bw, y1 - y3);

                    // Mediana
                    const ym = y.getPixelForValue(med);
                    ctx.strokeStyle = '#b91c1c';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(xp - bw / 2, ym);
                    ctx.lineTo(xp + bw / 2, ym);
                    ctx.stroke();

                    // Bigotes (hasta el dato más extremo dentro de las cercas)
                    const bigoteInf = v.find(val => val >= cercoInf);
                    const bigoteSup = [...v].reverse().find(val => val <= cercoSup);
                    if (bigoteInf !== undefined && bigoteSup !== undefined) {
                        const yl = y.getPixelForValue(bigoteInf);
                        const yh = y.getPixelForValue(bigoteSup);
                        ctx.strokeStyle = '#222c67';
                        ctx.lineWidth = 1;
                        ctx.beginPath();
                        ctx.moveTo(xp, y1);
                        ctx.lineTo(xp, yl);
                        ctx.moveTo(xp, y3);
                        ctx.lineTo(xp, yh);
                        ctx.stroke();
                        ctx.beginPath();
                        ctx.moveTo(xp - bw / 4, yl);
                        ctx.lineTo(xp + bw / 4, yl);
                        ctx.moveTo(xp - bw / 4, yh);
                        ctx.lineTo(xp + bw / 4, yh);
                        ctx.stroke();
                    }

                    // Outliers (Tukey)
                    ctx.fillStyle = '#b91c1c';
                    v.filter(val => val < cercoInf || val > cercoSup).forEach(val => {
                        ctx.beginPath();
                        ctx.arc(xp, y.getPixelForValue(val), 3, 0, Math.PI * 2);
                        ctx.fill();
                    });
                });
            }
        };

        const todos = items.flatMap(i => i.valores);
        this.charts[canvasId] = new Chart(canvas, {
            type: 'scatter',
            plugins: [boxPlugin],
            data: { datasets: [{ data: [] }] },
            options: {
                responsive: true,
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        type: 'linear',
                        min: -0.5,
                        max: items.length - 0.5,
                        ticks: { stepSize: 1, callback: (v) => (items[v] ? items[v].label : '') }
                    },
                    y: {
                        min: Math.min(...todos) - 2,
                        max: Math.max(...todos) + 2,
                        title: { display: true, text: unidad }
                    }
                }
            }
        });
    },

    /**
     * @brief Tabla de probabilidades (modelo normal y binomial).
     */
    renderProbabilidades(data, containerId, regData) {
        const container = document.getElementById(containerId);
        if (!container) return;
        UI.clear(container);

        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };

        const p = regData.probabilidades || {};

        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Modelo ajustado', `T ~ N(μ = ${p.media} min, σ = ${p.desvio} min)`],
            ['P(T > 30 min)', (Number(p.p_mayor_30) * 100).toFixed(2) + '%'],
            ['P(T > 40 min)', (Number(p.p_mayor_40) * 100).toFixed(2) + '%'],
            ['P(25 < T < 35 min)', (Number(p.p_entre_25_35) * 100).toFixed(2) + '%'],
            ['Percentil 90 del modelo normal (μ + z₀.₉₀·σ)', Number(p.percentil_90).toFixed(2) + ' min']
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Tabla de probabilidades de la operación real + tabla binomial.
     */
    renderProbabilidadesReales(data, containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;
        UI.clear(container);

        const p = data.probabilidades || {};
        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };

        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Tiempo real: P(T > 35 min)', p.reales ? (Number(p.reales.p_mayor_35) * 100).toFixed(2) + '%' : '-'],
            ['Tiempo real: P(T > 40 min)', p.reales ? (Number(p.reales.p_mayor_40) * 100).toFixed(2) + '%' : '-'],
            ['Demora: P(demora > 10 min)', p.demoras && p.demoras.p_mayor_10 !== null ? (Number(p.demoras.p_mayor_10) * 100).toFixed(2) + '%' : '-'],
            ['Proporción de turnos que se demoran (p)', p.demoras ? (Number(p.demoras.p_demora_positiva) * 100).toFixed(2) + '%' : '-'],
            ['Espera: P(espera > 20 min)', p.esperas && p.esperas.p_mayor_20 !== null ? (Number(p.esperas.p_mayor_20) * 100).toFixed(2) + '%' : '-']
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));

        if (p.binomial && p.binomial.tabla) {
            tbody.appendChild(fila('', ''));
            tbody.appendChild(fila('Modelo binomial de la operación', 'Tema de la unidad de Probabilidades (con P(X = k), F(k), E(X) y V(X))'));
        }
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Tabla de outliers por criterio de Tukey (1.5·IQR).
     */
    renderOutliersIQR(datosMuestra, datosReales, containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;
        UI.clear(container);

        if (!datosReales || !datosReales.outliers_iqr_doctores) {
            container.appendChild(UI.el('p', null, 'Sin datos suficientes.'));
            return;
        }

        const rows = datosReales.outliers_iqr_doctores.map(d => [
            d.medico,
            Number(d.cerco_inferior).toFixed(2),
            Number(d.cerco_superior).toFixed(2),
            d.atipicos.length,
            d.atipicos.length > 0 ? d.atipicos.map(v => Number(v).toFixed(1)).join(', ') : '-'
        ]);
        container.appendChild(UI.buildTable(
            ['Médico', 'Cerco inferior (min)', 'Cerco superior (min)', 'n atípicos', 'Valores atípicos'],
            rows
        ));
    },

    /**
     * @brief Renderiza el complemento de las unidades del programa
     *        (frecuencias, forma, contingencia, VA, LGN, muestreo e inferencia).
     */
    renderUnidad1(data) {
        this.renderDatosMuestra(data);
        this.renderFrecuencias(data);
        this.renderFrecuenciasAgrupadas(data);
        this.renderHistograma(data);
        this.renderOjiva(data);
        this.renderTalloHoja(data);
        this.renderModaAsimetria(data);
    },

    /**
     * @brief Tarjeta "Los datos que analizamos": matriz compacta con los n valores crudos.
     *        Se lee de izquierda a derecha y de arriba hacia abajo (10 columnas).
     */
    renderDatosMuestra(data) {
        const container = document.getElementById('tablaDatos');
        if (!container || !Array.isArray(data.datos) || data.datos.length === 0) return;
        UI.clear(container);
        const valores = data.datos;
        const cols = 10;
        const tabla = UI.el('table', 'cm-table cm-datos');
        const tbody = document.createElement('tbody');
        for (let i = 0; i < valores.length; i += cols) {
            const tr = document.createElement('tr');
            for (let j = 0; j < cols; j++) {
                const v = valores[i + j];
                tr.appendChild(UI.el('td', 'cm-datos-celda', v !== undefined ? String(v) : ''));
            }
            tbody.appendChild(tr);
        }
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Tabla de frecuencias para datos sin agrupar.
     */
    renderFrecuencias(data) {
        const container = document.getElementById('tablaFrecuencias');
        if (!container || !data.frecuencias) return;
        UI.clear(container);
        const f = data.frecuencias;
        const rows = f.filas.map(r => [
            r.valor,
            r.fi,
            Number(r.hi).toFixed(4),
            r.Fi,
            (Number(r.Hi) * 100).toFixed(2) + '%'
        ]);
        rows.push(['Total', f.n, '1.0000', '', '100.00%']);
        container.appendChild(UI.buildTable(
            ['Tiempo (min)', 'fi (absoluta)', 'hi (relativa)', 'Fi (acumulada)', 'Hi (%)'],
            rows
        ));
    },

    /**
     * @brief Tabla de frecuencias agrupadas por intervalos de clase + media/mediana/moda agrupadas.
     */
    renderFrecuenciasAgrupadas(data) {
        const container = document.getElementById('tablaFrecuenciasAgrupadas');
        if (!container || !data.agrupadas) return;
        UI.clear(container);
        const a = data.agrupadas;
        const rows = a.clases.map(c => [
            `[${Number(c.li).toFixed(1)} ; ${Number(c.ls).toFixed(1)})`,
            Number(c.mc).toFixed(2),
            c.fi,
            (Number(c.hi) * 100).toFixed(2) + '%',
            c.Fi,
            (Number(c.Hi) * 100).toFixed(2) + '%'
        ]);
        rows.push(['Total', '', a.n, '100.00%', '', '']);
        container.appendChild(UI.buildTable(
            ['Intervalo de clase', 'Marca de clase', 'fi', 'hi (%)', 'Fi', 'Hi (%)'],
            rows
        ));

        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };
        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Criterio de agrupación', `Regla de Sturges: k = 1 + 3.322·log10(n) → ${a.k} intervalos de amplitud ${a.amplitud} min`],
            ['Clase modal (mayor fi)', `[${Number(a.clase_modal.li).toFixed(1)} ; ${Number(a.clase_modal.ls).toFixed(1)}) con fi = ${a.clase_modal.fi}`]
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Histograma (barras) + polígono de frecuencias (línea).
     */
    renderHistograma(data) {
        this.destroyChart('chartHistograma');
        const canvas = document.getElementById('chartHistograma');
        if (!canvas || !data.agrupadas) return;
        const a = data.agrupadas;
        const labels = a.clases.map(c => `[${Number(c.li).toFixed(1)} ; ${Number(c.ls).toFixed(1)})`);
        this.charts.chartHistograma = new Chart(canvas, {
            type: 'bar',
            data: {
                labels,
                datasets: [
                    {
                        label: 'Frecuencia absoluta fi',
                        data: a.clases.map(c => c.fi),
                        backgroundColor: 'rgba(31, 119, 180, 0.65)',
                        borderColor: '#1F77B4',
                        borderWidth: 1
                    },
                    {
                        label: 'Polígono de frecuencias',
                        data: a.clases.map(c => c.fi),
                        type: 'line',
                        borderColor: '#D62728',
                        borderWidth: 2,
                        pointRadius: 4,
                        backgroundColor: '#D62728',
                        tension: 0,
                        fill: false
                    }
                ]
            },
            options: {
                scales: {
                    x: { title: { display: true, text: 'Tiempo de atención (intervalos de clase)' } },
                    y: { title: { display: true, text: 'Frecuencia' }, beginAtZero: true }
                }
            }
        });
    },

    /**
     * @brief Ojiva: frecuencias acumuladas Fi con eje X lineal (límites superiores de clase)
     *        y la ubicación de Q1, mediana, Q3, P10 y P90 marcada sobre la curva,
     *        como pide el temario (ubicación de medidas en frecuencias acumuladas).
     */
    renderOjiva(data) {
        this.destroyChart('chartOjiva');
        const canvas = document.getElementById('chartOjiva');
        if (!canvas || !data.agrupadas || !Array.isArray(data.datos) || data.datos.length === 0) return;
        const a = data.agrupadas;
        const valores = [...data.datos].sort((x, y) => x - y);
        const n = valores.length;

        // Percentil muestral por interpolación (misma fórmula del backend: posición q·(n−1))
        const percentil = (q) => {
            const pos = q * (n - 1);
            const base = Math.floor(pos);
            const resto = pos - base;
            return valores[base] + (valores[base + 1] !== undefined ? (valores[base + 1] - valores[base]) * resto : 0);
        };

        // Fi interpolada para un valor v dentro de su clase: F_ant + ((v − li) / amplitud) · fi
        const fiInterpolada = (v) => {
            for (let i = 0; i < a.clases.length; i++) {
                const c = a.clases[i];
                const dentro = i === a.clases.length - 1 ? (v >= c.li && v <= c.ls) : (v >= c.li && v < c.ls);
                if (dentro) {
                    const fAnt = i === 0 ? 0 : a.clases[i - 1].Fi;
                    return fAnt + ((v - c.li) / a.amplitud) * c.fi;
                }
            }
            return n;
        };

        // Curva: parte en (li del primer intervalo, 0) y pasa por (ls, Fi) de cada clase
        const xs = [a.clases[0].li, ...a.clases.map(c => c.ls)];
        const ys = [0, ...a.clases.map(c => c.Fi)];

        // Medidas de posición marcadas sobre la ojiva (en amarillo, para que resalten)
        const medidas = [
            { nombre: 'P10', q: 0.10 },
            { nombre: 'Q1', q: 0.25 },
            { nombre: 'Mediana (Q2)', q: 0.50 },
            { nombre: 'Q3', q: 0.75 },
            { nombre: 'P90', q: 0.90 }
        ].map(m => {
            const v = percentil(m.q);
            return {
                label: `${m.nombre} = ${Number(v).toFixed(2)} min → Fi = ${Number(fiInterpolada(v).toFixed(1))} consultas`,
                x: Number(v.toFixed(2)),
                y: Number(fiInterpolada(v).toFixed(2))
            };
        });

        this.charts.chartOjiva = new Chart(canvas, {
            type: 'line',
            data: {
                datasets: [
                    {
                        label: 'Ojiva (Fi acumulada)',
                        data: xs.map((x, i) => ({ x, y: ys[i] })),
                        borderColor: '#2CA02C',
                        backgroundColor: '#2CA02C',
                        borderWidth: 2,
                        pointRadius: 4,
                        tension: 0
                    },
                    {
                        label: 'Medidas de posición sobre la ojiva',
                        data: medidas,
                        showLine: false,
                        pointStyle: 'rectRot',
                        backgroundColor: '#EAB308',
                        borderColor: '#713F12',
                        pointBorderWidth: 2,
                        pointRadius: 9,
                        pointHoverRadius: 11
                    }
                ]
            },
            options: {
                scales: {
                    x: {
                        type: 'linear',
                        title: { display: true, text: 'Tiempo de atención (min) — límites superiores de clase' }
                    },
                    y: { title: { display: true, text: 'Fi (frecuencia acumulada)' }, beginAtZero: true }
                },
                plugins: {
                    tooltip: {
                        callbacks: {
                            label: (ctx) => {
                                if (ctx.datasetIndex === 1) return ctx.raw.label;
                                return `x = ${ctx.raw.x} min · Fi = ${ctx.raw.y}`;
                            }
                        }
                    }
                }
            }
        });
    },

    /**
     * @brief Diagrama de tallo y hoja (texto monoespaciado).
     */
    renderTalloHoja(data) {
        const container = document.getElementById('tablaTalloHoja');
        if (!container || !data.talloHoja) return;
        UI.clear(container);
        const pre = UI.el('pre');
        pre.style.fontFamily = '"Courier New", monospace';
        pre.style.fontSize = '14px';
        pre.style.lineHeight = '1.5';
        pre.style.background = '#f8fafc';
        pre.style.padding = '12px 16px';
        pre.style.borderRadius = '8px';
        pre.style.overflowX = 'auto';
        pre.textContent = data.talloHoja.lineas.map(l => l.texto).join('\n');
        container.appendChild(pre);
        const leyenda = UI.el('p', null, data.talloHoja.leyenda);
        leyenda.style.fontSize = '0.8rem';
        leyenda.style.opacity = '0.75';
        container.appendChild(leyenda);
    },

    /**
     * @brief Moda y coeficientes de asimetría de Pearson.
     */
    renderModaAsimetria(data) {
        const container = document.getElementById('tablaModaAsimetria');
        if (!container || !data.forma) return;
        UI.clear(container);
        const f = data.forma;
        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };
        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Moda (Mo)', f.modas.map(v => Number(v).toFixed(2)).join(', ') + ' min' + (f.moda_unica ? '' : ' (multimodal)') + ` — frecuencia ${f.moda_frecuencia}`],
            ['Coeficiente de Pearson 1: (x̄ − Mo) / s', f.coef_pearson_1 === null ? 'N/D' : Number(f.coef_pearson_1).toFixed(3)],
            ['Interpretación (Pearson 1)', f.interpretacion_1],
            ['Coeficiente de Pearson 2: 3·(x̄ − Me) / s', f.coef_pearson_2 === null ? 'N/D' : Number(f.coef_pearson_2).toFixed(3)],
            ['Interpretación (Pearson 2)', f.interpretacion_2]
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);

        if (!f.moda_unica && f.coef_pearson_1 !== null && f.moda_pearson_1 !== null) {
            const notaMultimodal = UI.el('p', null,
                `La muestra es multimodal (${f.modas.map(v => Number(v).toFixed(2)).join(' y ')} min), por lo que el ` +
                `Pearson 1 se calcula con la ${f.metodo_pearson_1 || 'moda agrupada'}: Mo = ${Number(f.moda_pearson_1).toFixed(2)} min.`);
            notaMultimodal.style.fontSize = '0.8rem';
            notaMultimodal.style.opacity = '0.75';
            container.appendChild(notaMultimodal);
        }
    },

    /**
     * @brief Tabla de contingencia con frecuencias conjuntas y marginales.
     */
    renderContingencia(contingencia, containerId = 'tablaContingencia') {
        const container = document.getElementById(containerId);
        if (!container || !contingencia) return;
        UI.clear(container);
        const c = contingencia;
        const rows = c.filas.map(f => [f.etiqueta, ...f.celdas, f.totalFila]);
        rows.push(['Total columna (marginal)', ...c.totalesCol, c.totalGeneral]);
        container.appendChild(UI.buildTable(
            ['Especialidad', ...c.colLabels, 'Total fila'],
            rows
        ));
        const nota = UI.el('p', null, 'Frecuencias conjuntas fij y frecuencias marginales (totales por fila y por columna).');
        nota.style.fontSize = '0.8rem';
        nota.style.opacity = '0.75';
        container.appendChild(nota);
    },

    /**
     * @brief Regresión de X sobre Y (recta inversa) y verificación r² = b_yx·b_xy.
     */
    renderRegresionInversa(inv, tablaId = 'tablaRegresionInversa', chartId = 'chartRegresionInversa') {
        const container = document.getElementById(tablaId);
        if (container && inv) {
            UI.clear(container);
            const fila = (campo, valor) => {
                const tr = document.createElement('tr');
                tr.appendChild(UI.el('td', null, campo));
                tr.appendChild(UI.el('td', null, valor));
                return tr;
            };
            const tabla = UI.el('table', 'cm-table');
            const tbody = document.createElement('tbody');
            [
                ['Recta Y sobre X (pendiente b_yx = SSxy/SSxx)', Number(inv.b_yx).toFixed(4)],
                ['Recta X sobre Y (pendiente b_xy = SSxy/SSyy)', Number(inv.b_xy).toFixed(4)],
                ['Ecuación inversa X = a_xy + b_xy·Y', `X = ${Number(inv.a_xy).toFixed(2)} + ${Number(inv.b_xy).toFixed(4)} · Y`],
                ['Propiedad r² = b_yx · b_xy', `${Number(inv.r2_cruzado).toFixed(4)} — coincide con r² = (r)² = ${Number(inv.r2_pearson).toFixed(4)} ✔`]
            ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
            tabla.appendChild(tbody);
            container.appendChild(tabla);
        }

        this.destroyChart(chartId);
        const canvas = document.getElementById(chartId);
        if (canvas && inv && inv.puntos && inv.puntos.length >= 3) {
            const xs = inv.puntos.map(p => p.x);
            const xMin = Math.min(...xs);
            const xMax = Math.max(...xs);
            this.charts[chartId] = new Chart(canvas, {
                type: 'scatter',
                data: {
                    datasets: [
                        {
                            label: `Observaciones (n=${inv.n})`,
                            data: inv.puntos,
                            backgroundColor: '#9467BD'
                        },
                        {
                            label: `Recta inversa: X = ${Number(inv.a_xy).toFixed(2)} + ${Number(inv.b_xy).toFixed(4)}·Y`,
                            data: [
                                { x: xMin, y: inv.a_xy + inv.b_xy * xMin },
                                { x: xMax, y: inv.a_xy + inv.b_xy * xMax }
                            ],
                            type: 'line',
                            borderColor: '#D62728',
                            borderWidth: 2,
                            pointRadius: 0,
                            fill: false
                        }
                    ]
                },
                options: {
                    scales: {
                        x: { title: { display: true, text: 'Tiempo (min)' } },
                        y: { title: { display: true, text: 'Edad del Paciente (años)' } }
                    }
                }
            });
        }
    },

    /**
     * @brief Binomial: P(X=k), F(k), E(X) y V(X).
     */
    renderBinomial(data) {
        const container = document.getElementById('tablaBinomial');
        if (!container || !data.binomial) return;
        UI.clear(container);
        const b = data.binomial;
        const pct = (v) => (Number(v) * 100).toFixed(2) + '%';
        const rows = b.filas.map(f => [`k = ${f.k}`, pct(f.pmf), pct(f.fda)]);
        container.appendChild(UI.buildTable(['Resultado', 'P(X = k)', 'F(k) = P(X ≤ k)'], rows));

        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };
        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Variable aleatoria', `X ~ Binomial(n = ${b.n}, p = ${Number(b.p).toFixed(4)}) — X = n° de consultas "largas" en ${b.n} ensayos`],
            ['p (regla de Laplace)', `P(consulta larga > 35 min) = casos favorables / casos posibles = ${pct(b.p)}`],
            ['Esperanza E(X) = n·p', Number(b.esperanza).toFixed(2) + ' consultas largas esperadas'],
            ['Varianza V(X) = n·p·q', Number(b.varianza).toFixed(4)],
            ['Desvío σ = √V(X)', Number(b.desvio).toFixed(4)]
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Ley de los Grandes Números: frecuencia relativa acumulada → p.
     */
    renderLGN(data) {
        this.destroyChart('chartLGN');
        const canvas = document.getElementById('chartLGN');
        if (!canvas || !data.lgn) return;
        const lgn = data.lgn;
        const primero = lgn.serie[0];
        const ultimo = lgn.serie[lgn.serie.length - 1];
        this.charts.chartLGN = new Chart(canvas, {
            type: 'line',
            data: {
                datasets: [
                    {
                        label: 'Frecuencia relativa acumulada p̂',
                        data: lgn.serie.map(s => ({ x: s.n, y: Number(s.p_estimada).toFixed(4) })),
                        borderColor: '#1F77B4',
                        backgroundColor: '#1F77B4',
                        borderWidth: 2,
                        pointRadius: 0,
                        tension: 0
                    },
                    {
                        label: `Probabilidad teórica p = ${Number(lgn.p_teorica).toFixed(4)}`,
                        data: [
                            { x: primero.n, y: lgn.p_teorica },
                            { x: ultimo.n, y: lgn.p_teorica }
                        ],
                        borderColor: '#D62728',
                        borderWidth: 2,
                        borderDash: [6, 4],
                        pointRadius: 0
                    }
                ]
            },
            options: {
                scales: {
                    x: { type: 'linear', title: { display: true, text: 'Cantidad de ensayos (n)' } },
                    y: { title: { display: true, text: 'Frecuencia relativa p̂' }, min: 0, max: 1 }
                }
            }
        });
    },

    /**
     * @brief Distribución muestral de la media (TCL) con histograma.
     */
    renderDistMuestral(data) {
        const container = document.getElementById('tablaDistMuestral');
        if (container && data.dist_muestral) {
            UI.clear(container);
            const d = data.dist_muestral;
            const fila = (campo, valor) => {
                const tr = document.createElement('tr');
                tr.appendChild(UI.el('td', null, campo));
                tr.appendChild(UI.el('td', null, valor));
                return tr;
            };
            const tabla = UI.el('table', 'cm-table');
            const tbody = document.createElement('tbody');
            [
                ['Procedimiento', `Remuestreo (bootstrap): ${d.repeticiones} muestras de n = ${d.tamano_muestra} extraídas con reposición de la muestra histórica`],
                ['Media poblacional (μ)', Number(d.media_poblacional).toFixed(3) + ' min'],
                ['Media de las medias muestrales', Number(d.media_medias).toFixed(3) + ' min'],
                ['Sesgo (media de medias − μ)', Number(d.sesgo).toFixed(4)],
                ['Desvío de las medias (observado)', Number(d.desvio_medias).toFixed(4)],
                ['Error estándar teórico s/√n', Number(d.se_teorico).toFixed(4)],
                ['Conclusión (TCL)', 'La distribución de las medias muestrales es aproximadamente Normal, centrada en μ, con dispersión s/√n']
            ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
            tabla.appendChild(tbody);
            container.appendChild(tabla);
        }

        this.destroyChart('chartDistMuestral');
        const canvas = document.getElementById('chartDistMuestral');
        if (canvas && data.dist_muestral) {
            const d = data.dist_muestral;
            this.charts.chartDistMuestral = new Chart(canvas, {
                type: 'bar',
                data: {
                    labels: d.bins.map(b => b.etiqueta),
                    datasets: [
                        {
                            label: 'Frecuencia de medias muestrales',
                            data: d.bins.map(b => b.fi),
                            backgroundColor: 'rgba(44, 160, 44, 0.65)',
                            borderColor: '#2CA02C',
                            borderWidth: 1
                        }
                    ]
                },
                options: {
                    scales: {
                        x: { title: { display: true, text: 'Media muestral (min)' }, ticks: { maxRotation: 60, autoSkip: true } },
                        y: { title: { display: true, text: 'Frecuencia' }, beginAtZero: true }
                    }
                }
            });
        }
    },

    /**
     * @brief Inferencia para la media poblacional: test t e IC 95%.
     */
    renderInferenciaMedia(data) {
        const container = document.getElementById('tablaInferenciaMedia');
        if (!container || !data.inferencia_media) return;
        UI.clear(container);
        const inf = data.inferencia_media;
        const pTexto = inf.p_valor < 0.0001 ? '< 0.0001' : Number(inf.p_valor).toFixed(4);
        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };
        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Hipótesis', `H0: μ = ${inf.mu0} min   vs   H1: μ ≠ ${inf.mu0} min`],
            ['Media muestral (x̄)', Number(inf.media).toFixed(2) + ' min'],
            ['Desvío muestral (s)', Number(inf.desvio).toFixed(2)],
            ['Tamaño muestral (n)', inf.n],
            ['Error estándar se = s/√n', Number(inf.se).toFixed(4)],
            ['Estadístico t = (x̄ − μ0)/se', Number(inf.t).toFixed(3)],
            ['Grados de libertad (n − 1)', inf.gl],
            ['Valor p (bilateral, t de Student)', pTexto],
            ['Decisión (α = 0.05)', inf.significativo ? 'H0 RECHAZADA: la media difiere significativamente de ' + inf.mu0 + ' min' : 'H0 NO rechazada: sin evidencia de diferencia con ' + inf.mu0 + ' min'],
            ['IC 95% para μ', `[${Number(inf.ic95[0]).toFixed(2)} ; ${Number(inf.ic95[1]).toFixed(2)}] min`]
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Inferencia para la proporción poblacional: test z e IC 95%.
     */
    renderInferenciaProporcion(data) {
        const container = document.getElementById('tablaInferenciaProporcion');
        if (!container || !data.inferencia_proporcion) return;
        UI.clear(container);
        const inf = data.inferencia_proporcion;
        const pTexto = inf.p_valor < 0.0001 ? '< 0.0001' : Number(inf.p_valor).toFixed(4);
        const fila = (campo, valor) => {
            const tr = document.createElement('tr');
            tr.appendChild(UI.el('td', null, campo));
            tr.appendChild(UI.el('td', null, valor));
            return tr;
        };
        const tabla = UI.el('table', 'cm-table');
        const tbody = document.createElement('tbody');
        [
            ['Contexto', `X = consulta con tiempo > 35 min ("consulta larga") — éxitos observados: ${inf.exitos} de ${inf.n}`],
            ['Hipótesis', `H0: p = ${inf.p0}   vs   H1: p ≠ ${inf.p0}`],
            ['Proporción muestral p̂ (Laplace)', Number(inf.p_hat).toFixed(4) + ' (' + (Number(inf.p_hat) * 100).toFixed(2) + '%)'],
            ['Estadístico z', Number(inf.z).toFixed(3)],
            ['Valor p (bilateral, normal)', pTexto],
            ['Decisión (α = 0.05)', inf.significativo ? 'H0 RECHAZADA: la proporción difiere significativamente de ' + inf.p0 : 'H0 NO rechazada: sin evidencia de diferencia con ' + inf.p0],
            ['IC 95% para p', `[${(Number(inf.ic95[0]) * 100).toFixed(2)}% ; ${(Number(inf.ic95[1]) * 100).toFixed(2)}%]`]
        ].forEach(([campo, valor]) => tbody.appendChild(fila(campo, valor)));
        tabla.appendChild(tbody);
        container.appendChild(tabla);
    },

    /**
     * @brief Lista de conclusiones socio-técnicas.
     */
    renderConclusiones(conclusiones, containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;
        UI.clear(container);

        if (!conclusiones || conclusiones.length === 0) {
            container.appendChild(UI.el('p', null, 'Sin conclusiones disponibles.'));
            return;
        }

        const lista = UI.el('ul', null, null);
        lista.style.margin = '0';
        lista.style.paddingLeft = '20px';
        conclusiones.forEach(texto => {
            const li = UI.el('li', null, texto);
            li.style.marginBottom = '10px';
            li.style.lineHeight = '1.5';
            lista.appendChild(li);
        });
        container.appendChild(lista);
    }
};
