import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { INGREDIENTS } from './seedRecipes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const CACHE_PATH = path.join(__dirname, 'data', 'prices.json');
const RECIPES_PATH = path.join(__dirname, 'data', 'recipes.json');
const APP_DATA_PATH = path.join(ROOT, 'public', 'app-data.json');
const TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Калиброванная рыночная цена РФ за базовую единицу:
 * 'г'  → ₽ за 100 г, 'мл' → ₽ за 100 мл, 'шт' → ₽ за 1 шт.
 * Используется, если ритейлер не ответил / вернул аномалию.
 */
const C = (unit, base, query) => ({ unit, base, query: query || null });
export const CATALOG = {
  // Свежее
  'Помидоры': C('г', 35), 'Огурцы': C('г', 25), 'Свёкла': C('г', 8),
  'Капуста': C('г', 9), 'Картофель': C('г', 10), 'Лук': C('г', 6),
  'Морковь': C('г', 7), 'Бананы': C('г', 14), 'Яблоки': C('г', 18),
  'Ягоды': C('г', 60), 'Кабачки': C('г', 15), 'Брокколи': C('г', 35),
  'Грибы': C('г', 55, 'шампиньоны'), 'Перец болгарский': C('г', 35, 'перец болгарский сладкий'),
  'Баклажан': C('г', 25), 'Чеснок': C('г', 25), 'Лимон': C('г', 18),
  'Авокадо': C('г', 60), 'Зелень': C('г', 40, 'укроп петрушка зелень'),
  'Салат листовой': C('г', 50), 'Тыква': C('г', 10), 'Горошек зелёный': C('г', 25),
  'Редис': C('г', 20), 'Апельсин': C('г', 15), 'Груша': C('г', 20),
  'Виноград': C('г', 30), 'Шпинат': C('г', 60),
  // Мясо
  'Говядина': C('г', 85, 'говядина охлажденная'), 'Куриное филе': C('г', 42, 'филе куриное охлажденное'),
  'Свинина': C('г', 55), 'Фарш': C('г', 55, 'фарш мясной'),
  'Куриные бёдра': C('г', 30), 'Куриные крылья': C('г', 35),
  'Индейка': C('г', 55), 'Стейк': C('г', 120, 'стейк говяжий'),
  'Рыба': C('г', 90, 'рыба охлажденная'), 'Лосось': C('г', 150, 'лосось охлажденный'),
  'Тунец консервированный': C('г', 100, 'тунец консервы'), 'Креветки': C('г', 150),
  'Бекон': C('г', 90), 'Сосиски': C('г', 45), 'Ветчина': C('г', 70),
  // Холодильник
  'Творог': C('г', 45, 'творог 5%'), 'Яйца': C('шт', 13, 'яйцо куриное С1'),
  'Сметана': C('г', 25, 'сметана 20%'), 'Молоко': C('мл', 10, 'молоко 3,2%'),
  'Сливки': C('мл', 25, 'сливки 20%'), 'Йогурт': C('г', 25),
  'Сыр творожный': C('г', 45), 'Сыр твёрдый': C('г', 90, 'сыр российский'),
  'Пармезан': C('г', 180, 'пармезан сыр'), 'Масло сливочное': C('г', 110, 'масло сливочное 82,5%'),
  'Кефир': C('мл', 12), 'Майонез': C('г', 25), 'Сыр фета': C('г', 100, 'сыр фета'),
  // Бакалея
  'Мука': C('г', 6), 'Овсянка': C('г', 12, 'овсяные хлопья'), 'Гречка': C('г', 15),
  'Макароны': C('г', 14, 'макароны спагетти'), 'Рис': C('г', 14),
  'Хлеб': C('шт', 8, 'хлеб нарезной'), 'Хлебцы': C('шт', 7, 'хлебцы'),
  'Орехи': C('г', 90), 'Сухофрукты': C('г', 70), 'Мёд': C('г', 70),
  'Сахар': C('г', 10), 'Соль': C('г', 2), 'Масло растительное': C('мл', 16),
  'Специи': C('г', 25, 'специи приправы'), 'Паста томатная': C('г', 25),
  'Томаты в собственном соку': C('г', 20), 'Кукуруза консервированная': C('г', 20),
  'Горошек консервированный': C('г', 20), 'Кофе': C('г', 90, 'кофе молотый'),
  'Какао': C('г', 60, 'какао порошок'), 'Гранола': C('г', 60),
  'Арахисовая паста': C('г', 100), 'Шоколад': C('г', 120, 'шоколад молочный'),
  'Печенье': C('г', 55), 'Разрыхлитель': C('г', 30), 'Лаваш': C('шт', 15),
  'Соевый соус': C('мл', 30), 'Корица': C('г', 40), 'Оливки': C('г', 50),
  'Огурцы солёные': C('г', 18), 'Нут': C('г', 20), 'Чечевица': C('г', 18),
  'Уксус': C('мл', 10), 'Перловка': C('г', 14),
};

