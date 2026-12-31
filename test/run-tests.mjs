// Runner automatizado con node:test (sin dependencias nuevas — nada de npm install). Corre
// contra el app.js REAL (vía sandbox.mjs), no una copia pegada aparte, así nunca se desactualiza
// en silencio como pasaba con la vieja suite embebida en tests.html.
//
// Uso: node test/run-tests.mjs   (o "npm test" si se corre desde la raíz del proyecto)
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './sandbox.mjs';

// Cada test arranca desde un sandbox recién cargado (app.js completo re-ejecutado) — barato
// (milisegundos) y evita que un test que muta `creditos`/`db` (ej. sincronizarCreditoDesdeGasto)
// deje residuos que afecten al siguiente test.
//
// db/creditos/catTipos/catMetodos son `let` de nivel superior en app.js — no propiedades del
// objeto global (igual que en un navegador real) — así que se leen/escriben SIEMPRE a través de
// ctx.__internals (ver sandbox.mjs), nunca asignando ctx.db=... directamente (eso crearía una
// propiedad suelta sin ninguna relación con lo que usan las funciones de adentro).
function freshApp(){
  const ctx = loadApp();
  ctx.__internals.db = structuredClone(ctx.__internals.INIT); // Ene-Jun 2026, básico 5,000,000 — mismos datos de ejemplo que usaba tests.html
  return ctx;
}

// ── calcCuotaPMT ──────────────────────────────────────────────────────────────
test('calcCuotaPMT: tasa 0% reparte en partes iguales', () => {
  const { calcCuotaPMT } = freshApp();
  assert.equal(calcCuotaPMT(1200000, 0, 12), 100000);
});
test('calcCuotaPMT: P=1,000,000 i=2% n=12', () => {
  const { calcCuotaPMT } = freshApp();
  assert.ok(Math.abs(calcCuotaPMT(1000000, 0.02, 12) - 94559.60) <= 0.5);
});
test('calcCuotaPMT: P=5,000,000 i=1.5% n=24', () => {
  const { calcCuotaPMT } = freshApp();
  assert.ok(Math.abs(calcCuotaPMT(5000000, 0.015, 24) - 249620.51) <= 0.5);
});

// ── calcAmortizacion ────────────────────────────────────────────────────────
test('calcAmortizacion: integridad de la tabla completa', () => {
  const { calcAmortizacion } = freshApp();
  const cred = { valorPrestamo: 1000000, pctAval: 2, cuotas: 12, tasa: 2, fechaInicio: '2026-01-15', frecuencia: 'mensual' };
  const amort = calcAmortizacion(cred);
  const sumaCapital = amort.rows.reduce((a, r) => a + r.capital, 0);
  assert.ok(Math.abs(amort.total - sumaCapital) < 2, 'suma de capital == total financiado');
  assert.equal(amort.rows[amort.rows.length - 1].saldo, 0, 'saldo final en 0');
  assert.equal(amort.rows.length, 12, 'una fila por cuota');
});

// ── generarFechasCredito ────────────────────────────────────────────────────
// Comparación por .join(',') en vez de deepEqual: los arrays que devuelve app.js viven en el
// Realm del sandbox de vm, con su propio Array.prototype — assert/strict compara identidad de
// constructor además de estructura, así que un deepEqual entre un array "de acá" y uno "de
// allá" falla aunque el contenido sea idéntico. .join(',') evita el problema de raíz.
test('generarFechasCredito: mensual desde 15-ene, 3 cuotas', () => {
  const { generarFechasCredito } = freshApp();
  assert.equal(generarFechasCredito('2026-01-15', 3, 'mensual').join(','), '2026-01-15,2026-02-15,2026-03-15');
});
test('generarFechasCredito: quincenal desde 05-ene, 3 cuotas', () => {
  const { generarFechasCredito } = freshApp();
  assert.equal(generarFechasCredito('2026-01-05', 3, 'quincenal').join(','), '2026-01-05,2026-01-31,2026-02-15');
});

// ── diasQ2 ──────────────────────────────────────────────────────────────────
test('diasQ2: enero 2026 (31 días) -> 16', () => {
  const { diasQ2 } = freshApp();
  assert.equal(diasQ2(2026, 0), 16);
});
test('diasQ2: febrero 2026 no bisiesto (28 días) -> 13', () => {
  const { diasQ2 } = freshApp();
  assert.equal(diasQ2(2026, 1), 13);
});
test('diasQ2: abril 2026 (30 días) -> 15', () => {
  const { diasQ2 } = freshApp();
  assert.equal(diasQ2(2026, 3), 15);
});

// ── básicoQ1 / básicoQ2 ─────────────────────────────────────────────────────
test('basicoQ1/basicoQ2: enero, básico total 5,000,000', () => {
  const { basicoQ1, basicoQ2 } = freshApp();
  const mEnero = { nombre: 'Enero', año: 2026, nomina: { basico_total: 5000000 } };
  assert.equal(basicoQ1(mEnero), 2500000);
  assert.equal(basicoQ2(mEnero), 2666667);
});

// ── calcNeto ────────────────────────────────────────────────────────────────
test('calcNeto: base 1,000,000 - 4% salud + 50,000 bono', () => {
  const { calcNeto } = freshApp();
  const neto = calcNeto(1000000, [{ nombre: 'Salud', porcentaje: 0.04 }, { nombre: 'Bono', valor_fijo: 50000, tipo: 'suma' }]);
  assert.equal(neto, 1010000);
});

// ── getPago (ajuste por fin de semana / festivo) ────────────────────────────
test('getPago: enero 2026 sin ajuste', () => {
  const { getPago } = freshApp();
  const p = getPago(2026, 0);
  assert.equal(p.q1.toISOString().slice(0, 10), '2026-01-15');
  assert.equal(p.q2.toISOString().slice(0, 10), '2026-01-30');
});
test('getPago: febrero 2026, 15 cae domingo -> ajusta a 13 (viernes)', () => {
  const { getPago } = freshApp();
  assert.equal(getPago(2026, 1).q1.toISOString().slice(0, 10), '2026-02-13');
});
test('getPago: junio 2026, 15 es festivo -> ajusta a 12', () => {
  const { getPago } = freshApp();
  assert.equal(getPago(2026, 5).q1.toISOString().slice(0, 10), '2026-06-12');
});

// ── calcPrimaMes ────────────────────────────────────────────────────────────
test('calcPrimaMes: junio paga 6 meses x (5,000,000 x 30/360)', () => {
  const ctx = freshApp();
  assert.equal(ctx.calcPrimaMes(ctx.__internals.db[5]), 2500000);
});
test('calcPrimaMes: enero no genera prima', () => {
  const ctx = freshApp();
  assert.equal(ctx.calcPrimaMes(ctx.__internals.db[0]), 0);
});

// ── migrateMonth ────────────────────────────────────────────────────────────
test('migrateMonth: repara un mes viejo/incompleto', () => {
  const { migrateMonth } = freshApp();
  const migrado = migrateMonth({ nombre: 'Prueba', año: 2026 });
  assert.equal(typeof migrado.nomina, 'object');
  assert.equal(migrado.nomina.basico_total, 0);
  assert.ok(migrado.tarjetas && migrado.tarjetas.tc1, 'crea al menos una tarjeta por defecto');
  assert.ok(Array.isArray(migrado.q1_gastos) && Array.isArray(migrado.q2_gastos));
});

