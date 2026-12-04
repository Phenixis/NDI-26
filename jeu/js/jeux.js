// ---------- Mini-jeux des lunettes (touche J) ----------
// 1 · Champ d'astéroïdes : esquiver les débris le plus longtemps possible.
// 2 · Quiz des archives  : retrouver l'année des œuvres de la salle.
// 3 · Signal perdu       : capter la fréquence au bon moment.
// + Casse-briques de la borne (salle V) : la victoire ouvre la porte vers Mars.
// Les touches arrivent par jeux.touche(e) (keydown et keyup), envoyé par guide.js.

const LARGEUR = 440, HAUTEUR = 280;
const CHIFFRES = { Digit1: 1, Numpad1: 1, Digit2: 2, Numpad2: 2, Digit3: 3, Numpad3: 3 };

function lireRecords() { try { return JSON.parse(localStorage.getItem('doomed-jeux') || '{}'); } catch { return {}; } }
function ecrireRecords(r) { try { localStorage.setItem('doomed-jeux', JSON.stringify(r)); } catch { /* stockage indisponible */ } }
const melanger = (liste) => liste.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
function element(tag, classe, texte) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}

export function creerJeux({ fenetre, titre, aide, contenu, canvas, sons, lieu, quitter, victoire }) {
  const c = canvas.getContext('2d');
  const records = lireRecords();
  let donnees = null;
  let actif = false;
  let jeu = null;   // jeu en cours : { touche(e), arreter() }
  let borne = false; // ouvert depuis la borne d'arcade : pas de menu

  const charger = () => (donnees ??= fetch('data/musee.json').then((r) => r.json()).catch(() => ({ oeuvres: [] })));
  const accent = () => getComputedStyle(fenetre).getPropertyValue('--accent').trim() || '#81ddc9';

  function preparerCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LARGEUR * ratio;
    canvas.height = HAUTEUR * ratio;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    canvas.hidden = false;
    contenu.hidden = true;
  }
  function afficherContenu(...enfants) {
    canvas.hidden = true;
    contenu.hidden = false;
    contenu.replaceChildren(...enfants);
  }
  function arreterJeu() { jeu?.arreter?.(); jeu = null; }
  function record(nom, valeur, meilleur = (a, b) => a > b) {
    const nouveau = records[nom] === undefined || meilleur(valeur, records[nom]);
    if (nouveau) { records[nom] = valeur; ecrireRecords(records); }
    return nouveau;
  }

  // ---------- Menu ----------
  function menu() {
    arreterJeu();
    titre.textContent = 'Mini-jeux';
    aide.textContent = '[1] [2] [3] choisir · [J] fermer';
    const choix = [
      ['1', "Champ d'astéroïdes", 'Esquive les débris le plus longtemps possible.', records.asteroides ? `Record : ${records.asteroides.toFixed(1)} s` : ''],
      ['2', 'Quiz des archives', 'Retrouve l’année des œuvres de cette salle.', records.quiz !== undefined ? `Record : ${records.quiz} / 5` : ''],
      ['3', 'Signal perdu', 'Capte la fréquence quand le curseur est dans la zone.', records.signal ? `Record : ${records.signal}` : ''],
    ].map(([touche, nom, desc, rec]) => {
      const ligne = element('div', 'jeu-choix');
      const texte = element('div');
      texte.append(element('strong', null, nom), element('small', null, desc));
      ligne.append(element('kbd', null, touche), texte, element('span', 'jeu-record', rec));
      return ligne;
    });
    afficherContenu(...choix);
  }

  // ---------- 1 · Champ d'astéroïdes ----------
  function asteroides() {
    titre.textContent = "Champ d'astéroïdes";
    aide.textContent = '← → bouger · [Espace] rejouer · [⌫] menu';
    preparerCanvas();
    const couleur = accent();
    const etoiles = Array.from({ length: 70 }, () => ({ x: Math.random() * LARGEUR, y: Math.random() * HAUTEUR, v: 20 + Math.random() * 60 }));
    let etat, boucle, avant;
    const gaucheDroite = { gauche: false, droite: false };

    function nouvellePartie() {
      etat = { x: LARGEUR / 2, rochers: [], temps: 0, prochain: 0.6, fini: false, palier: 10 };
    }
    function rocher() {
      const r = 8 + Math.random() * 14;
      const points = Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        const d = r * (0.7 + Math.random() * 0.35);
        return [Math.cos(a) * d, Math.sin(a) * d];
      });
      return { x: Math.random() * LARGEUR, y: -20, r, v: 90 + etat.temps * 6 + Math.random() * 60, rot: 0, vr: (Math.random() - 0.5) * 3, points };
    }
    function image(t) {
      const dt = Math.min((t - (avant ?? t)) / 1000, 0.05);
      avant = t;
      if (!etat.fini) {
        etat.temps += dt;
        etat.x = Math.max(12, Math.min(LARGEUR - 12, etat.x + ((gaucheDroite.droite ? 1 : 0) - (gaucheDroite.gauche ? 1 : 0)) * 260 * dt));
        etat.prochain -= dt;
        if (etat.prochain <= 0) {
          etat.rochers.push(rocher());
          etat.prochain = Math.max(0.22, 0.85 - etat.temps * 0.02);
        }
        for (const r of etat.rochers) { r.y += r.v * dt; r.rot += r.vr * dt; }
        etat.rochers = etat.rochers.filter((r) => r.y < HAUTEUR + 30);
        if (etat.rochers.some((r) => Math.hypot(r.x - etat.x, r.y - (HAUTEUR - 28)) < r.r + 8)) {
          etat.fini = true;
          etat.record = record('asteroides', etat.temps);
          sons.explosion();
        } else if (etat.temps >= etat.palier) {
          etat.palier += 10;
          sons.palier();
        }
      }
      for (const e of etoiles) { e.y += e.v * dt; if (e.y > HAUTEUR) { e.y = 0; e.x = Math.random() * LARGEUR; } }

      c.fillStyle = '#03070c';
      c.fillRect(0, 0, LARGEUR, HAUTEUR);
      c.fillStyle = 'rgba(234,252,255,.55)';
      for (const e of etoiles) c.fillRect(e.x, e.y, e.v > 60 ? 2 : 1, e.v > 60 ? 2 : 1);
      c.strokeStyle = '#b9c4cc';
      c.lineWidth = 1.5;
      for (const r of etat.rochers) {
        c.save(); c.translate(r.x, r.y); c.rotate(r.rot);
        c.beginPath();
        r.points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
        c.closePath(); c.stroke(); c.restore();
      }
      if (!etat.fini) {
        c.save();
        c.shadowColor = couleur; c.shadowBlur = 12; c.fillStyle = couleur;
        c.beginPath();
        c.moveTo(etat.x, HAUTEUR - 40); c.lineTo(etat.x - 10, HAUTEUR - 18); c.lineTo(etat.x + 10, HAUTEUR - 18);
        c.closePath(); c.fill(); c.restore();
      }
      c.fillStyle = couleur;
      c.font = '600 12px ui-monospace, Consolas, monospace';
      c.fillText(`${etat.temps.toFixed(1)} s`, 12, 20);
      if (records.asteroides) {
        c.textAlign = 'right';
        c.fillText(`record ${records.asteroides.toFixed(1)} s`, LARGEUR - 12, 20);
        c.textAlign = 'left';
      }
      if (etat.fini) {
        c.fillStyle = 'rgba(3,7,12,.7)';
        c.fillRect(0, HAUTEUR / 2 - 34, LARGEUR, 68);
        c.fillStyle = '#eafcff';
        c.textAlign = 'center';
        c.font = '600 16px ui-monospace, Consolas, monospace';
        c.fillText(`COQUE TOUCHÉE · ${etat.temps.toFixed(1)} s${etat.record ? ' · RECORD' : ''}`, LARGEUR / 2, HAUTEUR / 2 - 4);
        c.font = '12px ui-monospace, Consolas, monospace';
        c.fillText('Espace pour rejouer', LARGEUR / 2, HAUTEUR / 2 + 18);
        c.textAlign = 'left';
      }
      boucle = requestAnimationFrame(image);
    }
    nouvellePartie();
    boucle = requestAnimationFrame(image);
    jeu = {
      touche(e) {
        const appui = e.type === 'keydown';
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') { gaucheDroite.gauche = appui; return true; }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') { gaucheDroite.droite = appui; return true; }
        if (appui && e.code === 'Space' && etat.fini) { nouvellePartie(); sons.menu(); return true; }
        return e.code === 'Space';
      },
      arreter() { cancelAnimationFrame(boucle); },
    };
  }

  // ---------- 2 · Quiz des archives ----------
  async function quiz() {
    titre.textContent = 'Quiz des archives';
    aide.textContent = '[1] [2] [3] répondre · [⌫] menu';
    afficherContenu(element('p', 'quiz-info', 'Chargement des archives…'));
    const jeton = {};
    jeu = { touche: () => false, arreter() {}, jeton };
    const d = await charger();
    if (jeu?.jeton !== jeton) return;   // le joueur a quitté entre-temps

    const annee = (o) => (/^\d{4}$/.test(String(o.annee)) ? Number(o.annee) : null);
    const nettoyer = (t) => t.replace(/\s*·\s*\d{4}\s*$/, '');
    let pool = d.oeuvres.filter((o) => o.salle === lieu()?.id && annee(o));
    let source = 'cette salle';
    if (pool.length < 3) { pool = d.oeuvres.filter((o) => o.historique && annee(o)); source = 'les archives historiques'; }
    const annees = [...new Set(d.oeuvres.map(annee).filter(Boolean))];
    const questions = melanger(pool).slice(0, 5).map((o) => {
      const bonne = annee(o);
      const proches = annees.filter((a) => a !== bonne).sort((a, b) => Math.abs(a - bonne) - Math.abs(b - bonne)).slice(0, 4);
      return { titre: nettoyer(o.titre), bonne, options: melanger([bonne, ...melanger(proches).slice(0, 2)]) };
    });
    let i = 0, score = 0, attente = false;

    function poser() {
      const q = questions[i];
      const options = q.options.map((a, n) => {
        const ligne = element('div', 'quiz-opt');
        ligne.append(element('kbd', null, String(n + 1)), element('span', null, String(a)));
        return ligne;
      });
      afficherContenu(
        element('p', 'quiz-info', `Question ${i + 1} / ${questions.length} · ${source} · en quelle année ?`),
        element('p', 'quiz-question', q.titre),
        ...options,
      );
    }
    function fin() {
      const nouveau = record('quiz', score);
      afficherContenu(
        element('p', 'quiz-info', 'Fin des archives'),
        element('p', 'quiz-question', `${score} / ${questions.length}${nouveau ? ' · record' : ''}`),
        element('p', 'quiz-info', score >= 4 ? 'Mémoire intacte.' : score >= 2 ? 'Quelques fichiers corrompus.' : 'Mémoire à reformater.'),
        element('p', 'quiz-info', 'Espace pour rejouer'),
      );
      jeu.touche = (e) => {
        if (e.type === 'keydown' && e.code === 'Space') { sons.menu(); quiz(); return true; }
        return false;
      };
    }
    jeu.touche = (e) => {
      const n = CHIFFRES[e.code];
      if (e.type !== 'keydown' || !n || attente || n > questions[i].options.length) return Boolean(n);
      attente = true;
      const q = questions[i];
      const juste = q.options[n - 1] === q.bonne;
      if (juste) { score++; sons.correct(); } else sons.faux();
      [...contenu.querySelectorAll('.quiz-opt')].forEach((ligne, k) => {
        if (q.options[k] === q.bonne) ligne.classList.add('juste');
        else if (k === n - 1) ligne.classList.add('faux');
      });
      setTimeout(() => {
        if (jeu?.jeton !== jeton) return;
        attente = false;
        i++;
        if (i < questions.length) poser(); else fin();
      }, 1000);
      return true;
    };
    if (questions.length) poser();
    else afficherContenu(element('p', 'quiz-info', 'Aucune archive datée ici.'));
  }

  // ---------- 3 · Signal perdu ----------
  function signal() {
    titre.textContent = 'Signal perdu';
    aide.textContent = '[Espace] capter · [⌫] menu';
    preparerCanvas();
    const couleur = accent();
    let etat, boucle;
    function nouvellePartie() {
      etat = { phase: 0, vitesse: 1.6, zone: 0.5, largeur: 0.22, score: 0, vies: 3, fini: false, flash: 0, flashCouleur: couleur };
      etat.zone = 0.15 + Math.random() * 0.7;
    }
    const position = () => (Math.sin(etat.phase) + 1) / 2;   // 0..1
    let avant;
    function image(t) {
      const dt = Math.min((t - (avant ?? t)) / 1000, 0.05);
      avant = t;
      if (!etat.fini) etat.phase += etat.vitesse * dt;
      etat.flash = Math.max(0, etat.flash - dt * 2.5);

      c.fillStyle = '#03070c';
      c.fillRect(0, 0, LARGEUR, HAUTEUR);
      // Onde décorative
      c.strokeStyle = 'rgba(234,252,255,.18)';
      c.beginPath();
      for (let x = 0; x <= LARGEUR; x += 4) {
        const y = 110 + Math.sin(x / 18 + t / 300) * 18 * Math.sin(x / 90 + t / 900);
        x ? c.lineTo(x, y) : c.moveTo(x, y);
      }
      c.stroke();
      // Barre, zone et curseur
      const x0 = 30, x1 = LARGEUR - 30, y = 190;
      c.fillStyle = 'rgba(234,252,255,.12)';
      c.fillRect(x0, y - 6, x1 - x0, 12);
      c.fillStyle = couleur;
      c.globalAlpha = 0.45;
      c.fillRect(x0 + (etat.zone - etat.largeur / 2) * (x1 - x0), y - 10, etat.largeur * (x1 - x0), 20);
      c.globalAlpha = 1;
      const cx = x0 + position() * (x1 - x0);
      c.save(); c.shadowColor = '#eafcff'; c.shadowBlur = 10; c.fillStyle = '#eafcff';
      c.fillRect(cx - 2, y - 16, 4, 32); c.restore();
      if (etat.flash > 0) {
        c.fillStyle = etat.flashCouleur;
        c.globalAlpha = etat.flash * 0.25;
        c.fillRect(0, 0, LARGEUR, HAUTEUR);
        c.globalAlpha = 1;
      }
      c.fillStyle = couleur;
      c.font = '600 12px ui-monospace, Consolas, monospace';
      c.fillText(`signaux ${etat.score}`, 12, 20);
      c.textAlign = 'right';
      c.fillText('▮'.repeat(etat.vies) + '▯'.repeat(3 - etat.vies), LARGEUR - 12, 20);
      c.textAlign = 'center';
      c.fillStyle = '#eafcff';
      if (etat.fini) {
        c.font = '600 16px ui-monospace, Consolas, monospace';
        c.fillText(`LIAISON PERDUE · ${etat.score} signaux${etat.record ? ' · RECORD' : ''}`, LARGEUR / 2, 245);
        c.font = '12px ui-monospace, Consolas, monospace';
        c.fillText('Espace pour rejouer', LARGEUR / 2, 265);
      } else {
        c.font = '12px ui-monospace, Consolas, monospace';
        c.fillText('Espace quand le curseur est dans la zone', LARGEUR / 2, 245);
      }
      c.textAlign = 'left';
      boucle = requestAnimationFrame(image);
    }
    nouvellePartie();
    boucle = requestAnimationFrame(image);
    jeu = {
      touche(e) {
        if (e.code !== 'Space') return false;
        if (e.type !== 'keydown' || e.repeat) return true;
        if (etat.fini) { nouvellePartie(); sons.menu(); return true; }
        if (Math.abs(position() - etat.zone) <= etat.largeur / 2) {
          etat.score++;
          etat.vitesse *= 1.12;
          etat.largeur = Math.max(0.06, etat.largeur * 0.9);
          etat.zone = 0.12 + Math.random() * 0.76;
          etat.flash = 1; etat.flashCouleur = couleur;
          sons.correct();
        } else {
          etat.vies--;
          etat.flash = 1; etat.flashCouleur = '#ff5c6c';
          sons.faux();
          if (etat.vies <= 0) { etat.fini = true; etat.record = record('signal', etat.score); sons.explosion(); }
        }
        return true;
      },
      arreter() { cancelAnimationFrame(boucle); },
    };
  }

  // ---------- Casse-briques (borne d'arcade) ----------
  function casseBriques() {
    titre.textContent = 'Casse-briques';
    aide.textContent = '← → bouger · [Espace] lancer · [J] quitter';
    preparerCanvas();
    const couleurs = ['#ff4d6d', '#ffb03f', '#ffd23f', '#3fd5ff'];
    const COLONNES = 8, RANGEES = 4, MARGE = 20, ESPACE = 6, HB = 14;
    const LB = (LARGEUR - 2 * MARGE - (COLONNES - 1) * ESPACE) / COLONNES;
    const fleches = { gauche: false, droite: false };
    let etat, boucle, avant;

    function nouvellePartie() {
      etat = {
        briques: [], raquette: LARGEUR / 2, vies: 3, collee: true, gagne: false, perdu: false,
        balle: { x: LARGEUR / 2, y: 250, vx: 0, vy: 0, v: 230 },
      };
      for (let r = 0; r < RANGEES; r++) for (let k = 0; k < COLONNES; k++) {
        etat.briques.push({ x: MARGE + k * (LB + ESPACE), y: 36 + r * (HB + ESPACE), couleur: couleurs[r], vivante: true });
      }
    }
    const restantes = () => etat.briques.filter((b) => b.vivante).length;
    function lancerBalle() {
      const angle = (Math.random() - 0.5) * 0.9;
      etat.balle.vx = Math.sin(angle) * etat.balle.v;
      etat.balle.vy = -Math.cos(angle) * etat.balle.v;
      etat.collee = false;
    }
    function image(t) {
      const dt = Math.min((t - (avant ?? t)) / 1000, 0.033);
      avant = t;
      const b = etat.balle;
      if (!etat.gagne && !etat.perdu) {
        etat.raquette = Math.max(38, Math.min(LARGEUR - 38, etat.raquette + ((fleches.droite ? 1 : 0) - (fleches.gauche ? 1 : 0)) * 360 * dt));
        if (etat.collee) { b.x = etat.raquette; b.y = 250; }
        else {
          // Petits pas pour ne jamais traverser une brique
          const pas = Math.ceil(Math.hypot(b.vx, b.vy) * dt / 4);
          for (let i = 0; i < pas; i++) {
            b.x += b.vx * dt / pas; b.y += b.vy * dt / pas;
            if (b.x < 5) { b.x = 5; b.vx = Math.abs(b.vx); sons.donnee(); }
            if (b.x > LARGEUR - 5) { b.x = LARGEUR - 5; b.vx = -Math.abs(b.vx); sons.donnee(); }
            if (b.y < 5) { b.y = 5; b.vy = Math.abs(b.vy); sons.donnee(); }
            // Raquette : l'angle de rebond dépend de l'endroit touché
            if (b.vy > 0 && b.y > 254 && b.y < 266 && Math.abs(b.x - etat.raquette) < 40) {
              const angle = ((b.x - etat.raquette) / 40) * 1.05;
              b.vx = Math.sin(angle) * b.v; b.vy = -Math.cos(angle) * b.v;
              sons.menu();
            }
            for (const br of etat.briques) {
              if (!br.vivante || b.x < br.x - 4 || b.x > br.x + LB + 4 || b.y < br.y - 4 || b.y > br.y + HB + 4) continue;
              br.vivante = false;
              const dx = Math.min(Math.abs(b.x - br.x), Math.abs(b.x - br.x - LB));
              const dy = Math.min(Math.abs(b.y - br.y), Math.abs(b.y - br.y - HB));
              if (dx < dy) b.vx = -b.vx; else b.vy = -b.vy;
              b.v = Math.min(360, b.v * 1.025);
              const norme = Math.hypot(b.vx, b.vy); b.vx *= b.v / norme; b.vy *= b.v / norme;
              sons.brique();
              if (restantes() === 0) {
                etat.gagne = true;
                sons.victoire();
                victoire?.();
              }
              break;
            }
            if (b.y > HAUTEUR + 10) {
              etat.vies--;
              sons.faux();
              if (etat.vies <= 0) { etat.perdu = true; sons.explosion(); }
              else { etat.collee = true; b.v = Math.max(230, b.v * 0.92); }
              break;
            }
          }
        }
      }

      c.fillStyle = '#05030c';
      c.fillRect(0, 0, LARGEUR, HAUTEUR);
      for (const br of etat.briques) {
        if (!br.vivante) continue;
        c.fillStyle = br.couleur;
        c.fillRect(br.x, br.y, LB, HB);
        c.fillStyle = 'rgba(255,255,255,.25)';
        c.fillRect(br.x, br.y, LB, 3);
      }
      c.save(); c.shadowColor = accent(); c.shadowBlur = 12; c.fillStyle = '#eafcff';
      c.fillRect(etat.raquette - 38, 258, 76, 7);
      c.beginPath(); c.arc(b.x, b.y, 5, 0, Math.PI * 2); c.fill(); c.restore();
      c.fillStyle = accent();
      c.font = '600 12px ui-monospace, Consolas, monospace';
      c.fillText(`briques ${etat.briques.length - restantes()} / ${etat.briques.length}`, 12, 20);
      c.textAlign = 'right';
      c.fillText('●'.repeat(Math.max(0, etat.vies)) + '○'.repeat(3 - Math.max(0, etat.vies)), LARGEUR - 12, 20);
      c.textAlign = 'center';
      c.fillStyle = '#eafcff';
      if (etat.collee && !etat.perdu) { c.font = '12px ui-monospace, Consolas, monospace'; c.fillText('Espace pour lancer la balle', LARGEUR / 2, 215); }
      if (etat.gagne || etat.perdu) {
        c.fillStyle = 'rgba(3,7,12,.78)'; c.fillRect(0, HAUTEUR / 2 - 36, LARGEUR, 72);
        c.fillStyle = etat.gagne ? '#7dffb2' : '#ff7d8a';
        c.font = '600 17px ui-monospace, Consolas, monospace';
        c.fillText(etat.gagne ? 'PORTE DÉVERROUILLÉE' : 'PARTIE PERDUE', LARGEUR / 2, HAUTEUR / 2 - 4);
        c.fillStyle = '#eafcff'; c.font = '12px ui-monospace, Consolas, monospace';
        c.fillText(etat.gagne ? 'Direction Mars, au nord.' : 'Espace pour réessayer', LARGEUR / 2, HAUTEUR / 2 + 20);
      }
      c.textAlign = 'left';
      boucle = requestAnimationFrame(image);
    }
    nouvellePartie();
    boucle = requestAnimationFrame(image);
    jeu = {
      touche(e) {
        const appui = e.type === 'keydown';
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') { fleches.gauche = appui; return true; }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') { fleches.droite = appui; return true; }
        if (e.code !== 'Space') return false;
        if (!appui || e.repeat) return true;
        if (etat.perdu) { nouvellePartie(); sons.menu(); }
        else if (etat.collee && !etat.gagne) lancerBalle();
        return true;
      },
      arreter() { cancelAnimationFrame(boucle); },
    };
  }

  const lancer = { 1: asteroides, 2: quiz, 3: signal };

  return {
    get actif() { return actif; },
    ouvrir(mode) {
      actif = true;
      borne = mode === 'casse-briques';
      fenetre.hidden = false;
      if (borne) casseBriques(); else menu();
    },
    fermer() {
      arreterJeu();
      actif = false;
      fenetre.hidden = true;
    },
    // Renvoie true si la touche a été utilisée par les jeux.
    touche(e) {
      if (!actif) return false;
      if (e.type === 'keydown' && e.code === 'KeyJ') { quitter(); return true; }
      if (e.type === 'keydown' && e.code === 'Backspace' && jeu && !borne) { sons.menu(); menu(); return true; }
      if (!jeu) {
        const n = CHIFFRES[e.code];
        if (e.type === 'keydown' && n) { sons.menu(); lancer[n](); }
        return Boolean(n);
      }
      return jeu.touche(e);
    },
  };
}
