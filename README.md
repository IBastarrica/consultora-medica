# Consultora Médica (Arquitectura en N Capas)

Nueva versión del TP de Estadística Bivariada "Consultora Médica", reconstruida con la
arquitectura profesional en N capas de **Bibliotech**: **Node.js + Express + MariaDB**,
Stored Procedures, Repository Pattern, middlewares de seguridad, validación Fluent,
i18n Singleton y frontend Zero-innerHTML.

## Roles del Sistema (RBAC)

| Rol | Usuario semilla | Permisos |
| :--- | :--- | :--- |
| **paciente** | `pepe` / `123456` (también `maria`) | Reservar turnos, ver y cancelar sus turnos |
| **medico** | `dr.perez`, `dra.gomez`, `dr.rodriguez`, `dra.blanco`, `dr.martinez` / `123456` | Ver turnos asignados con datos de pacientes y modificarlos (estado, hora, duración, notas) |
| **analista** | `analista` / `123456` | Ver todo el análisis estadístico: descriptiva (CV por doctor), regresión, correlación de Pearson, R² y outliers |
| **admin** | `admin` / `123456` | Gestionar usuarios y roles, CRUD de doctores, ver todos los turnos y acceder al análisis de datos |

## Arquitectura en N Capas

```text
Frontend (Vanilla JS + CSS propio, Zero innerHTML)
   └── api_service.js (Interceptor JWT)
          │
          ▼
Routes (auth / patient / doctor / analyst / admin)
   └── auth_middleware (verifyToken + requireRole)
   └── validation_middleware (Validator Fluent + Strategy + Visitor)
          │
          ▼
Controllers (lógica semántica por rol)
          │
          ▼
Repositories (Repository Pattern → Stored Procedures)
          │
          ▼
MariaDB (consultora_medica_web) — usuario PoLP (solo SELECT + EXECUTE)
```

## Estructura

```text
consultora-medica/
├── backend/
│   ├── config/          db.js, init.sql (DDL + SPs + seeds), delete.sql
│   ├── controllers/     auth, patient, doctor, analyst, admin
│   ├── middleware/      auth (JWT+RBAC), validation, global_error
│   ├── repositories/    user, doctor, turno, stats
│   ├── routes/          auth, patient, doctor, analyst, admin, view
│   ├── utils/
│   │   ├── db_utils/    db_setup.js, db_check.js
│   │   ├── i18n/        Singleton es/en
│   │   ├── stats/       stats_engine.js (port del TP de Python a JS)
│   │   └── validator/   validator.js + rules/
│   ├── .env / .env.example
│   └── server.js
└── frontend/
    ├── css/style.css
    ├── html/            login, register, 4 dashboards por rol
    └── js/              utils, services, components, front_controllers
```

## Motor Estadístico (port del TP original)

- Media, varianza muestral, desvío estándar y Coeficiente de Variación (umbrales 15% / 30%).
- Regresión por Mínimos Cuadrados: `b = SSxy/SSxx`, `a = ȳ − b·x̄`.
- Correlación de Pearson `r`, coeficiente de determinación `R²` y error estándar `se`.
- Detección de outliers con `|e| > 2·se`.
- Predicción de duración de turno por edad del paciente usando el modelo del doctor elegido.
- Gráficos de dispersión con recta de regresión y centroide (Chart.js).

## Complemento del Programa

El panel del analista muestra la **Unidad 1 (Estadística Descriptiva)** completa. El backend además
calcula el resto del programa de la materia (probabilidades e inferencia), disponible en los
endpoints aunque ya no se visualiza en el panel:

- **Frecuencias**: tablas para datos sin agrupar (`fi`, `hi`, `Fi`, `Hi`) y agrupados por
  intervalos de clase (Regla de Sturges) con media, mediana y moda agrupadas por interpolación.
- **Gráficos**: histograma, polígono de frecuencias, ojiva (con cuartiles y percentiles marcados)
  y diagrama de tallo y hoja.