// ── cop / esc / nombreGasto ─────────────────────────────────────────────────
test('cop: formatea con separador de miles es-CO', () => {
  const { cop } = freshApp();
  assert.equal(cop(1234567), '$1.234.567');
  assert.equal(cop(null), '$0');
});
test('esc: escapa HTML del texto de usuario', () => {
  const { esc } = freshApp();
  assert.equal(esc('<script>'), '&lt;script&gt;');
});
test('nombreGasto: un gasto vinculado a catálogo muestra el nombre ACTUAL del catálogo', () => {
  const ctx = freshApp();
  ctx.__internals.catTipos = [{ id: 'catX', nombre: 'Arriendo actualizado' }];
  assert.equal(ctx.nombreGasto({ nombre: 'Arriendo viejo', catTipoId: 'catX' }), 'Arriendo actualizado');
  assert.equal(ctx.nombreGasto({ nombre: 'Gasto libre' }), 'Gasto libre');
});

// ── validarEsquemaDb (import de backups) ────────────────────────────────────
test('validarEsquemaDb: acepta un db válido', () => {
  const ctx = freshApp();
  assert.equal(ctx.validarEsquemaDb(ctx.__internals.INIT), null);
});
test('validarEsquemaDb: rechaza un db vacío', () => {
  const { validarEsquemaDb } = freshApp();
  assert.match(validarEsquemaDb({}), /ningún mes/);
});
test('validarEsquemaDb: rechaza un mes sin nombre', () => {
  const { validarEsquemaDb } = freshApp();
  assert.match(validarEsquemaDb({ 0: { año: 2026 } }), /nombre válido/);
});
test('validarEsquemaDb: rechaza q1_gastos corrupto (no es lista)', () => {
  const { validarEsquemaDb } = freshApp();
  assert.match(validarEsquemaDb({ 0: { nombre: 'Enero', q1_gastos: 'no soy una lista' } }), /q1_gastos.*corrupto/);
});
test('validarEsquemaDb: rechaza un mes que no es objeto', () => {
  const { validarEsquemaDb } = freshApp();
  assert.match(validarEsquemaDb({ 0: 'no soy un mes' }), /formato válido/);
});

// ── gastoEstado / setGastoEstado (campo único pagado|sinpagar|null) ─────────
test('setGastoEstado + gastoEstado: guarda y lee el mismo valor (round-trip)', () => {
  const { setGastoEstado, gastoEstado } = freshApp();
  const g = {};
  setGastoEstado(g, 'pagado');
  assert.equal(gastoEstado(g), 'pagado');
  assert.equal(g.pagado_flag, true);
  assert.equal(g.sinpagar, false);

  setGastoEstado(g, 'sinpagar');
  assert.equal(gastoEstado(g), 'sinpagar');
  assert.equal(g.pagado_flag, false);
  assert.equal(g.sinpagar, true);

  setGastoEstado(g, null);
  assert.equal(gastoEstado(g), null);
  assert.equal(g.pagado_flag, false);
  assert.equal(g.sinpagar, false);
});
test('gastoEstado: sin campo `estado` (dato legacy), cae a los flags viejos', () => {
  const { gastoEstado } = freshApp();
  assert.equal(gastoEstado({ pagado_flag: true, sinpagar: false }), 'pagado');
  assert.equal(gastoEstado({ pagado_flag: false, sinpagar: true }), 'sinpagar');
  assert.equal(gastoEstado({ pagado_flag: false, sinpagar: false }), null);
  // Estado imposible (ambos true, ya no se puede producir desde la UI) — gana pagado.
  assert.equal(gastoEstado({ pagado_flag: true, sinpagar: true }), 'pagado');
});

// ── migrarEstadoGastos (migración única e idempotente pagado_flag/sinpagar -> estado) ──
test('migrarEstadoGastos: asigna estado a gastos legacy sin tocar los ya migrados', () => {
  const ctx = freshApp();
  const legacyPagado = { pagado_flag: true, sinpagar: false };
  const legacySinPagar = { pagado_flag: false, sinpagar: true };
  const legacyNinguno = { pagado_flag: false, sinpagar: false };
  const legacyAmbos = { pagado_flag: true, sinpagar: true };
  const yaMigrado = { estado: 'sinpagar', pagado_flag: true, sinpagar: false }; // inconsistente a propósito
  ctx.__internals.db = { 0: { nombre: 'Enero', q1_gastos: [legacyPagado, legacySinPagar, legacyNinguno, legacyAmbos, yaMigrado], q2_gastos: [] } };
  ctx.migrarEstadoGastos();
  assert.equal(legacyPagado.estado, 'pagado');
  assert.equal(legacySinPagar.estado, 'sinpagar');
  assert.equal(legacyNinguno.estado, null);
  assert.equal(legacyAmbos.estado, 'pagado', 'estado imposible legacy resuelve a pagado');
  assert.equal(yaMigrado.estado, 'sinpagar', 'uno que YA tenía estado no se vuelve a tocar (idempotente)');
});

// ── sincronizarCreditoDesdeGasto (el punto más delicado: mantiene cr.pagos/pagoDetalle
// sincronizados con el estado del gasto, y bloquea pagar fuera de orden) ─────────────────
test('sincronizarCreditoDesdeGasto: gasto sin creditoId no hace nada y devuelve true', () => {
  const ctx = freshApp();
  const gasto = { pagado_flag: true };
  assert.equal(ctx.sincronizarCreditoDesdeGasto(gasto, null), true);
});
test('sincronizarCreditoDesdeGasto: marcar pagada la primera cuota sincroniza el crédito', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id: 'cr1', valorPrestamo: 1200000, cuotas: 12, tasa: 0, fechaInicio: '2026-01-15', frecuencia: 'mensual', pagos: [] };
  const gasto = { creditoId: 'cr1', numCuota: 1, pagado_flag: true, presupuesto: 100000 };
  const ok = ctx.sincronizarCreditoDesdeGasto(gasto, null);
  assert.equal(ok, true);
  assert.equal(ctx.__internals.creditos.cr1.pagos[0], true);
  assert.ok(ctx.__internals.creditos.cr1.pagoDetalle[0].montoPagado > 0);
});
test('sincronizarCreditoDesdeGasto: bloquea pagar la cuota 2 si la 1 sigue pendiente', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id: 'cr1', valorPrestamo: 1200000, cuotas: 12, tasa: 0, fechaInicio: '2026-01-15', frecuencia: 'mensual', pagos: [] };
  const gasto = { creditoId: 'cr1', numCuota: 2, pagado_flag: true, presupuesto: 100000 };
  const ok = ctx.sincronizarCreditoDesdeGasto(gasto, null);
  assert.equal(ok, false, 'debe bloquear el pago fuera de orden');
  assert.equal(gasto.pagado_flag, false, 'revierte el flag del gasto al bloquear');
  assert.equal(ctx.__internals.creditos.cr1.pagos[1], undefined, 'no marca la cuota 2 en el crédito');
});
test('sincronizarCreditoDesdeGasto: desmarcar una cuota pagada limpia cr.pagos y pagoDetalle', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id: 'cr1', valorPrestamo: 1200000, cuotas: 12, tasa: 0, fechaInicio: '2026-01-15', frecuencia: 'mensual', pagos: [true], pagoDetalle: { 0: { montoPagado: 100000 } } };
  const gasto = { creditoId: 'cr1', numCuota: 1, pagado_flag: false, pagado_real: 100000 };
  const ok = ctx.sincronizarCreditoDesdeGasto(gasto, 'pagado');
  assert.equal(ok, true);
  assert.equal(ctx.__internals.creditos.cr1.pagos[0], false);
  assert.equal(ctx.__internals.creditos.cr1.pagoDetalle[0], undefined);
  assert.equal(gasto.pagado_real, null, 'limpia el valor real pagado al desmarcar');
});

