"""Serveur du musée : sert le jeu (dossier jeu/) et fait parler Musk.

À lancer sur la machine qui héberge Ollama (andromeda) : python3 copilote.py
En mode "rapide", seule la bibliothèque standard de Python est nécessaire.

Variables d'environnement (toutes facultatives) :
  NDI_HOTE        adresse d'écoute       (défaut 127.0.0.1 ; 0.0.0.0 = tout le réseau)
  NDI_PORT        port                   (défaut 8000)
  NDI_MODE        "rapide" ou "crewai"   (défaut rapide)
  NDI_NAVIGATEUR  1 / 0 : ouvrir ou non le navigateur au démarrage
  OLLAMA_URL, NDI_MODELE : voir agent.py
"""
import json
import os
import re
import secrets
import sys
import threading
import time
import urllib.request
import webbrowser
from http.cookies import CookieError, SimpleCookie
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import unquote, urlsplit

from agent import copilote as agent_crewai, ROLE, GOAL, BACKSTORY, OLLAMA_URL, MODELE
from musee import info

# ─── RÉGLAGES ────────────────────────────────────────────────────────────────
# "rapide" : appel direct d'Ollama, réponse diffusée mot à mot et salle gardée
#            en cache par Ollama (beaucoup plus rapide sur un serveur sans GPU).
# "crewai" : passe par CrewAI (plus lent, réponse d'un seul bloc).
MODE = os.environ.get("NDI_MODE", "rapide")

HOTE = os.environ.get("NDI_HOTE", "127.0.0.1")
PORT = int(os.environ.get("NDI_PORT", "8000"))
NB_ECHANGES_MEMOIRE = 4
DUREE_CONVERSATION = 3600   # secondes d'inactivité avant d'oublier un visiteur
MAX_VISITEURS = 2000        # au-delà, on oublie les conversations les plus anciennes
OPTIONS_OLLAMA = {
    "temperature": 0.2,
    "num_predict": 160,   # 1 à 3 phrases : inutile de générer plus
    "num_ctx": 4096,      # personnalité + salle + historique tiennent sans être tronqués
}
GARDER_EN_MEMOIRE = "30m"   # le modèle reste chargé entre deux questions
JEU = (Path(__file__).parent / "jeu").resolve()   # seul ce dossier est visible par le navigateur

TYPES_FICHIERS = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".svg": "image/svg+xml",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
}

# Une conversation par visiteur (reconnu par un cookie), vidée quand il change de lieu
conversations = {}   # id du visiteur -> {"salle": ..., "historique": [...], "vu": ...}
verrou_conversations = threading.Lock()
verrou = threading.Lock()   # une seule génération à la fois (le serveur n'a pas de GPU)
questions_en_cours = 0      # questions en train d'être traitées ou en attente du verrou
_ID_VISITEUR = re.compile(r"[A-Za-z0-9-]{16,64}")

# Filet de sécurité : retire les emojis si le modèle en met quand même
_EMOJIS = re.compile("[\U0001F000-\U0001FAFF☀-➿️‍]")
_http = urllib.request.build_opener(urllib.request.ProxyHandler({}))


# ─── MODE RAPIDE : Ollama en direct ──────────────────────────────────────────

def message_systeme(salle: str) -> str:
    """Toujours identique pour une même salle : Ollama le garde en cache."""
    return (
        f"Tu es {ROLE}.\n{BACKSTORY.strip()}\n"
        f"Ton objectif : {GOAL}\n\n"
        "LIEU OÙ SE TROUVE LE VISITEUR (secret, ne le récite pas) :\n"
        f"{info[salle]}\n\n"
        "Réponds en 1 à 3 phrases, en français, ton blasé, sans emojis, "
        "uniquement sur ce lieu, sans rien inventer."
    )


