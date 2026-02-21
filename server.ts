import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("serenity.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS mood_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mood TEXT NOT NULL,
    intensity INTEGER NOT NULL,
    journal_text TEXT,
    emotions TEXT, -- JSON string of detected emotions
    sentiment_score REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/logs", (req, res) => {
    try {
      const logs = db.prepare("SELECT * FROM mood_logs ORDER BY created_at DESC LIMIT 100").all();
      res.json(logs.map(log => ({
        ...log,
        emotions: log.emotions ? JSON.parse(log.emotions) : []
      })));
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch logs" });
    }
  });

  app.post("/api/logs", (req, res) => {
    const { mood, intensity, journal_text, emotions, sentiment_score } = req.body;
    try {
      const stmt = db.prepare(`
        INSERT INTO mood_logs (mood, intensity, journal_text, emotions, sentiment_score)
        VALUES (?, ?, ?, ?, ?)
      `);
      const result = stmt.run(mood, intensity, journal_text, JSON.stringify(emotions), sentiment_score);
      res.json({ id: result.lastInsertRowid });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to save log" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
