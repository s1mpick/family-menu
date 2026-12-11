import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

import { loadPrices, getInitData } from "./priceParser.js";

app.get("/api/prices", async (req, res) => {
  try {
    const prices = await loadPrices();
    res.json({ status: "ok", prices });
  } catch (e) {
    res.status(500).json({ status: "error", message: String(e) });
  }
});

app.get("/api/init-data", async (req, res) => {
  try {
    const data = await getInitData();
    res.json({ status: "ok", data });
  } catch (e) {
    res.status(500).json({ status: "error", message: String(e) });
  }
});

app.post("/api/generate-menu", (req, res) => {
  // req.body — JSON с настройками пользователя
  res.json({ status: "ok" });
});

app.listen(3000, () => {
  console.log("Server listening on port 3000");
});