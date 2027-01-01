import { supabaseConfig } from './config.js?v=20270101passkey';
import { createLocalAdapter } from './local.js?v=e5c2b4384d';
import { classifyKey, supabaseUrlOk } from './map.js?v=20261230f1';
import { createSupabaseAdapter } from './supabase.js?v=20270101masterlogin';

const SECRET_MSG = 'La configuración trae una llave secreta. Quítala: la app nunca usa la llave service_role ni la contraseña de la base.';
const BAD_MSG = 'Supabase está a medias en la configuración. La app no se conectó.';

/**
 * Punto único de datos.
 * Sin URL ni llave anon, sigue el adaptador local. Con las dos,
 * habla con Supabase. Una llave secreta no se usa: la pantalla avisa.
 */
export function createData(options = {}) {
  return chooseAdapter(supabaseConfig, options);
}

export function chooseAdapter(config, options = {}) {
  const url = String((config && config.url) || '').trim();
  const anonKey = String((config && config.anonKey) || '').trim();
  if (!url && !anonKey) return createLocalAdapter();
  if (classifyKey(anonKey) === 'secret') return blocked(SECRET_MSG);
  if (classifyKey(anonKey) !== 'anon' || !supabaseUrlOk(url)) return blocked(BAD_MSG);
  return createSupabaseAdapter({ url, anonKey, businessMediaEnabled:config?.businessMediaEnabled===true, passkeysConfigured:config?.passkeysEnabled===true, enablePasskeys:config?.passkeysEnabled===true && options.passkeys===true });
}

function blocked(message) {
  const fail = () => Promise.reject(new Error(message));
  return {
    kind: 'blocked',
    message,
    session: fail,
    signIn: fail,
    signUp: fail,
    signOut: fail,
    isMaster: fail,
    provisionClient: fail,
    sendResumen: fail,
    resetMasterPruebas: fail,
    setBusinessPlan: fail,
    list: fail,
    load: fail,
    loadActive: fail,
    loadPublic: fail,
    save: fail,
    setActive: fail,
    remove: fail,
    findByCode: fail,
    findPublic: fail,
    bookPublic: fail,
    sendCitaConfirmacion: fail,
    reschedulePublic: fail,
    cancelPublic: fail,
    slugTaken: fail,
  };
}

