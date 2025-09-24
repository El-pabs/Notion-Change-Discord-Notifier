import { Client } from "@notionhq/client";
import axios from "axios";
import FormData from "form-data";
import { diffLines } from "diff";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const DATABASE_ID = process.env.DATABASE_ID;
const DISCORD_WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL;
const MINUTES_BETWEEN_NOTIFS = Number(process.env.MINUTES_BETWEEN_NOTIFS || 90);
const CONTEXT_LINES = 5;

const SNAPSHOT_DIR = "./snapshots";
if (!NOTION_TOKEN || !DATABASE_ID || !DISCORD_WEBHOOK_URL) {
  console.error("❌ Variables manquantes: NOTION_TOKEN, DATABASE_ID, DISCORD_WEBHOOK_URL");
  process.exit(1);
}

const notion = new Client({ auth: NOTION_TOKEN });

console.log("🚀 Démarrage du script Notion -> Discord");
console.log(`📊 Base de données: ${DATABASE_ID}`);
console.log(`⏰ Délai entre notifications: ${MINUTES_BETWEEN_NOTIFS} minutes`);

async function ensureDir() {
  await fs.mkdir(SNAPSHOT_DIR, { recursive: true });
}

function safeName(id) {
  return id.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function snapshotPath(id) {
  return path.join(SNAPSHOT_DIR, `${safeName(id)}.txt`);
}

function metaPath(id) {
  return path.join(SNAPSHOT_DIR, `${safeName(id)}.meta.json`);
}

async function listDatabasePages() {
  console.log("📖 Récupération des pages de la base...");
  const pages = [];
  let cursor;
  do {
    const res = await notion.databases.query({ database_id: DATABASE_ID, start_cursor: cursor });
    pages.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  console.log(`✅ ${pages.length} pages trouvées`);
  return pages;
}

async function fetchAllChildren(blockId) {
  const blocks = [];
  let cursor;
  do {
    const res = await notion.blocks.children.list({ block_id: blockId, start_cursor: cursor });
    blocks.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return blocks;
}

function rich(rt = []) {
  return rt.map(r => r.plain_text || "").join("");
}

function blockToText(b) {
  const t = b.type, o = b[t];
  switch (t) {
    case "paragraph": return rich(o.rich_text);
    case "heading_1": return `# ${rich(o.rich_text)}`;
    case "heading_2": return `## ${rich(o.rich_text)}`;
    case "heading_3": return `### ${rich(o.rich_text)}`;
    case "bulleted_list_item": return `- ${rich(o.rich_text)}`;
    case "numbered_list_item": return `1. ${rich(o.rich_text)}`;
    case "quote": return `> ${rich(o.rich_text)}`;
    case "code": return "```\n" + rich(o.rich_text) + "\n```";
    case "to_do": return `- [${o.checked ? "x" : " "}] ${rich(o.rich_text)}`;
    case "callout": return `📢 ${rich(o.rich_text)}`;
    case "toggle": return `🔽 ${rich(o.rich_text)}`;
    default: return "";
  }
}

async function pageContentAsText(id) {
  console.log(`📄 Analyse du contenu de la page ${id}...`);
  const acc = [];
  async function walk(bid) {
    const children = await fetchAllChildren(bid);
    for (const b of children) {
      const line = blockToText(b);
      if (line.trim()) acc.push(line);
      if (b.has_children) await walk(b.id);
    }
  }
  await walk(id);
  return acc.join("\n");
}

function formatDiff(oldText, newText) {
  const parts = diffLines(oldText || "", newText || "");
  const lines = [];
  parts.forEach(p => {
    const prefix = p.added    ? "✅ "
                 : p.removed  ? "🚫 "
                 : "   ";
    p.value.split("\n").forEach(l => {
      if (l.trim()) lines.push(prefix + l);
    });
  });
  return lines;
}

function extractContextLines(diffArray) {
  const ranges = [];
  diffArray.forEach((line, idx) => {
    if (line.startsWith("✅ ") || line.startsWith("🚫 ")) {
      const start = Math.max(0, idx - CONTEXT_LINES);
      const end = Math.min(diffArray.length - 1, idx + CONTEXT_LINES);
      ranges.push([start, end]);
    }
  });
  if (!ranges.length) return "";

  // Merge overlapping ranges
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const [s, e] = ranges[i];
    const last = merged[merged.length - 1];
    if (s <= last[1] + 1) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }

  const result = [];
  merged.forEach(([s, e], idx) => {
    if (idx) result.push("...");
    for (let i = s; i <= e; i++) result.push(diffArray[i]);
  });
  return result.join("\n");
}

function propText(p) {
  if (!p || !Array.isArray(p.title)) return "";
  return p.title.map(t => t.plain_text || "").join("");
}

function propSelect(p) {
  try { return p?.select?.name || ""; } catch { return ""; }
}

function extractTitleAndProps(page) {
  const props = page.properties || {};
  const titleKey = Object.keys(props).find(k => props[k]?.type === "title");
  const title = titleKey ? propText(props[titleKey]) : "(Sans titre)";
  const quadri = propSelect(props.Quadri);
  const type = propSelect(props.Type);
  return { title, quadri, type, url: page.url };
}

async function readMeta(id) {
  try { return JSON.parse(await fs.readFile(metaPath(id), "utf8")); } catch { return {}; }
}

async function writeMeta(id, data) {
  await fs.writeFile(metaPath(id), JSON.stringify(data), "utf8");
}

function minutesSince(ts) {
  return (Date.now() - new Date(ts).getTime()) / 60000;
}

async function sendDiscord({ title, url, quadri, type, diffFilename }) {
  console.log(`📤 Envoi notification Discord pour: ${title}`);
  const embed = {
    title: `📝 ${title}`,
    url,
    color: 3447003,
    fields: [
      quadri && { name: '📊 Quadri', value: quadri, inline: true },
      type && { name: '📖 Type', value: type, inline: true },
      { name: '⏰ Détecté le', value: new Date().toLocaleString("fr-BE"), inline: true }
    ].filter(Boolean)
  };
  const form = new FormData();
  form.append("payload_json", JSON.stringify({ content: "📚 Mise à jour détectée !", embeds: [embed] }));
  form.append("file", await fs.readFile(diffFilename), { filename: `diff-${Date.now()}.txt` });
  await axios.post(DISCORD_WEBHOOK_URL, form, { headers: form.getHeaders(), timeout: 30000 });
  await fs.unlink(diffFilename);
  console.log("✅ Notification envoyée");
}

async function runOnce() {
  await ensureDir();
  console.log("🔍 Démarrage de la vérification...");
  const pages = await listDatabasePages();
  let changesDetected = 0;
  
  for (const page of pages) {
    const { title, quadri, type, url } = extractTitleAndProps(page);
    console.log(`\n🔍 Vérification: ${title} (${type})`);
    
    const meta = await readMeta(page.id);
    if (meta.last_notified_at && minutesSince(meta.last_notified_at) < MINUTES_BETWEEN_NOTIFS) {
      console.log("⏳ Notification récente, ignoré");
      continue;
    }
    
    let oldText = "";
    try { 
      oldText = await fs.readFile(snapshotPath(page.id), "utf8"); 
    } catch {
      console.log("📄 Première analyse de cette page");
    }
    
    const newText = await pageContentAsText(page.id);
    if (newText.trim() === oldText.trim()) {
      console.log("✅ Aucun changement détecté");
      continue;
    }
    
    console.log("🔥 CHANGEMENT DÉTECTÉ!");
    changesDetected++;
    
    const diffArr = formatDiff(oldText, newText);
    const context = extractContextLines(diffArr);
    const diffFilename = `diff_${safeName(page.id)}.txt`;
    await fs.writeFile(diffFilename, context, "utf8");
    
    await sendDiscord({ title, url, quadri, type, diffFilename });
    await fs.writeFile(snapshotPath(page.id), newText, "utf8");
    await writeMeta(page.id, { 
      last_notified_at: new Date().toISOString(), 
      last_edited_time: page.last_edited_time 
    });
  }
  
  console.log(`\n📊 Résumé: ${changesDetected} changement(s) détecté(s) sur ${pages.length} pages`);
  
  if (changesDetected > 0) {
    await axios.post(DISCORD_WEBHOOK_URL, { 
      content: `✅ Script terminé: ${changesDetected} changement(s) envoyé(s).` 
    });
  }
  
  console.log("✅ Vérification terminée");
}

runOnce().catch(err => {
  console.error("💥 Erreur:", err);
  process.exit(1);
});