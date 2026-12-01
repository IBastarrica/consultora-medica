/**
 * @file stats_engine.js
 * @brief Motor estadístico: descriptiva univariada, regresión lineal,
 *        correlación de Pearson, R², error estándar y detección de outliers.
 * @details Port fiel de los scripts Python del TP original
 *          (2_descriptiva.py y 3_regresion.py) a JavaScript.
 * @project Consultora Médica
 */

/**
 * @brief Calcula media, varianza muestral, desvío estándar y Coeficiente de Variación.
 * @param {number[]} valores - Serie numérica.
 * @returns {Object|null} Estadísticas univariadas o null si n < 2.
 */
function estadisticasUnivariadas(valores) {
    const n = valores.length;
    if (n < 2) return null;

    const media = valores.reduce((acc, v) => acc + v, 0) / n;
    const sumaCuadrados = valores.reduce((acc, v) => acc + (v - media) ** 2, 0);
    const varianza = sumaCuadrados / (n - 1);
    const desviacion = Math.sqrt(varianza);
    const cv = media !== 0 ? (desviacion / media) * 100.0 : 0.0;

    return { n, media, varianza, desviacion, cv };
}

/**
 * @brief Interpreta el Coeficiente de Variación (umbrales del TP original).
 * @param {number} cv - Coeficiente de variación en %.
 * @returns {{diagnostico: string, nivelRiesgo: string}}
 */
function clasificarHomogeneidad(cv) {
    if (cv < 15.0) {
        return {
            diagnostico: 'ALTA HOMOGENEIDAD (Excelente estabilidad operativa)',
            nivelRiesgo: 'BAJA'
        };
    }
    if (cv <= 30.0) {
        return {
            diagnostico: 'VARIABILIDAD MODERADA (Aceptable, requiere monitoreo)',
            nivelRiesgo: 'MEDIA'
        };
    }
    return {
        diagnostico: 'ALTA DISPERSIÓN (Inconsistente, potencial cuello de botella)',
        nivelRiesgo: 'ALTA'
    };
}

/**
 * @brief Modelo bivariado completo por Mínimos Cuadrados.
 * @param {number[]} x - Variable explicativa.
 * @param {number[]} y - Variable respuesta.
 * @param {Array<Object>} [extras] - Registros extra asociados a cada punto (para reportar outliers).
 * @returns {Object} Modelo con a, b, r, r2, se, residuos y outliers.
 */
function modeloBivariado(x, y, extras = null) {
    const n = x.length;
    if (n < 3) {
        return {
            n,
            mean_x: n > 0 ? x.reduce((a, b) => a + b, 0) / n : 0,
            mean_y: n > 0 ? y.reduce((a, b) => a + b, 0) / n : 0,
            ss_xx: 0, ss_yy: 0, ss_xy: 0, cov_xy: 0,
            a: 0, b: 0, r: 0, r2: 0, se: 0,
            y_pred: [...y],
            residuos: y.map(() => 0),
            outliers: []
        };
    }

    const mean_x = x.reduce((a, b) => a + b, 0) / n;
    const mean_y = y.reduce((a, b) => a + b, 0) / n;

    const ss_xx = x.reduce((acc, xi) => acc + (xi - mean_x) ** 2, 0);
    const ss_yy = y.reduce((acc, yi) => acc + (yi - mean_y) ** 2, 0);
    const ss_xy = x.reduce((acc, xi, i) => acc + (xi - mean_x) * (y[i] - mean_y), 0);

    const cov_xy = ss_xy / (n - 1);
    const b = ss_xx !== 0 ? ss_xy / ss_xx : 0.0;
    const a = mean_y - b * mean_x;

    const denominadorR = Math.sqrt(ss_xx * ss_yy);
    const r = denominadorR !== 0 ? ss_xy / denominadorR : 0.0;
    const r2 = r ** 2;

    const y_pred = x.map(xi => a + b * xi);
    const residuos = y.map((yi, i) => yi - y_pred[i]);
    const sumaResiduosCuad = residuos.reduce((acc, e) => acc + e ** 2, 0);
    const se = n > 2 ? Math.sqrt(sumaResiduosCuad / (n - 2)) : 0.0;

    const outliers = [];
    for (let idx = 0; idx < n; idx++) {
        if (se > 0 && Math.abs(residuos[idx]) > 2.0 * se) {
            outliers.push({
                indice: idx,
                x: x[idx],
                y_real: y[idx],
                y_pred: y_pred[idx],
                residuo: residuos[idx],
                info: extras ? extras[idx] : {}
            });
        }
    }

    return { n, mean_x, mean_y, ss_xx, ss_yy, ss_xy, cov_xy, a, b, r, r2, se, y_pred, residuos, outliers };
}

