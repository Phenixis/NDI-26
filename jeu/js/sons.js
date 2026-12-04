// ---------- Sons des lunettes : thème spatial, entièrement synthétisés (Web Audio) ----------
// Aucun fichier audio : tout est généré en direct. Touche M : couper / remettre le son.

let ctx = null;
let maitre = null;   // volume général
let echo = null;     // départ vers l'écho « spatial »
let nappe = null;    // ambiance de fond
let bruit = null;    // tampon de bruit blanc réutilisé
let muet = lire('doomed-son-muet') === '1';
const VOLUME = 0.7;
const VOLUME_NAPPE = 0.035;

function lire(cle) { try { return localStorage.getItem(cle); } catch { return null; } }
function ecrire(cle, valeur) { try { localStorage.setItem(cle, valeur); } catch { /* stockage indisponible */ } }

// À appeler après un geste du joueur (clic, touche) : les navigateurs l'exigent.
export function initialiserSons() {
  if (!ctx) {
    const Contexte = window.AudioContext || window.webkitAudioContext;
    if (!Contexte) return;
    ctx = new Contexte();
    maitre = ctx.createGain();
    maitre.gain.value = muet ? 0 : VOLUME;
    maitre.connect(ctx.destination);

    // Écho spatial : retard + filtre, réinjecté sur lui-même
    const retard = ctx.createDelay(1);
    retard.delayTime.value = 0.23;
    const retour = ctx.createGain();
    retour.gain.value = 0.32;
    const filtre = ctx.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.value = 2400;
    echo = ctx.createGain();
    echo.gain.value = 0.28;
    echo.connect(retard);
    retard.connect(filtre);
    filtre.connect(retour);
    retour.connect(retard);
    filtre.connect(maitre);

    bruit = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const donnees = bruit.getChannelData(0);
    for (let i = 0; i < donnees.length; i++) donnees[i] = Math.random() * 2 - 1;

    creerNappe();
  }
  if (ctx.state === 'suspended') ctx.resume();
}

function ton({ type = 'sine', de, a = de, duree = 0.15, volume = 0.2, debut = 0, avecEcho = true }) {
  if (!ctx || muet) return;
  const t = ctx.currentTime + debut;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(de, t);
  osc.frequency.exponentialRampToValueAtTime(a, t + duree);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  osc.connect(g);
  g.connect(maitre);
  if (avecEcho) g.connect(echo);
  osc.start(t);
  osc.stop(t + duree + 0.05);
}

function souffle({ duree = 0.3, volume = 0.08, de = 800, a = 3000, debut = 0, filtreType = 'bandpass' }) {
  if (!ctx || muet) return;
  const t = ctx.currentTime + debut;
  const source = ctx.createBufferSource();
  source.buffer = bruit;
  const filtre = ctx.createBiquadFilter();
  filtre.type = filtreType;
  filtre.Q.value = 1.2;
  filtre.frequency.setValueAtTime(de, t);
  filtre.frequency.exponentialRampToValueAtTime(a, t + duree);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  source.connect(filtre);
  filtre.connect(g);
  g.connect(maitre);
  g.connect(echo);
  source.start(t, Math.random() * 0.5);
  source.stop(t + duree + 0.05);
}

// Nappe spatiale très douce, présente pendant la visite
function creerNappe() {
  nappe = ctx.createGain();
  nappe.gain.value = 0;
  const filtre = ctx.createBiquadFilter();
  filtre.type = 'lowpass';
  filtre.frequency.value = 420;
  filtre.Q.value = 3;
  [55, 82.4, 110.3].forEach((f, i) => {
    const osc = ctx.createOscillator();
    osc.type = i === 2 ? 'triangle' : 'sine';
    osc.frequency.value = f;
    osc.detune.value = (i - 1) * 6;
    osc.connect(filtre);
    osc.start();
  });
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.05;
  const profondeur = ctx.createGain();
  profondeur.gain.value = 180;
  lfo.connect(profondeur);
  profondeur.connect(filtre.frequency);
  lfo.start();
  filtre.connect(nappe);
  nappe.connect(maitre);
  nappe.connect(echo);
}

