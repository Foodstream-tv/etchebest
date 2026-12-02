# FoodStream — Audit Analytics, Suivi de Conversion & Extraction VM

Ce document synthétise l'audit du code source et de la configuration Docker du
projet **FoodStream** pour le suivi de conversion de la landing page et
l'extraction des métriques utilisateurs du dossier projet.

---

## 1. Audit du tracking & des données existantes

### 1.1 Front-end & Landing page : aucun outil d'analytics installé

- **Outils tiers (GA4, Plausible, Umami, PostHog, Matomo) :** aucun n'est
  installé dans `front-web/package.json` ni dans `front-web/src/app/layout.tsx`.
- **Tracking maison / UTM / clics CTA :** absent partout dans `front-web/src/`.
- **Point critique sur l'entrée du site (`/`) :**
  - `front-web/src/app/page.tsx` effectue un `redirect("/signin")` côté serveur
    **sans transférer les paramètres d'URL**. Tout lien de campagne du type
    `https://foodstream.live/?utm_source=instagram` perd ses paramètres UTM dès
    la redirection.
  - La page d'arrivée réelle des visiteurs est `/signin`, rendue dans le layout
    `front-web/src/app/(auth)/layout.tsx` :
    - Colonne gauche (desktop) : `front-web/src/components/auth/AuthHero.tsx`,
      avec les 2 CTA principaux (`Découvrir` -> `/home` et `Devenir créateur` ->
      `/signup`).
    - Colonne droite : `front-web/src/app/(auth)/signin/page.tsx` (connexion
      e-mail, bouton Google OAuth, lien vers `/signup`).
- **Conformité RGPD :** `front-web/src/app/confidentialite/page.tsx` précise
  qu'aucun traceur non essentiel n'est activé sans consentement. Le composant
  `CookieConsentBanner.tsx` existe mais n'est pas monté dans `layout.tsx`. Un
  tracking **sans cookies ni IP** (cookieless) reste donc conforme sans bloquer
  la mesure.
- **Onboarding :** `front-web/src/app/(auth)/onboarding/page.tsx` enregistre les
  préférences culinaires uniquement dans le `localStorage` (`fs_onboarding:*`)
  et **pas en base de données**.

### 1.2 Schéma PostgreSQL (GORM) & API `analytics.foodstream.live/statistics`

Les tables créées par `AutoMigrate` dans `backend/cmd/server/main.go` sont :

| Table Postgres | Modèle Go | Métriques réellement stockées | Limites constatées |
| :--- | :--- | :--- | :--- |
| `users` | `internal/modules/user/model.go` | `created_at`, `role` (`USER`/`ADMIN`), `is_account_verified`, `is_email_verified`, `o_auth_provider` (`google` vs `NULL` = e-mail), `is_verified`, `is_featured_chef`, `is_banned`, `banned_until`, `follower_count`, `followers_id_s`, `following_id_s` | Aucune colonne UTM/referrer/canal d'acquisition. De plus, `total_lives`, `total_views` et `last_live_at` ne sont jamais mis à jour par le backend (restent à `0` / `NULL`). |
| `lives` | `internal/modules/live/model.go` | `user_id`, `room_id`, `status` (`draft`, `scheduled`, `live`, `ended`), `created_at`, `scheduled_at`, `started_at`, `ended_at`, `has_replay`, `replay_disabled`, `replay_removed_at` | `view_count`, `like_count`, `replay_views` et `search_count` ne sont jamais incrémentés par le backend (restent à `0`). |
| `recording_consents` | `internal/modules/live/consent.go` | `room_id`, `user_id`, `consented_at` (chaque co-streamer ayant réservé/rejoint un live enregistré) | Uniquement pour les lives enregistrés. |
| `chats` | `internal/modules/chat/model.go` | `user_id`, `room_id`, `created_at` | Messages de chat uniquement. |
| `activities` | `internal/modules/activity/model.go` | `actor_id`, `user_id`, `type` (`follow`), `created_at` | Uniquement les follows. |
| `rooms` | `internal/modules/room/model.go` | `id`, `host`, `participants`, `viewers` | Éphémère : supprimée dès la fin du live (`DeleteRoomById`). |
| `admin_audit_logs` | `internal/modules/audit/audit.go` | `actor_id`, `method`, `route`, `status`, `created_at` | Uniquement les actions d'administration. |

**Fonctionnement de `analytics.foodstream.live/statistics` :**

- La page `analytics/app/statistics/page.tsx` n'appelle que 2 endpoints :
  `GET /api/admin/users` et `GET /api/rooms`.
