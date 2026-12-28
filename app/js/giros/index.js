/**
 * Registro de giros.
 * La app no conoce barberías ni salones: lee esta lista.
 * Para agregar un giro (spa, tatuajes, panadería con encargos):
 *   1. Crea app/js/giros/tu-giro.js con el mismo formato.
 *   2. Impórtalo aquí y mételo en GIROS.
 * No hace falta tocar agenda, reservas ni el alta.
 */
import barberia from './barberia.js?v=e6d8de4190';
import salon from './salon.js?v=d540e99776';
import unas from './unas.js?v=1ebbd7f270';

export const GIROS = [barberia, salon, unas];

export function getGiro(id) {
  return GIROS.find((g) => g.id === id) || GIROS[0];
}

export function hasModule(giro, key) {
  if (!giro || !giro.modules) return true;
  return giro.modules[key] !== false;
}