- **Forma de la distribución**: moda, coeficientes de asimetría de Pearson 1 y 2, percentiles muestrales P10–P90.
- **Variables aleatorias** (solo en `GET /api/analyst/unidad1`, fuera del panel): binomial completa
  (`P(X=k)`, `F(k)`, `E(X)`, `V(X)`), modelo normal (estandarización Z, cuantiles) y simulación de la
  Ley de los Grandes Números.
- **Muestreo e inferencia** (solo en `GET /api/analyst/unidad1`, fuera del panel): distribución
  muestral de la media (TCL por bootstrap), test t e IC 95% para la media poblacional, test z e IC 95%
  para la proporción poblacional.
- **Bivariada sobre datos en vivo**: tabla de contingencia (especialidad × franja de duración real),
  asociación lineal (covarianza, Pearson, R², Spearman), regresión X sobre Y con verificación de la
  propiedad `r² = b_yx · b_xy`, outliers por residuos, inferencia sobre la pendiente, ANOVA y
  calibración del modelo (estimado vs real).

## Organización del Panel del Analista (por Cuatrimestre)

El dashboard del analista (`analyst_dashboard.html`) separa los contenidos de la materia en dos
cuatrimestres, siguiendo el criterio de los datos utilizados:

| Sección | Datos | Contenido |
| :--- | :--- | :--- |
| **PRIMER CUATRIMESTRE** (Unidad 1 · Estadística Descriptiva) | Muestra histórica **pre-cargada** (n = 100 consultas) | Población/muestra y tipos de variables, frecuencias sin agrupar y agrupadas (Sturges), histograma + polígono, ojiva con cuartiles y percentiles marcados, tallo-hoja, moda y asimetría, medidas de posición (cuartiles y percentiles P10–P90), varianza y desvío poblacional y muestral, CV por doctor, box-plot y conclusión de la Unidad 1 |
| **SEGUNDO CUATRIMESTRE** (Bivariada, Correlación y Regresión) | **Datos en vivo** (turnos reales atendidos) | Espera y demora, tabla de contingencia, asociación lineal (covarianza, Pearson, R², Spearman), dispersión con recta y centroide, outliers por residuos, regresión X sobre Y con `r² = b_yx·b_xy`, calibración del modelo, inferencia sobre la pendiente β, ANOVA, residuos, box-plots y outliers de Tukey reales, probabilidades de la operación y detalle de turnos |

La sección del **primer cuatrimestre** está organizada siguiendo el temario de la **Unidad 1
(Estadística Descriptiva)**, como un recorrido visible en 3 pasos numerados con su pregunta guía
y una tarjeta de cierre:

1. **Ordenar los datos** — tarjeta con la muestra cruda (n = 100 valores), tipos de variables, frecuencias sin agrupar y agrupadas (Sturges), tallo-hoja.
2. **Visualizar la forma** — histograma + polígono, ojiva con cuartiles y percentiles marcados, moda y asimetría.
3. **Resumir y comparar** — KPIs, medidas de posición y dispersión (varianza y desvío poblacional y muestral), CV por doctor, box-plot.
4. **Conclusión de la Unidad 1** — tarjeta final con el resumen del análisis usando SOLO temas del temario (sin probabilidades ni inferencia).

Las conclusiones detalladas e interpretación socio-técnica **generadas automáticamente** (con la
verificación de cada valor) no se muestran en el panel del analista: se generan
con el endpoint `GET /api/analyst/conclusiones` (también `GET /api/admin/stats/conclusiones`, visibles
en el panel del admin) y se documentan en un archivo externo al proyecto
(`conclusiones-analista-verificadas.md`) con la verificación de cada valor. Cada conclusión indica el
conjunto de datos del que proviene: la muestra histórica (primer cuatrimestre) o la operación en vivo
(segundo cuatrimestre).

