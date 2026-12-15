import React, { useState } from 'react';
import { FamilyDocuments, TermsGate } from './InternalResources.jsx';
import { loadMe } from '../identity.js';
import { activeSite, SITE_NAMES } from '../site.js';

// Portail des parents, version en ligne : les comptes des responsables ne sont pas encore créés (noms et e-mails
// à recueillir). Un compte parent ne voit qu'un accueil et les documents de l'école — jamais de données d'exemple.
export default function OnlineParentPortal() {
  const [docs, setDocs] = useState(false);
  const me = loadMe();
  return (
    <div className="mx-auto w-full max-w-md space-y-3 p-4">
      <header className="px-1 pt-2">
        <p className="text-xs font-medium text-slate-500">Chateaubriand · {SITE_NAMES[activeSite()]}</p>
        <h1 className="font-display text-2xl font-semibold text-navy-900">Bonjour{me?.name ? ` ${me.name}` : ''}</h1>
      </header>
      <TermsGate phone viewer="PARENT" account={me?.id ?? 'parent'}>
        <button type="button" onClick={() => setDocs(!docs)} className="flex min-h-[52px] w-full items-center justify-between rounded-2xl bg-white px-4 text-left text-[15px] text-slate-900 shadow-soft">
          Règlement et chartes <span aria-hidden="true" className="text-slate-400">{docs ? '˅' : '›'}</span>
        </button>
        {docs && <FamilyDocuments audience="PARENT" />}
      </TermsGate>
    </div>
  );
}