// ── ejecutarRefinanciacion ───────────────────────────────────────────────────
test('ejecutarRefinanciacion: crea credito nuevo con el saldo pendiente y cierra el original', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Carro', valorPrestamo:12000000, pctAval:0, cuotas:12, tasa:0, fechaInicio:'2026-01-15', frecuencia:'mensual', pagos:[true,true] };
  const nuevoId = ctx.ejecutarRefinanciacion('cr1', { nombre:'Carro (refinanciado)', cuotas:10, tasa:0, fechaInicio:'2026-03-15', frecuencia:'mensual', tcVinculada:null, esMensualidad:false });
  const nuevo = ctx.__internals.creditos[nuevoId];
  assert.ok(nuevo);
  assert.equal(nuevo.valorPrestamo, 10000000);
  assert.equal(nuevo.pctAval, 0);
  assert.equal(nuevo.refinanciaDeId, 'cr1');
  assert.equal(ctx.__internals.creditos.cr1.refinanciado, true);
  assert.equal(ctx.__internals.creditos.cr1.refinanciadoPorId, nuevoId);
  assert.equal(typeof ctx.__internals.creditos.cr1.refinanciadoEn, 'string');
});
test('ejecutarRefinanciacion: desvincula el gasto de una cuota sin pagar, no toca las pagadas', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Carro', valorPrestamo:12000000, pctAval:0, cuotas:12, tasa:0, fechaInicio:'2026-01-15', frecuencia:'mensual', pagos:[true] };
  ctx.__internals.db[0].q1_gastos.push({ id:'g1', nombre:'Crédito Carro', presupuesto:1000000, creditoId:'cr1', numCuota:1, pagado_flag:true });
  ctx.__internals.db[0].q2_gastos.push({ id:'g2', nombre:'Crédito Carro', presupuesto:1000000, creditoId:'cr1', numCuota:2, pagado_flag:false });
  ctx.ejecutarRefinanciacion('cr1', { nombre:'Carro (refinanciado)', cuotas:10, tasa:0, fechaInicio:'2026-03-15', frecuencia:'mensual', tcVinculada:null, esMensualidad:false });
  assert.equal(ctx.__internals.db[0].q1_gastos.find(function(g){return g.id==='g1';}).creditoId, 'cr1');
  const g2=ctx.__internals.db[0].q2_gastos.find(function(g){return g.id==='g2';});
  assert.equal(g2.creditoId, null);
  assert.equal(g2.numCuota, null);
});
test('ejecutarRefinanciacion: desvincula tambien una deduccion de nomina sin pagar', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Libranza', valorPrestamo:6000000, pctAval:0, cuotas:12, tasa:0, fechaInicio:'2026-01-15', frecuencia:'mensual', pagos:[] };
  ctx.__internals.db[0].nomina.ded_q1.push({ nombre:'Crédito Libranza', creditoId:'cr1', numCuota:1 });
  ctx.ejecutarRefinanciacion('cr1', { nombre:'Libranza (refinanciada)', cuotas:12, tasa:0, fechaInicio:'2026-02-15', frecuencia:'mensual', tcVinculada:null, esMensualidad:false });
  const d=ctx.__internals.db[0].nomina.ded_q1.find(function(x){return x.nombre==='Crédito Libranza';});
  assert.equal(d.creditoId, null);
});
test('ejecutarRefinanciacion: una cuota diferida (sinpagar) sin registrar en cr.pagos tambien se desvincula', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Carro', valorPrestamo:12000000, pctAval:0, cuotas:12, tasa:0, fechaInicio:'2026-01-15', frecuencia:'mensual', pagos:[] };
  ctx.__internals.db[0].q1_gastos.push({ id:'g1', nombre:'Crédito Carro', presupuesto:1000000, creditoId:'cr1', numCuota:1, sinpagar:true, pagado_flag:false });
  ctx.ejecutarRefinanciacion('cr1', { nombre:'Carro (refinanciado)', cuotas:12, tasa:0, fechaInicio:'2026-02-15', frecuencia:'mensual', tcVinculada:null, esMensualidad:false });
  assert.equal(ctx.__internals.db[0].q1_gastos.find(function(g){return g.id==='g1';}).creditoId, null);
});
test('ejecutarRefinanciacion: un credito sin saldo pendiente lanza error', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Carro', valorPrestamo:1000000, pctAval:0, cuotas:1, tasa:0, fechaInicio:'2026-01-15', frecuencia:'mensual', pagos:[true] };
  assert.throws(function(){ ctx.ejecutarRefinanciacion('cr1', { nombre:'x', cuotas:1, tasa:0, fechaInicio:'2026-02-15', frecuencia:'mensual' }); }, /saldo pendiente/);
});
test('ejecutarRefinanciacion: encadenar sobre un credito que ya es resultado de otra refinanciacion funciona', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Carro v2', valorPrestamo:10000000, pctAval:0, cuotas:10, tasa:0, fechaInicio:'2026-03-15', frecuencia:'mensual', pagos:[], refinanciaDeId:'cr0' };
  const nuevoId = ctx.ejecutarRefinanciacion('cr1', { nombre:'Carro v3', cuotas:8, tasa:0, fechaInicio:'2026-04-15', frecuencia:'mensual', tcVinculada:null, esMensualidad:false });
  assert.equal(ctx.__internals.creditos[nuevoId].refinanciaDeId, 'cr1');
});
test('ejecutarRefinanciacion: respeta la cuota manual tal cual, sin recalcularla', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Carro', valorPrestamo:12000000, pctAval:0, cuotas:12, tasa:0, fechaInicio:'2026-01-15', frecuencia:'mensual', pagos:[] };
  const nuevoId = ctx.ejecutarRefinanciacion('cr1', { nombre:'Carro (refinanciado)', cuotas:12, tasa:0, fechaInicio:'2026-02-15', frecuencia:'mensual', tcVinculada:null, esMensualidad:false, valorCuotaManual:2000000 });
  assert.equal(ctx.__internals.creditos[nuevoId].valorCuotaManual, 2000000);
});
test('ejecutarRefinanciacion: una cuota manual mayor a la sugerida liquida el credito antes del plazo pactado', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Carro', valorPrestamo:12000000, pctAval:0, cuotas:12, tasa:0, fechaInicio:'2026-01-15', frecuencia:'mensual', pagos:[] };
  // Saldo 12,000,000 a 12 cuotas sin interés sugiere 1,000,000/cuota — con 2,000,000 debería
  // liquidarse en 6, no en las 12 pactadas.
  const nuevoId = ctx.ejecutarRefinanciacion('cr1', { nombre:'Carro (refinanciado)', cuotas:12, tasa:0, fechaInicio:'2026-02-15', frecuencia:'mensual', tcVinculada:null, esMensualidad:false, valorCuotaManual:2000000 });
  const amort = ctx.calcAmortizacion(ctx.__internals.creditos[nuevoId]);
  assert.equal(amort.rows.length, 6);
});

// ── generarGastosCredito (draft mensual de créditos) ──────────────────────────
test('generarGastosCredito: no genera gasto para un credito refinanciado', () => {
  const ctx = freshApp();
  ctx.__internals.creditos.cr1 = { id:'cr1', nombre:'Carro', valorPrestamo:1200000, pctAval:0, cuotas:12, tasa:0, fechaInicio:'2026-02-15', frecuencia:'mensual', pagos:[], refinanciado:true };
  const nm = ctx.__internals.db[1]; // Febrero 2026
  ctx.generarGastosCredito(nm);
  assert.equal(nm.q1_gastos.length, 0);
  assert.equal(nm.q2_gastos.length, 0);
});