const CHAINS = [
  {
    key: 'perekrestok',
    url: (q) => `https://www.perekrestok.ru/api/customer/1.4.1.0/catalog/search?search=${encodeURIComponent(q)}&location_id=8776`,
    headers: { Referer: 'https://www.perekrestok.ru/' },
    kind: 'json',
  },
  {
    key: 'vkusvill',
    url: (q) => `https://vkusvill.ru/search/?q=${encodeURIComponent(q)}`,
    headers: { Referer: 'https://vkusvill.ru/' },
    kind: 'html',
  },
];

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  Accept: 'application/json,text/html;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8',
  'Cache-Control': 'no-cache',
};

const LIVE_BUDGET_MS = 100000; // не держим CI слишком долго
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round1 = (n) => Math.round(n * 10) / 10;
const norm = (s) => String(s).toLowerCase().replace(/ё/g, 'е');

function parseMoney(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const m = String(raw ?? '').replace(/\u00a0/g, ' ').match(/(\d+(?:[.,]\d+)?)/);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

/** Умная нормализация веса: 900 г / 180 г / 0,9 кг / 1 л / 10 шт → базовая единица. */
function parseWeight(raw) {
  const s = norm(raw || '').replace(/\s+/g, ' ');
  const m = s.match(/(\d+(?:[.,]\d+)?)\s*(кг|г|мл|л|шт|штук)/);
  if (m) {
    let amount = parseFloat(m[1].replace(',', '.'));
    let unit = m[2] === 'штук' ? 'шт' : m[2];
    if (unit === 'кг') { amount *= 1000; unit = 'г'; }
    if (unit === 'л') { amount *= 1000; unit = 'мл'; }
    if (amount > 0) return { amount, unit };
  }
  if (/\bшт\b|\bштук\b/.test(s)) return { amount: 1, unit: 'шт' };
  return null;
}

/** Приводим цену товара строго к ₽/100 г, ₽/100 мл или ₽/1 шт и отсекаем выбросы. */
function normalize(rawPrice, rawWeight, unit, base) {
  const price = parseMoney(rawPrice);
  if (price == null || price <= 0) return null;
  const w = parseWeight(rawWeight);
  if (!w) return null;
  let per;
  if (unit === 'шт') {
    if (w.unit !== 'шт' || w.amount <= 0) return null;
    per = price / w.amount;
    if (per < base * 0.4 || per > base * 4) return null;
  } else {
    const target = unit === 'мл' ? 'мл' : 'г';
    if (w.unit !== target || w.amount <= 0) return null;
    per = (price / w.amount) * 100;
    if (per < base * 0.35 || per > base * 3) return null;
  }
  return round1(per);
}

function collectCandidates(obj, out = [], depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8 || out.length > 40) return out;
  if (Array.isArray(obj)) {
    for (const item of obj) collectCandidates(item, out, depth + 1);
    return out;
  }
  const name = obj.name || obj.title || obj.productName || obj.displayName;
  const price = obj.price ?? obj.currentPrice ?? obj.salePrice ?? obj.finalPrice ?? obj.priceValue ?? obj.retailPrice;
  const priceObj = price && typeof price === 'object' ? (price.value ?? price.amount ?? price.current) : price;
  const weight = obj.weight ?? obj.measure ?? obj.quantity ?? obj.packaging ?? obj.unit ?? obj.description ?? obj.subtitle;
  if (name && priceObj != null) out.push({ name: String(name), price: priceObj, weight: String(weight || '') });
  for (const value of Object.values(obj)) {
    if (value && typeof value === 'object') collectCandidates(value, out, depth + 1);
  }
  return out;
}

