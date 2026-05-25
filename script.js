/* ═══════════════════════════════════════════════════════════
   ESTADO GLOBAL
═══════════════════════════════════════════════════════════ */
let cfg       = {};    // configuración de la prueba
let chartInst = null;  // instancia activa de Chart.js

/* ═══════════════════════════════════════════════════════════
   STEP 1 → CONSTRUIR TABLA DE INGRESO
═══════════════════════════════════════════════════════════ */
function buildTable() {
  const rows   = parseInt(document.getElementById('numRows').value);
  const cols   = parseInt(document.getElementById('numCols').value);
  const alpha  = parseFloat(document.getElementById('alpha').value);
  const title  = document.getElementById('tableTitle').value.trim();
  const rowCat = document.getElementById('rowCategoryName').value.trim() || 'Variable Fila';
  const colCat = document.getElementById('colCategoryName').value.trim() || 'Variable Columna';

  if (rows < 2 || rows > 10 || cols < 2 || cols > 10) {
    alert('El número de filas y columnas debe estar entre 2 y 10.');
    return;
  }

  cfg = { rows, cols, alpha, title, rowCat, colCat };

  // ── Construir la tabla HTML (CORRECCIÓN 1: inputs sin value por defecto) ──
  let html = `<table class="entry-table"><thead><tr>`;
  html += `<th class="corner">${rowCat} \\ ${colCat}</th>`;
  for (let j = 0; j < cols; j++) {
    html += `<th><input class="lbl-input" id="colLbl_${j}" placeholder="Columna ${j + 1}"></th>`;
  }
  html += `<th>Total</th></tr></thead><tbody>`;

  for (let i = 0; i < rows; i++) {
    html += `<tr>`;
    html += `<td><input class="lbl-input" id="rowLbl_${i}" placeholder="Fila ${i + 1}"></td>`;
    for (let j = 0; j < cols; j++) {
      html += `<td><input class="num-input" id="cell_${i}_${j}" type="number" min="0" placeholder="0" oninput="liveTotals()"></td>`;
    }
    html += `<td class="live-total" id="rt_${i}">—</td></tr>`;
  }

  html += `<tr class="total-row"><td class="live-total">Total</td>`;
  for (let j = 0; j < cols; j++) {
    html += `<td class="live-total" id="ct_${j}">—</td>`;
  }
  html += `<td class="live-total" id="gt">—</td></tr>`;
  html += `</tbody></table>`;

  document.getElementById('tableContainer').innerHTML = html;

  hide('step1');
  show('step2');
  scroll('step2');
}

/* ─── Totales en tiempo real ─── */
function liveTotals() {
  const { rows, cols } = cfg;
  let grand = 0;

  for (let i = 0; i < rows; i++) {
    let rt = 0;
    for (let j = 0; j < cols; j++) {
      rt += parseFloat(document.getElementById(`cell_${i}_${j}`).value) || 0;
    }
    setText(`rt_${i}`, rt > 0 ? rt : '—');
    grand += rt;
  }

  for (let j = 0; j < cols; j++) {
    let ct = 0;
    for (let i = 0; i < rows; i++) {
      ct += parseFloat(document.getElementById(`cell_${i}_${j}`).value) || 0;
    }
    setText(`ct_${j}`, ct > 0 ? ct : '—');
  }

  setText('gt', grand > 0 ? grand : '—');
}

/* ═══════════════════════════════════════════════════════════
   NAVEGACIÓN
═══════════════════════════════════════════════════════════ */
function goBack() {
  hide('step2');
  hide('step3');
  show('step1');
  scroll('step1');
}

function resetAll() {
  hide('step2');
  hide('step3');
  show('step1');
  if (chartInst) { chartInst.destroy(); chartInst = null; }
  scroll('step1');
}

