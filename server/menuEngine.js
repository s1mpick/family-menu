import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RECIPES_PATH = path.join(__dirname, "data", "recipes.json");

/**
 * Загружаетrecipes из server/data/recipes.json
 */
export function loadRecipes() {
  const raw = fs.readFileSync(RECIPES_PATH, "utf8");
  return JSON.parse(raw);
}

/**
 * Фильтрует блюда по стоп-листу продуктов и доступной технике.
 * preferences.stop — массив назproducts, которые нельзя использовать.
 * preferences.equip — массив техники, которая есть у пользователя.
 */
export function filterRecipes(recipes, preferences) {
  const stop = new Set((preferences.stop || []).map((s) => s.toLowerCase()));
  const equip = new Set((preferences.equip || []).map((e) => e.toLowerCase()));

  return recipes.filter((dish) => {
    // стоп-лист: блюдо нельзя, если любой ingredient из stop
    const hasStopped = dish.ingredients.some(([name]) =>
      stop.has(String(name).toLowerCase())
    );
    if (hasStopped) return false;

    // техника: все requiredEquip должны быть в preferences.equip
    const missingEquip = dish.requiredEquip.filter((eq) =>
      !equip.has(String(eq).toLowerCase())
    );
    if (missingEquip.length > 0) return false;

    return true;
  });
}

/**
 * Стоимость корзины на всю семью:
 * цена блюда = сумма (кол-во * цена) по ingredients, умнонная на servings.
 */
export function dishCost(dish, servings) {
  let perServing = 0;
  for (const [name, qty, unit, price] of dish.ingredients) {
    perServing += Number(qty) * Number(price);
  }
  return perServing * (servings || 1);
}

/**
 * buildWeeklyMenu(preferences):
 * 1) фильтрует по stop/equip
 * 2) перемешивает пул, так чтобы одно и то же блюдо не повторяется 7 дней
 * 3) если указpreferences.budget — подбирает комбинацию так, чтобы
 *    итоговая стоимость корзины на всю семью не превышала лимит
 *    (заменяя дорогие блюда на economy при превышении)
 */
export function buildWeeklyMenu(preferences) {
  const recipes = loadRecipes();
  const pool = filterRecipes(recipes, preferences);

  if (pool.length === 0) {
    return { status: "empty", menu: [], warning: "Нет блюд под фильтры" };
  }

  // Перемешиваем пул (Fisher-Yates), чтобы блюда не повторялись
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const days = preferences.days || 7;
  const slotsPerDay = ["Завтрак", "Обед", "Ужин", "Перекусы"];
  const totalSlots = days * slotsPerDay.length; // 28 слотов

  // Циклично分配 из перемешанного пула — дубликатов нет, пока пул >= totalSlots
  const menu = [];
  for (let i = 0; i < totalSlots; i++) {
    const dish = shuffled[i % shuffled.length];
    menu.push({
      day: Math.floor(i / slotsPerDay.length) + 1,
      meal: slotsPerDay[i % slotsPerDay.length],
      id: dish.id,
      name: dish.name,
      emoji: dish.emoji,
      timeMinutes: dish.timeMinutes,
      budgetTier: dish.budgetTier,
    });
  }

  // Бюджет: считаем итоговую корзину на всю семью
  const servings = preferences.servings || 4;
  const totalCost = menu.reduce((sum, slot) => {
    const dish = recipes.find((d) => d.id === slot.id);
    return sum + dishCost(dish, servings);
  }, 0);

  let budget = preferences.budget ?? null;
  let replaced = 0;

  if (budget !== null && totalCost > budget) {
    // Заменяем дорогие блюда (medium/premium) на economy из той же meal,
    // пока стоимость не упадёт ниже лимита.
    const economyByMeal = {};
    for (const dish of pool) {
      if (dish.budgetTier === "economy") {
        (economyByMeal[dish.meal] ||= []).push(dish);
      }
    }

    const usedIds = new Set(menu.map((slot) => slot.id));

    for (let i = 0; i < menu.length; i++) {
      const slot = menu[i];
      const dish = recipes.find((d) => d.id === slot.id);
      if (dish.budgetTier !== "economy") {
        const candidates = economyByMeal[slot.meal] || [];
        // ищем economy-кandidator, не использованный ранее
        const candidate = candidates.find((c) => !usedIds.has(c.id));
        if (candidate) {
          usedIds.add(candidate.id);
          usedIds.delete(slot.id);
          slot.id = candidate.id;
          slot.name = candidate.name;
          slot.emoji = candidate.emoji;
          slot.timeMinutes = candidate.timeMinutes;
          slot.budgetTier = "economy";
          replaced++;
        }
      }
    }

    // Пересчитываем итоговую стоимость после замен
    const finalCost = menu.reduce((sum, slot) => {
      const dish = recipes.find((d) => d.id === slot.id);
      return sum + dishCost(dish, servings);
    }, 0);

    return {
      status: "ok",
      menu,
      totalCost: Math.round(finalCost),
      budget,
      replaced,
      withinBudget: finalCost <= budget,
    };
  }

  return {
    status: "ok",
    menu,
    totalCost: Math.round(totalCost),
    budget,
    replaced: 0,
    withinBudget: budget === null ? true : totalCost <= budget,
  };
}