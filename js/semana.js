// Parte semanal: el resumen de la semana que viene que llega el domingo por la noche (solo en la app nativa).
// Solo se prepara si el pronóstico es fiable de verdad (`Motor.semanaFiable`); si no, no hay aviso.
import { aNum, aIso, diaSemana } from './motor.js';
import { TIEMPOS } from './contenido.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

/** Domingo de esta semana (hoy si ya es domingo), en «AAAA-MM-DD». */
export function domingoDe(hoy) {
  const n = aNum(hoy);
  return aIso(n + ((7 - diaSemana(n)) % 7));
}

/**
 * Prepara el aviso del domingo `domingo` con el pronóstico de lunes a domingo siguientes.
 * @returns {null | {fecha: string, titulo: string, cuerpo: string}}
 */
export function parteSemanal(motor, domingo, nombre = '', fiable = motor.semanaFiable()) {
  if (!fiable) return null;
  const lunes = aNum(domingo) + 1;
  const dias = motor.pronosticos(aIso(lunes), 7).map((p, i) => ({ ...p, ds: diaSemana(lunes + i) }));

  // Días seguidos con el mismo tiempo van juntos: «lun–mié ☀️».
  const tramos = [];
  for (const d of dias) {
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.tiempo === d.tiempo) ultimo.hasta = d.ds;
    else tramos.push({ tiempo: d.tiempo, desde: d.ds, hasta: d.ds });
  }
  const linea = tramos
    .map((t) => `${t.desde === t.hasta ? CORTOS[t.desde] : `${CORTOS[t.desde]}–${CORTOS[t.hasta]}`} ${TIEMPOS[t.tiempo].emoji}`)
    .join(' · ');

  const mejor = dias.reduce((a, b) => (b.valor > a.valor ? b : a));
  const peor = dias.reduce((a, b) => (b.valor < a.valor ? b : a));
  const notas = [];
  if (tramos.length === 1) notas.push(`Semana estable: ${TIEMPOS[dias[0].tiempo].titulo.toLowerCase()} casi todos los días.`);
  else {
    notas.push(`Mejor día: el ${DIAS[mejor.ds]}.`);
    if (peor.tiempo <= 2) notas.push(`Ojo al ${DIAS[peor.ds]}.`);
  }
  return {
    fecha: domingo,
    titulo: nombre ? `La semana que viene con ${nombre}` : 'Así viene la semana en casa',
    cuerpo: `${linea}\n${notas.join(' ')}`,
  };
}
