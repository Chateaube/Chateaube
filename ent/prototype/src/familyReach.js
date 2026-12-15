// Ce que l'on peut dire honnêtement aux familles après une saisie (absence, punition, colle, objet confisqué…).
// Démonstration : le portail des parents existe, ils sont prévenus dans l'application. Version en ligne : les
// comptes des parents ne sont pas encore créés et l'ENT n'envoie ni e-mail ni SMS : seul l'élève le voit dans
// son portail (prévenir les parents par téléphone si c'est urgent).
import { ONLINE } from './online/client.js';
import { nextNotice, noticeLabel } from './rules/parentNotice.js';

/** « les parents sont prévenus dans l'application » ou, en ligne, ce qui se passe vraiment. */
export const familiesTold = () => (ONLINE
  ? `visible par l'élève à ${noticeLabel(nextNotice())} (vous pouvez corriger d'ici là) — appelez les parents si c'est urgent`
  : 'les parents sont prévenus dans l\'application');
