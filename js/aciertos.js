// Predicciones guardadas y aciertos de Stormy.
// Cuando el pronóstico es fiable de verdad, los próximos 7 días quedan apuntados como «apuesta». La apuesta de un día
// se puede rehacer hasta las 00:00 de ese día; desde entonces queda bloqueada. Al apuntar el día real se compara:
// así se mide el acierto con días que Stormy no conocía, sirve para calibrar la fiabilidad y para comparar versiones
// del algoritmo. Todo vive en el estado de la casa, en el propio dispositivo.
import { aIso, aNum, diaSemana } from './motor.js';

/** Sube este número cuando cambie el algoritmo de pronóstico: cada predicción guarda con qué versión se hizo. */
export const VERSION_ALGORITMO = 1;
/** Días hacia delante que se apuestan. */
export const HORIZONTE = 7;
/** Ventana para medir aciertos y mínimo de días comprobados para fiarse de la medida real. */
export const VENTANA = 30;
export const MINIMO_REAL = 14;
/** Con la medida real: a un paso o menos al menos el 80 % de los días y exacto al menos el 45 %. */
export const UMBRAL_REAL = { cercano: 0.8, exacto: 0.45 };
/** Rayos por una semana (lunes a domingo) con las 7 apuestas comprobadas y ninguna fallada. */
export const RAYOS_SEMANA_ACERTADA = 15;
const MAX_GUARDADAS = 400;

const ES_DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaOk = (d) => typeof d === 'string' && ES_DIA.test(d) && aIso(aNum(d)) === d;

/** Limpia lo que venga de una copia o de una versión anterior: solo días válidos y valores en rango. */
export function normalizaPredicciones(p) {
  const salida = {};
  if (!p || typeof p !== 'object') return salida;
  const dias = Object.keys(p).filter(diaOk).sort().slice(-MAX_GUARDADAS);
  for (const dia of dias) {
    const x = p[dia];
    const t = Math.round(Number(x?.t));
    if (!(t >= 1 && t <= 5)) continue;
    const f = Math.min(0.95, Math.max(0.05, Number(x.f) || 0.5));
    const v = Math.max(1, Math.trunc(Number(x.v)) || 1);
    salida[dia] = { t, f: Math.round(f * 100) / 100, v, h: diaOk(x.h) && x.h <= dia ? x.h : dia };
  }
  return salida;
}

/** Resultado de un día: 'exacto', 'cerca', 'fallo'; 'pendiente' si aún no está apuntado; null si no cuenta. */
export function resultadoDe(prediccion, entrada) {
  if (!prediccion) return null;
  if (!entrada) return 'pendiente';
  if (entrada.orientativo) return null;
  const d = Math.abs(prediccion.t - entrada.animo);
  return d === 0 ? 'exacto' : d === 1 ? 'cerca' : 'fallo';
}

/** Medida real en los últimos `VENTANA` días (sin contar hoy si aún no está apuntado). */
export function aciertos(estado, hoy) {
  const desde = aNum(hoy) - VENTANA + 1;
  const dias = [];
  for (const [dia, p] of Object.entries(estado.predicciones ?? {})) {
    const n = aNum(dia);
    if (n < desde || n > aNum(hoy)) continue;
    const r = resultadoDe(p, estado.entradas[dia]);
    if (r && r !== 'pendiente') dias.push({ dia, n, r, f: p.f, v: p.v });
  }
  dias.sort((a, b) => a.n - b.n);
  const total = dias.length;
  const exactos = dias.filter((d) => d.r === 'exacto').length;
  const cercanos = dias.filter((d) => d.r !== 'fallo').length;
  let racha = 0;
  for (let i = dias.length - 1; i >= 0 && dias[i].r !== 'fallo'; i--) racha++;
  const fiabilidadMedia = total ? dias.reduce((s, d) => s + d.f, 0) / total : null;
  // Últimas 4 semanas (de lunes a domingo), de la más antigua a la actual.
  const lunes = aNum(hoy) - ((diaSemana(aNum(hoy)) + 6) % 7);
  const semanas = [3, 2, 1, 0].map((k) => {
    const ini = lunes - 7 * k;
    const g = dias.filter((d) => d.n >= ini && d.n < ini + 7);
    return { lunes: aIso(ini), total: g.length, cercanos: g.filter((d) => d.r !== 'fallo').length };
  });
  return {
    total, exactos, cercanos, racha, semanas,
    exacto: total ? exactos / total : null,
    cercano: total ? cercanos / total : null,
    fiabilidadMedia,
    real: total >= MINIMO_REAL,
  };
}

/**
 * ¿Es fiable de verdad? Con suficientes días comprobados manda la medida real; si no, la prueba del motor
 * (validación dejando un día fuera y comparación con la media de la casa).
 */
export function pronosticoFiable(motor, estado, hoy) {
  const a = aciertos(estado, hoy);
  if (a.real) return a.cercano >= UMBRAL_REAL.cercano && a.exacto >= UMBRAL_REAL.exacto;
  return motor.semanaFiable();
}

/**
 * Apunta (o rehace) las apuestas de mañana a dentro de `HORIZONTE` días. Hoy y los días pasados no se tocan:
 * su apuesta quedó bloqueada a las 00:00. Devuelve cuántos días ha cambiado.
 */
export function sellaPredicciones(estado, motor, hoy, fiable = pronosticoFiable(motor, estado, hoy)) {
  if (!fiable) return 0;
  estado.predicciones ??= {};
  let cambios = 0;
  for (const p of motor.pronosticos(aIso(aNum(hoy) + 1), HORIZONTE)) {
    const nueva = { t: p.tiempo, f: Math.round(p.fiabilidad * 100) / 100, v: VERSION_ALGORITMO, h: hoy };
    const vieja = estado.predicciones[p.dia];
    if (!vieja || vieja.t !== nueva.t || vieja.f !== nueva.f || vieja.v !== nueva.v || vieja.h !== nueva.h) {
      estado.predicciones[p.dia] = nueva;
      cambios++;
    }
  }
  const dias = Object.keys(estado.predicciones).sort();
  for (const d of dias.slice(0, Math.max(0, dias.length - MAX_GUARDADAS))) delete estado.predicciones[d];
  return cambios;
}

/**
 * Fiabilidad que se enseña, corregida con la medida real: si Stormy decía 80 % y acierta el 60 %, se baja.
 * Sin medida real se deja como está.
 */
export function calibra(fiabilidad, a) {
  if (!a?.real || !a.fiabilidadMedia) return fiabilidad;
  const factor = Math.min(1.2, Math.max(0.6, a.exacto / a.fiabilidadMedia));
  return Math.min(0.95, Math.max(0.05, fiabilidad * factor));
}

/** Semanas completas (lunes a domingo, ya pasadas) con las 7 apuestas comprobadas y ninguna fallada. */
export function semanasAcertadas(estado, hoy) {
  const pred = estado.predicciones ?? {};
  const lunesDe = (n) => n - ((diaSemana(n) + 6) % 7);
  const vistos = new Set(Object.keys(pred).map((d) => lunesDe(aNum(d))));
  const salida = [];
  for (const lunes of vistos) {
    if (lunes + 6 >= aNum(hoy)) continue; // solo semanas terminadas
    const res = Array.from({ length: 7 }, (_, i) => resultadoDe(pred[aIso(lunes + i)], estado.entradas[aIso(lunes + i)]));
    if (res.every((r) => r === 'exacto' || r === 'cerca')) salida.push(aIso(lunes));
  }
  return salida.sort();
}
