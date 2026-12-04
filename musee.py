"""Ce que le guide sait de chaque lieu du jeu.

- Les salles et les œuvres viennent du jeu : jeu/data/musee.json
  ("affiché sur la pancarte" = le texte de la fiche qui s'ouvre au clic).
- Les informations en plus ("message ia") viennent de info.json,
  via la table COMPLEMENTS ci-dessous.

info["salle-1"] -> texte complet envoyé à l'IA quand le joueur est dans cette salle.
"""
import json
import re
import sys
from pathlib import Path

DOSSIER = Path(__file__).parent
JEU = DOSSIER / "jeu"

# Œuvre du jeu -> événement de info.json qui la complète.
# Format : "id de l'œuvre dans jeu/data/musee.json": ("salleN de info.json", numéro de l'événement)
# Pour compléter une autre œuvre, ajoute simplement une ligne.
COMPLEMENTS = {
    # 01 · La révolution de poche (salle-1)
    "oeuvre-7": ("salle1", 2),            # Premier iPhone
    "oeuvre-8": ("salle1", 1),            # Coup de boule de Zidane
    "oeuvre-9": ("salle1", 7),            # Élection de Nicolas Sarkozy (vide dans info.json)
    "oeuvre-10": ("salle1", 8),           # Sortie de Ratatouille (vide dans info.json)
    "oeuvre-11": ("salle1", 6),           # Twitter (vide dans info.json)
    "oeuvre-13": ("salle1", 4),           # Ligne 2 du tramway
    "oeuvre-14": ("salle1", 5),           # Crise du CPE
    "oeuvre-15": ("salle1", 3),           # Mort de Saddam Hussein
    "oeuvre-19": ("salle2", 6),           # Gangnam Style
    # 02 · Le monde connecté (salle-ronde)
    "histoire-2015-2": ("salle3", 4),     # Accord de Paris
    "histoire-2016-3": ("salle3", 14),    # Pokémon GO
    "histoire-2017-4": ("salle3", 18),    # Console hybride (Nintendo Switch)
    "histoire-2019-5": ("salle3", 30),    # Première image d'un trou noir
    "histoire-2020-6": ("salle4", 4),     # Covid-19
    "histoire-2022-7": ("salle4", 9),     # James Webb
    "histoire-2022-8": ("salle4", 12),    # IA conversationnelle (ChatGPT)
    "histoire-2024-9": ("salle4", 17),    # JO de Paris
}

# Retire l'accroche du début ("Bienvenue sur Mars ! Veux-tu en savoir plus ?")
# pour garder seulement les faits : le guide est blasé, pas enthousiaste.
_ACCROCHE = re.compile(r"^.*?(?:Veux-tu|Souhaites-tu) en savoir plus \?\s*", re.S)


def _lire(chemin: Path):
    with open(chemin, encoding="utf-8") as f:
        return json.load(f)


_jeu = _lire(JEU / "data" / "musee.json")
_equipe = _lire(DOSSIER / "info.json") if (DOSSIER / "info.json").exists() else {}
_salles = {s["id"]: s for s in _jeu["salles"]}


def _message_ia(id_oeuvre: str):
    ref = COMPLEMENTS.get(id_oeuvre)
    if not ref:
        return None
    salle, numero = ref
    for e in _equipe.get(salle, {}).get("evenements", []):
        if e.get("numero") == numero and e.get("message_ia"):
            return _ACCROCHE.sub("", e["message_ia"]).strip()
    return None


def _texte_lieu(salle: dict) -> str:
    if salle.get("forme") == "couloir":
        depart = _salles.get(salle.get("entree"), {}).get("nom", "?")
        arrivee = _salles.get(salle.get("sortie"), {}).get("nom", "?")
        lignes = [f"lieu : couloir entre « {depart} » et « {arrivee} »"]
    else:
        lignes = [f"lieu : {salle['nom']}"]
    if salle.get("periode"):
        lignes.append(f"période : {salle['periode']}")
    if salle.get("intro"):
        lignes.append(f"ambiance : {salle['intro']}")

    oeuvres = [o for o in _jeu.get("oeuvres", []) if o.get("salle") == salle["id"]]
    if not oeuvres:
        lignes.append("(aucune œuvre ici)")
    for o in oeuvres:
        lignes.append("")
        lignes.append(f"œuvre : {o['titre']} ({o.get('annee', '?')})")
        auteur = o.get("auteur") or ""
        if auteur and auteur != "—" and not auteur.startswith(("Archives", "Transmission")):
            lignes.append(f"auteur : {auteur}")
        lignes.append(f"affiché sur la pancarte : {o.get('description') or '(rien)'}")
        lignes.append(f"message ia : {_message_ia(o['id']) or '(aucune information en plus)'}")
    return "\n".join(lignes)


info = {id_salle: _texte_lieu(s) for id_salle, s in _salles.items()}


if __name__ == "__main__":
    # py musee.py            -> affiche la salle-1
    # py musee.py mars       -> affiche la salle "mars"
    print(info[sys.argv[1] if len(sys.argv) > 1 else "salle-1"])