Nota: el **Percentil 90** mostrado en el panel es el muestral (interpolación sobre los datos
ordenados), que es el estimador que pide la Unidad 1 del temario.

## Puesta en Marcha

### Flujo A — Primera vez (equipo sin nada instalado)

1. **Instalar requisitos:**
   - **Node.js 18 o superior:** desde https://nodejs.org (instalador LTS).
   - **MariaDB:** con XAMPP/Laragon (Windows) o en Linux:
     ```bash
     sudo apt update && sudo apt install mariadb-server nodejs npm
     ```
2. **Iniciar MariaDB** (según tu instalación):
   ```bash
   sudo service mariadb start      # Linux
   # o activar MariaDB desde el panel de XAMPP en Windows
   ```

   ```
4. **Instalar dependencias de Node:**
   ```bash
   npm install
   ```
5. **Configurar variables de entorno:**
   ```bash
   cp .env.example .env
   # Editar .env solo si tus credenciales de MariaDB difieren (DB_HOST/DB_USER/DB_PASS)
   ```
6. **Crear la base de datos** (crea BD, usuario PoLP, tablas, stored procedures y datos semilla: 27 usuarios, 5 doctores, 100 consultas y ~49 turnos):
   ```bash
   npm run db:setup
   ```
   *(Si el usuario root de MariaDB tiene contraseña: `ROOT_PASS=tuclave npm run db:setup`)*
7. **Verificar la conexión** (opcional):
   ```bash
   npm run db:check
   ```
8. **Iniciar el servidor:**
   ```bash
   npm start
   ```
   👉 Abrir `http://localhost:4000` y entrar con los usuarios semilla (todos con contraseña `123456`):
   `admin`, `analista`, `pepe`/`maria` (pacientes), `dr.perez`/`dra.gomez`/`dr.rodriguez`/`dra.blanco`/`dr.martinez` (médicos).

### Flujo B — Ya está todo instalado (después de cada cambio)

| Qué cambiaste | Qué tenés que hacer |
| :--- | :--- |
| Solo frontend (`.html`, `.css`, `.js` de `frontend/`) | **Nada.** Recargar el navegador con `Ctrl + F5` (forzar caché) |
| Backend `.js` (controllers, routes, middleware, utils) | Reiniciar el servidor: `Ctrl + C` en la terminal y de nuevo `npm start` |
| `config/init.sql` (tablas, stored procedures o seeds) | Recrear la BD: `npm run db:setup` y reiniciar `npm start` |
| Nueva librería en `package.json` | `npm install` y reiniciar `npm start` |

Comandos de reinicio rápido (desde `backend/`):
```bash
# matar el servidor anterior y levantar el nuevo
pkill -f "node server.js" ; npm start
```

Subir los cambios a GitHub:
```bash
cd consultora-medica          # raíz del proyecto
git add -A
git commit -m "Descripción del cambio"
git push
```

## Endpoints de la API