/**
 * @brief Interpreta la fuerza y el sentido de una correlación de Pearson.
 * @param {number} r - Coeficiente de correlación.
 * @returns {{fuerza: string, sentido: string}}
 */
function interpretarCorrelacion(r) {
    const absR = Math.abs(r);
    const sentido = r > 0 ? 'DIRECTA / POSITIVA' : 'INVERSA / NEGATIVA';
    let fuerza;

    if (absR >= 0.85) fuerza = 'MUY FUERTE';
    else if (absR >= 0.65) fuerza = 'MODERADA A FUERTE';
    else if (absR >= 0.35) fuerza = 'DÉBIL';
    else fuerza = 'PRÁCTICAMENTE NULA / DESPRECIABLE';

    return { fuerza, sentido };
}

/**
 * @brief Predice el tiempo de turno y el bloque de agenda sugerido (margen 5 min).
 * @param {number} a - Ordenada al origen.
 * @param {number} b - Pendiente.
 * @param {number} valorX - Edad del paciente.
 * @param {number} [margenSeguridad=5.0] - Margen de seguridad en minutos.
 * @returns {{yEstimado: number, bloqueRecomendado: number}}
 */
function predecirTiempoTurno(a, b, valorX, margenSeguridad = 5.0) {
    const yEstimado = a + b * valorX;
    const bloqueRecomendado = Math.ceil((yEstimado + margenSeguridad) / 5.0) * 5;
    return { yEstimado, bloqueRecomendado };
}

/**
 * @brief Medidas de posición: mínimo, cuartiles, mediana, máximo y rango intercuartílico.
 * @param {number[]} valores - Serie numérica.
 * @returns {Object|null}
 */
function cuartiles(valores) {
    const n = valores.length;
    if (n === 0) return null;
    const ordenados = [...valores].sort((a, b) => a - b);
    const cuantil = (q) => {
        const pos = q * (n - 1);
        const base = Math.floor(pos);
        const resto = pos - base;
        return ordenados[base] + (ordenados[base + 1] !== undefined ? (ordenados[base + 1] - ordenados[base]) * resto : 0);
    };
    const q1 = cuantil(0.25);
    const mediana = cuantil(0.5);
    const q3 = cuantil(0.75);
    return {
        n,
        min: ordenados[0],
        q1,
        mediana,
        q3,
        max: ordenados[n - 1],
        iqr: q3 - q1
    };
}

/**
 * @brief Coeficiente de correlación por rangos de Spearman.
 * @param {number[]} x - Serie numérica.
 * @param {number[]} y - Serie numérica.
 * @returns {number} rho de Spearman.
 */
function spearman(x, y) {
    const n = Math.min(x.length, y.length);
    if (n < 3) return 0;

    const rangos = (serie) => {
        const conIndice = serie.map((v, i) => ({ v, i }));
        conIndice.sort((a, b) => a.v - b.v);
        const r = new Array(n);
        for (let i = 0; i < n; i++) r[conIndice[i].i] = i + 1;
        return r;
    };

    const rx = rangos(x);
    const ry = rangos(y);
    return pearsonDePares(rx, ry);
}

function pearsonDePares(x, y) {
    const n = x.length;
    const mx = x.reduce((a, b) => a + b, 0) / n;
    const my = y.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
        sxx += (x[i] - mx) ** 2;
        syy += (y[i] - my) ** 2;
        sxy += (x[i] - mx) * (y[i] - my);
    }
    const den = Math.sqrt(sxx * syy);
    return den !== 0 ? sxy / den : 0;
}

// ---------- Funciones auxiliares para inferencia (distribución t de Student) ----------

function lgamma(z) {
    // Aproximación de Lanczos
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028,
        771.32342877765313, -176.61502916214059, 12.507343278686905,
        -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    if (z < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    }
    z -= 1;
    let x = c[0];
    for (let i = 1; i < 9; i++) x += c[i] / (z + i);
    const t = z + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}

