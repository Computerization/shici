import { dayKey } from "./learning.js";
import { bookEntries, parseBookText, planWordbook, readBookPdf } from "./wordbooks.js";
import { renderEntryDetails } from "./entry-details.js";

const dateLabel = date => date.slice(5).replace("-", "月") + "日";

export function mountLibrary(panel, editor, actions) {
  const { getBooks, commit, commitLearning, safe, icon, resolve, contains, editNote, save, speak, toast } = actions;
  const form = editor.querySelector("form");
  const fileInput = editor.querySelector("#library-file");
  const fileButton = editor.querySelector("#choose-library-file");
  const fileNameLabel = editor.querySelector("#library-file-name");
  const draft = editor.querySelector("#library-draft");
  const fileStatus = editor.querySelector("#library-file-status");
  const detailsDialog = document.querySelector("#volume-detail-dialog");
  const detailsTitle = detailsDialog.querySelector("#volume-detail-title");
  const detailsBody = detailsDialog.querySelector("#volume-detail-body");
  let selected;
  let entries = [];
  let pendingFile = false;
  let fileRevision = 0;
  let viewRevision = 0;
  let session;
  let listLimit = 30;
  let query = "";
  let dialogSource;
  let dialogDetails;
  let dialogRevision = 0;

  function activeBook() {
    return getBooks().find(book => book.id === selected);
  }

  function openEditor() {
    fileRevision++;
    pendingFile = false;
    form.reset();
    fileStatus.textContent = "";
    if (fileNameLabel) fileNameLabel.textContent = "PDF、TXT 或 CSV";
    editor.showModal();
  }

  async function render() {
    const books = getBooks();
    const book = activeBook() ?? books[0];
    selected = book?.id;
    const revision = ++viewRevision;
    if (!book) {
      panel.innerHTML = `<div class="empty-state"><h2>还没有词书</h2><p>导入 PDF、TXT 或 CSV，或手动输入词表，即可安排每日背词计划。</p><button type="button" class="primary" id="empty-open-library">${icon("plus")}新增词书</button></div>`;
      return;
    }
    panel.innerHTML = `
      <div class="library-layout">
        <aside class="library-shelf" aria-label="我的词书"><h2>我的词书</h2>
          ${books.map(item => `<button type="button" class="volume-link" data-volume="${safe(item.id)}" aria-pressed="${item.id === selected}">${icon("book")}<span>${safe(item.name)}</span></button>`).join("")}
        </aside>
        <div id="volume-content" class="volume-content"><p class="volume-block muted" role="status">正在打开词书…</p></div>
      </div>`;
    try {
      const loaded = await bookEntries(book);
      if (revision !== viewRevision) return;
      entries = loaded;
      if (session?.bookId === book.id) renderFlash();
      else renderVolume(book);
    } catch {
      if (revision === viewRevision) panel.querySelector("#volume-content").innerHTML =
        '<div class="volume-block"><p>这本词书暂时无法加载。</p><button type="button" class="secondary" id="retry-volume">重试</button></div>';
    }
  }

  function wordRows() {
    const needle = query.toLowerCase().trim();
    const filtered = entries.filter(entry => entry.word.includes(needle) || entry.meaning.includes(needle));
    return (filtered.slice(0, listLimit).map(entry => `<button type="button" class="volume-word" data-volume-word="${safe(entry.word)}">
      <strong lang="en">${safe(entry.word)}</strong><span>${safe(entry.meaning || "查看详情")}</span></button>`).join("") || '<p class="muted">没有匹配的词。</p>') +
      (filtered.length > listLimit ? '<button type="button" class="text-button" id="more-volume-words">显示更多</button>' : "");
  }

  function renderVolume(book) {
    const content = panel.querySelector("#volume-content");
    const learned = new Set(book.learned);
    const remaining = entries.filter(entry => !learned.has(entry.word)).length;
    const plan = book.plan;
    const today = dayKey();
    const openPlan = !plan;
    const due = plan?.days.find(day => day.date <= today && day.words.some(word => !learned.has(word)));
    const next = plan?.days.find(day => day.date > today && day.words.some(word => !learned.has(word)));
    const defaults = { start: today, cycle: Math.min(30, Math.max(remaining, 1)), studyDays: Math.min(20, Math.max(remaining, 1)), total: Math.min(remaining, 100) };
    content.innerHTML = `
      <section class="volume-block">
        <header class="volume-head"><div><h2>${safe(book.name)}</h2><p>${entries.length} 个词 · 已学 ${entries.length - remaining} 个</p></div>
          ${due ? `<button type="button" class="primary" data-plan-day="${due.date}">开始背词</button>` : ""}
        </header>
        ${plan ? `<div class="plan-overview"><span>周期 <strong>${plan.cycle} 天</strong></span><span>学习 <strong>${plan.studyDays} 天</strong></span><span>本期 <strong>${plan.total} 词</strong></span></div>
          <p class="plan-message">${due ? `${dateLabel(due.date)}还有 ${due.words.filter(word => !learned.has(word)).length} 个词待学。` : next ? `下次安排在 ${dateLabel(next.date)}。` : "本期词书任务已完成。"}</p>` : ""}
        ${remaining ? `<details class="plan-editor" ${openPlan ? "open" : ""}>
          <summary>${plan ? "重新安排未学单词" : "制定背词计划"}</summary>
          <form id="volume-plan-form">
            <div class="plan-fields">
              <label>开始日期<input required name="start" type="date" value="${plan?.start ?? defaults.start}"></label>
              <label>总周期（天）<input required name="cycle" type="number" min="1" max="730" value="${plan?.cycle ?? defaults.cycle}"></label>
              <label>学习天数<input required name="studyDays" type="number" min="1" max="730" value="${Math.min(remaining, plan?.studyDays ?? defaults.studyDays)}"></label>
              <label>本期词数<input required name="total" type="number" min="1" max="${remaining}" value="${defaults.total}"></label>
            </div>
            <p class="settings-note">每天的任务量最多相差 1 个词。学习天数少于总周期时，会穿插休息日。</p>
            <p id="volume-plan-error" role="alert" class="form-error" hidden></p>
            <button class="primary" type="submit">生成计划</button>
          </form>
        </details>` : ""}
      </section>
      ${plan ? `<details class="volume-block plan-calendar" open><summary>每日安排</summary>
        <ol>${plan.days.map(day => {
          const done = day.words.filter(word => learned.has(word)).length;
          return `<li><time datetime="${day.date}">${dateLabel(day.date)}</time>
            <span>${day.words.length ? `已学 ${done} / ${day.words.length} 词` : "休息日"}</span>
            ${day.words.length > done ? `<button type="button" class="text-button" data-plan-day="${day.date}" aria-label="背 ${dateLabel(day.date)} 的词">背这一天</button>` : ""}</li>`;
        }).join("")}</ol>
      </details>` : ""}
      <details class="volume-block volume-list"><summary>浏览词表</summary>
        <input type="search" id="volume-query" aria-label="筛选词书" placeholder="按英文或中文筛选" value="${safe(query)}">
        <div id="volume-words">${wordRows()}</div>
      </details>`;
  }

  function phoneticMarkup(entry) {
    return entry.phonetic ? `<span lang="en" class="entry-phonetic">/${safe(entry.phonetic)}/</span>` : "";
  }

  function saveButton(entry) {
    const saved = contains(entry.word);
    return `<button type="button" class="secondary" data-save-details ${saved || !entry.meaning ? "disabled" : ""}>${saved ? "已收藏" : "加入生词簿"}</button>`;
  }

  function infoMarkup(data) {
    const notice = data.unavailable ? "字典补充暂时无法读取。" : data.entry.meaning ? "" : "暂未收录这个词的释义。";
    return (notice ? `<p class="panel-message">${notice}</p>` : "") + renderEntryDetails(data.entry, safe, data.definitions);
  }

  async function showWordDetails(source) {
    const revision = ++dialogRevision;
    dialogSource = source;
    dialogDetails = undefined;
    detailsTitle.textContent = source.word;
    detailsBody.innerHTML = '<p class="panel-message">正在读取词条…</p>';
    if (!detailsDialog.open) detailsDialog.showModal();
    const result = await resolve(source);
    if (revision !== dialogRevision || !detailsDialog.open) return;
    dialogDetails = result;
    detailsBody.innerHTML = `
      <div class="word-meta detail-toolbar">
        ${phoneticMarkup(result.entry)}
        <button class="icon-button" data-speak="${safe(source.word)}" type="button" aria-label="朗读单词">${icon("sound")}</button>
        ${saveButton(result.entry)}
      </div>
      ${infoMarkup(result)}`;
  }

  function handleEntryAction(button, data) {
    if (button.dataset.relatedWord) {
      const word = button.dataset.relatedWord;
      void showWordDetails(entries.find(item => item.word === word) ?? { word });
      return true;
    }
    if (button.dataset.entryNote && data) {
      editNote(data.entry);
      return true;
    }
    if (button.hasAttribute("data-save-details") && data?.entry.meaning) {
      save(data.entry);
      button.textContent = "已收藏";
      button.disabled = true;
      return true;
    }
    return false;
  }

  function renderFlash(focus = false) {
    const content = panel.querySelector("#volume-content");
    if (!session) return;
    const entry = session.entries[session.index];
    if (!entry) {
      content.innerHTML = `<section class="volume-block"><h2>这次背词已结束</h2><p class="panel-message">${session.finished} 个词记为已学。</p><button class="primary" type="button" id="finish-volume">回到学习计划</button></section>`;
      if (focus) content.querySelector("button").focus();
      return;
    }
    content.innerHTML = `
      <section class="volume-block flash-block">
        <div class="quiz-head"><span>${dateLabel(session.date)}的任务</span><span>第 ${session.index + 1} / ${session.entries.length} 词</span></div>
        <progress class="quiz-progress" aria-label="背词进度" value="${session.index}" max="${session.entries.length}"></progress>
        <div class="quiz-prompt"><h2 class="word-display" lang="en">${safe(entry.word)}</h2><button class="icon-button" type="button" id="speak-volume" aria-label="朗读单词">${icon("sound")}</button></div>
        ${session.details ? `<section class="flash-details" aria-label="单词详情" tabindex="-1">${phoneticMarkup(session.details.entry)}${infoMarkup(session.details)}</section>` : ""}
        <div class="quiz-actions">${session.details ?
          `<button type="button" class="primary" id="learn-volume">记为已学</button>${saveButton(session.details.entry)}` :
          '<button type="button" class="primary" id="reveal-volume">显示释义</button>'}
          <button type="button" class="secondary" id="skip-volume">稍后再学</button>
          <button type="button" class="text-button" id="finish-volume">回到计划</button>
        </div>
      </section>`;
    if (focus) content.querySelector(".flash-details, .primary")?.focus();
  }

  function beginDay(book, date) {
    const learned = new Set(book.learned);
    const day = book.plan?.days.find(item => item.date === date);
    if (!day) return;
    const pending = new Set(day.words.filter(word => !learned.has(word)));
    const queue = entries.filter(entry => pending.has(entry.word));
    if (queue.length) {
      session = { bookId: book.id, date, entries: queue, index: 0, finished: 0, details: null };
      renderFlash(true);
    }
  }

  async function reveal(button, focus = true) {
    const activeSession = session;
    const entry = session?.entries[session.index];
    if (!entry) return;
    if (button) {
      button.disabled = true;
      button.textContent = "正在读取…";
    }
    const data = await resolve(entry);
    if (activeSession !== session || entry !== session.entries[session.index]) return;
    session.details = data;
    renderFlash(focus);
  }

  document.querySelector("#open-library-editor").addEventListener("click", openEditor);
  editor.querySelector("#close-library-editor").addEventListener("click", () => editor.close());
  editor.addEventListener("close", () => { fileRevision++; pendingFile = false; });
  detailsDialog.querySelector("#close-volume-detail").addEventListener("click", () => detailsDialog.close());
  detailsDialog.addEventListener("close", () => { dialogRevision++; dialogSource = dialogDetails = undefined; });
  detailsBody.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button) handleEntryAction(button, dialogDetails);
  });
  fileButton?.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const revision = ++fileRevision;
    pendingFile = true;
    if (fileNameLabel) fileNameLabel.textContent = file.name;
    fileStatus.textContent = "正在读取文件…";
    try {
      if (file.size > 30 * 1024 * 1024) throw Error("请选择小于 30 MB 的词表文件。");
      const parsed = /\.pdf$/i.test(file.name)
        ? await readBookPdf(file, (page, total) => { if (revision === fileRevision) fileStatus.textContent = `正在读取第 ${page} / ${total} 页…`; })
        : parseBookText(await file.text());
      if (revision !== fileRevision) return;
      if (!parsed.length) throw Error("未读到英文词条。扫描版 PDF 可先复制文字再粘贴到下方。");
      draft.value = parsed.map(entry => entry.word + (entry.meaning ? "\t" + entry.meaning : "")).join("\n");
      const name = form.elements.namedItem("name");
      if (!name.value.trim()) name.value = file.name.replace(/\.[^.]+$/, "").slice(0, 60);
      fileStatus.textContent = `读取到 ${parsed.length} 个词。保存前可以检查或修改词表。`;
    } catch (error) {
      if (revision === fileRevision) fileStatus.textContent = error.message || "无法读取这个文件。";
    } finally {
      if (revision === fileRevision) { pendingFile = false; fileInput.value = ""; }
    }
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (pendingFile) return;
    const name = String(new FormData(form).get("name") ?? "").trim();
    const imported = parseBookText(draft.value);
    if (!name || !imported.length) {
      fileStatus.textContent = "请输入词书名称和至少一个英文词。";
      return;
    }
    if (imported.length > 12000) {
      fileStatus.textContent = "每本词书最多可保存 12,000 个词，请分成两本导入。";
      return;
    }
    const book = { id: crypto.randomUUID(), name, entries: imported, learned: [] };
    getBooks().push(book);
    if (!commit("词书已添加")) {
      getBooks().pop();
      fileStatus.textContent = "浏览器存储空间不足，请缩短词表再保存。";
      return;
    }
    selected = book.id;
    session = undefined;
    query = "";
    listLimit = 30;
    editor.close();
    void render();
  });
  panel.addEventListener("submit", event => {
    if (event.target.id !== "volume-plan-form") return;
    event.preventDefault();
    const book = activeBook();
    const input = new FormData(event.target);
    const previous = book.plan;
    try {
      book.plan = planWordbook(entries, book.learned, {
        start: input.get("start"), cycle: Number(input.get("cycle")),
        studyDays: Number(input.get("studyDays")), total: Number(input.get("total")),
      });
      if (!commit("背词计划已保存")) {
        book.plan = previous;
        throw Error("浏览器存储空间不足，计划暂未保存。");
      }
      renderVolume(book);
    } catch (error) {
      const notice = panel.querySelector("#volume-plan-error");
      notice.textContent = error.message;
      notice.hidden = false;
    }
  });
  panel.addEventListener("input", event => {
    if (event.target.id !== "volume-query") return;
    query = event.target.value;
    listLimit = 30;
    panel.querySelector("#volume-words").innerHTML = wordRows();
  });
  panel.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const book = activeBook();
    if (button.id === "empty-open-library") {
      openEditor();
      return;
    }
    if (button.dataset.volume) {
      selected = button.dataset.volume;
      session = undefined;
      query = "";
      listLimit = 30;
      void render();
      return;
    }
    if (button.dataset.volumeWord) {
      const entry = entries.find(item => item.word === button.dataset.volumeWord);
      if (entry) void showWordDetails(entry);
      return;
    }
    if (handleEntryAction(button, session?.details)) return;
    if (button.dataset.planDay && book) beginDay(book, button.dataset.planDay);
    if (button.id === "retry-volume") void render();
    if (button.id === "more-volume-words") {
      listLimit += 30;
      panel.querySelector("#volume-words").innerHTML = wordRows();
    }
    const entry = session?.entries[session.index];
    switch (button.id) {
      case "reveal-volume": void reveal(button); break;
      case "speak-volume": if (entry) speak(entry.word); break;
      case "learn-volume":
        if (entry && book && !book.learned.includes(entry.word)) {
          book.learned.push(entry.word);
          if (!commitLearning(entry.word)) {
            book.learned.pop();
            return;
          }
          session.finished++;
        }
        // Continue after recording the current word.
      case "skip-volume":
        if (session) {
          session.index++;
          session.details = null;
          renderFlash(true);
        }
        break;
      case "finish-volume":
        session = undefined;
        if (book) renderVolume(book);
        break;
    }
  });
  function refreshWord(word) {
    if (detailsDialog.open && dialogSource?.word === word) void showWordDetails(dialogSource);
    if (session?.details && session.entries[session.index]?.word === word) void reveal(undefined, false);
  }

  return { render, refreshWord };
}