| Método | Ruta | Rol | Descripción |
| :--- | :--- | :--- | :--- |
| POST | `/api/auth/register` | público | Registrar paciente |
| POST | `/api/auth/login` | público | Login (JWT 2h) |
| GET | `/api/patient/doctores` | paciente | Doctores disponibles |
| GET | `/api/patient/turnos` | paciente | Sus turnos |
| POST | `/api/patient/turnos` | paciente | Reservar turno (con predicción de duración) |
| POST | `/api/patient/turnos/:id/cancelar` | paciente | Cancelar turno propio |
| GET | `/api/doctor/perfil` | medico | Perfil del médico logueado |
| GET | `/api/doctor/turnos` | medico | Turnos asignados (con datos del paciente) |
| PUT | `/api/doctor/turnos/:id` | medico | Modificar estado/hora/duración/notas |
| GET | `/api/analyst/descriptiva` | analista | Descriptiva y CV por doctor |
| GET | `/api/analyst/regresion` | analista | Regresión, r, R², outliers |
| GET | `/api/analyst/unidad1` | analista | Primer cuatrimestre (muestra pre-cargada): frecuencias, agrupación, tallo-hoja, moda/asimetría, binomial, LGN, distribución muestral e inferencia (media y proporción) |
| GET | `/api/analyst/turnos/analisis` | analista | Bivariada y operación en vivo: espera, demora, contingencia, asociación, regresión (Y/X e inversa), calibración, inferencia, ANOVA, box-plot y probabilidades |
| GET | `/api/admin/users` | admin | Listar usuarios (incluye estado activo/inactivo) |
| PUT | `/api/admin/users/:id/role` | admin | Cambiar rol |
| PUT | `/api/admin/users/:id/desactivar` | admin | Desactivar usuario (soft delete, conserva historial) |
| PUT | `/api/admin/users/:id/activar` | admin | Reactivar usuario |
| GET/POST/PUT/DELETE | `/api/admin/doctores` | admin | CRUD de doctores |
| GET | `/api/admin/turnos` | admin | Todos los turnos |
| GET | `/api/admin/stats/...` | admin | Análisis de datos (misma lógica que analista) |

## Cumplimiento de la Rúbrica del TP

| Criterio de la rúbrica | Dónde está implementado |
| :--- | :--- |
| **Integración completa** (Descriptiva + Probabilidades + Regresión Bivariada) | `utils/stats/stats_engine.js` (descriptiva y regresión paso a paso), `utils/stats/probabilidades.js` (distribución normal y binomial) y `utils/stats/conclusiones.js` |
| **Análisis exploratorio** (Box-plot y tratamiento formal de outliers) | Box-plots por doctor (muestra y turnos reales, dibujados con plugin propio de Chart.js), outliers por residuos (\|e\| > 2·se) y por criterio de Tukey (1.5·IQR con cercas) |
| **Análisis de variabilidad** (representatividad de las medidas resumen) | CV con umbrales 15%/30%, mediana e IQR por doctor, y conclusiones automáticas que justifican cuándo la media es representativa |
| **Soporte informático** (herramientas digitales) | Motor estadístico propio en JavaScript (fórmulas implementadas sin cajas negras), gráficos Chart.js y exportación a Excel real de 9 hojas (`exceljs`) |
| **Interpretación socio-técnica** | Endpoint `GET /api/analyst/conclusiones` (y `GET /api/admin/stats/conclusiones`) que genera conclusiones prácticas: recomendaciones de agenda por doctor, riesgo de espera, calibración del modelo y probabilidades operativas |
| **Primer cuatrimestre — descriptiva** (frecuencias, agrupación, gráficos, forma) | Endpoint `GET /api/analyst/unidad1`: tablas de frecuencias (sin agrupar y agrupadas por Sturges), histograma, polígono, ojiva, tallo-hoja, moda, asimetría de Pearson y percentiles muestrales |
| **Primer cuatrimestre — probabilidades e inferencia** (VA, LGN, muestreo) | Endpoint `GET /api/analyst/unidad1`: binomial con P(X=k)/F(k)/E(X)/V(X), modelo normal con estandarización Z, simulación del LGN, distribución muestral de la media (TCL) y tests t/z con IC 95% para media y proporción |
| **Segundo cuatrimestre — bivariada en vivo** (contingencia y recta inversa) | Endpoint `GET /api/analyst/turnos/analisis`: tabla de contingencia con frecuencias conjuntas y marginales, regresión X sobre Y con verificación de `r² = b_yx · b_xy`, asociación lineal, ANOVA y calibración del modelo sobre turnos reales |

## Próximos pasos sugeridos

- Frontend de pruebas automatizadas (como el laboratorio de tests de Bibliotech).
- Agenda diaria con solapamiento de horarios por doctor.
- Cambio de idioma en caliente (i18n desde el frontend).
- Dashboard del analista con regresión por doctor seleccionable.