// ── Gastos hormiga (js/hormiga.js) ──────────────────────────────────────────
test('gastos hormiga: se suman por quincena y no afectan el disponible', () => {
  const ctx = freshApp();
  const m = ctx.getM(); ctx.migrateMonth(m);
  const d1 = ctx.calcDisponibleQuincena(m, 'q1'), d2 = ctx.calcDisponibleQuincena(m, 'q2');
  m.hormiga.q1.push({ id: 'a', monto: 5500, nota: 'Café', fecha: '2026-01-03' });
  m.hormiga.q1.push({ id: 'b', monto: 4000, nota: 'cafe', fecha: '2026-01-10' });
  assert.equal(ctx.calcHormigaQuincena(m, 'q1'), 9500);
  assert.equal(ctx.calcDisponibleQuincena(m, 'q1'), d1);
  assert.equal(ctx.calcDisponibleQuincena(m, 'q2'), d2);
  const r = ctx.hormigaResumen(m.hormiga.q1);
  assert.equal(r.conceptos.length, 1, '"Café" y "cafe" se agrupan como el mismo concepto');
});
test('gastos hormiga: categorías del catálogo (iniciales, resumen y borradas)', () => {
  const ctx = freshApp();
  const cats = ctx.normalizarCatHormiga(undefined);
  assert.ok(cats.length > 0, 'sin el campo → categorías iniciales');
  assert.deepEqual(ctx.normalizarCatHormiga([]), [], 'vacío a propósito se respeta');
  ctx.__internals.catHormiga = [{ id: 'c1', nombre: 'Comida' }, { id: 'c2', nombre: 'Transporte' }];
  const lista = [
    { id: 'a', monto: 10000, nota: 'Almuerzo', catId: 'c1', fecha: '2026-01-03' },
    { id: 'b', monto: 5000, nota: 'Bus', catId: 'c2', fecha: '2026-01-04' },
    { id: 'c', monto: 2000, nota: 'Chicle', catId: 'borrada', fecha: '2026-01-05' },
    { id: 'd', monto: 3000, nota: 'Viejo', metodo: 'Efectivo', fecha: '2026-01-06' },
  ];
  const r = ctx.hormigaResumen(lista);
  assert.equal(r.categorias[0].nombre, 'Comida');
  const sin = r.categorias.find(c => c.nombre === 'Sin categoría');
  assert.equal(sin.total, 5000, 'categoría borrada y registros viejos sin categoría se agrupan');
  assert.equal(ctx.hormigaCatNombre('c2'), 'Transporte');
});
test('gastos hormiga: el mes nuevo arranca sin registros', () => {
  const ctx = freshApp();
  const db = ctx.__internals.db;
  Object.values(db).forEach(m => ctx.migrateMonth(m));
  const ultimo = db[Math.max(...Object.keys(db).map(Number))];
  ultimo.hormiga.q1.push({ id: 'x', monto: 1000, nota: 'a', fecha: '2026-06-02' });
  const draft = ctx.buildDraftMonth();
  assert.equal(draft.nm.hormiga.q1.length + draft.nm.hormiga.q2.length, 0);
  assert.equal(ultimo.hormiga.q1.length, 1, 'el mes anterior conserva los suyos');
});

// ── Créditos: un abono que salda el crédito quita las cuotas pendientes ──────
test('créditos: abono que salda quita los gastos de cuotas que ya no existen (y vuelven al quitarlo)', async () => {
  const ctx = freshApp();
  const { default: vm } = await import('node:vm');
  vm.runInContext('appUnlocked=true;', ctx);
  ctx.save = () => {}; ctx.render = () => {}; ctx.toast = () => {};
  const db = ctx.__internals.db;
  Object.values(db).forEach(m => ctx.migrateMonth(m));
  const keys = Object.keys(db).map(Number).sort((a, b) => a - b);
  ctx.__internals.creditos = { cr1: { id: 'cr1', nombre: 'Moto', valorPrestamo: 1000000, pctAval: 0, cuotas: 4, tasa: 0, fechaInicio: '2026-01-20', frecuencia: 'mensual', valorCuotaManual: null, pagos: [] } };
  const cr = ctx.__internals.creditos.cr1;
  const gasto = (num, pagado) => ({ id: 'g' + num, nombre: 'Crédito Moto', presupuesto: 250000, creditoId: 'cr1', numCuota: num, pagado_flag: pagado, estado: pagado ? 'pagado' : null });
  keys.slice(0, 4).forEach((k, i) => db[k].q2_gastos.push(gasto(i + 1, i === 0)));
  const vivos = () => keys.flatMap(k => db[k].q2_gastos).filter(g => g.creditoId === 'cr1').map(g => g.numCuota).join(',');
  cr.pagos[0] = true; cr.pagoDetalle = { 0: { montoPagado: 250000 } };
  cr.abonos = [{ id: 'ab', idx: 0, fecha: '2026-01-21', monto: 750000 }];
  ctx.invalidarAmortCache('cr1');
  await new Promise(r => setTimeout(r, 10));
  assert.equal(vivos(), '1', 'solo queda la cuota ya pagada');
  cr.abonos = [];
  ctx.invalidarAmortCache('cr1');
  await new Promise(r => setTimeout(r, 10));
  assert.equal(vivos(), '1,2,3,4', 'al quitar el abono vuelven a su lugar');
});

// ── Festivos de Colombia (calculados para cualquier año) ─────────────────────
test('festivos: 2026 coincide exactamente con la lista oficial que antes estaba fija', () => {
  const { festivosColombia } = freshApp();
  const oficial2026 = ['2026-01-01','2026-01-12','2026-03-23','2026-04-02','2026-04-03','2026-05-01','2026-05-18','2026-06-08','2026-06-15','2026-06-29','2026-07-20','2026-08-07','2026-08-17','2026-10-12','2026-11-02','2026-11-16','2026-12-08','2026-12-25'];
  assert.equal([...festivosColombia(2026)].sort().join(','), oficial2026.join(','));
});
test('festivos: 2027 (Pascua 28-mar, traslados Emiliani)', () => {
  const { festivosColombia } = freshApp();
  const oficial2027 = ['2027-01-01','2027-01-11','2027-03-22','2027-03-25','2027-03-26','2027-05-01','2027-05-10','2027-05-31','2027-06-07','2027-07-05','2027-07-20','2027-08-07','2027-08-16','2027-10-18','2027-11-01','2027-11-15','2027-12-08','2027-12-25'];
  assert.equal([...festivosColombia(2027)].sort().join(','), oficial2027.join(','));
});
test('getPago: noviembre 2027, 15 es festivo (lunes) -> se corre al viernes 12', () => {
  const { getPago } = freshApp();
  assert.equal(getPago(2027, 10).q1.toISOString().slice(0, 10), '2027-11-12');
});

// ── Sin datos personales en el código ───────────────────────────────────────
test('cuota de crédito nueva toma la forma de pago de la cuota anterior (o vacía)', () => {
  const ctx = freshApp();
  const db = ctx.__internals.db;
  assert.equal(ctx.metodoCuotaCredito('cr1'), '');
  db[0].q2_gastos.push({ id: 'a', creditoId: 'cr1', numCuota: 1, metodo: 'Daviplata' });
  db[1].q2_gastos.push({ id: 'b', creditoId: 'cr1', numCuota: 2, metodo: 'Efectivo' });
  assert.equal(ctx.metodoCuotaCredito('cr1'), 'Efectivo');
});