- Elle n'interroge pas `lives`, `chats`, `recording_consents` ni `activities`.
  Comme `users.total_lives`, `users.total_views` et `users.last_live_at` ne sont
  pas mis à jour par le backend Go, ces KPI y apparaissent à `0` alors que les
  sessions réelles sont bien présentes dans `lives`, `chats` et
  `recording_consents`.

---

## 2. Commandes prêtes à l'emploi pour la VM (Docker)

Configuration issue de `deploy/docker-compose.vm.yml` :

- **PostgreSQL :** service `postgres`, conteneur `db-foodstream`, utilisateur
  `root` (`${POSTGRES_USER}`), base `foodstream` (`${POSTGRES_DB}`).
- **Nginx :** service `nginx`, conteneur `nginx-https` (logs d'accès sur
  `stdout` via `docker logs`, incluant les URLs avec `?utm_...` et le
  `Referer`).

### 2.1 Extraction complète des métriques DB (sans aucune PII)

Les requêtes ci-dessous n'affichent **aucune donnée personnelle sensible** (pas
d'e-mail, pas de mot de passe, pas de nom/pseudo, pas de téléphone, pas d'IP).

À copier-coller directement sur la VM :

```bash
docker exec -i db-foodstream psql -U root -d foodstream <<'SQL'
\echo '=== 1. SYNTHESE GLOBALE DES COMPTES (PAR ROLE, STATUT ET METHODE D''AUTH) ==='
SELECT
  role,
  COALESCE(o_auth_provider, 'email_password') AS auth_method,
  COUNT(*) AS total_users,
  COUNT(*) FILTER (WHERE is_account_verified) AS verified_accounts,
  COUNT(*) FILTER (WHERE NOT is_account_verified) AS unverified_accounts,
  COUNT(*) FILTER (WHERE is_verified) AS badge_verified,
  COUNT(*) FILTER (WHERE is_featured_chef) AS featured_chefs,
  COUNT(*) FILTER (WHERE is_banned AND (banned_until IS NULL OR banned_until > NOW())) AS active_bans
FROM users
GROUP BY role, COALESCE(o_auth_provider, 'email_password')
ORDER BY role, auth_method;

\echo ''
\echo '=== 2. INSCRITS PAR SEMAINE (ISO) ==='
SELECT
  TO_CHAR(DATE_TRUNC('week', created_at), 'YYYY-MM-DD') AS week_start,
  COUNT(*) AS signups,
  COUNT(*) FILTER (WHERE is_account_verified) AS verified,
  COUNT(*) FILTER (WHERE o_auth_provider = 'google') AS via_google,
  COUNT(*) FILTER (WHERE o_auth_provider IS NULL) AS via_email,
  SUM(COUNT(*)) OVER (ORDER BY DATE_TRUNC('week', created_at)) AS cumulative_users
FROM users
GROUP BY DATE_TRUNC('week', created_at)
ORDER BY week_start;

\echo ''
\echo '=== 3. INSCRITS PAR JOUR ==='
SELECT
  TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS signup_day,
  COUNT(*) AS signups,
  COUNT(*) FILTER (WHERE is_account_verified) AS verified,
  COUNT(*) FILTER (WHERE role = 'ADMIN') AS admins,
  COUNT(*) FILTER (WHERE o_auth_provider = 'google') AS via_google
FROM users
GROUP BY DATE_TRUNC('day', created_at)
ORDER BY signup_day;

\echo ''
\echo '=== 4. FUNNEL D''ACTIVATION (PREMIERE ACTION UTILISATEUR EN DB) ==='
WITH user_actions AS (
  SELECT
    u.id,
    u.created_at AS signup_at,
    u.is_account_verified,
    MIN(l.created_at) AS first_live_at,
    MIN(rc.consented_at) AS first_costream_at,
    MIN(c.created_at) AS first_chat_at,
    MIN(a.created_at) AS first_follow_at
  FROM users u
  LEFT JOIN lives l ON l.user_id = u.id
  LEFT JOIN recording_consents rc ON rc.user_id = u.id
  LEFT JOIN chats c ON c.user_id = u.id
  LEFT JOIN activities a ON a.actor_id = u.id
  GROUP BY u.id, u.created_at, u.is_account_verified
)
SELECT
  COUNT(*) AS total_registered,
  COUNT(*) FILTER (WHERE is_account_verified) AS verified_email_or_oauth,
  COUNT(*) FILTER (WHERE first_live_at IS NOT NULL) AS hosted_at_least_1_live,
  COUNT(*) FILTER (WHERE first_costream_at IS NOT NULL) AS costreamed_at_least_1_live,
  COUNT(*) FILTER (WHERE first_chat_at IS NOT NULL) AS sent_at_least_1_chat,
  COUNT(*) FILTER (WHERE first_follow_at IS NOT NULL) AS followed_at_least_1_user,
  COUNT(*) FILTER (
    WHERE first_live_at IS NOT NULL
       OR first_costream_at IS NOT NULL
       OR first_chat_at IS NOT NULL
       OR first_follow_at IS NOT NULL
  ) AS activated_any_action
FROM user_actions;

\echo ''
\echo '=== 5. DETAIL DES PREMIERES ACTIONS PAR UTILISATEUR (ANONYMISE) ==='
WITH events AS (
  SELECT user_id, created_at AS action_at, 'create_live' AS action_type FROM lives
  UNION ALL
  SELECT user_id, consented_at AS action_at, 'join_costream' AS action_type FROM recording_consents
  UNION ALL
  SELECT user_id, created_at AS action_at, 'send_chat' AS action_type FROM chats
  UNION ALL
  SELECT actor_id AS user_id, created_at AS action_at, 'follow' AS action_type FROM activities
),
first_event AS (
  SELECT DISTINCT ON (user_id) user_id, action_type, action_at
  FROM events
  ORDER BY user_id, action_at ASC
)
SELECT
  COALESCE(fe.action_type, 'no_action_yet') AS first_action,
  COUNT(*) AS users_count,
  ROUND(AVG(EXTRACT(EPOCH FROM (fe.action_at - u.created_at)) / 60.0)::numeric, 1) AS avg_minutes_after_signup
FROM users u
LEFT JOIN first_event fe ON fe.user_id = u.id
GROUP BY COALESCE(fe.action_type, 'no_action_yet')
ORDER BY users_count DESC;

\echo ''
\echo '=== 6. ACTIVITE LIVES & REPLAYS ==='
SELECT
  status,
  COUNT(*) AS total_lives,
  COUNT(DISTINCT user_id) AS unique_hosts,
  COUNT(*) FILTER (WHERE has_replay) AS with_replay,
  ROUND(AVG(EXTRACT(EPOCH FROM (ended_at - started_at)) / 60.0) FILTER (WHERE started_at IS NOT NULL AND ended_at IS NOT NULL)::numeric, 1) AS avg_duration_min
FROM lives
GROUP BY status
ORDER BY total_lives DESC;
SQL
```