function betacf(a, b, x) {
    const MAXIT = 200;
    const EPS = 3e-12;
    const FPMIN = 1e-300;
    const qab = a + b;
    const qap = a + 1;
    const qam = a - 1;
    let c = 1;
    let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= MAXIT; m++) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < FPMIN) d = FPMIN;
        c = 1 + aa / c;
        if (Math.abs(c) < FPMIN) c = FPMIN;
        d = 1 / d;
        h *= d * c;

        aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < FPMIN) d = FPMIN;
        c = 1 + aa / c;
        if (Math.abs(c) < FPMIN) c = FPMIN;
        d = 1 / d;
        const del = d * c;
        h *= del;
        if (Math.abs(del - 1) < EPS) break;
    }
    return h;
}

function betai(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) {
        return (bt * betacf(a, b, x)) / a;
    }
    return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/**
 * @brief Valor p bilateral del test t: p = I(df/(df+t²), df/2, 1/2).
 * @param {number} t - Estadístico t.
 * @param {number} gl - Grados de libertad.
 * @returns {number} Valor p entre 0 y 1.
 */
function pValorT(t, gl) {
    if (gl <= 0) return 1;
    const x = gl / (gl + t * t);
    return betai(gl / 2, 0.5, x);
}

/**
 * @brief Valor crítico t bilateral para un nivel de significancia alpha (bisección).
 * @param {number} gl - Grados de libertad.
 * @param {number} [alpha=0.05] - Nivel de significancia.
 * @returns {number} t crítico.
 */
function tCritico(gl, alpha = 0.05) {
    if (gl <= 0) return 1.96;
    let lo = 0;
    let hi = 10;
    while (pValorT(hi, gl) >= alpha) hi *= 2;
    for (let i = 0; i < 200; i++) {
        const mid = (lo + hi) / 2;
        const p = pValorT(mid, gl);
        if (p > alpha) lo = mid;
        else hi = mid;
    }
    return (lo + hi) / 2;
}

/**
 * @brief Inferencia completa sobre un modelo de regresión:
 *        test t de la pendiente, valor p, R² ajustado, IC 95% de b y tabla ANOVA.
 * @param {Object} m - Modelo devuelto por modeloBivariado.
 * @returns {Object}
 */
function inferenciaModelo(m) {
    const n = m.n;
    if (n < 3 || m.ss_xx === 0) {
        return {
            se_b: null, t: null, gl: null, p_valor: null, significativo: null,
            r2_ajustado: null, ic_pendiente: [null, null],
            anova: { sct: null, sce: null, scr: null, gl_reg: null, gl_res: null, gl_tot: null, cm_reg: null, cm_res: null, F: null, p: null }
        };
    }

    const gl = n - 2;
    const se_b = m.se / Math.sqrt(m.ss_xx);
    const t = se_b !== 0 ? m.b / se_b : 0;
    const p = pValorT(t, gl);
    const tCrit = tCritico(gl, 0.05);
    const r2Ajustado = 1 - (1 - m.r2) * ((n - 1) / (n - 2));

    // Tabla ANOVA
    const sct = m.ss_yy;
    const sce = m.b * m.ss_xy;
    const scr = sct - sce;
    const glReg = 1;
    const glRes = n - 2;
    const glTot = n - 1;
    const cmReg = sce / glReg;
    const cmRes = scr / glRes;
    const F = cmRes !== 0 ? cmReg / cmRes : 0;

    return {
        se_b,
        t,
        gl,
        p_valor: p,
        significativo: p < 0.05,
        r2_ajustado: r2Ajustado,
        ic_pendiente: [m.b - tCrit * se_b, m.b + tCrit * se_b],
        t_critico: tCrit,
        anova: { sct, sce, scr, gl_reg: glReg, gl_res: glRes, gl_tot: glTot, cm_reg: cmReg, cm_res: cmRes, F, p }
    };
}

/**
 * @brief Detección de valores atípicos por el criterio de Tukey (1.5 · IQR).
 * @param {number[]} valores - Serie numérica.
 * @returns {Object|null} Cercas inferior/superior y lista de valores atípicos.
 */
