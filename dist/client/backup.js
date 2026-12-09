const format = "shici-wordbook";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const validDate = value => typeof value === "string" && datePattern.test(value);
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const strings = list => Array.isArray(list) && list.every(item => typeof item === "string");
const wordRecord = item => typeof item?.word === "string" && typeof item.meaning === "string";

function isPlan(plan) {
  return isRecord(plan) && validDate(plan.start)
    && [plan.cycle, plan.studyDays, plan.total].every(Number.isSafeInteger)
    && Array.isArray(plan.days)
    && plan.days.every(day => isRecord(day) && validDate(day.date) && strings(day.words));
}

function isBook(book) {
  return typeof book?.id === "string" && typeof book.name === "string" && strings(book.learned)
    && (typeof book.source === "string" || (Array.isArray(book.entries) && book.entries.every(wordRecord)))
    && (book.plan == null || isPlan(book.plan));
}

export function backupText(state) {
  return JSON.stringify({ format, version: 1, data: state });
}

export function readBackup(text) {
  const backup = JSON.parse(text);
  const data = backup?.data;
  if (backup?.format !== format || backup.version !== 1 || !isRecord(data)
    || !Array.isArray(data.words) || !data.words.every(word => wordRecord(word) && (word.aliases == null || strings(word.aliases)))
    || !Array.isArray(data.history) || !data.history.every(wordRecord)
    || !Array.isArray(data.wordbooks) || !data.wordbooks.every(isBook)
    || !isRecord(data.learning?.settings) || !isRecord(data.learning?.days)
    || !Object.entries(data.learning.days).every(([date, day]) =>
      datePattern.test(date) && isRecord(day) && strings(day.new) && strings(day.review))) {
    throw Error("无法识别这份拾词备份。");
  }
  return data;
}