def appel_ollama(messages: list, flux: bool, options: dict = OPTIONS_OLLAMA):
    corps = json.dumps({
        "model": MODELE,
        "messages": messages,
        "stream": flux,
        "keep_alive": GARDER_EN_MEMOIRE,
        "options": options,
    }).encode("utf-8")
    requete = urllib.request.Request(OLLAMA_URL + "/api/chat", data=corps,
                                     headers={"Content-Type": "application/json"})
    return _http.open(requete, timeout=300)


def generer_rapide(salle: str, question: str, historique: list):
    """Renvoie la réponse morceau par morceau."""
    messages = [{"role": "system", "content": message_systeme(salle)}]
    for q, r in historique[-NB_ECHANGES_MEMOIRE:]:
        messages += [{"role": "user", "content": q}, {"role": "assistant", "content": r}]
    messages.append({"role": "user", "content": question})
    with appel_ollama(messages, flux=True) as reponse:
        for ligne in reponse:
            if not ligne.strip():
                continue
            morceau = json.loads(ligne)
            if morceau.get("error"):
                raise RuntimeError(morceau["error"])
            texte = _EMOJIS.sub("", morceau.get("message", {}).get("content", ""))
            if texte:
                yield texte
            if morceau.get("done"):
                break


def prechauffer(salle: str):
    """Fait lire la salle au modèle à l'avance (en arrière-plan, si rien d'autre ne tourne)."""
    if MODE != "rapide" or not verrou.acquire(blocking=False):
        return
    try:
        options = dict(OPTIONS_OLLAMA, num_predict=1)
        messages = [{"role": "system", "content": message_systeme(salle)},
                    {"role": "user", "content": "."}]
        with appel_ollama(messages, flux=False, options=options) as r:
            r.read()
        print(f"[{salle}] salle prechauffee", flush=True)
    except Exception as e:
        print(f"[{salle}] prechauffage impossible : {e}", flush=True)
    finally:
        verrou.release()


def charger_modele():
    """Au démarrage : charge le modèle en mémoire pour que la 1re question ne l'attende pas."""
    try:
        corps = json.dumps({"model": MODELE, "keep_alive": GARDER_EN_MEMOIRE}).encode("utf-8")
        requete = urllib.request.Request(OLLAMA_URL + "/api/generate", data=corps,
                                         headers={"Content-Type": "application/json"})
        with _http.open(requete, timeout=300) as r:
            r.read()
        print("Modele charge en memoire.", flush=True)
    except Exception as e:
        print(f"[!] Chargement du modele impossible : {e}", flush=True)


# ─── MODE CREWAI ─────────────────────────────────────────────────────────────

def formater_historique(historique: list) -> str:
    if not historique:
        return "(début de la conversation)"
    return "\n".join(f"Visiteur : {q}\nGuide : {r}"
                     for q, r in historique[-NB_ECHANGES_MEMOIRE:])


def generer_crewai(salle: str, question: str, historique: list):
    from crewai import Task, Crew, Process   # chargé seulement dans ce mode
    copilote = agent_crewai()
    task_copilote = Task(
        description="""
        Lieu où se trouve le visiteur (secret, ne le récite pas) :
        {info_salle}

        Conversation précédente :
        {historique}

        Réponds au visiteur en suivant ta personnalité et tes règles :
        blasé, court, sans emojis, uniquement sur ce lieu,
        toutes les informations utiles mais rien de plus, sans rien inventer.

        Question du visiteur : {question}
        """,
        expected_output="""
        La réplique du guide : 1 à 3 phrases en français, ton blasé, sans emojis.
        """,
        agent=copilote,
    )
    equipage = Crew(agents=[copilote], tasks=[task_copilote],
                    process=Process.sequential, verbose=False)
    resultat = equipage.kickoff(inputs={
        "question": question,
        "info_salle": info[salle],
        "historique": formater_historique(historique),
    })
    yield _EMOJIS.sub("", resultat.raw).strip()


# ─── RÉPONSE ─────────────────────────────────────────────────────────────────

