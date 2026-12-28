// Documents à faire signer par la Direction (prototype : gardés dans ce navigateur ; en production,
// tables official_signature, school_stamp et signature_request, avec une notification à la Direction).
const KEY = 'ent-signatures-v1';
const EMPTY = { officials: {}, stamp: null, requests: [] };

export function loadSignatures() {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return { ...EMPTY }; }
}
function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; } }

/** Signature numérique d'un membre de la Direction (image déposée une fois). */
export function setOfficialSignature(signatoryId, dataUrl) {
  const d = loadSignatures();
  return save({ ...d, officials: { ...d.officials, [signatoryId]: { dataUrl, at: new Date().toISOString() } } });
}
/** Tampon numérique de l'établissement (photo du tampon sur papier blanc). */
export function setStamp(dataUrl) {
  const d = loadSignatures(); // nouveau tampon : les images « signature + tampon » portent l'ancien, on ne s'en sert plus
  return save({ ...d, stamp: dataUrl, officials: Object.fromEntries(Object.entries(d.officials).map(([k, v]) => [k, { ...v, both: null }])) });
}
/** Une seule image avec la signature ET le tampon : posée telle quelle par e-mail ; signature seule gardée pour le papier. */
export function setBoth(signatoryId, { both, signature, stamp }) {
  const d = loadSignatures();
  return save({ ...d, stamp: d.stamp ?? stamp, officials: { ...d.officials, [signatoryId]: { dataUrl: signature, both, at: new Date().toISOString() } } });
}

export function addSignatureRequest(req) {
  const d = loadSignatures();
  const r = { ...req, id: `s${Date.now()}`, status: 'DEMANDEE', requestedAt: new Date().toISOString() };
  save({ ...d, requests: [r, ...d.requests] });
  return r;
}
export function updateSignatureRequest(id, patch) {
  const d = loadSignatures();
  save({ ...d, requests: d.requests.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
}
export const pendingSignatures = () => loadSignatures().requests.filter((r) => r.status === 'DEMANDEE');
