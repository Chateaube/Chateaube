import React, { useState } from 'react';
import { FamilyDocuments, TermsGate } from './InternalResources.jsx';
import { loadMe } from '../identity.js';
import { activeSite, SITE_NAMES } from '../site.js';
import { currentChildren } from '../online/school.js';
import OnlineStudentPortal from './OnlineStudentPortal.jsx';

// Portail des parents, version en ligne : la Direction relie le compte du parent à ses enfants (mise à jour 270).
// Le parent voit le portail de chaque enfant en lecture seule ; sans enfant relié : accueil et documents de l'école.
export default function OnlineParentPortal({ settings }) {
  const [docs, setDocs] = useState(false);
  const me = loadMe();
  const kids = currentChildren();
  const [kid, setKid] = useState(kids[0]?.id ?? null);
  const child = kids.find((k) => k.id === kid) ?? kids[0];
  return (
    <TermsGate phone viewer="PARENT" account={me?.id ?? 'parent'}>
      {child ? (
        <div className="mx-auto w-full max-w-md">
          <div className="px-5 pt-3">
            <p className="text-xs font-medium text-slate-500">Bonjour{me?.name ? ` ${me.name}` : ''} · suivi de</p>
            {kids.length > 1 && (
              <div className="mt-1 flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Enfant">
                {kids.map((k) => (
                  <button key={k.id} type="button" role="tab" aria-selected={k.id === child.id} onClick={() => setKid(k.id)}
                    className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${k.id === child.id ? 'bg-navy-600 text-white' : 'bg-white text-slate-700 shadow-soft'}`}>
                    {k.usualName?.trim() || String(k.firstName ?? '').split(/\s+/)[0]} · {k.cls}
                  </button>
                ))}
              </div>
            )}
          </div>
          <OnlineStudentPortal key={child.id} settings={settings} student={child} parent={me?.id ?? 'parent'} />
        </div>
      ) : (
        <div className="mx-auto w-full max-w-md space-y-3 p-4">
          <header className="px-1 pt-2">
            <p className="text-xs font-medium text-slate-500">Chateaubriand · {SITE_NAMES[activeSite()]}</p>
            <h1 className="font-display text-2xl font-semibold text-navy-900">Bonjour{me?.name ? ` ${me.name}` : ''}</h1>
          </header>
          <p className="rounded-2xl bg-white p-4 text-sm text-slate-600 shadow-soft">Votre compte n'est pas encore relié à vos enfants : l'école s'en occupe.</p>
          <button type="button" onClick={() => setDocs(!docs)} className="flex min-h-[52px] w-full items-center justify-between rounded-2xl bg-white px-4 text-left text-[15px] text-slate-900 shadow-soft">
            Règlement et chartes <span aria-hidden="true" className="text-slate-400">{docs ? '˅' : '›'}</span>
          </button>
          {docs && <FamilyDocuments audience="PARENT" />}
        </div>
      )}
    </TermsGate>
  );
}