def conversation(visiteur: str) -> dict:
    """La conversation de ce visiteur (créée si besoin). Oublie les visiteurs partis."""
    maintenant = time.monotonic()
    with verrou_conversations:
        for v in [v for v, c in conversations.items()
                  if maintenant - c["vu"] > DUREE_CONVERSATION]:
            del conversations[v]
        if visiteur not in conversations and len(conversations) >= MAX_VISITEURS:
            del conversations[min(conversations, key=lambda v: conversations[v]["vu"])]
        c = conversations.setdefault(visiteur, {"salle": None, "historique": []})
        c["vu"] = maintenant
        return c


def repondre(visiteur: str, salle: str, question: str):
    """Génère la réponse morceau par morceau et la garde dans la conversation du visiteur."""
    with verrou:
        memoire = conversation(visiteur)
        if salle != memoire["salle"]:          # nouveau lieu -> on oublie tout
            memoire["salle"] = salle
            memoire["historique"].clear()
        generer = generer_rapide if MODE == "rapide" else generer_crewai
        morceaux = []
        for morceau in generer(salle, question, memoire["historique"]):
            morceaux.append(morceau)
            yield morceau
        reponse = "".join(morceaux).strip()
        memoire["historique"].append((question, reponse))
        del memoire["historique"][:-NB_ECHANGES_MEMOIRE]


# ─── SERVEUR ─────────────────────────────────────────────────────────────────
#   GET  /...          -> les fichiers du jeu (dossier jeu/ uniquement)
#   POST /question     {"salle": "salle-1", "question": "..."}
#                      -> lignes JSON : [{"attente": n}] {"t": "morceau"} ... puis {"fin": true, "reponse": "..."}
#   POST /prechauffer  {"salle": "salle-1"} -> 202 (préparation en arrière-plan)
#
# Chaque navigateur reçoit un cookie "visiteur" (identifiant aléatoire) à sa première
# visite : il le renvoie tout seul à chaque question, ce qui sépare les conversations.
# Si le jeu est servi depuis un autre site (cookie bloqué), il peut aussi envoyer
# "visiteur": "<identifiant>" dans le JSON de /question.

