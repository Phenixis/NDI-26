# 5 · IA qu'à demander 🙋 (Campus Saint-Denis)

## À envoyer

- Le lien du dépôt Git **public** (code du serveur MCP + README) : https://github.com/Phenixis/NDI-26
  (vérifier qu'il est public).
- L'URL de l'endpoint MCP s'il est en ligne (+ identifiants de test si besoin).
- Facultatif : une vidéo de 3 min maximum où une IA utilise le site (utile si le serveur dort au matin).

## État actuel : ❌ à construire

Rien n'existe encore côté MCP. Le serveur `copilote.py` a déjà tout ce qu'il faut à brancher :
les données du musée (`jeu/data/musee.json`, `musee.py`) et le guide Musk (`/question`).

## Proposition

Un endpoint `POST /mcp` (transport Streamable HTTP, JSON-RPC) ajouté à `copilote.py`, donc servi
par le même serveur, derrière Caddy en HTTPS : `https://ndi-26.maximeduhamel.com/mcp`.

| Tool | Type | Rôle |
|---|---|---|
| `lister_salles` | lecture | salles du parcours, dans l'ordre, avec période et nombre d'œuvres |
| `rechercher_oeuvres` | lecture | recherche par mot-clé, année ou salle |
| `consulter_oeuvre` | lecture | fiche complète + lien direct `?salle=` vers la salle |
| `demander_au_guide` | action (IA → IA) | pose une question à Musk dans une salle : une IA qui interroge le guide IA du musée |
| `laisser_une_transmission` | **écriture** | dépose un court message qui apparaît dans le jeu, comme une transmission brouillée dans les Archives interdites |

L'usage « drôle » : l'IA hante le musée. Ses messages apparaissent aux visiteurs comme des
transmissions venues du futur (et peuvent servir d'incohérences pour le défi 1).

Sécurité :
- écriture protégée par un jeton (`Authorization: Bearer …`, défini dans `.env`) ;
- confirmation obligatoire : un premier appel renvoie un aperçu, il faut rappeler avec `confirmer: true` ;
- entrées vérifiées (salle dans une liste fermée, 200 caractères maximum, pas de liens ni de HTML),
  limite d'écritures par minute, modération simple ;
- les textes du musée renvoyés à l'IA sont marqués comme données, pas comme instructions
  (protection contre l'injection de prompt).

## Section README à fournir (une fois fait)

```
## Serveur MCP

Endpoint : https://ndi-26.maximeduhamel.com/mcp (Streamable HTTP)

Claude Code :   claude mcp add --transport http doomed-world https://ndi-26.maximeduhamel.com/mcp
Claude Desktop / Cursor (JSON) :
  { "mcpServers": { "doomed-world": { "type": "http", "url": "https://ndi-26.maximeduhamel.com/mcp",
      "headers": { "Authorization": "Bearer <jeton-de-test>" } } } }
Test sans IA :  npx @modelcontextprotocol/inspector  → URL https://ndi-26.maximeduhamel.com/mcp

Exemples de demandes :
- « Quelles œuvres du musée parlent de Mars ? »
- « Demande au guide ce qu'il pense du clonage de personnalité. »
- « Laisse un message aux visiteurs des archives interdites. »
```
