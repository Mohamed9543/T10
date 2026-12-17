# À main levée — sondages en direct avec Redis

TP 10 – Partie 2 (Atelier NoSQL, ISET Bizerte). Application Next.js dont **toutes les données vivent dans Redis**.

## Lancer en local

Prérequis : Node.js 20+ et Docker Desktop.

```bash
docker compose up -d      # Redis 7 sur localhost:6379 (persistance AOF)
npm install
npm run dev               # http://localhost:3000
```

Pour la démo en classe, les téléphones doivent être sur le même Wi-Fi que le PC. Le QR code affiché encode automatiquement l’IP locale du PC (par ex. `http://192.168.1.20:3000/p/K7M2Q`). Variable optionnelle : `PUBLIC_URL` pour forcer l’adresse (tunnel, etc.).

Sans Docker : n’importe quel Redis ≥ 7 fait l’affaire. Avec WSL (Ubuntu, `redis-server` installé), gardez ce terminal ouvert pendant la démo : WSL s’arrête dès qu’aucun processus ne le maintient en vie.

```powershell
wsl -d Ubuntu -u root -- redis-server --appendonly yes --dir /var/lib/redis
```

Pour la démo, préférez le mode production (premier chargement bien plus rapide qu’en `dev`) : `npm run build` puis `npm start`.

Pour un Redis distant (Redis Cloud…), indiquez son adresse dans `.env.local` :

```
REDIS_URL=redis://localhost:6379
```

## Parcours

| Écran | URL | Rôle |
|---|---|---|
| Accueil | `/` | Rejoindre par code, sondages actifs (`polls:trending`) |
| Création | `/nouveau` | Question, 2 à 6 réponses, durée (= TTL) |
| Vote | `/p/CODE` | Vue mobile, un vote par navigateur |
| Direct | `/p/CODE/live` | Vidéoprojecteur : résultats en carreaux, QR code, **inspecteur Redis** |

## Schéma Redis

Voir [`src/lib/keys.ts`](src/lib/keys.ts) ; la logique est dans [`src/lib/polls.ts`](src/lib/polls.ts).

| Clé | Type | Usage |
|---|---|---|
| `poll:{CODE}` | Hash | question, options, dates, total |
| `poll:{CODE}:open` | String + TTL | existe tant que le vote est ouvert |
| `poll:{CODE}:votes` | Sorted Set | votes par réponse, classement |
| `poll:{CODE}:voters` | Set | un vote par personne |
| `poll:{CODE}:events` | Stream | journal d’activité |
| `poll:{CODE}:live` | Pub/Sub | diffusion temps réel (SSE) |
| `polls:trending` / `polls:recent` | Sorted Set | listes globales |
| `ratelimit:create:<ip>` | String (INCR) | anti-abus |

Le vote est un **script Lua atomique** : `EXISTS open → SADD voters → ZINCRBY votes → HINCRBY total → XADD events`. Le serveur publie ensuite le nouvel état avec `PUBLISH`.

## API

| Méthode | Route | |
|---|---|---|
| `GET` | `/api/polls` | sondages actifs |
| `POST` | `/api/polls` | créer `{question, options[], durationMin}` |
| `GET` | `/api/polls/:code` | état complet |
| `POST` | `/api/polls/:code/vote` | voter `{option}` |
| `POST` | `/api/polls/:code/close` | clore (créateur uniquement, cookie httpOnly) |
| `GET` | `/api/polls/:code/stream` | Server-Sent Events (Redis `SUBSCRIBE`) |

Toutes les entrées sont validées avec zod. Les erreurs sont centralisées dans `src/lib/api.ts` : la route renvoie 503 avec un message clair si Redis est arrêté.

## Explorer les données pendant la démo

```bash
docker exec -it a-main-levee-redis redis-cli
> KEYS poll:*
> HGETALL poll:{K7M2Q}
> ZREVRANGE poll:{K7M2Q}:votes 0 -1 WITHSCORES
> TTL poll:{K7M2Q}:open
> XRANGE poll:{K7M2Q}:events - +
> SUBSCRIBE poll:{K7M2Q}:live
```
