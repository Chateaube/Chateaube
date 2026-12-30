import React, { useEffect, useRef } from 'react';

// Page « réaménagement » : la colonne du logo, trois de ses traits par terre ; chaque coup de marteau en remet un en
// place, un dernier coup trop fort les fait retomber, et on recommence. L'image à l'instant t ne dépend que de t.
const DUREE = 9; const COUPS = [1.3, 2.7, 4.1, 7.2];
const VOL = 'M85.75 16.4 L37.5 16.4 C28 16.4 20.4 24 20.4 33.2 C20.4 41 26 46.9 33.4 46.9 C40 46.9 45 42.6 45 37 C45 32 41.6 28.5 36.9 28.5 C33 28.5 30.3 31.4 30.3 34.9 C30.3 37.6 32.3 39.1 34.8 39.1 C37.4 39.1 39 37.6 38.8 35.6';
// traits mobiles : longueur, place dans la colonne [x, y, angle], place au sol, coup qui les relève
const TRAITS = [
  { l: 146.5, haut: [72, 137.75, 90], sol: [-51, 267, 0], coup: 0 },
  { l: 146.5, haut: [100, 137.75, 90], sol: [222, 267, 180], coup: 1 },
  { l: 64.5, haut: [85.75, 35, 0], sol: [-44, 251, -17], coup: 2 },
];
const borne = (x) => Math.min(1, Math.max(0, x)); const part = (t, a, d) => borne((t - a) / d);
const doux = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2); const mix = (a, b, k) => a + (b - a) * k;
const rebond = (x) => { const n = 7.5625; if (x < 1 / 2.75) return n * x * x; if (x < 2 / 2.75) return n * (x - 1.5 / 2.75) ** 2 + 0.75; if (x < 2.5 / 2.75) return n * (x - 2.25 / 2.75) ** 2 + 0.9375; return n * (x - 2.625 / 2.75) ** 2 + 0.984375; };

function dessine(svg, t) {
  const q = (n) => svg.querySelector(`[data-c="${n}"]`);
  // marteau : il s'arme lentement, tombe vite, rebondit
  let angle = 34;
  COUPS.forEach((c, i) => {
    const fort = i === 3 ? 66 : 50; const s = t - c;
    if (s >= -0.75 && s < -0.14) angle = mix(34, fort, doux((s + 0.75) / 0.61));
    else if (s >= -0.14 && s < 0) angle = fort * (1 - ((s + 0.14) / 0.14) ** 2);
    else if (s >= 0 && s < 0.55) angle = 34 * Math.sin((Math.PI / 2) * (s / 0.55));
  });
  q('marteau').setAttribute('transform', `rotate(${angle.toFixed(2)} 166 214)`);
  // la colonne tremble à chaque coup, autour de sa base
  let secousse = 0; let eclat = 0;
  COUPS.forEach((c, i) => { const s = t - c; if (s >= 0 && s < 0.7) { secousse = -(i === 3 ? 3 : 1.5) * Math.exp(-6 * s) * Math.cos(30 * s); eclat = 1 - borne(s / 0.32); } });
  q('colonne').setAttribute('transform', `rotate(${secousse.toFixed(3)} 85.75 267)`);
  const e = q('eclat'); e.setAttribute('opacity', eclat.toFixed(2)); e.setAttribute('transform', `translate(121 114) scale(${(1.5 - eclat * 0.8).toFixed(2)})`);
  TRAITS.forEach((p, i) => {
    const monte = part(t, COUPS[p.coup] + 0.04, 0.85); const chute = part(t, COUPS[3] + 0.05 + i * 0.07, 0.95);
    let x; let y; let a;
    if (chute > 0) { x = mix(p.haut[0], p.sol[0], 1 - (1 - chute) ** 2); y = mix(p.haut[1], p.sol[1], rebond(chute)); a = mix(p.haut[2], p.sol[2], doux(borne(chute * 1.5))); }
    else { const k = doux(monte); x = mix(p.sol[0], p.haut[0], k); y = mix(p.sol[1], p.haut[1], k) - 46 * Math.sin(Math.PI * monte); a = mix(p.sol[2], p.haut[2], k); }
    y = Math.min(y, 267 - Math.abs(Math.sin((a * Math.PI) / 180)) * (p.l / 2)); // jamais sous le sol
    const tient = monte === 1 && chute === 0 ? `rotate(${secousse.toFixed(3)} 85.75 267) ` : ''; // en place : tremble avec la colonne
    q(`t${i}`).setAttribute('transform', `${tient}translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${a.toFixed(2)})`);
  });
}

export default function Chantier() {
  const ref = useRef(null);
  useEffect(() => {
    const svg = ref.current; let raf = 0; let calme = false;
    try { calme = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { /* rien */ }
    dessine(svg, 0); if (calme) return undefined;
    const t0 = performance.now(); const pas = (n) => { dessine(svg, (Math.max(0, n - t0) / 1000) % DUREE); raf = requestAnimationFrame(pas); };
    raf = requestAnimationFrame(pas);
    return () => cancelAnimationFrame(raf);
  }, []);
  const v = (x, a, b) => <path d={`M${x} ${a}V${b}`} />; const h = (y, a, b) => <path d={`M${a} ${y}H${b}`} />;
  return (
    <svg ref={ref} className="chantier" viewBox="-132 4 436 274" role="img" aria-label="Un marteau remet en place les traits de la colonne du Lycée Chateaubriand">
      <defs>
        <linearGradient id="ch-bois" x1="0" x2="1"><stop offset="0" stopColor="#f0d3a4" /><stop offset=".45" stopColor="#dcb277" /><stop offset="1" stopColor="#b98a4e" /></linearGradient>
        <linearGradient id="ch-fer" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#c3cef6" /><stop offset=".4" stopColor="#8fa3e3" /><stop offset="1" stopColor="#4a5fc0" /></linearGradient>
      </defs>
      <ellipse cx="86" cy="271" rx="205" ry="5" fill="#00159d" opacity=".08" />
      <g fill="none" stroke="#00159d" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
        <g data-c="colonne">
          <path d={VOL} /><path d={VOL} transform="matrix(-1 0 0 1 171.5 0)" />
          {h(47, 53.5, 118)}{v(58, 57.5, 219.5)}{v(86, 64.5, 211)}{v(114, 57.5, 219.5)}{h(230, 52.5, 119)}{h(242, 42.5, 129)}{h(264, 34.5, 137.5)}
          <text x="86.2" y="258.3" textAnchor="middle" fontSize="16" fontWeight="600" fill="#00159d" stroke="none">1994</text>
        </g>
        {TRAITS.map((p, i) => <path key={p.coup} data-c={`t${i}`} d={`M${-p.l / 2} 0H${p.l / 2}`} />)}
        <g data-c="eclat" strokeWidth="4" stroke="#e2a93c" opacity="0"><path d="M4 -16L10 -30M12 -10L26 -18M4 16L10 30M12 10L26 18" /></g>
      </g>
      <g data-c="marteau">
        <rect x="159" y="112" width="14" height="106" rx="7" fill="url(#ch-bois)" />
        <rect x="126" y="99" width="62" height="30" rx="8" fill="url(#ch-fer)" /><rect x="119" y="95" width="14" height="38" rx="6" fill="url(#ch-fer)" />
        <rect x="136" y="103" width="46" height="5" rx="2.5" fill="#fff" opacity=".45" />
      </g>
    </svg>
  );
}
