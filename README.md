# Notion Discord Notifications

Surveille automatiquement les modifications d'une base de données Notion et envoie les changements avec contexte sur Discord. Les ajouts apparaissent en ✅ et les suppressions en 🚫.

Automatically monitors changes in a Notion database and sends contextualized diffs to Discord. Shows ✅ for additions and 🚫 for deletions.

---

## 🇫🇷 Installation & Configuration

### Prérequis

- Un compte Notion avec une base de données (table)
- Un webhook Discord (créé dans les paramètres du canal)
- Node.js (pour utilisation locale) OU GitHub Actions uniquement
- Un repository GitHub avec les Actions activées (pour automatisation)

### 1. Créer une intégration Notion

1. Rendez-vous sur [www.notion.com/my-integrations](https://www.notion.com/my-integrations)
2. Cliquez sur "Nouvelle intégration"
3. Donnez un nom à votre intégration
4. Copiez le **token secret** (commence par "secret_...")
5. Dans Notion, ouvrez votre base de données
6. Cliquez sur "..." (menu) > "Ajouter des connexions" > sélectionnez votre intégration

### 2. Récupérer l'ID de la base de données

1. Ouvrez votre base de données Notion dans le navigateur
2. L'URL ressemble à : `https://www.notion.so/monespace/abcd1234...?v=...`
3. Copiez la partie entre le dernier `/` et le `?`
4. Cette chaîne de 32 caractères est votre DATABASE_ID

### 3. Créer un webhook Discord

1. Dans Discord, cliquez droit sur le canal où vous voulez recevoir les notifications
2. "Modifier le canal" > "Intégrations" > "Webhooks"
3. "Nouveau webhook" > copiez l'URL du webhook

### 4. Configuration du projet

1. Copiez le fichier `.env.example` en `.env`
2. Remplissez avec vos informations :
   ```env
   NOTION_TOKEN=secret_votre_token_ici
   DATABASE_ID=votre_database_id_ici
   DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
   MINUTES_BETWEEN_NOTIFS=90
   ```

### 5. Installation locale (optionnel)

```bash
npm install
node index.js
```

### 6. Configuration GitHub Actions (recommandé)

1. Dans votre repository GitHub, allez dans "Settings" > "Secrets and variables" > "Actions"
2. Ajoutez ces secrets :
   - `NOTION_TOKEN` : votre token d'intégration
   - `DATABASE_ID` : l'ID de votre base de données
   - `DISCORD_WEBHOOK_URL` : l'URL de votre webhook Discord

Le workflow s'exécutera automatiquement toutes les 2 heures et sauvegardira l'historique.

---

## 🇬🇧 Installation & Setup

### Prerequisites

- Notion account with a database
- Discord webhook URL
- Node.js (for local usage) OR GitHub Actions only
- GitHub repository with Actions enabled (for automation)

### 1. Create Notion Integration

1. Go to [www.notion.com/my-integrations](https://www.notion.com/my-integrations)
2. Click "New integration"
3. Give it a name and copy the **secret token**
4. In your Notion database, click "..." > "Add connections" > select your integration

### 2. Get Database ID

1. Open your Notion database in browser
2. URL looks like: `https://www.notion.so/workspace/abcd1234...?v=...`
3. Copy the 32-character string between the last `/` and `?`
4. This is your DATABASE_ID

### 3. Create Discord Webhook

1. Right-click your Discord channel
2. "Edit Channel" > "Integrations" > "Webhooks" > "New Webhook"
3. Copy the webhook URL

### 4. Project Setup

1. Copy `.env.example` to `.env` and fill:
   ```env
   NOTION_TOKEN=secret_your_token_here
   DATABASE_ID=your_database_id_here
   DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
   MINUTES_BETWEEN_NOTIFS=90
   ```

### 5. Local Installation (optional)

```bash
npm install
node index.js
```

### 6. GitHub Actions Setup (recommended)

1. In GitHub repo: "Settings" > "Secrets and variables" > "Actions"
2. Add these secrets:
   - `NOTION_TOKEN`
   - `DATABASE_ID`
   - `DISCORD_WEBHOOK_URL`

The workflow runs every 2 hours and maintains history automatically.

---

## Exemple de résultat / Example Output

```
   # Titre de ma page
   Contenu existant...
🚫 Ancien texte supprimé
✅ Nouveau texte ajouté
   Plus de contexte...
```

---

## License

MIT