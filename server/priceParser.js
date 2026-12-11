import fs from "fs";
import path from "path";

const CACHE_PATH = path.join(process.cwd(), "server", "data", "prices.json");
const TTL_MS = 24 * 60 * 60 * 1000; // кэш на 24 часа

// Средние цены РФ за ingredient (₽) — безопасный фоллбек
const BASE = {
  Творог: 45, Яйца: 36, Мука: 2, Сметана: 8, Овсянка: 6, Молоко: 12,
  Бананы: 14, Помидоры: 9, Свекла: 4, Капуста: 5, Говядина: 45,
  Картофель: 5, Лук: 2, Гречка: 7, "Куриное филе": 36, Макароны: 9,
  Грибы: 22, Сливки: 12, Рыба: 70, Кабачки: 8, Брокли: 14, Рис: 8,
  Свинина: 40, Морковь: 3, Фарш: 42, Йогурт: 28, Ягоды: 25, Яблоки: 15,
  Орехи: 18, Хлеб: 12, "Сыр творожный": 22,
};

// Открытые веб-каталоги и множители сетей
const CHAINS = {
  vkusvill: { url: "https://vkusvill.ru/assortiment", mult: 1.3 },
  perekrestok: { url: "https://www.perekrestok.ru/catalog", mult: 1.12 },
  kuper: { url: "https://kuper.ru", mult: 0.9 },
};

async function fetchLive() {
  const out = {};
  for (const [chain, s] of Object.entries(CHAINS)) {
    try {
      const res = await fetch(s.url, { signal: AbortSignal.timeout(5000) });
      const html = await res.text();
      // Лёгкое извлечение чисел-цен из HTML (best effort)
      const re = /(\d+[,.]?\d*)\s*₽/g;
      let m;
      while ((m = re.exec(html)) !== null) {
        const price = parseFloat(m[1].replace(",", "."));
        if (Number.isFinite(price)) out[chain] = (out[chain] || 0) + price;
      }
    } catch (e) { /* фоллбек ниже */ }
  }
  return Object.keys(out).length ? out : null;
}

function fallbackPrices() {
  const out = {};
  for (const [name, base] of Object.entries(BASE)) {
    out[name] = {};
    for (const [chain, s] of Object.entries(CHAINS)) {
      out[name][chain] = Math.round(base * s.mult);
    }
  }
  return out;
}

export async function loadPrices() {
  // Проверить кэш: если файл существует и свежий (<24 ч) — отдать его
  if (fs.existsSync(CACHE_PATH)) {
    try {
      const cached = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
      if (Date.now() - (cached.updatedAt || 0) < TTL_MS) {
        return cached.prices;
      }
    } catch (e) { /* кэш битый — обновим */ }
  }
  const live = await fetchLive();
  const prices = live ?? fallbackPrices();
  fs.writeFileSync(
    CACHE_PATH,
    JSON.stringify({ updatedAt: Date.now(), prices }, null, 2),
    "utf8"
  );
  return prices;
}

export async function getInitData() {
  const recipes = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "server", "data", "recipes.json"), "utf8")
  );
  const prices = await loadPrices();
  return { recipes, prices };
}