/* ═══════════════════════════════════════════════════════════
   STEP 2 → CÁLCULO PRINCIPAL
═══════════════════════════════════════════════════════════ */
function calculate() {
  const { rows, cols, alpha, title, rowCat, colCat } = cfg;

  // Leer etiquetas
  const rowLabels = [];
  const colLabels = [];
  for (let i = 0; i < rows; i++) {
    rowLabels.push(getVal(`rowLbl_${i}`) || `Fila ${i + 1}`);
  }
  for (let j = 0; j < cols; j++) {
    colLabels.push(getVal(`colLbl_${j}`) || `Col ${j + 1}`);
  }

  // Leer frecuencias observadas
  const fo = [];
  for (let i = 0; i < rows; i++) {
    fo[i] = [];
    for (let j = 0; j < cols; j++) {
      const v = parseFloat(document.getElementById(`cell_${i}_${j}`).value);
      if (isNaN(v) || v < 0) {
        alert(`Valor inválido en [${rowLabels[i]}, ${colLabels[j]}]. Ingresa un número ≥ 0.`);
        return;
      }
      fo[i][j] = v;
    }
  }

  // Totales de filas, columnas y total general
  const rowTotals = fo.map(row => row.reduce((a, b) => a + b, 0));
  const colTotals = Array.from({ length: cols }, (_, j) =>
    fo.reduce((s, row) => s + row[j], 0)
  );
  const grand = rowTotals.reduce((a, b) => a + b, 0);

  if (grand === 0) {
    alert('El total general no puede ser 0. Ingresa las frecuencias observadas.');
    return;
  }

  // Frecuencias esperadas: Fe(i,j) = (TotalFila_i × TotalCol_j) / TotalGeneral
  const fe = fo.map((row, i) =>
    row.map((_, j) => (rowTotals[i] * colTotals[j]) / grand)
  );

  // Contribuciones χ²(i,j) = (Fo - Fe)² / Fe  →  χ² total
  let chiSq   = 0;
  let smallFe = false;
  const contrib = fe.map((row, i) =>
    row.map((fej, j) => {
      if (fej < 5) smallFe = true;
      const c = Math.pow(fo[i][j] - fej, 2) / fej;
      chiSq += c;
      return c;
    })
  );

  // Grados de libertad
  const df = (rows - 1) * (cols - 1);

  // Valor crítico χ²(α, gl)
  const chiCrit = chiSquareCritical(alpha, df);

  // Decisión
  const rejected = chiSq > chiCrit;

  renderResults({
    fo, fe, contrib,
    rowLabels, colLabels,
    rowTotals, colTotals, grand,
    chiSq, df, chiCrit, alpha,
    rejected, smallFe,
    title, rowCat, colCat
  });
}

