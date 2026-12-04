# DOOMED WORLD — NDI 2026

Musée des mémoires en 3D dans le navigateur, avec un guide IA (Musk) servi par Ollama.

- `jeu/` : le jeu (Three.js, sans build). Documentation complète : [jeu/README.md](jeu/README.md).
- `copilote.py`, `agent.py`, `musee.py`, `info.json` : serveur du musée et du guide IA (bibliothèque standard de Python).
- `Dockerfile`, `compose.yaml`, `Caddyfile` : déploiement (musée + Caddy en HTTPS).

## Lancer en local

```sh
python3 copilote.py          # sert le jeu et le guide sur http://127.0.0.1:8000
cd jeu && npm test           # tests
```

## Déployer sur le serveur

```sh
cp .env.example .env         # puis renseigner DOMAINE
docker compose up -d --build
```

Crédits des images : [jeu/images/CREDITS.md](jeu/images/CREDITS.md).
