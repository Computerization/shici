import { gradeAnswer, isEnglish, meaningParts, normalizeWord, searchWord } from "./words.js";
import { drawPreview, prepareImage, recognizeWords } from "./scan.js";
import { checkIn, correctPractice, dailyPlan, dayKey, learningState, recordPractice } from "./learning.js";
import { renderStudy } from "./study.js";
import { createSync } from "./sync.js";
import { mountLibrary } from "./library.js";
import { readWordbooks } from "./wordbooks.js";
import { renderEntryDetails } from "./entry-details.js";
import { creditWord, mountWardrobe, readAppearance } from "./appearance.js";
import { backupText, readBackup } from "./backup.js";

const $ = selector => document.querySelector(selector);
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const safe = value => String(value ?? "").replace(/[&<>"']/g, character => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);
const key = "shici-wordbook-v1";
const isDesktop = location.protocol === "shici:";
if (isDesktop) document.documentElement.dataset.desktop = "true";
const labels = { lookup: "查单词", book: "生词簿", books: "词书计划", today: "今日学习", quiz: "考词练习", looks: "我的装扮" };
const tiers = [
  { id: "hang", name: "夯", range: "0 次" },
  { id: "top", name: "顶级", range: "1 次" },
  { id: "elite", name: "人上人", range: "2 次" },
  { id: "npc", name: "NPC", range: "3 次" },
  { id: "rough", name: "拉完了", range: "4 次及以上" },
];
const lookupPanel = $("#lookup-panel");
const scanPanel = $("#scan-panel");
const historyPanel = $("#history");
const bookPanel = $("#book-panel");
const quizPanel = $("#quiz-panel");
const studyPanel = $("#study-panel");
const editor = $("#word-dialog");
let state = readState();
let currentResult;
let lookupRevision = 0;
let scanRevision = 0;
let scan;
let quiz;
let wrongWords = [];
let bookTier = "all";
let editingWord;
let editingReference;
let editingImage;
let imageRevision = 0;
let imagePending = false;
let memoryWord;
let toastTimeout;
const remindersAvailable = "Notification" in window && "serviceWorker" in navigator;
const reminderPreference = "shici-reminder-v1";
const reminderStamp = "shici-reminder-day";
let reminders = storedValue(reminderPreference) === "on";
let todaySignature;
let notifying = false;
const sync = createSync(() => state, receiveSync, updateSyncStatus);
const library = mountLibrary($("#wordbooks-panel"), $("#library-dialog"), {
  getBooks: () => state.wordbooks,
  commit, commitLearning, safe, icon, speak, toast, save: saveEntry, resolve: resolveLibraryEntry, contains: hasSavedWord,
  editNote(entry) {
    openEditor(entry.word, entry);
    $("#editor-mnemonic").focus();
  },
});
const renderWardrobe = mountWardrobe($("#wardrobe-panel"), $("#wardrobe-dialog"), () => state.appearance, saveAppearance, toast);

function storedValue(name) {
  try { return localStorage.getItem(name); } catch { return null; }
}

function readState() {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "{}");
    const next = normalizedState(raw);
    if (Array.isArray(raw.wordbooks) && raw.wordbooks.length !== next.wordbooks.length) {
      saveState(next);
    }
    return next;
  } catch {
    return normalizedState({});
  }
}

function normalizedState(stored) {
  const words = Array.isArray(stored.words) ? stored.words : [];
  const wordbooks = readWordbooks(stored.wordbooks);
  return {
    words,
    history: Array.isArray(stored.history) ? stored.history : [],
    learning: learningState(stored.learning),
    wordbooks,
    appearance: readAppearance(stored.appearance, words, wordbooks),
  };
}

function saveState(data = state) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    return false;
  }
  return true;
}

function toast(message) {
  clearTimeout(toastTimeout);
  const element = $("#toast");
  element.textContent = message;
  element.hidden = false;
  toastTimeout = setTimeout(() => { element.hidden = true; }, 3700);
}

function commit(message) {
  const saved = saveState();
  if (saved) sync.markDirty();
  renderCounts();
  if (!saved) toast("浏览器无法保存数据，本次修改只保留在当前页面。");
  else if (message) toast(message);
  return saved;
}

function saveAppearance(next) {
  const update = { ...state, appearance: next };
  if (!saveState(update)) {
    toast("浏览器无法保存装扮，本次更改未生效。");
    return false;
  }
  state = update;
  renderAppearance();
  sync.markDirty();
  return true;
}

function commitLearning(word, message) {
  const previous = state.appearance;
  if (word) state.appearance = creditWord(previous, word);
  if (commit(message)) return true;
  state.appearance = previous;
  return false;
}

function receiveSync(data) {
  const next = normalizedState(data);
  if (!saveState(next)) return false;
  state = next;
  renderCounts();
  renderHistory();
  renderResult();
  if (location.hash === "#today") renderToday();
  if (location.hash === "#book") renderBook();
  if (location.hash === "#books") void library.render();
  if (location.hash === "#quiz" && !quiz) renderQuiz();
  if (location.hash === "#looks") renderWardrobe();
  return true;
}

function updateSyncStatus(status) {
  $("#storage-label").textContent = isDesktop ? "数据保存在这台电脑" : status.enabled ? "已开启账号同步" : "数据保存在此浏览器";
  const message = $("#sync-status");
  if (!message) return;
  message.textContent = status.message;
  $("#daily-sync").textContent = status.enabled ? "暂停同步" : "启用同步";
  $("#sync-conflict").hidden = !status.conflict;
}