/* ═══════════════════════════════════════════════════════════
   STEP 3 → RENDERIZAR RESULTADOS
═══════════════════════════════════════════════════════════ */
function renderResults(d) {
  const {
    fo, fe, contrib,
    rowLabels, colLabels,
    rowTotals, colTotals, grand,
    chiSq, df, chiCrit, alpha,
    rejected, smallFe,
    title, rowCat, colCat
  } = d;

  const numRows = rowLabels.length;
  const numCols = colLabels.length;

  // ── Título del análisis ──
  document.getElementById('titleDisplay').textContent =
    title ? `📊 ${title}` : '📊 Resultado del Análisis';

  // ── CORRECCIÓN 3: Hipótesis dinámicas con los nombres reales ──
  document.getElementById('hypothesisBox').innerHTML = `
    <div class="hyp-label">Hipótesis</div>

    <div class="hyp-row">
      <span class="hyp-tag h1">H₁</span>
      <span>
        El/La <em>${colCat}</em> <strong>es dependiente</strong> del <em>${rowCat}</em>.
      </span>
    </div>

    <div class="hyp-row">
      <span class="hyp-tag h0">H₀</span>
      <span>
        El/La <em>${colCat}</em> <strong>no es dependiente</strong> del <em>${rowCat}</em>.
      </span>
    </div>

    <div class="hyp-gl">
      gl = (F−1)(C−1) = (${numRows}−1)(${numCols}−1) = <strong>${df}</strong>
    </div>`;

  // ── Tabla de frecuencias observadas ──
  document.getElementById('foTable').innerHTML =
    makeTable(fo, rowLabels, colLabels, rowTotals, colTotals, grand, 0, rowCat, colCat);

  // ── Tabla de frecuencias esperadas ──
  const feRowTots = fe.map(row => row.reduce((a, b) => a + b, 0));
  const feColTots = Array.from({ length: numCols }, (_, j) =>
    fe.reduce((s, r) => s + r[j], 0)
  );
  document.getElementById('feTable').innerHTML =
    makeTable(fe, rowLabels, colLabels, feRowTots, feColTots, grand, 4, rowCat, colCat);

  document.getElementById('feWarning').innerHTML = smallFe
    ? `<div class="warning-box">
         ⚠️ <strong>Advertencia:</strong> una o más celdas tienen Fe &lt; 5.
         La prueba χ² puede no ser confiable. Considera agrupar categorías.
       </div>`
    : '';

  // ── Tabla de contribuciones ──
  const cRowTots = contrib.map(r => r.reduce((a, b) => a + b, 0));
  const cColTots = Array.from({ length: numCols }, (_, j) =>
    contrib.reduce((s, r) => s + r[j], 0)
  );
  document.getElementById('contribTable').innerHTML =
    makeTable(contrib, rowLabels, colLabels, cRowTots, cColTots, chiSq, 4, rowCat, colCat, true);

  // ── Resumen estadístico ──
  document.getElementById('statsGrid').innerHTML = `
    <div class="stat-card">
      <div class="stat-lbl">χ² Calculado</div>
      <div class="stat-val big">${chiSq.toFixed(4)}</div>
    </div>
    <div class="stat-card">
      <div class="stat-lbl">χ² Crítico (α = ${alpha})</div>
      <div class="stat-val">${chiCrit.toFixed(4)}</div>
    </div>
    <div class="stat-card">
      <div class="stat-lbl">Grados de Libertad</div>
      <div class="stat-val">${df}</div>
      <div class="stat-sub">(${numRows}−1) × (${numCols}−1)</div>
    </div>
    <div class="stat-card">
      <div class="stat-lbl">Nivel de Significancia</div>
      <div class="stat-val">${alpha}</div>
    </div>`;

  // ── Conclusión ──
  const box = document.getElementById('conclusionBox');
  if (rejected) {
    box.className = 'conclusion-box reject';
    box.innerHTML = `
      <div class="concl-icon">❌</div>
      <div>
        <div class="concl-title">Se RECHAZA H₀ — Área de Rechazo</div>
        χ² calculado = <strong>${chiSq.toFixed(4)}</strong>
        &gt; χ² crítico = <strong>${chiCrit.toFixed(4)}</strong>.<br>
        Con α = ${alpha}, existe evidencia estadística suficiente para rechazar H₀.
        El/La <em>${colCat}</em> <strong>sí es dependiente</strong> del <em>${rowCat}</em>.
      </div>`;
  } else {
    box.className = 'conclusion-box accept';
    box.innerHTML = `
      <div class="concl-icon">✅</div>
      <div>
        <div class="concl-title">No se rechaza H₀ — Área de Aceptación</div>
        χ² calculado = <strong>${chiSq.toFixed(4)}</strong>
        ≤ χ² crítico = <strong>${chiCrit.toFixed(4)}</strong>.<br>
        Con α = ${alpha}, no hay evidencia suficiente para rechazar H₀.
        El/La <em>${colCat}</em> <strong>no es dependiente</strong> del <em>${rowCat}</em>.
      </div>`;
  }

  // ── Leyenda alpha en gráfica ──
  document.getElementById('alphaLegend').textContent = alpha;

  // ── Mostrar sección ──
  hide('step2');
  show('step3');
  scroll('step3');

  // ── Dibujar gráfica ──
  setTimeout(() => drawChart(df, chiSq, chiCrit, alpha), 150);
}

/* ─── Constructor de tabla de resultados ─── */
function makeTable(data, rowLabels, colLabels, rowTots, colTots, grand, dec, rowCat, colCat, isContrib = false) {
  const fmt = v => dec === 0 ? String(v) : v.toFixed(dec);

  let h = `<table class="res-table"><thead><tr>`;
  h += `<th class="corner">${rowCat} \\ ${colCat}</th>`;
  colLabels.forEach(l => { h += `<th>${l}</th>`; });
  h += `<th>Total</th></tr></thead><tbody>`;

  rowLabels.forEach((lbl, i) => {
    h += `<tr><td class="row-label">${lbl}</td>`;
    data[i].forEach(v => {
      let cls = '';
      if (isContrib) cls = v > 3.841 ? ' class="val-high"' : ' class="val-ok"';
      h += `<td${cls}>${fmt(v)}</td>`;
    });
    h += `<td class="tot">${fmt(rowTots[i])}</td></tr>`;
  });

  h += `<tr class="total-row"><td class="row-label">Total</td>`;
  colTots.forEach(t => { h += `<td class="tot">${fmt(t)}</td>`; });
  h += `<td class="tot">${fmt(grand)}</td></tr>`;
  h += `</tbody></table>`;
  return h;
}

