import React from 'react';
import { Relief, teinte } from './Cahier.jsx';

// Menu du haut (ordinateur) : une rubrique seule s'ouvre directement, un groupe déplie ses rubriques illustrées.
// L'étoile range une rubrique dans « Favoris ». Les droits ne changent pas : le menu reçoit les écrans déjà filtrés.
const NOMS = { "Aujourd'hui": 'Accueil', 'Accueil et caisse': 'Caisse et élèves', 'Élèves et professeurs': 'Élèves et profs', 'Élèves et notes': 'Notes et suivi' };
export default function MenuHaut({ menu, shownId, counts, favItems, favorites, onStar, open, setOpen, openItem }) {
  const nb = (it) => (it.tabs ? it.tabs.reduce((t, x) => t + (counts[x.id] ?? 0), 0) : counts[it.id] ?? 0);
  const actif = (it) => it.id === shownId || Boolean(it.tabs?.some((t) => t.id === shownId));
  // premier groupe court : ses rubriques sont posées à plat dans la barre
  const groups = [
    ...menu.flatMap((g, k) => (k === 0 && g.items.length <= 2 ? g.items.map((it) => ({ group: it.label, items: [it] })) : [{ ...g, group: NOMS[g.group] ?? g.group }])),
    ...(favItems.length ? [{ group: 'Favoris', items: favItems, liste: true }] : []),
  ];
  return (
    <nav aria-label="Navigation principale" className="tb-n" onClick={(e) => e.stopPropagation()}>
      {groups.map((g) => {
        const seul = g.items.length === 1 && !g.liste;
        const n = g.liste ? 0 : g.items.reduce((t, it) => t + nb(it), 0);
        const on = open === g.group;
        return (
          <div key={g.group}>
            <button type="button" data-groupe={seul ? undefined : g.group} data-nav={seul ? g.items[0].id : undefined} data-actif={!g.liste && g.items.some(actif) ? 1 : 0}
              aria-expanded={seul ? undefined : on} aria-current={seul && actif(g.items[0]) ? 'page' : undefined}
              onClick={() => { if (seul) { setOpen(null); openItem(g.items[0]); } else setOpen(on ? null : g.group); }}>
              {g.group}{n > 0 && <span className="tb-c">{n}</span>}
            </button>
            {on && (
              <div className="mn">{g.items.map((it) => { const [cb, , img] = teinte(it.hub ?? it.id); const pin = favorites.includes(it.id); return (
                <div key={it.id}>
                  <button type="button" data-nav={it.id} disabled={!it.screen} aria-current={actif(it) ? 'page' : undefined} onClick={() => { setOpen(null); openItem(it); }}>
                    <span className="vi" style={{ '--cb': cb }}><Relief name={img} /></span>
                    <span className="min-w-0 flex-1"><b>{it.label}{nb(it) > 0 && <span className="tb-c">{nb(it)}</span>}</b>{it.readOnly && <small>Consultation seulement</small>}{it.tabs && <small>{it.tabs.slice(0, 4).map((t) => t.label).join(', ')}{it.tabs.length > 4 ? '…' : ''}</small>}</span>
                  </button>
                  {it.screen && <button type="button" className="mn-e" onClick={() => onStar(it.id)} aria-pressed={pin} aria-label={pin ? `Retirer ${it.label} des favoris` : `Épingler ${it.label} en favori`} title={pin ? 'Retirer des favoris' : 'Épingler en favori (5 au plus)'}>
                    <svg viewBox="0 0 24 24" aria-hidden="true" fill={pin ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round"><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" /></svg>
                  </button>}
                </div>); })}</div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

/** Barre du bas (téléphone, tablette) : quatre rubriques du quotidien, puis tout le menu. */
export function MenuBas({ entrees, shownId, openItem, menuOpen, setMenuOpen, Icon }) {
  return (
    <nav aria-label="Raccourcis" className="bas print:hidden" onClick={(e) => e.stopPropagation()}>
      {entrees.map(({ it, label }) => <button key={it.id} type="button" aria-current={it.id === shownId || it.tabs?.some((t) => t.id === shownId) ? 'page' : undefined} onClick={() => openItem(it)}><Icon name={it.icon} />{label}</button>)}
      <button type="button" aria-label="Menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Icon name="menu" />Menu</button>
    </nav>
  );
}
