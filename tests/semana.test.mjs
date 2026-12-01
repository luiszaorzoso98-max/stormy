import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Motor, aIso, aNum } from '../js/motor.js';
import { domingoDe, parteSemanal } from '../js/semana.js';

const HOY = '2026-12-02'; // miércoles

/** Casa con un patrón claro: fines de semana soleados y lunes tormentosos, el resto nublado-variable. */
function motorConPatron(dias, ruido = false) {
  const fin = aNum(HOY);
  const muestras = [];
  for (let i = dias; i >= 1; i--) {
    const n = fin - i;
    const ds = (((n + 4) % 7) + 7) % 7;
    let animo = ds === 0 || ds === 6 ? 5 : ds === 1 ? 2 : 3;
    if (ruido) animo = ((i * 7) % 5) + 1;
    muestras.push({ dia: aIso(n), animo });
  }
  return new Motor({ muestras, hoy: HOY });
}

test('domingoDe da el domingo de la semana en curso, y hoy si ya es domingo', () => {
  assert.equal(domingoDe('2026-12-02'), '2026-12-06');
  assert.equal(domingoDe('2026-12-06'), '2026-12-06');
  assert.equal(domingoDe('2026-12-07'), '2026-12-13');
});

test('sin un mes de datos no hay parte semanal', () => {
  assert.equal(parteSemanal(motorConPatron(20), '2026-12-06'), null);
});

test('si el pronóstico no mejora a la media de la casa, no hay parte semanal', () => {
  const m = motorConPatron(60, true);
  assert.equal(m.semanaFiable(), false);
  assert.equal(parteSemanal(m, '2026-12-06'), null);
});

test('con un patrón claro y un mes de datos, el parte resume lunes a domingo', () => {
  const m = motorConPatron(45);
  assert.equal(m.semanaFiable(), true);
  const p = parteSemanal(m, '2026-12-06', 'Ali');
  assert.equal(p.fecha, '2026-12-06');
  assert.equal(p.titulo, 'La semana que viene con Ali');
  assert.match(p.cuerpo, /^lun /);
  assert.match(p.cuerpo, /dom ☀️|sáb–dom ☀️/);
  assert.match(p.cuerpo, /Mejor día: el (sábado|domingo)\./);
  assert.ok(p.cuerpo.length < 240);
});