export function ambiance(active) {
  if (!nappe) return;
  nappe.gain.setTargetAtTime(active ? VOLUME_NAPPE : 0, ctx.currentTime, 0.8);
}

export function basculerMuet() {
  muet = !muet;
  ecrire('doomed-son-muet', muet ? '1' : '0');
  if (maitre) maitre.gain.setTargetAtTime(muet ? 0 : VOLUME, ctx.currentTime, 0.05);
  return muet;
}
export const estMuet = () => muet;

export const sons = {
  activation() {      // T : les lunettes s'allument
    ton({ de: 220, a: 1320, duree: 0.35, volume: 0.14 });
    ton({ type: 'triangle', de: 660, a: 990, duree: 0.12, volume: 0.06, debut: 0.3 });
    souffle({ duree: 0.45, de: 400, a: 4000, volume: 0.05 });
  },
  touche() {          // frappe dans la ligne de saisie
    ton({ type: 'square', de: 2400, duree: 0.015, volume: 0.01, avecEcho: false });
  },
  envoi() {           // Entrée : transmission envoyée
    ton({ de: 1200, a: 420, duree: 0.22, volume: 0.12 });
    souffle({ duree: 0.25, de: 3000, a: 600, volume: 0.05 });
  },
  reception() {       // réponse de Musk entrante
    ton({ de: 880, duree: 0.18, volume: 0.13 });
    ton({ de: 1320, duree: 0.3, volume: 0.11, debut: 0.12 });
  },
  donnee() {          // crépitement pendant l'affichage du texte
    ton({ type: 'triangle', de: 1800 + Math.random() * 900, duree: 0.03, volume: 0.016, avecEcho: false });
  },
  lieu() {            // nouveau lieu : recalibrage
    ton({ de: 140, a: 70, duree: 0.6, volume: 0.12 });
    ton({ de: 2000, a: 2600, duree: 0.4, volume: 0.03, debut: 0.1 });
  },
  erreur() {
    ton({ type: 'square', de: 120, a: 90, duree: 0.22, volume: 0.05, avecEcho: false });
    ton({ type: 'square', de: 120, a: 90, duree: 0.22, volume: 0.05, debut: 0.28, avecEcho: false });
  },
  menu() { ton({ type: 'triangle', de: 990, a: 1180, duree: 0.08, volume: 0.06 }); },
  correct() {
    ton({ de: 660, duree: 0.1, volume: 0.12 });
    ton({ de: 990, duree: 0.18, volume: 0.12, debut: 0.09 });
  },
  faux() { ton({ type: 'sawtooth', de: 200, a: 110, duree: 0.3, volume: 0.06, avecEcho: false }); },
  explosion() {
    souffle({ duree: 0.7, de: 1200, a: 80, volume: 0.22, filtreType: 'lowpass' });
    ton({ de: 90, a: 40, duree: 0.6, volume: 0.2, avecEcho: false });
  },
  palier() { ton({ type: 'triangle', de: 1500, a: 1900, duree: 0.08, volume: 0.05 }); },
  brique() { ton({ type: 'square', de: 520 + Math.random() * 260, duree: 0.06, volume: 0.05, avecEcho: false }); },
  victoire() {        // casse-briques gagné : petite fanfare
    [523, 659, 784, 1047].forEach((f, i) => ton({ type: 'triangle', de: f, duree: 0.22, volume: 0.1, debut: i * 0.12 }));
    souffle({ duree: 0.9, de: 600, a: 5000, volume: 0.05, debut: 0.4 });
  },
  deconnexion() {     // Musk quitte le Neuralink : extinction
    ton({ de: 900, a: 60, duree: 1.4, volume: 0.13 });
    ton({ type: 'square', de: 140, a: 40, duree: 1.2, volume: 0.04, debut: 0.2, avecEcho: false });
    souffle({ duree: 1.2, de: 3000, a: 100, volume: 0.06, filtreType: 'lowpass' });
  },
};
