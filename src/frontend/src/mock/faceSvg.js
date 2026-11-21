export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gray = (v) => {
  const c = Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${c},${c},${c})`;
};

const toUri = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

function subjectParams(subjectSeed) {
  const r = rng(subjectSeed * 7919 + 13);
  return {
    skin: 118 + r() * 80,
    hair: 25 + r() * 60,
    faceW: 70 + r() * 16,
    faceH: 92 + r() * 14,
    hairW: 84 + r() * 20,
    hairH: 44 + r() * 18,
    eyeGap: 22 + r() * 8,
    eyeY: 118 + r() * 10,
    mouthW: 22 + r() * 16,
    mouthY: 168 + r() * 10,
    curve: -6 + r() * 14,
  };
}

export function faceSvg(subjectSeed, imageIndex = 0) {
  const p = subjectParams(subjectSeed);
  const r = rng(subjectSeed * 104729 + imageIndex * 31 + 7);
  const light = -18 + r() * 36;
  const dx = -6 + r() * 12;
  const smile = p.curve + (-4 + r() * 8);
  const gradDir = r() > 0.5 ? ['0', '1'] : ['1', '0'];
  const cx = 100 + dx;
  const id = `g${subjectSeed}_${imageIndex}`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 250" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="${id}" x1="${gradDir[0]}" y1="0" x2="${gradDir[1]}" y2="0">
<stop offset="0" stop-color="${gray(105 + light)}"/><stop offset="1" stop-color="${gray(170 + light)}"/></linearGradient></defs>
<rect width="200" height="250" fill="url(#${id})"/>
<ellipse cx="${cx}" cy="${70}" rx="${p.hairW}" ry="${p.hairH}" fill="${gray(p.hair + light * 0.3)}"/>
<ellipse cx="${cx}" cy="${140}" rx="${p.faceW}" ry="${p.faceH}" fill="${gray(p.skin + light)}"/>
<ellipse cx="${cx - p.eyeGap}" cy="${p.eyeY}" rx="9" ry="5.5" fill="${gray(40)}"/>
<ellipse cx="${cx + p.eyeGap}" cy="${p.eyeY - 3}" rx="9" ry="5.5" fill="${gray(40)}"/>
<path d="M${cx - 2} ${p.eyeY + 14} L${cx - 6} ${p.eyeY + 34} L${cx + 6} ${p.eyeY + 34}" fill="none" stroke="${gray(p.skin + light - 50)}" stroke-width="3"/>
<path d="M${cx - p.mouthW} ${p.mouthY} Q${cx} ${p.mouthY + smile} ${cx + p.mouthW} ${p.mouthY - 2}" fill="none" stroke="${gray(55)}" stroke-width="4.5" stroke-linecap="round"/>
</svg>`;
  return toUri(svg);
}

export function meanFaceSvg() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 250" preserveAspectRatio="xMidYMid slice">
<defs><filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter></defs>
<rect width="200" height="250" fill="rgb(128,128,128)"/>
<g filter="url(#b)">
<ellipse cx="100" cy="72" rx="92" ry="52" fill="rgb(70,70,70)"/>
<ellipse cx="100" cy="142" rx="76" ry="98" fill="rgb(150,150,150)"/>
<ellipse cx="76" cy="120" rx="11" ry="7" fill="rgb(80,80,80)"/>
<ellipse cx="124" cy="118" rx="11" ry="7" fill="rgb(80,80,80)"/>
<ellipse cx="100" cy="148" rx="5" ry="12" fill="rgb(118,118,118)"/>
<ellipse cx="100" cy="175" rx="26" ry="6" fill="rgb(92,92,92)"/>
</g></svg>`;
  return toUri(svg);
}

export function eigenfaceSvg(index) {
  const r = rng(index * 9973 + 101);
  const blobs = [];
  const n = 3 + Math.floor(r() * 4);
  for (let i = 0; i < n; i += 1) {
    const tone = r() > 0.5 ? 20 + r() * 50 : 200 + r() * 50;
    const sym = r() > 0.4;
    const x = 40 + r() * 60;
    const y = 50 + r() * 160;
    const rx = 18 + r() * 50;
    const ry = 14 + r() * 50;
    blobs.push(`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${gray(tone)}"/>`);
    blobs.push(`<ellipse cx="${sym ? 200 - x : 100}" cy="${y}" rx="${rx}" ry="${ry}" fill="${gray(tone)}"/>`);
  }
  const base = 105 + r() * 50;
  const blur = 10 + Math.min(index, 20) * 0.2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 250" preserveAspectRatio="xMidYMid slice">
<defs><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="${blur}"/></filter></defs>
<rect width="200" height="250" fill="${gray(base)}"/>
<g filter="url(#b)"><ellipse cx="100" cy="135" rx="80" ry="100" fill="${gray(base + (r() > 0.5 ? 50 : -50))}"/>${blobs.join('')}</g></svg>`;
  return toUri(svg);
}