function renderToday() {
  const plan = dailyPlan(state.words, state.learning);
  todaySignature = planSignature(plan);
  renderStudy(studyPanel, state, {
    safe, icon, inSession: quiz?.daily && quiz.index < quiz.deck.length, chosenWord: memoryWord,
    sync: sync.status(), reminders: { available: remindersAvailable, enabled: reminders },
  });
}

function exportBackup() {
  const url = URL.createObjectURL(new Blob([backupText(state)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `拾词备份-${dayKey()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function restoreBackup(file) {
  let data;
  try {
    if (file.size > 10_000_000) throw Error();
    data = readBackup(await file.text());
  } catch {
    toast("无法读取备份，请选择由拾词导出的 JSON 文件。");
    return;
  }
  if (!confirm("导入会替换此处的生词、词书、学习进度和装扮。要继续吗？")) return;
  if (!receiveSync(data)) {
    toast("空间不足，无法导入备份。");
    return;
  }
  quiz = null;
  wrongWords = [];
  renderToday();
  sync.markDirty();
  toast("已导入拾词备份");
}

function planSignature(plan) {
  return [plan.day, plan.fresh.length, plan.review.length, plan.due.length, plan.nextAt].join("/");
}

async function toggleReminders() {
  if (!remindersAvailable) return;
  try {
    if (!reminders) {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast("可以在浏览器的站点设置里允许提醒。");
        return;
      }
      await navigator.serviceWorker.register("reminders-sw.js");
    }
    reminders = !reminders;
    localStorage.setItem(reminderPreference, reminders ? "on" : "off");
    renderToday();
    if (reminders) void refreshHabits();
  } catch {
    toast("当前浏览器暂时无法设置提醒。");
  }
}

async function refreshHabits() {
  const now = new Date();
  const plan = dailyPlan(state.words, state.learning, now);
  if (location.hash === "#today" && !$("#daily-settings")?.open && todaySignature !== planSignature(plan)) renderToday();
  if (!remindersAvailable || !reminders || Notification.permission !== "granted" || !plan.review.length || notifying || storedValue(reminderStamp) === plan.day) return;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Shanghai", hour: "numeric", hourCycle: "h23" }).format(now));
  if (hour < 9 || hour >= 21) return;
  notifying = true;
  try {
    const worker = await navigator.serviceWorker.getRegistration();
    if (!worker?.active || !reminders) return;
    await worker.showNotification("拾词 · 复习时间", {
      body: `今天有 ${plan.review.length} 个词可以复习。有空时来看看。`, tag: "shici-due", silent: true,
    });
    localStorage.setItem(reminderStamp, plan.day);
  } catch {
    // The due queue remains available when the platform cannot display notifications.
  } finally {
    notifying = false;
  }
}

function scrollToPanel(panel) {
  panel.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

const sidebarPreference = "shici-sidebar-v1";
const heroSection = $(".hero");
const composerShell = $("#composer-shell");

function setSidebarCollapsed(collapsed) {
  if (collapsed) document.documentElement.dataset.sidebar = "collapsed";
  else delete document.documentElement.dataset.sidebar;
  try { localStorage.setItem(sidebarPreference, collapsed ? "collapsed" : "expanded"); } catch {}
}

function setHeroBusy(busy) {
  heroSection?.classList.toggle("is-busy", Boolean(busy));
}

function focusLookup() {
  if (location.hash && location.hash !== "#lookup") location.hash = "lookup";
  requestAnimationFrame(() => {
    const input = $("#lookup-input");
    input?.focus();
    input?.select();
  });
}

function renderAppearance() {
  const { theme, avatar, frame, customAvatar, customWallpaper, wallpaperOpacity, wallpaperBlur } = state.appearance;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.pure = state.learning.settings.pure;
  if (customAvatar) root.style.setProperty("--custom-avatar-image", `url("${customAvatar}")`);
  else root.style.removeProperty("--custom-avatar-image");
  if (customWallpaper) {
    root.dataset.wallpaper = "true";
    root.style.setProperty("--custom-wallpaper-image", `url("${customWallpaper}")`);
    root.style.setProperty("--wallpaper-opacity", ((wallpaperOpacity ?? 28) / 100).toFixed(2));
    root.style.setProperty("--wallpaper-blur", `${wallpaperBlur ?? 0}px`);
  } else {
    delete root.dataset.wallpaper;
    root.style.removeProperty("--custom-wallpaper-image");
    root.style.removeProperty("--wallpaper-opacity");
    root.style.removeProperty("--wallpaper-blur");
  }
  const topAvatar = $("#top-avatar");
  topAvatar.dataset.avatar = avatar;
  topAvatar.dataset.frame = frame;
  const themeBtn = $("#theme-toggle");
  if (themeBtn) {
    const isLight = theme === "ivory";
    themeBtn.setAttribute("aria-label", isLight ? "切换到深色炭夜模式" : "切换到浅色暖纸模式");
    themeBtn.title = isLight ? "切换为深色 (炭夜)" : "切换为浅色 (暖纸)";
  }
  const canvas = getComputedStyle(root).getPropertyValue("--paper").trim();
  $('meta[name="theme-color"]').content = canvas;
}

function renderCounts() {
  const count = state.words.length;
  const practiced = state.words.filter(entry => entry.attempts > 0).length;
  const plan = dailyPlan(state.words, state.learning);
  const dueTotal = plan.review.length + plan.fresh.length;
  $("#shelf-count").textContent = count;
  $("#top-count").textContent = count;
  const bookBadge = $("#nav-book-badge");
  if (bookBadge) bookBadge.textContent = count;
  const dueBadge = $("#nav-due-badge");
  if (dueBadge) {
    dueBadge.textContent = dueTotal;
    dueBadge.hidden = dueTotal === 0;
  }
  $("#shelf-caption").textContent = `练习过 ${practiced} 个单词`;
  $("#shelf-progress").style.width = (count ? practiced / count * 100 : 0) + "%";
  $("#book-summary").textContent = `共 ${count} 个生词`;
  renderAppearance();
}

function route() {
  const id = location.hash.substring(1);
  const page = Object.hasOwn(labels, id) ? id : "lookup";
  if (page !== "quiz" && quiz?.daily && quiz.index >= quiz.deck.length) quiz = null;
  document.querySelectorAll(".page").forEach(section => { section.hidden = section.id !== `page-${page}`; });
  document.querySelectorAll("[data-nav]").forEach(link => {
    if (link.dataset.nav === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $("#page-label").textContent = labels[page];
  document.title = `${labels[page]} · 拾词`;
  if (page === "book") renderBook();
  if (page === "books") void library.render();
  if (page === "quiz") renderQuiz();
  if (page === "today") renderToday();
  if (page === "looks") renderWardrobe();
}

function speak(word) {
  if (!("speechSynthesis" in window)) {
    toast("此浏览器未提供语音朗读。");
    return;
  }
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = "en-US";
  utterance.onerror = event => {
    if (!["canceled", "interrupted"].includes(event.error)) toast("发音暂时不可用。");
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

function renderHistory() {
  $("#clear-history").hidden = !state.history.length;
  historyPanel.innerHTML = state.history.length
    ? state.history.map(entry => {
        const word = safe(entry.word);
        const meaning = safe(entry.meaning.replace(/\n/g, " "));
        return `<div class="history-row">
          <button class="history-entry" type="button" data-word="${word}"><strong lang="en">${word}</strong><span>${meaning}</span></button>
          <button class="icon-button history-remove" type="button" data-remove-history="${word}" aria-label="删除 ${word} 的查询记录" title="删除这条查询记录">${icon("close")}</button>
        </div>`;
      }).join("")
    : `<div class="history-empty">${icon("clock")}<span>查过的单词会显示在这里。</span></div>`;
  const sidebarRecentSection = $("#sidebar-recent-section");
  const sidebarRecent = $("#sidebar-recent");
  if (sidebarRecentSection && sidebarRecent) {
    sidebarRecentSection.hidden = !state.history.length;
    sidebarRecent.innerHTML = state.history.slice(0, 6).map(entry => {
      const word = safe(entry.word);
      return `<button class="sidebar-recent-item" type="button" data-word="${word}" title="${word}"><span lang="en">${word}</span></button>`;
    }).join("");
  }
}

function renderResult() {
  const entry = currentResult;
  if (!entry) return;
  const saved = hasSavedWord(entry.word);
  lookupPanel.innerHTML = `
    <div class="panel-heading">
      <div>
        <h2 class="word-display" lang="en">${safe(entry.word)}</h2>
        <div class="word-meta">${entry.phonetic ? `<span>/${safe(entry.phonetic)}/</span>` : ""}
          <button class="icon-button" data-speak="${safe(entry.word)}" type="button" title="朗读单词" aria-label="朗读单词">${icon("sound")}</button>
        </div>
      </div>
      <button class="${saved ? "secondary" : "primary"}" id="save-result" type="button" ${saved ? "disabled" : ""}>
        ${icon(saved ? "check" : "bookmark")}${saved ? "已收藏" : "加入生词簿"}
      </button>
    </div>
    ${renderEntryDetails(entry, safe)}`;
}

async function resolveLibraryEntry({ word, meaning: bookMeaning }) {
  const saved = state.words.find(item => item.word === word);
  let dictionary;
  let unavailable = false;
  try {
    dictionary = await searchWord(word);
  } catch {
    unavailable = true;
  }
  const meaning = saved?.meaning || bookMeaning || dictionary?.meaning || "";
  return {
    entry: { ...dictionary, ...saved, word, meaning, aliases: saved?.aliases ?? dictionary?.aliases ?? [] },
    definitions: [["词书释义", bookMeaning], ["字典释义", dictionary?.meaning], ["我的释义", saved?.meaning]],
    unavailable,
  };
}

function hasSavedWord(word) {
  return state.words.some(entry => entry.word === word);
}

function saveEntry(entry) {
  if (!entry || hasSavedWord(entry.word)) return;
  state.words.unshift({ ...entry, attempts: 0, correct: 0 });
  commit("已加入生词簿");
  renderResult();
}

async function lookup(input) {
  if (location.hash && location.hash !== "#lookup") location.hash = "lookup";
  const word = normalizeWord(input);
  const revision = ++lookupRevision;
  currentResult = null;
  lookupPanel.hidden = false;
  $("#lookup-input").value = word;
  if (!isEnglish(word)) {
    lookupPanel.innerHTML = '<p class="form-error">请输入以英文字母开头的单词或短语。</p>';
    scrollToPanel(lookupPanel);
    return;
  }
  setHeroBusy(true);
  lookupPanel.innerHTML = `<p class="muted">正在查询 ${safe(word)}…</p>`;
  scrollToPanel(lookupPanel);
  try {
    const result = state.words.find(entry => entry.word === word) ?? await searchWord(word);
    if (revision !== lookupRevision) return;
    if (!result) {
      lookupPanel.innerHTML = `<h2>未收录 <span lang="en">${safe(word)}</span></h2><p class="panel-message">可以添加自己的中文释义，再用它练习。</p><button class="secondary" type="button" data-edit="${safe(word)}">${icon("plus")}添加释义</button>`;
      return;
    }
    currentResult = result;
    state.history = [{ word, meaning: result.meaning }, ...state.history.filter(entry => entry.word !== word)].slice(0, 12);
    commit();
    renderHistory();
    renderResult();
  } catch {
    if (revision !== lookupRevision) return;
    lookupPanel.innerHTML = `<p class="form-error">词典暂时无法加载。</p><button type="button" class="secondary" data-word="${safe(word)}">重试查询</button> <button type="button" class="secondary" data-edit="${safe(word)}">手动添加</button>`;
  } finally {
    if (revision === lookupRevision && !scan?.running) setHeroBusy(false);
  }
}

function emptyMarkup(symbol, heading, message, action, href) {
  return `<div class="empty-state"><h2>${heading}</h2><p>${message}</p><a class="primary" href="${href}">${action}</a></div>`;
}

function bookWordTier(entry) {
  const mistakes = Math.max(0, (entry.attempts || 0) - (entry.correct || 0));
  return { ...tiers[Math.min(mistakes, tiers.length - 1)], mistakes };
}

function renderBook() {
  if (!state.words.length) {
    bookPanel.innerHTML = emptyMarkup("bookmark", "生词簿还是空的", "查到想记住的单词后，就可以把它加入这里。", "去查单词", "#lookup");
    return;
  }
  const filter = $("#book-filter")?.value ?? "";
  const counts = { all: state.words.length };
  for (const entry of state.words) {
    const { id } = bookWordTier(entry);
    counts[id] = (counts[id] ?? 0) + 1;
  }
  const buttons = [{ id: "all", name: "全部" }, ...tiers].map(({ id, name, range }) => `
    <button type="button" class="tier-filter tier-${id}" data-book-tier="${id}" aria-pressed="${id === bookTier}">
      <span class="tier-filter-title"><strong>${name}</strong><span class="tier-count">${counts[id] ?? 0}</span></span>
      ${range ? `<small>${range}</small>` : ""}
    </button>`).join("");
  bookPanel.innerHTML = `
    <div class="book-tools">
      <input type="search" id="book-filter" aria-label="筛选生词" placeholder="按英文或中文筛选" value="${safe(filter)}">
      <a href="#quiz" class="primary">${icon("practice")}考词练习</a>
    </div>
    <div class="tier-controls">
      <div class="tier-filters" role="group" aria-label="按生词档位筛选">${buttons}</div>
    </div>
    <ul class="book-list" id="book-list"></ul>`;
  renderBookRows(filter);
}

function renderBookRows(filter) {
  const needle = normalizeWord(filter);
  const rows = [];
  for (const entry of state.words) {
    const { id, name, mistakes } = bookWordTier(entry);
    if (bookTier !== "all" && id !== bookTier) continue;
    if (!entry.word.includes(needle) && !entry.meaning.includes(needle)) continue;
    const progress = entry.attempts ? `答对 ${entry.correct || 0}/${entry.attempts} 次` : "尚未练习";
    rows.push(`
      <li class="book-row">
        <div>
          <div class="book-word-heading"><h3 lang="en">${safe(entry.word)}</h3><span class="tier-badge tier-${id}">${name}</span></div>
          <small>${progress} · 错 ${mistakes} 次</small>
        </div>
        <p>${safe(entry.meaning)}</p>
        <div class="row-actions">
          <button type="button" class="icon-button" title="朗读" aria-label="朗读 ${safe(entry.word)}" data-speak="${safe(entry.word)}">${icon("sound")}</button>
          <button type="button" class="icon-button" title="编辑" aria-label="编辑 ${safe(entry.word)}" data-edit="${safe(entry.word)}">${icon("edit")}</button>
          <button type="button" class="icon-button" title="移除" aria-label="移除 ${safe(entry.word)}" data-remove="${safe(entry.word)}">${icon("trash")}</button>
        </div>
      </li>`);
  }
  const emptyMessage = bookTier !== "all" && !needle ? "此档暂无生词。" : "没有匹配的生词。";
  $("#book-list").innerHTML = rows.join("") || `<li class="history-empty">${emptyMessage}</li>`;
}

function openEditor(word = "", fallback) {
  const entry = state.words.find(item => item.word === word);
  const reference = entry ?? fallback ?? (currentResult?.word === word ? currentResult : undefined);
  editingWord = entry?.word;
  editingReference = reference;
  $("#dialog-title").textContent = entry ? "编辑生词" : "添加生词";
  $("#editor-word").value = word;
  $("#editor-meaning").value = reference?.meaning ?? "";
  $("#editor-aliases").value = reference?.aliases?.join("；") ?? "";
  $("#editor-mnemonic").value = reference?.mnemonic ?? "";
  imageRevision++;
  imagePending = false;
  editingImage = entry?.association;
  $("#editor-image").value = "";
  showAssociation();
  $("#editor-error").hidden = true;
  editor.showModal();
  $(word ? "#editor-meaning" : "#editor-word").focus();
}

function isAssociation(data) {
  return typeof data === "string" && /^data:image\/(?:webp|jpeg);base64,[a-z0-9+/=]+$/i.test(data) && data.length <= 28000;
}

function showAssociation() {
  $("#editor-image-preview").hidden = !isAssociation(editingImage);
  if (isAssociation(editingImage)) $("#editor-thumbnail").src = editingImage;
  else $("#editor-thumbnail").removeAttribute("src");
}

async function attachAssociation(file) {
  if (!file) return;
  const error = $("#editor-error");
  const revision = ++imageRevision;
  imagePending = true;
  error.hidden = true;
  try {
    if (!/^image\/(?:png|jpeg|webp)$/.test(file.type) || file.size > 12 * 1024 * 1024) throw Error();
    const source = await prepareImage(file);
    if (imageRevision !== revision || !editor.open) return;
    const canvas = document.createElement("canvas");
    for (const size of [360, 270, 180]) {
      const scale = Math.min(1, size / Math.max(source.width, source.height));
      canvas.width = Math.max(1, Math.round(source.width * scale));
      canvas.height = Math.max(1, Math.round(source.height * scale));
      canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/webp", .66);
      const candidate = encoded.startsWith("data:image/webp;") ? encoded : canvas.toDataURL("image/jpeg", .62);
      if (isAssociation(candidate)) {
        editingImage = candidate;
        showAssociation();
        return;
      }
    }
    throw Error();
  } catch {
    if (imageRevision !== revision || !editor.open) return;
    error.textContent = "无法制作联想图，请换一张小于 12 MB 的清晰图片。";
    error.hidden = false;
  } finally {
    if (imageRevision === revision) imagePending = false;
  }
}

function editWord(event) {
  event.preventDefault();
  const word = normalizeWord($("#editor-word").value);
  const meaning = $("#editor-meaning").value.trim();
  const error = $("#editor-error");
  if (imagePending) {
    error.textContent = "图片正在处理，请稍候再保存。";
    error.hidden = false;
    return;
  }
  if (!isEnglish(word) || !/\p{Script=Han}/u.test(meaning) || state.words.some(entry => entry.word === word && entry.word !== editingWord)) {
    error.textContent = !isEnglish(word) ? "请输入有效的英文单词或短语。" : !/\p{Script=Han}/u.test(meaning) ? "请输入中文释义。" : "这个单词已在生词簿中。";
    error.hidden = false;
    return;
  }
  const index = state.words.findIndex(entry => entry.word === editingWord);
  const reference = editingReference?.word === word ? editingReference : undefined;
  const entry = { ...(state.words[index] ?? reference), word, meaning, aliases: meaningParts($("#editor-aliases").value) };
  const mnemonic = $("#editor-mnemonic").value.trim();
  if (mnemonic) entry.mnemonic = mnemonic;
  else delete entry.mnemonic;
  if (isAssociation(editingImage)) entry.association = editingImage;
  else delete entry.association;
  if (editingWord && word !== editingWord) {
    for (const day of Object.values(state.learning.days)) {
      day.new = [...new Set(day.new.map(item => item === editingWord ? word : item))];
      day.review = [...new Set(day.review.map(item => item === editingWord ? word : item))];
    }
  }
  if (index < 0) state.words.unshift(entry);
  else state.words[index] = entry;
  if (currentResult?.word === word) currentResult = entry;
  if (currentResult?.word === editingWord && editingWord !== word) {
    currentResult = null;
    lookupPanel.hidden = true;
  }
  if (location.hash === "#lookup" || !location.hash) {
    $("#lookup-input").value = word;
    currentResult = entry;
    lookupPanel.hidden = false;
  }
  commit(index < 0 ? "已加入生词簿" : "已保存生词");
  editor.close();
  renderResult();
  renderBook();
  if (location.hash === "#books") library.refreshWord(word);
  if (!quiz) renderQuiz();
}

function startQuiz(entries, daily = false) {
  const deck = [...entries];
  for (let i = daily ? 0 : deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  quiz = { deck, index: 0, answers: [], daily };
  if (daily && location.hash !== "#quiz") location.hash = "quiz";
  else renderQuiz(true);
}

function renderQuiz(focus = false) {
  if (!quiz) {
    quizPanel.innerHTML = state.words.length
      ? `<div class="empty-state"><h2>准备练习 ${state.words.length} 个生词</h2><p>每题填写一个中文释义，常见近义词和你添加的答案也可通过。</p><button type="button" class="primary" id="start-quiz">开始练习</button></div>`
      : emptyMarkup("practice", "先收藏几个生词", "题目会从你的生词簿中抽取。", "去查单词", "#lookup");
    return;
  }
  const { deck, index, answers } = quiz;
  const entry = deck[index];
  if (!entry) {
    const correct = answers.filter(answer => answer.correct).length;
    const incorrect = answers.filter(answer => !answer.correct);
    wrongWords = incorrect.map(answer => answer.entry.word);
    quizPanel.innerHTML = `<div class="quiz-inner"><p class="eyebrow">本轮完成</p><h2>答对 ${correct} / ${deck.length} 题</h2>
      ${incorrect.length ? `<ul class="result-list">${incorrect.map(({ entry }) => `<li><strong lang="en">${safe(entry.word)}</strong> · ${safe(entry.meaning)}</li>`).join("")}</ul>` : '<p class="panel-message">本轮题目都答对了。</p>'}
      <div class="quiz-actions">${quiz.daily ? '<a href="#today" class="primary">回今日学习</a>' : `<button type="button" class="primary" id="${incorrect.length ? "retry-quiz" : "start-quiz"}">${incorrect.length ? "重练错词" : "再练一次"}</button><a class="secondary" href="#book">回生词簿</a>`}</div></div>`;
    if (focus) quizPanel.querySelector(".quiz-actions :is(button, a)")?.focus();
    return;
  }
  const answer = answers[index];
  const association = quiz.daily && state.learning.settings.images && !entry.attempts && !entry.memory && isAssociation(entry.association) ? entry.association : "";
  quizPanel.innerHTML = `<div class="quiz-inner">
    <div class="quiz-head"><span>英文 → 中文</span><span>第 ${index + 1} / ${deck.length} 题</span></div>
    <progress class="quiz-progress" aria-label="答题进度" max="${deck.length}" value="${answers.length}"></progress>
    <div class="quiz-prompt"><h2 class="word-display" lang="en">${safe(entry.word)}</h2></div>
    ${answer ? `
      <div class="quiz-result ${answer.correct ? "correct" : ""}" role="status"><strong>${answer.skipped ? "已跳过" : answer.correct ? "回答正确" : "与参考释义未匹配"}</strong>
        ${answer.text ? `<p>你的答案 · ${safe(answer.text)}</p>` : ""}
        <p>参考释义 · ${safe(entry.meaning)}</p>
      </div>
      <div class="quiz-actions"><button class="primary" id="next-quiz" type="button">${index + 1 === deck.length ? "查看结果" : "下一题"}</button>
      ${!answer.correct && !answer.skipped ? '<button class="secondary" id="accept-quiz" type="button">认作正确并记住答案</button>' : ""}</div>`
      : `${association ? `<details class="quiz-association"><summary>查看联想图</summary><img src="${association}" alt="这个单词的联想图"></details>` : ""}<form class="quiz-form" id="quiz-form"><label for="quiz-answer">你的答案</label><textarea id="quiz-answer" rows="2" maxlength="400" required></textarea>
        <div class="quiz-actions"><button class="primary" type="submit">提交答案</button><button class="secondary" id="skip-quiz" type="button">跳过</button></div></form>`}
    </div>`;
  if (focus) $(answer ? "#next-quiz" : "#quiz-answer")?.focus();
}

function submitAnswer(text, skipped = false) {
  const entry = quiz.deck[quiz.index];
  const correct = !skipped && gradeAnswer(text, entry);
  const answer = { text, skipped, correct, entry };
  quiz.answers[quiz.index] = answer;
  const saved = state.words.find(item => item.word === entry.word);
  if (saved) {
    saved.attempts = (saved.attempts || 0) + 1;
    saved.correct = (saved.correct || 0) + Number(correct);
    if (!skipped) answer.review = recordPractice(saved, state.learning, correct);
  }
  if (saved || correct) commitLearning(correct ? entry.word : null);
  renderQuiz(true);
}

function reviewAnswer() {
  const result = quiz.answers[quiz.index];
  if (!result || result.correct || result.skipped) return;
  const aliases = meaningParts(result.text).filter(part => /\p{Script=Han}/u.test(part));
  if (!aliases.length) {
    toast("请输入含中文的释义后再记为可接受答案。");
    return;
  }
  result.correct = true;
  const saved = state.words.find(item => item.word === result.entry.word);
  if (saved) {
    saved.aliases = [...new Set([...(saved.aliases ?? []), ...aliases])];
    saved.correct = (saved.correct || 0) + 1;
    correctPractice(saved, result.review);
  }
  commitLearning(result.entry.word, saved ? "已记住这个答案" : undefined);
  renderQuiz(true);
}

function scanTitle() {
  return `<div class="panel-heading"><h2 id="scan-title">图片识词</h2><button class="icon-button" type="button" id="close-scan" aria-label="关闭图片结果">${icon("close")}</button></div>`;
}

function renderScanResults() {
  const { canvas, entries } = scan;
  const marked = entries.filter(entry => entry.kind);
  const other = entries.filter(entry => !entry.kind);
  const chips = list => list.map(entry => `<button type="button" class="chip ${entry.kind}" data-scan-word="${safe(entry.word)}"${entry.kind ? ` title="${entry.kind === "highlight" ? "高亮" : "下划线"}"` : ""}>${safe(entry.word)}</button>`).join("");
  scanPanel.innerHTML = `${scanTitle()}<div class="scan-layout"><div class="scan-preview"><canvas id="scan-canvas" role="img" aria-label="带有词框的上传图片"></canvas></div><div>
    ${marked.length ? `<p class="scan-tips">找到 ${marked.length} 个可能带标记的词。点击单词查看释义。</p><div class="scan-words">${chips(marked)}</div>` : ""}
    ${!entries.length ? '<p class="scan-tips">未读到清晰的英文单词。请试试更清晰的截图，或在上方直接输入。</p>' : ""}
    ${!marked.length && other.length ? `<p class="scan-tips">未检测到明显标记。可以从识别结果中选词。</p><div class="scan-words">${chips(other)}</div>` : ""}
    ${marked.length && other.length ? `<details class="scan-more"><summary>其他识别词（${other.length}）</summary><div class="scan-words">${chips(other)}</div></details>` : ""}
    </div></div>`;
  drawPreview(canvas, $("#scan-canvas"), entries);
}

async function scanImage(file) {
  if (!file) return;
  if (!/^image\/(png|jpe?g|webp|(?:x-ms-)?bmp)$/.test(file.type) && !(file.type === "" && /\.(png|jpe?g|webp|bmp)$/i.test(file.name))) {
    toast("请选择 PNG、JPG、WEBP 或 BMP 图片。");
    return;
  }
  if (file.size > 18 * 1024 * 1024) {
    toast("请选择小于 18 MB 的图片。");
    return;
  }
  if (scan?.running) return;
  const revision = ++scanRevision;
  scan = { running: true };
  setHeroBusy(true);
  scanPanel.hidden = false;
  scanPanel.innerHTML = `${scanTitle()}<div class="scan-status" role="status"><p class="panel-message" id="scan-status-text">正在准备英语识别模型…</p><progress aria-label="识别进度" id="scan-progress" max="1"></progress></div>`;
  scrollToPanel(scanPanel);
  try {
    const canvas = await prepareImage(file);
    const entries = await recognizeWords(canvas, (status, progress) => {
      if (scanRevision !== revision || status !== "recognizing text") return;
      $("#scan-status-text").textContent = "正在识别英文和图片标记…";
      $("#scan-progress").value = progress;
    });
    if (scanRevision !== revision) return;
    scan = { canvas, entries };
    renderScanResults();
  } catch {
    if (scanRevision !== revision) return;
    scan = null;
    scanPanel.innerHTML = `${scanTitle()}<p class="form-error">这张图片暂时无法识别。请换一张清晰图片，或直接输入单词。</p>`;
  } finally {
    if (scanRevision === revision) setHeroBusy(false);
  }
}

$("#lookup-form").addEventListener("submit", event => {
  event.preventDefault();
  lookup($("#lookup-input").value);
});
$("#word-form").addEventListener("submit", editWord);
$("#close-dialog").addEventListener("click", () => editor.close());
$("#add-word").addEventListener("click", () => openEditor());
$("#choose-editor-image")?.addEventListener("click", () => $("#editor-image").click());
$("#editor-image").addEventListener("change", event => {
  const input = event.target;
  void attachAssociation(input.files[0]);
  input.value = "";
});
$("#remove-association").addEventListener("click", () => {
  imageRevision++;
  imagePending = false;
  editingImage = undefined;
  $("#editor-error").hidden = true;
  showAssociation();
});
$("#clear-history").addEventListener("click", () => {
  if (!confirm("清空最近查询记录？")) return;
  state.history = [];
  commit();
  renderHistory();
});
historyPanel.addEventListener("click", event => {
  const button = event.target.closest("[data-remove-history]");
  if (!button) return;
  const index = state.history.findIndex(entry => entry.word === button.dataset.removeHistory);
  if (index < 0) return;
  state.history.splice(index, 1);
  commit();
  renderHistory();
  const remaining = historyPanel.querySelectorAll("[data-remove-history]");
  const nextButton = remaining[Math.min(index, remaining.length - 1)];
  (nextButton ?? $("#lookup-input")).focus({ preventScroll: true });
});

const imageInput = $("#image-input");
const dropZone = $("#drop-zone");
const pasteImage = $("#paste-image");
const uploadActions = $("#upload-actions");
dropZone.addEventListener("click", () => imageInput.click());
pasteImage.addEventListener("paste", event => {
  event.preventDefault();
  const clipboard = event.clipboardData;
  if (!clipboard) return;
  const file = [...clipboard.files].find(item => item.type.startsWith("image/"))
    ?? [...clipboard.items].find(item => item.type.startsWith("image/"))?.getAsFile();
  pasteImage.value = "";
  if (file) {
    void scanImage(file);
    return;
  }
  const text = normalizeWord(clipboard.getData("text/plain"));
  if (text.length <= 100 && isEnglish(text)) void lookup(text);
  else toast("剪贴板里没有可识别的截图。请先复制图片再粘贴。");
});
pasteImage.addEventListener("keydown", event => {
  if (event.key !== "Enter" || event.isComposing) return;
  event.preventDefault();
  if (pasteImage.value.trim()) void lookup(pasteImage.value);
  pasteImage.value = "";
});
imageInput.addEventListener("change", () => {
  scanImage(imageInput.files[0]);
  imageInput.value = "";
});
uploadActions.addEventListener("dragover", event => {
  event.preventDefault();
  uploadActions.classList.add("dragover");
});
uploadActions.addEventListener("dragleave", event => {
  if (!uploadActions.contains(event.relatedTarget)) uploadActions.classList.remove("dragover");
});
uploadActions.addEventListener("drop", event => {
  event.preventDefault();
  uploadActions.classList.remove("dragover");
  composerShell?.classList.remove("dragover");
  scanImage(event.dataTransfer.files[0]);
});
if (composerShell) {
  composerShell.addEventListener("dragover", event => {
    event.preventDefault();
    composerShell.classList.add("dragover");
  });
  composerShell.addEventListener("dragleave", event => {
    if (!composerShell.contains(event.relatedTarget)) composerShell.classList.remove("dragover");
  });
  composerShell.addEventListener("drop", event => {
    if (uploadActions.contains(event.target)) return;
    event.preventDefault();
    composerShell.classList.remove("dragover");
    scanImage(event.dataTransfer.files[0]);
  });
}

$("#sidebar-collapse")?.addEventListener("click", () => setSidebarCollapsed(true));
$("#sidebar-expand")?.addEventListener("click", () => setSidebarCollapsed(false));
$("#quick-lookup-btn")?.addEventListener("click", focusLookup);
$("#theme-toggle")?.addEventListener("click", () => {
  const theme = state.appearance.theme === "ivory" ? "charcoal" : "ivory";
  if (saveAppearance({ ...state.appearance, theme })) {
    if (location.hash === "#today") renderToday();
    if (location.hash === "#looks") renderWardrobe();
  }
});
document.addEventListener("keydown", event => {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  if (document.querySelector("dialog[open]")) return;
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.activeElement?.isContentEditable) return;
  event.preventDefault();
  focusLookup();
});

document.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  const { word, speak: audible, edit, remove, scanWord } = button.dataset;
  if (word) lookup(word);
  if (audible) speak(audible);
  if (edit) openEditor(edit);
  if (lookupPanel.contains(button)) {
    if (button.dataset.relatedWord) void lookup(button.dataset.relatedWord);
    if (button.dataset.entryNote) {
      openEditor(button.dataset.entryNote);
      $("#editor-mnemonic").focus();
    }
  }
  if (remove && confirm(`从生词簿移除 “${remove}”？`)) {
    state.words = state.words.filter(entry => entry.word !== remove);
    commit("已移除生词");
    renderBook();
    renderResult();
  }
  if (scanWord) {
    scanPanel.querySelectorAll("[data-scan-word]").forEach(item => item.classList.toggle("selected", item === button));
    drawPreview(scan.canvas, $("#scan-canvas"), scan.entries, scanWord);
    lookup(scanWord);
  }
  switch (button.id) {
    case "save-result":
      saveEntry(currentResult);
      break;
    case "close-scan":
      scanRevision++;
      scan = null;
      scanPanel.hidden = true;
      pasteImage.focus();
      break;
    case "start-quiz":
      if (state.words.length) startQuiz(state.words);
      break;
    case "retry-quiz": {
      const entries = state.words.filter(entry => wrongWords.includes(entry.word));
      if (entries.length) startQuiz(entries);
      else { quiz = null; renderQuiz(); }
      break;
    }
    case "skip-quiz":
      submitAnswer("", true);
      break;
    case "accept-quiz":
      reviewAnswer();
      break;
    case "next-quiz":
      quiz.index++;
      renderQuiz(true);
      break;
  }
});

bookPanel.addEventListener("input", event => {
  if (event.target.id === "book-filter") renderBookRows(event.target.value);
});
bookPanel.addEventListener("click", event => {
  const button = event.target.closest("[data-book-tier]");
  if (!button || button.dataset.bookTier === bookTier) return;
  bookTier = button.dataset.bookTier;
  bookPanel.querySelectorAll("[data-book-tier]").forEach(item => item.setAttribute("aria-pressed", item === button));
  renderBookRows($("#book-filter").value);
});
studyPanel.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  switch (button.id) {
    case "pure-mode":
      state.learning.settings.pure = !state.learning.settings.pure;
      commit();
      renderToday();
      $("#pure-mode").focus();
      break;
    case "start-daily": {
      if (quiz?.daily && quiz.index < quiz.deck.length) {
        location.hash = "quiz";
        break;
      }
      const plan = dailyPlan(state.words, state.learning);
      const entries = [...plan.review, ...plan.fresh];
      if (entries.length) startQuiz(entries, true);
      break;
    }
    case "daily-checkin":
      if (checkIn(state.learning)) {
        commit("今天的学习已记录");
        renderToday();
      }
      break;
    case "daily-reminders":
      void toggleReminders();
      break;
    case "daily-sync":
      sync.toggle();
      break;
    case "export-backup":
      exportBackup();
      break;
    case "choose-backup":
      $("#backup-input").click();
      break;
    case "sync-use-local":
      if (confirm("用这台设备的数据替换云端学习记录？")) void sync.resolve(true);
      break;
    case "sync-use-cloud":
      if (confirm("用云端数据替换这台设备的学习记录？")) void sync.resolve(false);
      break;
  }
});
studyPanel.addEventListener("submit", event => {
  if (event.target.id !== "study-form") return;
  event.preventDefault();
  const form = new FormData(event.target);
  state.learning = learningState({
    ...state.learning,
    settings: {
      ...state.learning.settings,
      newLimit: Number(form.get("newLimit")),
      reviewLimit: Number(form.get("reviewLimit")),
      retention: Number(form.get("retention")),
      images: form.has("images"),
    },
  });
  commit("学习设置已保存");
  renderToday();
});
studyPanel.addEventListener("change", event => {
  if (event.target.id === "backup-input") {
    const [file] = event.target.files;
    event.target.value = "";
    if (file) void restoreBackup(file);
    return;
  }
  if (event.target.id !== "memory-word") return;
  memoryWord = event.target.value;
  renderToday();
  $("#memory-word").focus();
});
quizPanel.addEventListener("submit", event => {
  if (event.target.id !== "quiz-form") return;
  event.preventDefault();
  const answer = $("#quiz-answer");
  const text = answer.value.trim();
  if (!/\p{Script=Han}/u.test(text)) {
    answer.setCustomValidity("请输入中文释义。");
    answer.reportValidity();
    return;
  }
  submitAnswer(text);
});
quizPanel.addEventListener("input", event => {
  if (event.target.id === "quiz-answer") event.target.setCustomValidity("");
});
window.addEventListener("hashchange", () => {
  route();
  window.scrollTo({ top: 0, behavior: "instant" });
});
window.addEventListener("storage", event => {
  if (event.key !== key) return;
  state = readState();
  renderCounts();
  renderHistory();
  renderResult();
  if (location.hash === "#book") renderBook();
  if (location.hash === "#quiz" && !quiz) renderQuiz();
  if (location.hash === "#today") renderToday();
  if (location.hash === "#books") void library.render();
  if (location.hash === "#looks") renderWardrobe();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) return;
  void sync.refresh();
  void refreshHabits();
});
window.addEventListener("online", sync.refresh);
setInterval(() => {
  void sync.refresh();
  void refreshHabits();
}, 45_000);

if (storedValue(sidebarPreference) === "collapsed") document.documentElement.dataset.sidebar = "collapsed";
renderCounts();
renderHistory();
route();
updateSyncStatus(sync.status());
void sync.refresh();
void refreshHabits();