// ── Días de pago configurables (Mi perfil → Días de pago) ───────────────────
test('getPago: días configurables y corrimiento al día hábil siguiente', () => {
  const ctx = freshApp();
  const f = d => d.toISOString().slice(0, 10);
  // Por defecto: igual que siempre (15 / último día / hábil anterior)
  assert.equal(f(ctx.getPago(2026, 5).q1), '2026-06-12');
  // Q1 el 10, Q2 el 25
  ctx.__internals.perfilPago = { diaQ1: 10, diaQ2: 25, ajuste: 'anterior' };
  assert.equal(f(ctx.getPago(2026, 2).q1), '2026-03-10'); // martes
  assert.equal(f(ctx.getPago(2026, 2).q2), '2026-03-25'); // miércoles
  // Junio 15 de 2026 es festivo (lunes): con "siguiente" pasa al martes 16
  ctx.__internals.perfilPago = { diaQ1: 15, diaQ2: 0, ajuste: 'siguiente' };
  assert.equal(f(ctx.getPago(2026, 5).q1), '2026-06-16');
  // Q2 el 31 en un mes de 30 días → último día (30 sep 2026, miércoles)
  ctx.__internals.perfilPago = { diaQ1: 15, diaQ2: 31, ajuste: 'anterior' };
  assert.equal(f(ctx.getPago(2026, 8).q2), '2026-09-30');
  // Datos viejos/inválidos → valores por defecto
  assert.equal(JSON.stringify(ctx.normalizarPerfilPago(undefined)), JSON.stringify({ diaQ1: 15, diaQ2: 0, ajuste: 'anterior', cuotaDiasAntes: 10 }));
  assert.equal(JSON.stringify(ctx.normalizarPerfilPago({ diaQ1: 40, diaQ2: 3, ajuste: 'x' })), JSON.stringify({ diaQ1: 15, diaQ2: 0, ajuste: 'anterior', cuotaDiasAntes: 10 }));
});

// ── Ingresos directo al disponible y tipo de ingreso ────────────────────────
test('ingresos: suman directo al disponible y la deducción vieja "Ingresos" se limpia (sin doble conteo)', () => {
  const ctx = freshApp();
  const m = ctx.__internals.db[0];
  m.ingresos = { q1: [{ id: 'i1', nombre: 'Venta', valor: 300000, fecha: '2026-01-05' }], q2: [] };
  // Así quedaba guardado antes: el total también como deducción "Suma" dentro de Nómina
  m.nomina.ded_q1.push({ nombre: 'Ingresos', porcentaje: null, valor_fijo: 300000, tipo: 'suma', esIngresos: true });
  ctx.migrateMonth(m);
  assert.equal(m.nomina.ded_q1.some(d => d.esIngresos), false);
  const neto = ctx.netoQ1(m);
  assert.equal(ctx.calcDisponibleQuincena(m, 'q1'), neto + 300000 - ctx.calcTotalQuincena(m, 'q1'));
});
test('tipo de ingreso: independiente sin nómina, pensionado sin prima', () => {
  const ctx = freshApp();
  const db = ctx.__internals.db;
  Object.values(db).forEach(m => ctx.migrateMonth(m));
  const junio = db[5];
  assert.ok(ctx.calcPrimaMes(junio) > 0, 'empleado: hay prima');
  ctx.__internals.perfilTipoIngreso = 'pensionado';
  assert.equal(ctx.calcPrimaMes(junio), 0);
  assert.ok(ctx.netoQ1(junio) > 0, 'pensionado: sí hay nómina (mesada)');
  ctx.__internals.perfilTipoIngreso = 'independiente';
  assert.equal(ctx.netoQ1(junio), 0);
  junio.ingresos.q1.push({ id: 'x', nombre: 'Proyecto', valor: 2000000, fecha: '2026-06-03' });
  assert.equal(ctx.calcDisponibleQuincena(junio, 'q1'), 2000000 - ctx.calcTotalQuincena(junio, 'q1'));
  assert.equal(ctx.normalizarTipoIngreso('otro'), 'empleado');
});
test('ingresos al crear mes: solo los que se repiten, con la fecha del mes nuevo', () => {
  const ctx = freshApp();
  const db = ctx.__internals.db;
  Object.values(db).forEach(m => ctx.migrateMonth(m));
  const ultimo = db[5]; // Junio
  ultimo.ingresos = {
    q1: [{ id: 'a', nombre: 'Arriendo', valor: 800000, fecha: '2026-06-05', repetir: true },
         { id: 'b', nombre: 'Venta única', valor: 100000, fecha: '2026-06-07', repetir: false }],
    q2: [{ id: 'c', nombre: 'Legado (sin campo)', valor: 50000, fecha: '2026-06-30' }]
  };
  const nm = ctx.buildDraftMonth().nm; // Julio
  assert.equal(nm.ingresos.q1.map(x => x.nombre + '@' + x.fecha).join(','), 'Arriendo@2026-07-05');
  assert.equal(nm.ingresos.q2.map(x => x.nombre + '@' + x.fecha).join(','), 'Legado (sin campo)@2026-07-30');
});

// ── Abono TC con resto para la Q1 siguiente ──────────────────────────────────
test('abono TC parcial: el resto pasa a la Q1 siguiente sin contarse dos veces; su abono en la tarjeta va y viene con su pago', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  const grp = {id:'G',nombre:'Visa',presupuesto:0,metodo:'Débito',esGrupo:true,tcLinked:true,tcCardId:'tc1',pagado_flag:false,sinpagar:false,estado:null,parentId:null};
  I.db = {0:{nombre:'Noviembre',año:2026,q1_gastos:[],q2_gastos:[grp],nomina:{},
    tarjetas:{tc1:{id:'tc1',nombre:'Visa',movimientos:[{id:'c1',tipo:'Compra',valor:1000000,descripcion:'Compras'}],info:{fechaPago:'2026-12-15'}}}}};
  const m = I.db[0];
  ctx.syncTCGrupo(m);
  const ab = m.q2_gastos.find(x => x.nombre === 'Abono TC');
  assert.equal(ab.presupuesto, 1000000);
  // Diciembre todavía no existe: el resto queda pendiente en noviembre
  ctx.pasarRestoAbonoTC(ab, m, 600000, 400000);
  assert.equal(ab.pagado_flag, true);
  assert.equal(ab.presupuesto, 600000);
  // La tarjeta sigue debiendo el resto (no se ha pagado), pero no suma en la Q2 de noviembre
  assert.equal(ctx.calcTCSaldo(m, 'tc1'), 400000);
  assert.equal(ctx.calcTotalQuincena(m, 'q2'), 600000);
  assert.equal(m.tcRestosPendientes.length, 1);
  assert.equal(m.tcRestosPendientes[0].tcResto.fechaLimite, '2026-12-15');
  // Al crear diciembre, el resto aparece en su Q1 y el Abono TC copiado no hereda el traslado
  const d = ctx.buildDraftMonth();
  ctx.window._draftMonth = d.nm; ctx.window._draftKey = d.nk;
  ctx.confirmCreateMonth();
  const dic = I.db[1];
  assert.deepEqual(dic.q1_gastos.map(g => [g.nombre, g.presupuesto]), [['Resto Visa', 400000]]);
  assert.equal(m.tcRestosPendientes, undefined);
  assert.equal(dic.q2_gastos.find(x => x.nombre === 'Abono TC').tcRestoInfo, undefined);
  // Pagar el resto en diciembre registra su abono en la tarjeta de noviembre; desmarcarlo lo quita
  const resto = dic.q1_gastos[0];
  // La tarjeta de diciembre lleva la referencia "Saldo pendiente de Noviembre" (no suma a su saldo)
  const ref = () => dic.tarjetas.tc1.movimientos.find(x => x.tipo === 'SaldoAnterior');
  assert.equal(ref().valor, 400000);
  assert.equal(ref().pagado, false);
  assert.equal(ctx.calcTCSaldo(dic, 'tc1'), 0);
  ctx.marcarGastoPagado(resto, dic);
  assert.equal(ref().pagado, true);
  assert.equal(ctx.calcTCSaldo(m, 'tc1'), 0);
  assert.equal(ctx.calcTotalQuincena(m, 'q2'), 600000);
  ctx.desmarcarGastoPagado(resto, dic);
  assert.equal(ref().pagado, false);
  assert.equal(ctx.calcTCSaldo(m, 'tc1'), 400000);
  assert.equal(m.tarjetas.tc1.movimientos.length, 2);
  // Desmarcar el Abono TC deshace el traslado y quita el resto de diciembre
  ctx.desmarcarGastoPagado(ab, m);
  assert.equal(ctx.calcTCSaldo(m, 'tc1'), 1000000);
  assert.equal(ab.presupuesto, 1000000);
  assert.equal(dic.q1_gastos.length, 0);
  assert.equal(ref(), undefined);
});
test('desmarcar el grupo de la tarjeta con el resto ya pagado: el resto se desmarca y se borra', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  const grp = {id:'G',nombre:'Visa',presupuesto:0,metodo:'Débito',esGrupo:true,tcLinked:true,tcCardId:'tc1',pagado_flag:false,sinpagar:false,estado:null,parentId:null};
  I.db = {0:{nombre:'Noviembre',año:2026,q1_gastos:[],q2_gastos:[grp],nomina:{},
    tarjetas:{tc1:{id:'tc1',nombre:'Visa',movimientos:[{id:'c1',tipo:'Compra',valor:1000000,descripcion:'Compras'}],info:{fechaPago:'2026-12-15'}}}}};
  const m = I.db[0];
  ctx.syncTCGrupo(m);
  const ab = m.q2_gastos.find(x => x.nombre === 'Abono TC');
  ctx.pasarRestoAbonoTC(ab, m, 600000, 400000);
  const d = ctx.buildDraftMonth();
  ctx.window._draftMonth = d.nm; ctx.window._draftKey = d.nk;
  ctx.confirmCreateMonth();
  const dic = I.db[1];
  ctx.marcarGastoPagado(dic.q1_gastos[0], dic);
  assert.equal(ctx.calcTCSaldo(m, 'tc1'), 0);
  // Sin forzar no se toca el resto pagado; forzando (lo que hace la confirmación) se deshace todo
  ctx.desmarcarGastoPagado(ab, m, {forzarResto:true});
  assert.equal(ab.pagado_flag, false);
  assert.equal(ab.tcRestoInfo, undefined);
  assert.equal(ab.presupuesto, 1000000);
  assert.equal(ctx.calcTCSaldo(m, 'tc1'), 1000000);
  assert.equal(m.tarjetas.tc1.movimientos.length, 1);
  assert.equal(dic.q1_gastos.length, 0);
  assert.equal(dic.tarjetas.tc1.movimientos.filter(x => x.tipo === 'SaldoAnterior').length, 0);
});