Variante `docker compose` (depuis la racine `~/etchebest`) :

```bash
docker compose --project-directory . -f deploy/docker-compose.vm.yml exec -T postgres psql -U root -d foodstream <<'SQL'
-- (même bloc SQL que ci-dessus)
SQL
```

### 2.2 Visites, UTM et referrers dans les logs Nginx (sans IP)

Comme aucune visite ni aucun paramètre UTM n'est stocké en DB, la seule source
historique existante sur la VM correspond aux logs d'accès de `nginx-https` :

```bash
# 1. Pages vues sur les routes d'entrée (/, /signin, /signup, /home) — agrégé, sans IP
docker logs nginx-https 2>&1 \
  | awk -F'"' '$2 ~ /^GET (\/|\/signin|\/signup|\/home)(\?| ) HTTP/ { split($2, r, " "); split(r[2], p, "?"); print p[1] }' \
  | sort | uniq -c | sort -rn

# 2. Paramètres UTM déjà reçus dans les requêtes Nginx
docker logs nginx-https 2>&1 \
  | grep -oE 'utm_[a-z]+=[^&" ]+' \
  | sort | uniq -c | sort -rn

# 3. Referrers externes (hors foodstream.live)
docker logs nginx-https 2>&1 \
  | awk -F'"' '$4 != "-" && $4 !~ /foodstream\.live/ && $4 != "" { print $4 }' \
  | sort | uniq -c | sort -rn | head -n 20
```

---

## 3. Code minimal pour tracer la landing page, les UTM et les CTA

Voici les 3 étapes minimales pour mesurer les pages vues, les paramètres UTM
(`utm_source`) et les clics CTA sans cookies ni données personnelles.

### 3.1 Préserver les paramètres UTM sur la redirection `/` -> `/signin`

Fichier à modifier : `front-web/src/app/page.tsx`

```tsx
import { redirect } from "next/navigation";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function Home({ searchParams }: Props) {
  const sp = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(sp)) {
    if (typeof value === "string") query.set(key, value);
    else if (Array.isArray(value) && value[0]) query.set(key, value[0]);
  }

  const qs = query.toString();
  redirect(qs ? `/signin?${qs}` : "/signin");
}
```

### 3.2 Ajouter l'endpoint de collecte et le helper client (cookieless)

