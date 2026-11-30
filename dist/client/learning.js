import { createEmptyCard, forgetting_curve, fsrs, generatorParameters, Rating } from "./assets/fsrs/index.js";

const dayMs = 24 * 60 * 60 * 1000;
const dayFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" });
const defaults = { newLimit: 10, reviewLimit: 20, retention: 90, pure: true, images: true };
const parameters = generatorParameters();

export function dayKey(date = new Date()) {
  return dayFormatter.format(date);
}

function limit(value, fallback, min, max) {
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

export function learningState(raw = {}) {
  const config = raw.settings ?? {};
  return {
    settings: {
      newLimit: limit(config.newLimit, defaults.newLimit, 0, 100),
      reviewLimit: limit(config.reviewLimit, defaults.reviewLimit, 0, 200),
      retention: limit(config.retention, defaults.retention, 75, 97),
      pure: typeof config.pure === "boolean" ? config.pure : defaults.pure,
      images: typeof config.images === "boolean" ? config.images : defaults.images,
    },
    days: raw.days && Object.getPrototypeOf(raw.days) === Object.prototype ? raw.days : {},
  };
}

export function dailyPlan(words, learning, now = new Date()) {
  const day = dayKey(now);
  const activity = learning.days[day];
  const newDone = activity?.new.length ?? 0;
  const reviewed = activity?.review.length ?? 0;
  const { newLimit, reviewLimit } = learning.settings;
  const wantedNew = Math.max(0, newLimit - newDone);
  const wantedReview = Math.max(0, reviewLimit - reviewed);
  const fresh = [];
  const due = [];
  let nextAt;
  for (const entry of words) {
    const timestamp = Date.parse(entry.memory?.card?.due);
    if (!Number.isFinite(timestamp)) fresh.push(entry);
    else if (timestamp <= now) due.push(entry);
    else if (nextAt == null || timestamp < nextAt) nextAt = timestamp;
  }
  due.sort((a, b) => Date.parse(a.memory.card.due) - Date.parse(b.memory.card.due));
  const reviewedToday = new Set(activity?.review ?? []);
  const dueNow = [];
  let slots = wantedReview;
  if (reviewLimit > 0) {
    for (const entry of due) {
      if (reviewedToday.has(entry.word)) continue;
      if (slots > 0) {
        dueNow.push(entry);
        slots--;
      }
    }
  }
  const freshNow = fresh.slice().reverse().slice(0, wantedNew);
  return { day, newDone, reviewed, nextAt, due, fresh: freshNow, review: dueNow, checkedIn: Boolean(activity?.checkIn) };
}

export function recordPractice(entry, learning, correct, now = new Date()) {
  const before = entry.memory ?? null;
  const rating = correct ? Rating.Good : Rating.Again;
  const scheduler = fsrs(generatorParameters({ request_retention: learning.settings.retention / 100 }));
  const { card } = scheduler.next(before?.card ?? createEmptyCard(now), now, rating);
  const id = crypto.randomUUID();
  entry.memory = { card, id };
  const day = dayKey(now);
  const activity = learning.days[day] ??= { new: [], review: [] };
  const wordsToday = before ? activity.review : activity.new;
  if (!wordsToday.includes(entry.word)) wordsToday.push(entry.word);
  return { id, before, time: now.toISOString(), retention: learning.settings.retention };
}

export function correctPractice(entry, review) {
  if (!review || entry.memory?.id !== review.id) return;
  const time = new Date(review.time);
  const scheduler = fsrs(generatorParameters({ request_retention: review.retention / 100 }));
  const { card } = scheduler.next(review.before?.card ?? createEmptyCard(time), time, Rating.Good);
  entry.memory = { card, id: review.id };
}

export function checkIn(learning, date = new Date()) {
  const day = dayKey(date);
  const activity = learning.days[day];
  if (!activity || (!activity.new.length && !activity.review.length)) return false;
  activity.checkIn = true;
  return true;
}

export function memoryChart(entry, now = new Date()) {
  const card = entry?.memory?.card;
  if (!card?.last_review || !(card.stability > 0)) return null;
  const last = Date.parse(card.last_review);
  const due = Date.parse(card.due);
  if (!Number.isFinite(last) || !Number.isFinite(due)) return null;
  const past = Math.max(0, (now - last) / dayMs);
  const dueInDays = Math.max(0, (due - last) / dayMs);
  const range = Math.max(.02, dueInDays * 1.5, past * 1.17, card.stability * 1.6);
  const chance = days => forgetting_curve(parameters.w, days, card.stability);
  return { due, past, dueInDays, range, chance, stability: card.stability };
}