/* ═══════════════════════════════════════════════════════════
   GRÁFICA DE DISTRIBUCIÓN CHI CUADRADO
═══════════════════════════════════════════════════════════ */
function drawChart(df, chiCalc, chiCrit, alpha) {
  const ctx = document.getElementById('chiChart').getContext('2d');
  if (chartInst) { chartInst.destroy(); chartInst = null; }

  const xMax  = Math.max(chiCalc * 1.6, chiCrit * 1.8, df * 3.5, 6);
  const N     = 350;
  const step  = xMax / N;
  const start = 0.05; // evitar singularidad en x=0 para df=1

  const accX = [], accY = [], rejX = [], rejY = [];

  for (let i = 1; i <= N; i++) {
    const x = start + i * step;
    const y = chiPDF(x, df);
    if (x <= chiCrit) { accX.push(x); accY.push(y); }
    if (x >= chiCrit) { rejX.push(x); rejY.push(y); }
  }

  // Unir curvas en el valor crítico
  const critY = chiPDF(chiCrit, df);
  accX.push(chiCrit); accY.push(critY);

  // Plugin: línea vertical χ² calculado
  const lineCalc = {
    id: 'lineCalc',
    afterDraw(chart) {
      const { ctx, scales: { x: xSc, y: ySc } } = chart;
      const px = xSc.getPixelForValue(chiCalc);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, ySc.top);
      ctx.lineTo(px, ySc.bottom);
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.fillStyle = '#2563eb';
      ctx.font = 'bold 11px DM Sans, sans-serif';
      const alignLeft = chiCalc < chiCrit * 0.75;
      ctx.textAlign = alignLeft ? 'left' : 'right';
      ctx.fillText(`χ²=${chiCalc.toFixed(3)}`, px + (alignLeft ? 5 : -5), ySc.top + 18);
      ctx.restore();
    }
  };

  // Plugin: línea vertical valor crítico
  const lineCrit = {
    id: 'lineCrit',
    afterDraw(chart) {
      const { ctx, scales: { x: xSc, y: ySc } } = chart;
      const px = xSc.getPixelForValue(chiCrit);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, ySc.top);
      ctx.lineTo(px, ySc.bottom);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 10px DM Sans, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`χ²crit=${chiCrit.toFixed(3)}`, px + 4, ySc.top + 36);
      ctx.restore();
    }
  };

  chartInst = new Chart(ctx, {
    type: 'line',
    data: {
      datasets: [
        {
          label: 'Aceptación',
          data: accX.map((x, i) => ({ x, y: accY[i] })),
          borderColor:     'rgba(22,163,74,.85)',
          backgroundColor: 'rgba(22,163,74,.18)',
          fill: 'origin',
          tension: 0.4,
          pointRadius: 0,
          borderWidth: 2.5,
        },
        {
          label: 'Rechazo',
          data: rejX.map((x, i) => ({ x, y: rejY[i] })),
          borderColor:     'rgba(220,38,38,.85)',
          backgroundColor: 'rgba(220,38,38,.15)',
          fill: 'origin',
          tension: 0.4,
          pointRadius: 0,
          borderWidth: 2.5,
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 800, easing: 'easeOutQuart' },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: ctx => `f(x) = ${ctx.parsed.y.toFixed(5)}` }
        }
      },
      scales: {
        x: {
          type: 'linear',
          min: 0,
          max: xMax,
          title: {
            display: true,
            text: 'χ²',
            font: { size: 14, weight: 'bold', family: 'DM Serif Display' }
          },
          grid: { color: 'rgba(0,0,0,.06)' }
        },
        y: {
          min: 0,
          title: {
            display: true,
            text: 'f (x)',
            font: { size: 13, family: 'DM Sans' }
          },
          grid: { color: 'rgba(0,0,0,.06)' }
        }
      }
    },
    plugins: [lineCalc, lineCrit]
  });
}

/* ═══════════════════════════════════════════════════════════
   MATEMÁTICAS — FUNCIONES ESTADÍSTICAS
═══════════════════════════════════════════════════════════ */