class Serveur(BaseHTTPRequestHandler):
    visiteur = None
    nouveau_visiteur = False

    def _identifier(self):
        try:
            cookie = SimpleCookie(self.headers.get("Cookie", ""))
        except CookieError:
            cookie = SimpleCookie()
        morceau = cookie.get("visiteur")
        if morceau and _ID_VISITEUR.fullmatch(morceau.value):
            self.visiteur, self.nouveau_visiteur = morceau.value, False
        else:
            self.visiteur, self.nouveau_visiteur = secrets.token_hex(16), True

    def _entetes(self, code, type_contenu, longueur=None):
        self.send_response(code)
        if self.nouveau_visiteur:
            self.send_header("Set-Cookie", f"visiteur={self.visiteur}; Path=/; "
                                           "Max-Age=2592000; HttpOnly; SameSite=Lax")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Content-Type", type_contenu)
        self.send_header("Cache-Control", "no-store")
        if longueur is not None:
            self.send_header("Content-Length", str(longueur))
        self.end_headers()

    def _envoyer(self, code, donnees=None):
        corps = json.dumps(donnees, ensure_ascii=False).encode("utf-8") if donnees else b""
        self._entetes(code, "application/json; charset=utf-8", len(corps))
        self.wfile.write(corps)

    def _ligne(self, donnees):
        self.wfile.write((json.dumps(donnees, ensure_ascii=False) + "\n").encode("utf-8"))
        self.wfile.flush()

    def _lire_json(self):
        taille = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(taille))

    def do_OPTIONS(self):   # le navigateur demande la permission avant le POST
        self._envoyer(204)

    def do_GET(self):
        self._identifier()
        chemin = unquote(urlsplit(self.path).path)
        if chemin.endswith("/"):
            chemin += "index.html"
        fichier = (JEU / chemin.lstrip("/")).resolve()
        type_fichier = TYPES_FICHIERS.get(fichier.suffix.lower())
        if not fichier.is_relative_to(JEU) or type_fichier is None or not fichier.is_file():
            return self._envoyer(404, {"erreur": "fichier introuvable"})
        corps = fichier.read_bytes()
        self._entetes(200, type_fichier, len(corps))
        self.wfile.write(corps)

    def do_POST(self):
        self._identifier()
        route = urlsplit(self.path).path
        try:
            donnees = self._lire_json()
            salle = str(donnees["salle"]).strip()
        except (ValueError, KeyError, TypeError):
            return self._envoyer(400, {"erreur": 'attendu : {"salle": "salle-1", ...}'})
        if salle not in info:
            return self._envoyer(400, {"erreur": f"lieu inconnu : {salle}"})

        if route == "/prechauffer":
            threading.Thread(target=prechauffer, args=(salle,), daemon=True).start()
            return self._envoyer(202, {"ok": True})
        if route != "/question":
            return self._envoyer(404, {"erreur": "route inconnue"})

        question = str(donnees.get("question", "")).strip()[:500]
        if not question:
            return self._envoyer(400, {"erreur": "question vide"})
        visiteur = self.visiteur
        envoye = donnees.get("visiteur")
        if self.nouveau_visiteur and isinstance(envoye, str) and _ID_VISITEUR.fullmatch(envoye):
            visiteur = envoye   # pas de cookie : identifiant fourni par le jeu

        print(f"\n[{salle}] ({visiteur[:6]}) Question : {question}", flush=True)
        global questions_en_cours
        with verrou_conversations:
            devant = questions_en_cours
            questions_en_cours += 1
        self._entetes(200, "application/x-ndjson; charset=utf-8")
        morceaux = []
        generation = repondre(visiteur, salle, question)
        try:
            if devant:
                self._ligne({"attente": devant})   # le jeu affiche « répond à un autre visiteur »
            for morceau in generation:
                morceaux.append(morceau)
                self._ligne({"t": morceau})
            reponse = "".join(morceaux).strip()
            self._ligne({"fin": True, "salle": salle, "reponse": reponse})
            print(f"[{salle}] ({visiteur[:6]}) Reponse : {reponse}", flush=True)
        except (BrokenPipeError, ConnectionResetError):
            print(f"[{salle}] Le navigateur a coupe la connexion.", flush=True)
        except Exception as e:
            print(f"[{salle}] Erreur : {e}", flush=True)
            try:
                self._ligne({"erreur": str(e)})
            except OSError:
                pass
        finally:
            generation.close()   # libère le modèle même si la réponse a été coupée
            with verrou_conversations:
                questions_en_cours -= 1

    def log_message(self, *args):
        pass


def ollama_joignable() -> bool:
    try:
        with _http.open(OLLAMA_URL + "/api/tags", timeout=5):
            return True
    except OSError:
        return False


def ouvrir_navigateur() -> bool:
    """Seulement sur un poste avec écran (pas sur un serveur ni dans Docker)."""
    choix = os.environ.get("NDI_NAVIGATEUR")
    if choix is not None:
        return choix == "1"
    return sys.platform in ("win32", "darwin") or bool(
        os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY"))


if __name__ == "__main__":
    print(f"Mode : {MODE} · modele : {MODELE} · Ollama : {OLLAMA_URL}")
    if ollama_joignable():
        print("Ollama est joignable.", flush=True)
        if MODE == "rapide":
            threading.Thread(target=charger_modele, daemon=True).start()
    else:
        # Le jeu reste jouable ; Musk répondra dès qu'Ollama sera lancé.
        print(f"[!] Ollama ne repond pas sur {OLLAMA_URL} (ollama serve ? OLLAMA_URL ?)",
              flush=True)

    adresse = f"http://127.0.0.1:{PORT}/"
    serveur = ThreadingHTTPServer((HOTE, PORT), Serveur)
    print(f"\nJeu et guide prets : {adresse}  (ecoute sur {HOTE}:{PORT}, Ctrl+C pour arreter)")
    print("Dans le jeu : T parler a Musk · J mini-jeux · M son.", flush=True)
    if ouvrir_navigateur():
        webbrowser.open(adresse)
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nAu revoir !")
