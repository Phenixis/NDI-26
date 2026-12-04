// Géométrie de navigation, indépendante de Three.js et testable sous Node.
export const MARGE = 0.6;
export const RECOUVREMENT_COULOIR = 1.5;
const TAU = Math.PI * 2;

export function arcSpirale(salle) { return TAU * (salle.spirale?.tours ?? 1); }
export function angleSpirale(salle, s) { return s + (salle.spirale?.debut ?? 0); }
export function solEn(salle, s) {
  const debut = salle.spirale?.platEntree ?? 0;
  const fin = arcSpirale(salle) - (salle.spirale?.plat ?? 0);
  const t = fin > debut ? Math.max(0, Math.min(1, (s - debut) / (fin - debut))) : 0;
  return (salle.base ?? 0) + (salle.spirale?.montee ?? 0) * t;
}
export function paramSpirale(salle, x, z, ref) {
  const phi = Math.atan2(x - salle.centre.x, -(z - salle.centre.z)) - (salle.spirale?.debut ?? 0);
  return phi + TAU * Math.round((ref - phi) / TAU);
}

export function creerNavigation(salles) {
  const parId = new Map(salles.map(s => [s.id, s]));
  const voisins = new Map(salles.map(s => [s.id, new Set(s.voisines ?? [])]));
  const garages = new Map();
  function relier(a, b) { if (parId.has(a) && parId.has(b)) { voisins.get(a).add(b); voisins.get(b).add(a); } }
  for (const salle of salles) {
    if (salle.garage) {
      garages.set(salle.garage.pieceAvant, salle);
      relier(salle.id, salle.garage.pieceAvant);
    }
    if (salle.forme === 'couloir') {
      relier(salle.id, salle.entree);
      relier(salle.id, salle.sortie);
    }
    for (const id of salle.voisines ?? []) relier(salle.id, id);
  }

  function position(salle, x, z, ref = 0, marge = MARGE) {
    if (salle.forme === 'couloir') {
      return x >= salle.x0 + marge && x <= salle.x1 - marge &&
        z >= salle.zLoin - RECOUVREMENT_COULOIR &&
        z <= salle.zProche + RECOUVREMENT_COULOIR ? { salle, s: 0 } : null;
    }
    const dx = x - salle.centre.x, dz = z - salle.centre.z;
    const r = Math.hypot(dx, dz);
    for (const obstacle of salle.obstacles ?? []) {
      if (obstacle.rayon && Math.hypot(dx-obstacle.x,dz-obstacle.z)<obstacle.rayon+marge) return null;
    }
    if (salle.forme === 'ronde') return r <= salle.rayon - marge ? { salle, s: 0 } : null;
    if (salle.forme === 'anneau') {
      if (r < salle.rayonInterieur + marge || r > salle.rayonExterieur - marge) return null;
      const s = paramSpirale(salle, x, z, ref);
      const arc = arcSpirale(salle);
      // Un anneau plat fermé sur lui-même n'a pas d'extrémité.
      if (!salle.spirale && !salle.garage && !salle.ouvertureSortie) return { salle, s };
      const jeu = Math.asin(Math.min(1, marge / Math.max(r, marge, 0.001)));
      const debut = salle.garage && parId.get(salle.garage.pieceAvant)?.garageOuvert ? -1e-5 : jeu;
      if (s < debut || s > arc - jeu + 1e-5) return null;
      return { salle, s: Math.max(0, s) };
    }
    const garage = garages.get(salle.id);
    // Les ouvertures partielles au nord/sud laissent passer uniquement dans la
    // largeur de la porte, et non à travers tout le mur.
    const demiL = salle.largeur / 2, demiP = salle.profondeur / 2;
    const dansPorte = (largeur) => largeur > 2 * marge && Math.abs(dx) <= largeur / 2 - marge;
    const ouvertSud = salle.ouvertSud && (!garage || salle.garageOuvert);
    const sud = demiP - ((ouvertSud || dansPorte(salle.ouvertureSud ?? 0)) ? 0 : marge);
    const nord = -demiP + (dansPorte(salle.ouvertureNord ?? 0) ? 0 : marge);
    if (Math.abs(dx) > demiL - marge || dz < nord - 1e-5 || dz > sud + 1e-5) return null;
    for (const mur of salle.obstacles ?? []) {
      if (!mur.rayon && Math.abs(dx - mur.x) < mur.largeur / 2 + marge &&
          Math.abs(dz - mur.z) < mur.profondeur / 2 + marge) return null;
    }
    return { salle, s: 0 };
  }

  function trouver(x, z, etage = 0) {
    for (const salle of salles) {
      if ((salle.etage ?? 0) !== etage) continue;
      const result = position(salle, x, z, salle.forme === 'anneau' ? arcSpirale(salle) / 2 : 0, 0);
      if (result) return result;
    }
    return null;
  }

  function franchitPorte(c, x0, z0, x, z) {
    if (x < c.x0 || x > c.x1) return false;
    for (const seuil of [c.zProche, c.zLoin]) {
      // Ne pas avancer dans le volume d'une porte qui n'a pas fini de se rétracter.
      if ((c.ouvertures?.get(seuil) ?? 0) >= 0.82) continue;
      if (Math.abs(z - seuil) < MARGE && Math.abs(z - seuil) < Math.abs(z0 - seuil)) return true;
      if ((z0 - seuil) * (z - seuil) < 0) return true;
    }
    return false;
  }

  function avancer(etat, x0, z0, x, z) {
    if (!etat) return null;
    const origine = etat.salle;
    if (origine.forme === 'couloir' && franchitPorte(origine, x0, z0, x, z)) return null;
    const ici = position(origine, x, z, etat.s);
    if (ici) return ici;
    for (const id of voisins.get(origine.id) ?? []) {
      const cible = parId.get(id);
      if (!cible || (cible.etage ?? 0) !== (origine.etage ?? 0)) continue;
      let ref = 0;
      const anneau = origine.forme === 'anneau' ? origine : cible.forme === 'anneau' ? cible : null;
      const couloir = origine.forme === 'couloir' ? origine : cible.forme === 'couloir' ? cible : null;
      if (anneau && couloir) {
        ref = arcSpirale(anneau);
        // Le couloir est relié à la sortie B, jamais aux autres sections de la spirale.
        const s = paramSpirale(anneau, x, z, origine === anneau ? etat.s : ref);
        const largeur = (anneau.ouvertureSortie ?? 0) / anneau.rayonExterieur;
        if (s < ref - largeur - 0.08 || s > ref + 0.08) continue;
      } else if (anneau) {
        const piece = origine === anneau ? cible : origine;
        if (anneau.garage?.pieceAvant !== piece.id || !piece.garageOuvert) continue;
        // Seulement au seuil A ; interdit les raccourcis à travers les murs de la pièce initiale.
        const s = paramSpirale(anneau, x, z, origine === anneau ? etat.s : 0);
        if (Math.abs(s) > 0.15) continue;
      }
      if (couloir && franchitPorte(couloir, x0, z0, x, z)) continue;
      const suivant = position(cible, x, z, ref);
      if (suivant && Math.abs(solEn(origine, etat.s) - solEn(cible, suivant.s)) < 0.5) return suivant;
    }
    return null;
  }
  return { trouver, avancer, position, voisins };
}