/** Función Gamma — Aproximación de Lanczos */
function gammaFn(n) {
  const p = [
    0.99999999999980993,  676.5203681218851,   -1259.1392167224028,
     771.32342877765313, -176.61502916214059,     12.507343278686905,
      -0.13857109526572012,  9.9843695780195716e-6, 1.5056327351493116e-7
  ];
  if (n < 0.5) return Math.PI / (Math.sin(Math.PI * n) * gammaFn(1 - n));
  n--;
  let x = p[0];
  for (let i = 1; i < 9; i++) x += p[i] / (n + i);
  const t = n + 7.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, n + 0.5) * Math.exp(-t) * x;
}

/** Densidad de probabilidad de la distribución χ² */
function chiPDF(x, k) {
  if (x <= 0) return 0;
  const k2     = k / 2;
  const logVal = (k2 - 1) * Math.log(x) - x / 2 - k2 * Math.log(2) - Math.log(gammaFn(k2));
  return Math.exp(logVal);
}

/** Cuantil normal estándar — Aproximación de Acklam */
function normQuantile(p) {
  const a = [-3.969683028665376e+01,  2.209460984245205e+02, -2.759285104469687e+02,
              1.383577518672690e+02, -3.066479806614716e+01,  2.506628277459239e+00];
  const b = [-5.447609879822406e+01,  1.615858368580409e+02, -1.556989798598866e+02,
              6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00,
             -2.549732539343734e+00,  4.374664141464968e+00,  2.938163982698783e+00];
  const d = [ 7.784695709041462e-03,  3.224671290700398e-01,  2.445134137142996e+00,
               3.754408661907416e+00];

  const pLow = 0.02425, pHigh = 1 - pLow;
  let q, r;

  if (p < pLow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) /
           ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  } else if (p <= pHigh) {
    q = p - 0.5; r = q * q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q /
           (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  } else {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) /
             ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
}

/**
 * Tabla exacta de valores críticos χ²
 * Cubre df = 1..30 para α ∈ {0.10, 0.05, 0.025, 0.01}
 * Índice 0 = null (df empieza en 1)
 */
const CHI_TABLE = {
  0.10:  [null,2.706,4.605,6.251,7.779,9.236,10.645,12.017,13.362,14.684,15.987,
               17.275,18.549,19.812,21.064,22.307,23.542,24.769,25.989,27.204,28.412,
               29.615,30.813,32.007,33.196,34.382,35.563,36.741,37.916,39.087,40.256],
  0.05:  [null,3.841,5.991,7.815,9.488,11.070,12.592,14.067,15.507,16.919,18.307,
               19.675,21.026,22.362,23.685,24.996,26.296,27.587,28.869,30.144,31.410,
               32.671,33.924,35.172,36.415,37.652,38.885,40.113,41.337,42.557,43.773],
  0.025: [null,5.024,7.378,9.348,11.143,12.833,14.449,16.013,17.535,19.023,20.483,
               21.920,23.337,24.736,26.119,27.488,28.845,30.191,31.526,32.852,34.170,
               35.479,36.781,38.076,39.364,40.646,41.923,43.194,44.461,45.722,46.979],
  0.01:  [null,6.635,9.210,11.345,13.277,15.086,16.812,18.475,20.090,21.666,23.209,
               24.725,26.217,27.688,29.141,30.578,32.000,33.409,34.805,36.191,37.566,
               38.932,40.289,41.638,42.980,44.314,45.642,46.963,48.278,49.588,50.892]
};

/**
 * Valor crítico χ²(α, df)
 * Usa tabla exacta para df ≤ 30 y α estándar,
 * Wilson-Hilferty como fallback para df > 30 u otros α.
 */
function chiSquareCritical(alpha, df) {
  if (CHI_TABLE[alpha] && df >= 1 && df <= 30) {
    return CHI_TABLE[alpha][df];
  }
  const z = normQuantile(1 - alpha);
  const h = 2 / (9 * df);
  return Math.max(df * Math.pow(1 - h + z * Math.sqrt(h), 3), 0);
}

/* ═══════════════════════════════════════════════════════════
   UTILIDADES DOM
═══════════════════════════════════════════════════════════ */
const show    = id  => document.getElementById(id).classList.remove('hidden');
const hide    = id  => document.getElementById(id).classList.add('hidden');
const scroll  = id  => document.getElementById(id).scrollIntoView({ behavior: 'smooth' });
const getVal  = id  => document.getElementById(id).value.trim();
const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
