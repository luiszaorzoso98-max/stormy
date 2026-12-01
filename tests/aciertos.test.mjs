import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Motor, aIso, aNum } from '../js/motor.js';
import {
  HORIZONTE, MINIMO_REAL, aciertos, calibra, normalizaPredicciones, pronosticoFiable, resultadoDe, sellaPredicciones, semanasAcertadas,
} from '../js/aciertos.js';
import { ejemplo, normaliza, aCopia, deCopia } from '../js/datos.js';

const HOY = '2026-12-02'; // miércoles

const estadoCon = (entradas = {}, predicciones = {}) => ({ perfil: {}, entradas, tienda: {}, predicciones });
const entrada = (animo, extra = {}) => ({ animo, orientativo: false, ...extra });

test('resultadoDe: exacto, cerca, fallo, pendiente y días que no cuentan', () => {
  const p = { t: 4, f: 0.7, v: 1, h: HOY };
  assert.equal(resultadoDe(p, entrada(4)), 'exacto');
  assert.equal(resultadoDe(p, entrada(3)), 'cerca');
  assert.equal(resultadoDe(p, entrada(2)), 'fallo');
  assert.equal(resultadoDe(p, null), 'pendiente');
  assert.equal(resultadoDe(p, entrada(4, { orientativo: true })), null);
  assert.equal(resultadoDe(null, entrada(4)), null);
});

test('sellar no toca hoy ni el pasado: solo de mañana a 7 días', () => {
  const m = new Motor({ muestras: [], hoy: HOY });
  const st = estadoCon({}, { [HOY]: { t: 1, f: 0.5, v: 1, h: '2026-12-01' } });
  const cambios = sellaPredicciones(st, m, HOY, true);
  assert.equal(cambios, HORIZONTE);
  assert.deepEqual(st.predicciones[HOY], { t: 1, f: 0.5, v: 1, h: '2026-12-01' });
  assert.ok(st.predicciones['2026-12-03'] && st.predicciones['2026-12-09'] && !st.predicciones['2026-12-10']);
  assert.equal(st.predicciones['2026-12-03'].h, HOY);
});

test('sin fiabilidad no se apuesta nada', () => {
  const st = estadoCon();
  assert.equal(sellaPredicciones(st, new Motor({ hoy: HOY }), HOY, false), 0);
  assert.equal(Object.keys(st.predicciones).length, 0);
});

test('aciertos cuenta solo días comprobados de la ventana y calcula la racha', () => {
  const pred = {};
  const ent = {};
  // 20 días: fallo hace 5 días; el resto exactos.
  for (let i = 20; i >= 1; i--) {
    const d = aIso(aNum(HOY) - i);
    pred[d] = { t: 3, f: 0.6, v: 1, h: aIso(aNum(d) - 1) };
    ent[d] = entrada(i === 5 ? 5 : 3);
  }
  pred[HOY] = { t: 3, f: 0.6, v: 1, h: '2026-12-01' }; // hoy aún sin apuntar: no cuenta
  const a = aciertos(estadoCon(ent, pred), HOY);
  assert.equal(a.total, 20);
  assert.equal(a.exactos, 19);
  assert.equal(a.racha, 4);
  assert.equal(a.real, 20 >= MINIMO_REAL);
  assert.equal(a.semanas.length, 4);
});

test('con medida real, la fiabilidad la decide lo acertado, no el motor', () => {
  const pred = {};
  const ent = {};
  for (let i = 20; i >= 1; i--) {
    const d = aIso(aNum(HOY) - i);
    pred[d] = { t: 1, f: 0.8, v: 1, h: d };
    ent[d] = entrada(5); // falla siempre
  }
  const motorOptimista = { semanaFiable: () => true };
  assert.equal(pronosticoFiable(motorOptimista, estadoCon(ent, pred), HOY), false);
  // Sin medida real, manda el motor.
  assert.equal(pronosticoFiable(motorOptimista, estadoCon(), HOY), true);
});

test('calibra baja la fiabilidad si Stormy presume más de lo que acierta', () => {
  const a = { real: true, exacto: 0.4, fiabilidadMedia: 0.8 };
  assert.equal(calibra(0.8, a), 0.48);
  assert.equal(calibra(0.8, { real: false }), 0.8);
});

test('semanasAcertadas: solo semanas terminadas, con las 7 apuestas y sin fallos', () => {
  const pred = {};
  const ent = {};
  const lunes = aNum('2026-11-23');
  for (let i = 0; i < 7; i++) {
    const d = aIso(lunes + i);
    pred[d] = { t: 3, f: 0.6, v: 1, h: d };
    ent[d] = entrada(i === 2 ? 4 : 3);
  }
  assert.deepEqual(semanasAcertadas(estadoCon(ent, pred), HOY), ['2026-11-23']);
  ent['2026-11-25'] = entrada(5);
  assert.deepEqual(semanasAcertadas(estadoCon(ent, pred), HOY), []);
});

test('las predicciones se limpian al importar y viajan en la copia', () => {
  const sucio = { '2026-02-31': { t: 3 }, '2026-12-05': { t: 9 }, '2026-12-06': { t: '4', f: 3, v: -2, h: '2027-01-01' }, x: 1 };
  assert.deepEqual(normalizaPredicciones(sucio), { '2026-12-06': { t: 4, f: 0.95, v: 1, h: '2026-12-06' } });
  const st = normaliza({ perfil: {}, entradas: {}, predicciones: { '2026-12-06': { t: 2, f: 0.5, v: 1, h: HOY } } }, HOY);
  assert.equal(deCopia(aCopia(st)).predicciones['2026-12-06'].t, 2);
  assert.deepEqual(normaliza({ perfil: {}, entradas: {} }, HOY).predicciones, {});
});

test('la demostración trae apuestas pasadas y de la semana que viene', () => {
  const st = ejemplo(60, undefined, HOY);
  const dias = Object.keys(st.predicciones);
  assert.ok(dias.some((d) => d < HOY) && dias.some((d) => d > HOY));
  assert.ok(aciertos(st, HOY).total >= 14);
});