1. Nouveau fichier `front-web/src/app/track/route.ts` (endpoint `/track` hors
   `/api/` pour ne pas être intercepté par le proxy Nginx vers le backend Go ;
   journalisation JSON sur `stdout` du conteneur `frontend-foodstream`, sans IP
   ni cookie) :

```ts
import { NextResponse } from "next/server";

const ALLOWED_EVENTS = new Set(["page_view", "cta_click"]);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    if (!body || !ALLOWED_EVENTS.has(body.event)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    console.log(
      JSON.stringify({
        type: "analytics",
        ts: new Date().toISOString(),
        event: String(body.event),
        path: String(body.path ?? "").slice(0, 120),
        cta: body.cta ? String(body.cta).slice(0, 60) : undefined,
        utm_source: body.utm_source ? String(body.utm_source).slice(0, 60) : "direct",
        utm_medium: body.utm_medium ? String(body.utm_medium).slice(0, 60) : undefined,
        utm_campaign: body.utm_campaign ? String(body.utm_campaign).slice(0, 60) : undefined,
      })
    );

    return new NextResponse(null, { status: 204 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
```

2. Nouveau fichier `front-web/src/lib/analytics.ts` (capture des UTM en
   `sessionStorage` + envoi non bloquant via `navigator.sendBeacon`) :

```ts
"use client";

const UTM_KEY = "fs_utm";

export type UtmParams = {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
};

export function captureUtmParams(): UtmParams {
  if (typeof window === "undefined") return {};
  const params = new URLSearchParams(window.location.search);
  const fromUrl: UtmParams = {
    utm_source: params.get("utm_source") || undefined,
    utm_medium: params.get("utm_medium") || undefined,
    utm_campaign: params.get("utm_campaign") || undefined,
  };

  if (fromUrl.utm_source || fromUrl.utm_medium || fromUrl.utm_campaign) {
    try {
      sessionStorage.setItem(UTM_KEY, JSON.stringify(fromUrl));
    } catch {}
    return fromUrl;
  }

  try {
    const saved = sessionStorage.getItem(UTM_KEY);
    return saved ? (JSON.parse(saved) as UtmParams) : {};
  } catch {
    return {};
  }
}

export function trackEvent(event: "page_view" | "cta_click", extra?: { cta?: string }) {
  if (typeof window === "undefined") return;
  const payload = JSON.stringify({
    event,
    path: window.location.pathname,
    ...captureUtmParams(),
    ...extra,
  });

  if (navigator.sendBeacon) {
    navigator.sendBeacon("/track", new Blob([payload], { type: "application/json" }));
    return;
  }
  void fetch("/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  });
}
```

### 3.3 Brancher les événements dans la landing (`AuthHero.tsx`)

Fichier à modifier : `front-web/src/components/auth/AuthHero.tsx`

```tsx
import { trackEvent } from "@/lib/analytics";

// 1. Dans AuthHero(), tracer la page vue + utm_source :
useEffect(() => {
  trackEvent("page_view");
}, [pathname]);

// 2. Sur les deux boutons CTA principaux :
<Link
  href="/home"
  onClick={() => trackEvent("cta_click", { cta: "hero_discover" })}
  className="rounded-2xl bg-[#ff7a1a] px-7 py-4 text-lg font-semibold text-[#1a0f05] shadow-[0_10px_30px_rgba(255,122,26,0.25)] transition hover:bg-[#ff8d3a]"
>
  {t("authHero.cta.discover")}
</Link>

{pathname !== "/signup" ? (
  <Link
    href="/signup"
    onClick={() => trackEvent("cta_click", { cta: "hero_signup_creator" })}
    className="rounded-2xl border border-black/20 px-7 py-4 text-lg font-semibold text-[#1f1711] transition hover:bg-black/5 dark:border-white/25 dark:text-[#f5ede0] dark:hover:bg-white/10"
  >
    {t("authHero.cta.creator")}
  </Link>
) : null}
```

Pour couvrir également les visiteurs mobile (où `AuthHero` est masqué en
`hidden lg:flex`), appeler `trackEvent("page_view")` dans
`front-web/src/app/(auth)/signin/page.tsx` (ou dans un petit composant client
monté dans `front-web/src/app/(auth)/layout.tsx`).

### 3.4 Extraction des événements sur la VM après déploiement

```bash
docker logs frontend-foodstream 2>&1 | grep '"type":"analytics"'
```

> **Alternative clé en main :** il est également possible d'ajouter le script
> cookieless **Umami** ou **Plausible** dans `front-web/src/app/layout.tsx` avec
> l'attribut `data-umami-event` sur les CTA de `AuthHero.tsx`, tout en gardant
> impérativement l'étape 3.1 (`front-web/src/app/page.tsx`) pour conserver les
> paramètres `utm_source`.