function htmlCandidates(html) {
  const out = [];
  const re = /"price"\s*:\s*"?(\d+(?:[.,]\d+)?)"?/gi;
  let m;
  while ((m = re.exec(html)) !== null && out.length < 20) {
    const context = html.slice(Math.max(0, m.index - 500), m.index + 500);
    out.push({ name: context, price: m[1], weight: context });
  }
  return out;
}

function nameMatches(candidate, query) {
  const c = norm(candidate);
  const tokens = norm(query).split(/[^a-zа-я0-9]+/).filter((t) => t.length > 2);
  return tokens.some((t) => c.includes(t));
}

async function fetchWithHeaders(url, headers) {
  const res = await fetch(url, {
    headers: { ...BROWSER_HEADERS, ...headers },
    signal: AbortSignal.timeout(4500),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function findLivePrice(name, catalogItem, deadline) {
  const query = catalogItem.query || name;
  for (const source of CHAINS) {
    if (Date.now() > deadline) break;
    try {
      const text = await fetchWithHeaders(source.url(query), source.headers);
      const candidates = source.kind === 'json'
        ? collectCandidates(JSON.parse(text))
        : htmlCandidates(text);
      for (const c of candidates) {
        if (!nameMatches(c.name, query)) continue;
        const value = normalize(c.price, c.weight, catalogItem.unit, catalogItem.base);
        if (value != null) return { chain: source.key, price: value };
      }
    } catch (e) {
      // магазин отклонил запрос — пробуем следующий источник
    }
    await sleep(250 + Math.random() * 350);
  }
  return null;
}

function chainPrices(base, live) {
  const vkusvill = live?.chain === 'vkusvill' ? live.price : round1(base * 1.25);
  const perekrestok = live?.chain === 'perekrestok' ? live.price : round1(base);
  const kuper = live?.chain === 'kuper' ? live.price : round1(base * 0.9);
  return { vkusvill, perekrestok, kuper };
}

function unitLabel(unit) {
  return unit === 'шт' ? 'шт' : unit === 'мл' ? '100 мл' : '100 г';
}

const SMALL = new Set(['Соль', 'Специи', 'Сахар', 'Мёд', 'Корица', 'Разрыхлитель', 'Дрожжи', 'Ванилин', 'Масло сливочное', 'Кофе', 'Какао', 'Оливки', 'Паста томатная', 'Майонез']);

function portion(name) {
  const unit = CATALOG[name]?.unit || 'г';
  if (unit === 'шт') return [name === 'Яйца' ? 2 : 1, 'шт'];
  if (SMALL.has(name)) return [12, unit];
  if (unit === 'мл') return [30, 'мл'];
  return [80, 'г'];
}

const APPLIANCES = new Set(['Плита', 'Духовка', 'Микроволновка', 'Тостер', 'Блендер', 'Гриль', 'Аэрогриль', 'Мультиварка']);

/** Пересобирает public/app-data.json: 100 рецептов + цены + готовые для UI блюда. */
export function buildAppData(prices) {
  const recipes = JSON.parse(fs.readFileSync(RECIPES_PATH, 'utf8'));
  const dishes = recipes.map((r) => {
    const primary =
      r.ing.find((n) => INGREDIENTS[n]?.[1] === 'Мясо') ||
      r.ing.find((n) => INGREDIENTS[n]?.[1] === 'Холодильник') ||
      r.ing[0];
    return {
      id: r.id,
      meal: r.meal,
      n: r.n,
      e: INGREDIENTS[primary]?.[0] || '🍽️',
      t: parseInt(r.t, 10) || 15,
      ing: r.ing.map((name) => {
        const [q, u] = portion(name);
        return [name, q, u, prices[name]?.perekrestok ?? 0];
      }),
      steps: r.steps.map((s) => [s]),
      need: [...new Set(r.equip.filter((eq) => APPLIANCES.has(eq)))],
    };
  });
  const payload = {
    generatedAt: new Date().toISOString(),
    count: recipes.length,
    recipes,
    prices,
    dishes,
  };
  fs.writeFileSync(APP_DATA_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return payload;
}

export async function updatePrices({ force = false, verbose = false } = {}) {
  const old = fs.existsSync(CACHE_PATH) ? JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) : null;
  if (!force && old?.updatedAt && Date.now() - old.updatedAt < TTL_MS) {
    if (verbose) console.log('Кэш свежий — live-запросы пропущены.');
    return old.prices;
  }

  const deadline = Date.now() + LIVE_BUDGET_MS;
  const prices = {};
  let liveCount = 0;
  for (const [name, item] of Object.entries(CATALOG)) {
    let live = null;
    if (Date.now() < deadline) live = await findLivePrice(name, item, deadline);
    const values = chainPrices(item.base, live);
    const cell = {
      ...values,
      unit: unitLabel(item.unit),
      source: live ? 'live' : 'fallback',
    };
    prices[name] = cell;
    if (live) liveCount++;
    await sleep(120 + Math.random() * 180);
  }

  const signature = (obj) => Object.keys(obj || {}).sort()
    .map((n) => n + ':' + ['vkusvill', 'perekrestok', 'kuper', 'unit', 'source'].map((k) => obj[n]?.[k]).join('|'))
    .join(';');
  if (old && signature(old.prices) === signature(prices)) {
    if (verbose) console.log('Цены не изменились — перезапись файлов пропущена.');
    return old.prices;
  }

  const payload = {
    updatedAt: Date.now(),
    updatedISO: new Date().toISOString(),
    meta: {
      source: liveCount === 0 ? 'fallback' : liveCount === Object.keys(CATALOG).length ? 'live' : 'mixed',
      liveCount,
      fallbackCount: Object.keys(CATALOG).length - liveCount,
      unitNote: 'Цены указаны строго за 100 г / 100 мл / 1 шт.',
    },
    prices,
  };
  fs.writeFileSync(CACHE_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  buildAppData(prices);

  if (verbose) {
    let changed = 0;
    for (const [name, cell] of Object.entries(prices)) {
      const before = old?.prices?.[name]?.perekrestok;
      if (before != null && Math.abs(before - cell.perekrestok) > 0.05) changed++;
    }
    console.log(`Цены обновлены: ${Object.keys(prices).length} позиций.`);
    console.log(`Из каталогов: ${liveCount}, по калиброванному фоллбэку: ${Object.keys(CATALOG).length - liveCount}.`);
    console.log(`Изменено относительно прошлого файла: ${changed}.`);
    console.log('Записаны server/data/prices.json и public/app-data.json.');
  }
  return prices;
}

export async function loadPrices(force = false) {
  if (!force && fs.existsSync(CACHE_PATH)) {
    try {
      const cached = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
      if (Date.now() - (cached.updatedAt || 0) < TTL_MS) return cached.prices;
    } catch (e) { /* битый кэш — обновим */ }
  }
  return updatePrices({ force });
}

export async function getInitData() {
  const recipes = JSON.parse(fs.readFileSync(RECIPES_PATH, 'utf8'));
  const prices = await loadPrices();
  return { recipes, prices };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--rebuild-app-data')) {
    try {
      const cached = JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
      const payload = buildAppData(cached.prices);
      console.log(`app-data.json пересобран: ${payload.recipes.length} рецептов, ${Object.keys(payload.prices).length} цен.`);
    } catch (e) {
      console.error(`Ошибка пересборки app-data.json: ${e.message}`);
      process.exitCode = 1;
    }
  } else {
    updatePrices({ force: true, verbose: true }).catch((e) => {
      console.error(`Ошибка обновления цен: ${e.message}`);
      process.exitCode = 1;
    });
  }
}