// ── Cuotas de crédito: días de inicio de mes que pasan a la Q2 anterior (configurable) ──
test('calcQuincenaCuota: regla de días antes configurable (10 por defecto, 0 = su quincena)', () => {
  const ctx = loadApp();
  const q = (f) => { const r = ctx.calcQuincenaCuota(new Date(f + 'T12:00:00')); return r.año + '-' + (r.mes + 1) + '-' + r.which; };
  // Por defecto (10): el 5 y el 10 van a la Q2 del mes anterior, el 11 a la Q1
  assert.equal(q('2026-12-05'), '2026-11-q2');
  assert.equal(q('2026-12-10'), '2026-11-q2');
  assert.equal(q('2026-12-11'), '2026-12-q1');
  assert.equal(q('2027-01-03'), '2026-12-q2');
  // 0: cada cuota en la quincena de su fecha
  ctx.__internals.perfilPago = { diaQ1: 15, diaQ2: 0, ajuste: 'anterior', cuotaDiasAntes: 0 };
  assert.equal(q('2026-12-05'), '2026-12-q1');
  assert.equal(q('2026-12-20'), '2026-12-q2');
  // 15: toda la primera quincena se adelanta a la Q2 anterior
  ctx.__internals.perfilPago = { diaQ1: 15, diaQ2: 0, ajuste: 'anterior', cuotaDiasAntes: 15 };
  assert.equal(q('2026-12-15'), '2026-11-q2');
  assert.equal(q('2026-12-16'), '2026-12-q2');
  // Valor inválido: vuelve a 10
  assert.equal(ctx.normalizarPerfilPago({ cuotaDiasAntes: 40 }).cuotaDiasAntes, 10);
});

// ── b64enc con datos grandes (save() fallaba al pasar ~200 KB) ──────────────
test('b64enc/b64dec: datos grandes (1 MB) sin "Maximum call stack size exceeded"', () => {
  const ctx = loadApp();
  const big = new Uint8Array(1024 * 1024);
  for (let i = 0; i < big.length; i++) big[i] = (i * 31 + 7) & 255;
  const back = new Uint8Array(ctx.b64dec(ctx.b64enc(big.buffer)));
  assert.equal(back.length, big.length);
  assert.ok(back.every((v, i) => v === big[i]));
  assert.equal(ctx.b64enc(new Uint8Array([1, 2, 250]).buffer), 'AQL6');
});

// ── Agenda: recordatorios en meses que todavía no existen ────────────────────
test('agenda: un recordatorio de un mes sin crear queda guardado y pasa a ese mes al crearlo', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  I.db = {0:{nombre:'Noviembre',año:2026,q1_gastos:[],q2_gastos:[],nomina:{},hormiga:{q1:[],q2:[]},ingresos:{q1:[],q2:[]},agenda:[],tarjetas:{}}};
  const nov = I.db[0];
  assert.equal(ctx.agFechaEsFutura('2026-12-05'), true);
  assert.equal(ctx.agFechaEsFutura('2026-11-20'), false);
  assert.equal(ctx.agFechaEsFutura('2026-10-05'), false); // pasado sin crear: no es "futuro"
  // Pago de diciembre con su gasto en la Q1
  const item = {id:'R1',tipo:'pago',concepto:'Seguro',fecha:'2026-12-05',monto:80000,repetir:'nunca',tildado:false,gastoId:'G1',which:'q1',formaPago:'Débito'};
  ctx.agGuardarFuturo(item, {id:'G1',nombre:'Seguro',presupuesto:80000,metodo:'Débito',estado:null,pagado_flag:false,sinpagar:false,agendaId:'R1'});
  // El siguiente periodo de un recurrente de noviembre también queda guardado (antes se perdía)
  ctx.agGenerarSiguienteRecurrente({id:'R0',tipo:'pago',concepto:'Arriendo',fecha:'2026-11-20',monto:1000000,repetir:'mensual',gastoId:'X',formaPago:'Débito'});
  assert.equal(nov.agendaFutura.length, 2);
  assert.equal(nov.agenda.length, 0);
  assert.equal(nov.q1_gastos.length + nov.q2_gastos.length, 0); // nada cayó en noviembre
  // Al crear diciembre, ambos pasan a su agenda y sus gastos a su quincena
  const d = ctx.buildDraftMonth();
  ctx.window._draftMonth = d.nm; ctx.window._draftKey = d.nk;
  ctx.confirmCreateMonth();
  const dic = I.db[1];
  assert.equal(dic.agenda.map(x => x.concepto).sort().join(','), 'Arriendo,Seguro');
  assert.ok(dic.q1_gastos.some(g => g.id === 'G1'));
  assert.ok(dic.q2_gastos.some(g => g.nombre === 'Arriendo'));
  assert.equal(nov.agendaFutura, undefined);
  assert.equal(dic.agendaFutura, undefined);
});



