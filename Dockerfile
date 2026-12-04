# Serveur du musée (jeu + guide Musk). Aucune dépendance : bibliothèque standard de Python.
# Il parle à l'Ollama de la machine hôte : lancer avec le réseau de l'hôte (voir compose.yaml).
FROM python:3.12-slim

WORKDIR /app
COPY agent.py copilote.py musee.py info.json ./
COPY jeu ./jeu

ENV PYTHONUNBUFFERED=1 \
    NDI_HOTE=127.0.0.1 \
    NDI_PORT=8000 \
    NDI_NAVIGATEUR=0 \
    OLLAMA_URL=http://127.0.0.1:11434

USER nobody
CMD ["python", "copilote.py"]