function outliersIQR(valores) {
    const pos = cuartiles(valores);
    if (!pos) return null;
    const cercoInferior = pos.q1 - 1.5 * pos.iqr;
    const cercoSuperior = pos.q3 + 1.5 * pos.iqr;
    const atipicos = valores.filter(v => v < cercoInferior || v > cercoSuperior);
    return {
        cerco_inferior: cercoInferior,
        cerco_superior: cercoSuperior,
        atipicos
    };
}

// ---------- Complemento Unidad 1: frecuencias, agrupación, forma ----------

/**
 * @brief Generador pseudoaleatorio determinista (mulberry32) para simulaciones reproducibles.
 * @param {number} seed - Semilla.
 * @returns {Function} Devuelve un número en [0, 1).
 */
function crearRng(seed = 123456789) {
    let t = seed >>> 0;
    return function () {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * @brief Moda de una serie (valor o valores más frecuentes).
 */
function moda(valores) {
    const conteo = new Map();
    valores.forEach(v => conteo.set(v, (conteo.get(v) || 0) + 1));
    let maxF = 0;
    conteo.forEach(f => { if (f > maxF) maxF = f; });
    const modas = [...conteo.keys()].filter(v => conteo.get(v) === maxF).sort((a, b) => a - b);
    return { valores: modas, frecuencia: maxF, unica: modas.length === 1 };
}

/**
 * @brief Tabla de distribución de frecuencias para datos SIN agrupar.
 *        fi (absoluta), hi (relativa), Fi (absoluta acumulada), Hi (relativa acumulada).
 */
function tablaFrecuencias(valores) {
    const n = valores.length;
    const conteo = new Map();
    valores.forEach(v => conteo.set(v, (conteo.get(v) || 0) + 1));
    const claves = [...conteo.keys()].sort((a, b) => a - b);
    let acum = 0;
    return {
        n,
        filas: claves.map(v => {
            const fi = conteo.get(v);
            acum += fi;
            return { valor: v, fi, hi: fi / n, Fi: acum, Hi: acum / n };
        })
    };
}

/**
 * @brief Redondea una amplitud de intervalo a un número "lindo" (0.5, 1, 2, 2.5, 5, 10...).
 */
function amplitudLindo(raw) {
    if (raw <= 0) return 1;
    const escala = Math.pow(10, Math.floor(Math.log10(raw)));
    for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
        if (m * escala >= raw) return m * escala;
    }
    return 10 * escala;
}

/**
 * @brief Tabla de distribución de frecuencias para datos AGRUPADOS por intervalos de clase.
 *        Regla de Sturges: k = 1 + 3.322·log10(n). Incluye media, mediana y moda agrupadas.
 */
function tablaFrecuenciasAgrupadas(valores, k = null) {
    const n = valores.length;
    if (n === 0) return null;
    const ordenados = [...valores].sort((a, b) => a - b);
    const min = ordenados[0];
    const max = ordenados[n - 1];
    const kUsar = k || Math.max(1, Math.ceil(1 + 3.322 * Math.log10(n)));
    const amplitud = amplitudLindo((max - min) / kUsar);
    const inicio = Math.floor(min / amplitud) * amplitud;

    const clases = [];
    let li = inicio;
    while (li < max) {
        const ls = li + amplitud;
        const fi = valores.filter(v => (v >= li && (v < ls || ls >= max))).length;
        const mc = (li + ls) / 2;
        clases.push({ li, ls, mc, fi });
        li = ls;
    }
    const kReal = clases.length;

    let acum = 0;
    let sumaMc = 0;
    clases.forEach(c => {
        acum += c.fi;
        sumaMc += c.mc * c.fi;
        c.hi = c.fi / n;
        c.Fi = acum;
        c.Hi = acum / n;
    });

    // Media agrupada
    const mediaAgrupada = sumaMc / n;

    // Mediana agrupada (interpolación en el intervalo que contiene a n/2)
    let medianaAgrupada = null;
    for (let i = 0; i < kReal; i++) {
        const c = clases[i];
        const FAnt = i === 0 ? 0 : clases[i - 1].Fi;
        if (c.Fi >= n / 2) {
            medianaAgrupada = c.li + ((n / 2 - FAnt) / c.fi) * amplitud;
            break;
        }
    }

    // Moda agrupada (intervalo modal + fórmula de interpolación)
    let idxModal = 0;
    clases.forEach((c, i) => { if (c.fi > clases[idxModal].fi) idxModal = i; });
    const cM = clases[idxModal];
    const fAnt = idxModal > 0 ? clases[idxModal - 1].fi : 0;
    const fSig = idxModal < kReal - 1 ? clases[idxModal + 1].fi : 0;
    const d1 = cM.fi - fAnt;
    const d2 = cM.fi - fSig;
    const modaAgrupada = d1 + d2 !== 0 ? cM.li + (d1 / (d1 + d2)) * amplitud : cM.mc;

    return {
        n, k: kReal, amplitud, min, max,
        clases,
        clase_modal: { li: cM.li, ls: cM.ls, mc: cM.mc, fi: cM.fi },
        media_agrupada: mediaAgrupada,
        mediana_agrupada: medianaAgrupada,
        moda_agrupada: modaAgrupada
    };
}

/**
 * @brief Percentil muestral por interpolación lineal (posición q·(n−1)).
 */
function percentilMuestral(valores, p) {
    const n = valores.length;
    if (n === 0) return null;
    const ordenados = [...valores].sort((a, b) => a - b);
    const pos = p * (n - 1);
    const base = Math.floor(pos);
    const resto = pos - base;
    return ordenados[base] + (ordenados[base + 1] !== undefined ? (ordenados[base + 1] - ordenados[base]) * resto : 0);
}

/**
 * @brief Tabla de percentiles muestrales P10, P25, P50, P75 y P90.
 */
function tablaPercentiles(valores) {
    return [0.10, 0.25, 0.50, 0.75, 0.90].map(p => ({
        percentil: Math.round(p * 100),
        valor: percentilMuestral(valores, p)
    }));
}

/**
 * @brief Asimetría de la distribución: coeficientes de Pearson.
 *        1er coeficiente (media − moda)/s y 2do coeficiente 3·(media − mediana)/s.
 * @details El Pearson 1 requiere moda única. Si la muestra es multimodal, se usa la
 *          moda agrupada por interpolación (intervalo modal de la tabla de Sturges),
 *          que siempre es un valor único.
 */
function asimetria(valores) {
    const st = estadisticasUnivariadas(valores);
    if (!st) return null;
    const pos = cuartiles(valores);
    const m = moda(valores);
    const interpretar1 = (c) => c === null ? 'N/D' :
        c < -0.2 ? 'ASIMETRÍA NEGATIVA (cola a la izquierda, media < moda)' :
            c > 0.2 ? 'ASIMETRÍA POSITIVA (cola a la derecha, media > moda)' :
                'DISTRIBUCIÓN APROXIMADAMENTE SIMÉTRICA';
    const interpretar2 = (c) => c === null ? 'N/D' :
        c < -0.2 ? 'ASIMETRÍA NEGATIVA (cola a la izquierda, media < mediana)' :
            c > 0.2 ? 'ASIMETRÍA POSITIVA (cola a la derecha, media > mediana)' :
                'DISTRIBUCIÓN APROXIMADAMENTE SIMÉTRICA';

    // Pearson 1 (x̄ − Mo)/s: moda única si existe; si no, moda agrupada por interpolación.
    let coef1 = null;
    let modaPearson1 = null;
    let metodoPearson1 = null;
    if (st.desviacion !== 0) {
        if (m.unica) {
            coef1 = (st.media - m.valores[0]) / st.desviacion;
            modaPearson1 = m.valores[0];
            metodoPearson1 = 'moda única (datos sin agrupar)';
        } else {
            const agrupadas = tablaFrecuenciasAgrupadas(valores);
            if (agrupadas) {
                coef1 = (st.media - agrupadas.moda_agrupada) / st.desviacion;
                modaPearson1 = agrupadas.moda_agrupada;
                metodoPearson1 = 'moda agrupada por interpolación (intervalo modal de Sturges)';
            }
        }
    }
    const coef2 = st.desviacion !== 0 ? (3 * (st.media - pos.mediana)) / st.desviacion : null;
    return {
        media: st.media,
        mediana: pos.mediana,
        modas: m.valores,
        moda_frecuencia: m.frecuencia,
        moda_unica: m.unica,
        coef_pearson_1: coef1,
        coef_pearson_2: coef2,
        moda_pearson_1: modaPearson1,
        metodo_pearson_1: metodoPearson1,
        interpretacion_1: interpretar1(coef1),
        interpretacion_2: interpretar2(coef2)
    };
}

/**
 * @brief Diagrama de tallo y hoja (tallo = decenas, hoja = unidades).
 *        Los valores se redondean al minuto para el diagrama.
 */
function talloHoja(valores) {
    const redondeados = valores.map(v => Math.round(v));
    const tallos = new Map();
    redondeados.forEach(v => {
        const tallo = Math.floor(v / 10);
        const hoja = v % 10;
        if (!tallos.has(tallo)) tallos.set(tallo, []);
        tallos.get(tallo).push(hoja);
    });
    const claves = [...tallos.keys()].sort((a, b) => a - b);
    const lineas = claves.map(t => {
        const hojas = tallos.get(t).sort((a, b) => a - b);
        return {
            tallo: t,
            hojas,
            texto: `${String(t).padStart(2, ' ')} | ${hojas.join(' ')}`
        };
    });
    return {
        lineas,
        leyenda: 'Tallo = decenas de minutos · Hoja = unidades (valores redondeados al minuto)'
    };
}

// ---------- Complemento Unidad 3: contingencia y regresión inversa ----------

/**
 * @brief Tabla bidimensional (de contingencia) con frecuencias conjuntas y marginales.
 * @param {string[]} filasLabels - Etiquetas de cada observación (variable fila).
 * @param {string[]} colLabels - Etiquetas de cada observación (variable columna).
 * @param {string[]} [ordenCols] - Orden deseado de las columnas (opcional).
 */
function tablaContingencia(filasLabels, colLabels, ordenCols = null) {
    const filasNombres = [...new Set(filasLabels)];
    const colsNombres = ordenCols && ordenCols.length > 0
        ? [...new Set(ordenCols)]
        : [...new Set(colLabels)];
    const conteo = new Map();
    filasLabels.forEach((fx, i) => {
        const clave = `${fx}||${colLabels[i]}`;
        conteo.set(clave, (conteo.get(clave) || 0) + 1);
    });
    const filas = filasNombres.map(fx => {
        const celdas = colsNombres.map(cy => conteo.get(`${fx}||${cy}`) || 0);
        return {
            etiqueta: fx,
            celdas,
            totalFila: celdas.reduce((a, b) => a + b, 0)
        };
    });
    const totalesCol = colsNombres.map((_, j) => filas.reduce((acc, f) => acc + f.celdas[j], 0));
    return {
        filasLabels: filasNombres,
        colLabels: colsNombres,
        filas,
        totalesCol,
        totalGeneral: filasLabels.length
    };
}

/**
 * @brief Regresión de X sobre Y (recta inversa): X = a_xy + b_xy·Y con b_xy = SSxy/SSyy.
 *        Verifica la propiedad r² = b_yx · b_xy.
 */
function regresionInversa(x, y) {
    const m = modeloBivariado(x, y);
    if (!m || m.ss_yy === 0) return null;
    const b_xy = m.ss_xy / m.ss_yy;
    const a_xy = m.mean_x - b_xy * m.mean_y;
    return {
        a_xy,
        b_xy,
        b_yx: m.b,
        r2_cruzado: m.b * b_xy,
        r2_pearson: m.r2,
        n: m.n
    };
}

// ---------- Complemento Unidad 2: VA discretas, LGN, muestreo e inferencia ----------

/**
 * @brief Distribución binomial completa: P(X=k), F(k)=P(X≤k), E(X)=n·p y V(X)=n·p·q.
 */
function fdaBinomial(p, n) {
    const { binomialPMF } = require('./probabilidades');
    const filas = [];
    let acum = 0;
    for (let k = 0; k <= n; k++) {
        const pk = binomialPMF(p, n, k);
        acum += pk;
        filas.push({ k, pmf: pk, fda: acum });
    }
    return {
        p, n,
        esperanza: n * p,
        varianza: n * p * (1 - p),
        desvio: Math.sqrt(n * p * (1 - p)),
        filas
    };
}

/**
 * @brief Simulación de la Ley de los Grandes Números:
 *        frecuencia relativa de éxitos acumulada en N ensayos Bernoulli(p).
 */
function simularLGN(p, N, rng, puntos = 60) {
    let exitos = 0;
    const serie = [];
    const salto = Math.max(1, Math.floor(N / puntos));
    for (let i = 1; i <= N; i++) {
        if (rng() < p) exitos++;
        if (i % salto === 0 || i === N) {
            serie.push({ n: i, p_estimada: exitos / i });
        }
    }
    return { p_teorica: p, n_max: N, serie };
}

/**
 * @brief Distribución muestral de la media por remuestreo (bootstrap, TCL):
 *        m muestras de tamaño `tamano` con reposición; histograma de las medias.
 */
function distribucionMuestralMedia(valores, tamano, m, rng) {
    const n = valores.length;
    if (n === 0 || tamano < 1 || m < 2) return null;
    const medias = [];
    for (let i = 0; i < m; i++) {
        let suma = 0;
        for (let j = 0; j < tamano; j++) {
            suma += valores[Math.floor(rng() * n)];
        }
        medias.push(suma / tamano);
    }
    const mediaMedias = medias.reduce((a, b) => a + b, 0) / m;
    const varMedias = medias.reduce((acc, v) => acc + (v - mediaMedias) ** 2, 0) / (m - 1);
    const desvioMedias = Math.sqrt(varMedias);
    const st = estadisticasUnivariadas(valores);
    const seTeorico = st.desviacion / Math.sqrt(tamano);

    const minM = Math.min(...medias);
    const maxM = Math.max(...medias);
    const nBins = 18;
    const amp = (maxM - minM) / nBins || 1;
    const bins = [];
    for (let i = 0; i < nBins; i++) {
        const li = minM + i * amp;
        const ls = i === nBins - 1 ? maxM + 1e-9 : li + amp;
        const fi = medias.filter(v => v >= li && v < ls).length;
        bins.push({ etiqueta: li.toFixed(1), li, ls, fi });
    }

    return {
        tamano_muestra: tamano,
        repeticiones: m,
        media_medias: mediaMedias,
        desvio_medias: desvioMedias,
        se_teorico: seTeorico,
        media_poblacional: st.media,
        sesgo: mediaMedias - st.media,
        bins
    };
}

/**
 * @brief Inferencia para la media poblacional: test t de dos colas e IC 95%.
 *        H0: μ = mu0  vs  H1: μ ≠ mu0.
 */
function inferenciaMedia(valores, mu0) {
    const st = estadisticasUnivariadas(valores);
    if (!st) return null;
    const n = st.n;
    const se = st.desviacion / Math.sqrt(n);
    const t = se !== 0 ? (st.media - mu0) / se : 0;
    const gl = n - 1;
    const p = pValorT(t, gl);
    const tCrit = tCritico(gl, 0.05);
    return {
        media: st.media,
        desvio: st.desviacion,
        n,
        mu0,
        se,
        t,
        gl,
        p_valor: p,
        significativo: p < 0.05,
        t_critico: tCrit,
        ic95: [st.media - tCrit * se, st.media + tCrit * se]
    };
}

/**
 * @brief Inferencia para la proporción poblacional: test z de dos colas e IC 95%.
 *        H0: p = p0  vs  H1: p ≠ p0.
 */
function inferenciaProporcion(exitos, n, p0) {
    const { normalCDF } = require('./probabilidades');
    const p_hat = exitos / n;
    const se0 = Math.sqrt(p0 * (1 - p0) / n);
    const z = se0 !== 0 ? (p_hat - p0) / se0 : 0;
    const p_valor = 2 * (1 - normalCDF(Math.abs(z), 0, 1));
    const zCrit = 1.96;
    const se_hat = Math.sqrt(p_hat * (1 - p_hat) / n);
    return {
        exitos,
        n,
        p_hat,
        p0,
        z,
        p_valor,
        significativo: p_valor < 0.05,
        z_critico: zCrit,
        ic95: [p_hat - zCrit * se_hat, p_hat + zCrit * se_hat]
    };
}

module.exports = {
    estadisticasUnivariadas,
    clasificarHomogeneidad,
    modeloBivariado,
    interpretarCorrelacion,
    predecirTiempoTurno,
    cuartiles,
    outliersIQR,
    spearman,
    pValorT,
    tCritico,
    inferenciaModelo,
    crearRng,
    moda,
    tablaFrecuencias,
    tablaFrecuenciasAgrupadas,
    percentilMuestral,
    tablaPercentiles,
    asimetria,
    talloHoja,
    tablaContingencia,
    regresionInversa,
    fdaBinomial,
    simularLGN,
    distribucionMuestralMedia,
    inferenciaMedia,
    inferenciaProporcion
};