// ── Reporte de la tarjeta ─────────────────────────────────────────────────────
test('reporte de tarjeta: compras y abonos del mes en orden de fecha, con saldo acumulado', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  I.db = {0:{nombre:'Diciembre',año:2026,q1_gastos:[],q2_gastos:[],nomina:{},
    tarjetas:{tc1:{id:'tc1',nombre:'Visa',info:{},movimientos:[
      {id:'a',tipo:'Compra',descripcion:'Mercado',valor:300000,fecha:'2026-12-10'},
      {id:'b',tipo:'Abono',descripcion:'Abono',valor:-100000,fecha:'2026-12-02'},
      {id:'c',tipo:'SaldoAnterior',descripcion:'Saldo pendiente de Noviembre',valor:50000,fecha:'2026-12-01'},
      {id:'d',tipo:'Compra',descripcion:'Gasolina',valor:80000,fecha:'2026-12-02'},
      {id:'e',tipo:'Abono',descripcion:'Abono a Mercado',valor:-50000,fecha:'2026-12-12',movimientoId:'a'}
    ]}}}};
  const m = I.db[0];
  assert.equal(ctx.movimientosReporteTC(m,'tc1').map(x => x.id).join(','), 'b,d,a,e');
  const txt = ctx.textoReporteTC(m,'tc1');
  assert.ok(txt.includes('Compras: '+ctx.cop(380000)));
  assert.ok(txt.includes('Abonos: -'+ctx.cop(150000)));
  assert.ok(txt.includes('Saldo del mes: '+ctx.cop(230000)));
  assert.ok(!txt.includes('Saldo pendiente de Noviembre'));
});
// ── Abono repartido entre compras ─────────────────────────────────────────────
test('abono repartido: un abono ligado por compra elegida + abono general con el sobrante', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  I.db = {0:{nombre:'Diciembre',año:2026,q1_gastos:[],q2_gastos:[],nomina:{},
    tarjetas:{tc1:{id:'tc1',nombre:'Visa',info:{},movimientos:[
      {id:'a',tipo:'Compra',descripcion:'Mercado',valor:150000,fecha:'2026-12-10'},
      {id:'b',tipo:'Compra',descripcion:'Gasolina',valor:80000,fecha:'2026-12-02'},
      {id:'c',tipo:'Compra',descripcion:'Celular',valor:149900,fecha:'2026-12-07'},
      {id:'x',tipo:'Abono',descripcion:'Abono a Gasolina',valor:-30000,fecha:'2026-12-05',movimientoId:'b'}
    ]}}}};
  const m = I.db[0], t = m.tarjetas.tc1;
  // Pendientes, más antiguas primero; Gasolina ya tiene 30.000 abonados
  const pend = ctx.tcComprasPendientes(t);
  assert.equal(pend.map(c => c.mv.id + ':' + c.pendiente).join(','), 'b:50000,c:149900,a:150000');
  const saldoAntes = ctx.calcTCSaldo(m, 'tc1');
  const r = ctx.guardarAbonoRepartido(t, 'Abono PSE', 360000, '2026-12-15', null, {b:50000, c:149900, a:100000});
  assert.equal(r.compras, 3);
  assert.equal(r.general, 60100);
  const nuevos = t.movimientos.filter(x => x.descripcion === 'Abono PSE');
  assert.equal(nuevos.length, 4);
  assert.equal(new Set(nuevos.map(x => x.grupoAbonoId)).size, 1);
  assert.equal(nuevos.filter(x => !x.movimientoId)[0].valor, -60100);
  assert.equal(ctx.calcTCSaldo(m, 'tc1'), saldoAntes - 360000);
  // Mercado queda con 50.000 pendientes; Gasolina y Celular saldadas
  assert.equal(ctx.tcComprasPendientes(t).map(c => c.mv.id + ':' + c.pendiente).join(','), 'a:50000');
});
// ── Editar fechas de un crédito reubica sus cuotas ────────────────────────────
test('reubicarCuotasCredito: al cambiar la fecha de inicio las cuotas sin pagar pasan a su nueva quincena', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  const mes = (nombre, año) => ({nombre, año, q1_gastos:[], q2_gastos:[], tarjeta:[], nomina:{basico_total:0,bonos_total:0,basico_q1:0,basico_q2:0,bonos_q1:0,bonos_q2:0,ded_q1:[],ded_q2:[]}});
  I.db = {0:mes('Diciembre',2026), 1:mes('Enero',2027), 2:mes('Febrero',2027), 3:mes('Marzo',2027)};
  I.creditos = {cr1:{id:'cr1',nombre:'Moto',valorPrestamo:3000000,pctAval:0,cuotas:3,tasa:0,fechaInicio:'2027-01-20',frecuencia:'mensual',pagos:[]}};
  ctx.crearGastosCreditoNuevo('cr1');
  const ubicacion = () => {
    const out = [];
    Object.keys(I.db).forEach(k => ['q1','q2'].forEach(w => (I.db[k][w+'_gastos']||[]).forEach(g => {
      if (g.creditoId === 'cr1') out.push(g.numCuota + '@' + I.db[k].nombre + '-' + w);
    })));
    return out.sort().join(',');
  };
  const esperado = () => {
    const amort = ctx.calcAmortizacion(I.creditos.cr1);
    return amort.rows.map(r => {
      const b = ctx.calcQuincenaCuota(new Date(r.fecha + 'T12:00:00'));
      return r.numero + '@' + ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][b.mes] + '-' + b.which;
    }).filter(s => !s.includes('Abril')).sort().join(',');
  };
  assert.equal(ubicacion(), esperado());
  const antes = ubicacion();
  // Se paga la primera cuota y luego se cambia la fecha de inicio (día 5: va a la Q2 del mes anterior)
  const primera = Object.values(I.db).flatMap(m => [...m.q1_gastos, ...m.q2_gastos]).find(g => g.creditoId === 'cr1' && g.numCuota === 1);
  ctx.setGastoEstado(primera, 'pagado');
  const dondePagada = antes.split(',').find(s => s.startsWith('1@'));
  I.creditos.cr1.fechaInicio = '2027-01-05'; ctx.invalidarAmortCache('cr1');
  const r = ctx.reubicarCuotasCredito('cr1');
  assert.ok(r.movidas > 0);
  const despues = ubicacion().split(',');
  // La pagada no se mueve; las demás quedan donde les toca con la fecha nueva
  assert.ok(despues.includes(dondePagada));
  const esp = esperado().split(',').filter(s => !s.startsWith('1@'));
  esp.forEach(s => assert.ok(despues.includes(s), 'falta ' + s + ' en ' + despues.join(',')));
  assert.equal(despues.length, 1 + esp.length);
});
// ── Cuota mensual repartida en 2 quincenas ────────────────────────────────────
test('repartir cuota mensual: la mitad se aparta en la Q anterior y en la de pago solo resta lo que falta', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  const mes = (nombre, año) => ({nombre, año, q1_gastos:[], q2_gastos:[], tarjeta:[], nomina:{basico_total:0,bonos_total:0,basico_q1:0,basico_q2:0,bonos_q1:0,bonos_q2:0,ded_q1:[],ded_q2:[]}});
  I.db = {0:mes('Diciembre',2026), 1:mes('Enero',2027), 2:mes('Febrero',2027)};
  // Cuotas el 20 de cada mes (Q2), de 600.000
  I.creditos = {cr1:{id:'cr1',nombre:'Moto',valorPrestamo:1800000,pctAval:0,cuotas:3,tasa:0,fechaInicio:'2026-12-20',frecuencia:'mensual',pagos:[],repartirCuota:true}};
  ctx.crearGastosCreditoNuevo('cr1');
  ctx.sincronizarApartadosCredito('cr1');
  const todos = () => Object.keys(I.db).flatMap(k => ['q1','q2'].flatMap(w => I.db[k][w+'_gastos'].map(g => ({g, mes:I.db[k].nombre, w}))));
  const cuotas = todos().filter(o => o.g.creditoId === 'cr1');
  const aparts = todos().filter(o => o.g.apartadoDe);
  assert.ok(cuotas.length >= 2);
  assert.equal(aparts.length, cuotas.length);
  cuotas.forEach(o => {
    const a = aparts.find(x => x.g.apartadoDe.numCuota === o.g.numCuota);
    // Cuota en Q2 → apartado en la Q1 del mismo mes, por la mitad
    assert.equal(a.mes, o.mes); assert.equal(o.w, 'q2'); assert.equal(a.w, 'q1');
    assert.equal(a.g.presupuesto, Math.round(o.g.presupuesto / 2));
    assert.equal(o.g.apartadoMonto, a.g.presupuesto);
  });
  // Totales: Q1 de enero resta 300.000 (apartado), Q2 resta 300.000 (lo que falta); la cuota sigue en 600.000
  const ene = I.db[1];
  assert.equal(ctx.calcTotalQuincena(ene,'q1'), 300000);
  assert.equal(ctx.calcTotalQuincena(ene,'q2'), 300000);
  assert.equal(ene.q2_gastos.find(g => g.creditoId === 'cr1').presupuesto, 600000);
  // Al crear el mes siguiente no se copian los apartados como gastos recurrentes
  const nm = ctx.buildDraftMonth().nm;
  assert.equal([...nm.q1_gastos, ...nm.q2_gastos].filter(g => g.apartadoDe).length, 0);
  // Apagar la opción quita los apartados y la cuota vuelve a restar completa
  delete I.creditos.cr1.repartirCuota;
  ctx.sincronizarApartadosCredito('cr1');
  assert.equal(todos().filter(o => o.g.apartadoDe).length, 0);
  assert.equal(ctx.calcTotalQuincena(ene,'q2'), 600000);
  assert.equal(ctx.calcTotalQuincena(ene,'q1'), 0);
});
test('repartir cuota mensual: cuota en Q1 aparta en la Q2 del mes anterior', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  const mes = (nombre, año) => ({nombre, año, q1_gastos:[], q2_gastos:[], tarjeta:[], nomina:{basico_total:0,bonos_total:0,basico_q1:0,basico_q2:0,bonos_q1:0,bonos_q2:0,ded_q1:[],ded_q2:[]}});
  I.db = {0:mes('Diciembre',2026), 1:mes('Enero',2027)};
  I.creditos = {cr1:{id:'cr1',nombre:'Moto',valorPrestamo:1000000,pctAval:0,cuotas:2,tasa:0,fechaInicio:'2027-01-14',frecuencia:'mensual',pagos:[],repartirCuota:true}};
  ctx.crearGastosCreditoNuevo('cr1');
  ctx.sincronizarApartadosCredito('cr1');
  const c = I.db[1].q1_gastos.find(g => g.creditoId === 'cr1' && g.numCuota === 1);
  assert.ok(c, 'la cuota 1 debe quedar en la Q1 de enero');
  const a = I.db[0].q2_gastos.find(g => g.apartadoDe && g.apartadoDe.numCuota === 1);
  assert.ok(a, 'el apartado debe quedar en la Q2 de diciembre');
  assert.equal(a.presupuesto, 250000);
});
// ── Crear mes: trae las cuotas que quedaron en un mes anterior ────────────────
test('crear mes: cuotas de ese mes que estaban mal ubicadas en un mes anterior pasan al mes nuevo', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  const mes = (nombre, año) => ({nombre, año, q1_gastos:[], q2_gastos:[], tarjeta:[], nomina:{basico_total:0,bonos_total:0,basico_q1:0,basico_q2:0,bonos_q1:0,bonos_q2:0,ded_q1:[],ded_q2:[]}});
  I.db = {0:mes('Noviembre',2026), 1:mes('Diciembre',2026)};
  // Quincenal desde el 20 de dic: cuotas 20 dic, ~4 ene, ~19 ene...
  I.creditos = {cr1:{id:'cr1',nombre:'Celular',valorPrestamo:1200000,pctAval:0,cuotas:6,tasa:0,fechaInicio:'2026-12-20',frecuencia:'quincenal',pagos:[]}};
  const amort = ctx.calcAmortizacion(I.creditos.cr1);
  const deEnero = amort.rows.filter(r => { const b = ctx.calcQuincenaCuota(new Date(r.fecha+'T12:00:00')); return b.año===2027 && b.mes===0; });
  assert.ok(deEnero.length >= 1);
  // Esas cuotas quedaron (por una edición vieja) en la Q1 de diciembre
  deEnero.forEach(r => I.db[1].q1_gastos.push({id:'g'+r.numero,nombre:'Crédito Celular',presupuesto:r.valorCuota,metodo:'',pagado_real:null,estado:null,
    pagado_flag:false,sinpagar:false,parentId:null,esGrupo:false,cuotas_total:6,cuota_actual:r.numero,creditoId:'cr1',numCuota:r.numero}));
  const d = ctx.buildDraftMonth();
  ctx.window._draftMonth = d.nm; ctx.window._draftKey = d.nk;
  ctx.confirmCreateMonth();
  const ene = I.db[d.nk];
  const enEnero = [...ene.q1_gastos, ...ene.q2_gastos].filter(g => g.creditoId === 'cr1').map(g => g.numCuota).sort();
  assert.equal(enEnero.join(','), deEnero.map(r => r.numero).sort().join(','));
  assert.equal(I.db[1].q1_gastos.filter(g => g.creditoId === 'cr1').length, 0);
});
test('repartir cuota mensual: el apartado de la próxima cuota se crea aunque su mes aún no exista', () => {
  const ctx = loadApp(); const I = ctx.__internals;
  const mes = (nombre, año) => ({nombre, año, q1_gastos:[], q2_gastos:[], tarjeta:[], nomina:{basico_total:0,bonos_total:0,basico_q1:0,basico_q2:0,bonos_q1:0,bonos_q2:0,ded_q1:[],ded_q2:[]}});
  I.db = {0:mes('Noviembre',2026), 1:mes('Diciembre',2026)};
  // Cuotas el 15 de cada mes (Q1): cuota 1 en dic, cuota 2 en enero (mes sin crear)
  I.creditos = {cr1:{id:'cr1',nombre:'iPhone',valorPrestamo:3000000,pctAval:0,cuotas:3,tasa:0,fechaInicio:'2026-12-15',frecuencia:'mensual',pagos:[],repartirCuota:true}};
  ctx.crearGastosCreditoNuevo('cr1');
  ctx.sincronizarApartadosCredito('cr1');
  const a1 = I.db[0].q2_gastos.find(g => g.apartadoDe && g.apartadoDe.numCuota === 1);
  assert.ok(a1, 'apartado de la cuota 1 en la Q2 de noviembre');
  const a2 = I.db[1].q2_gastos.find(g => g.apartadoDe && g.apartadoDe.numCuota === 2);
  assert.ok(a2, 'apartado de la cuota 2 en la Q2 de diciembre');
  assert.equal(a2.presupuesto, 500000);
  // Al crear enero la cuota 2 toma el apartado existente (sin duplicarlo)
  const d = ctx.buildDraftMonth();
  ctx.window._draftMonth = d.nm; ctx.window._draftKey = d.nk;
  ctx.confirmCreateMonth();
  const ene = I.db[d.nk];
  const c2 = ene.q1_gastos.find(g => g.creditoId === 'cr1' && g.numCuota === 2);
  assert.ok(c2);
  assert.equal(c2.apartadoMonto, 500000);
  const todos = Object.values(I.db).flatMap(m => [...m.q1_gastos, ...m.q2_gastos]);
  assert.equal(todos.filter(g => g.apartadoDe && g.apartadoDe.numCuota === 2).length, 1);
  assert.ok(ene.q2_gastos.find(g => g.apartadoDe && g.apartadoDe.numCuota === 3), 'apartado de la cuota 3 en la Q2 de enero');
});