import { dailyPlan, memoryChart } from "./learning.js";

const clock = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

function duration(days) {
  if (days < 1 / 24) return Math.max(1, Math.round(days * 1440)) + " 分钟";
  if (days < 1) return (days * 24).toFixed(1).replace(/\.0$/, "") + " 小时";
  return days.toFixed(days < 10 ? 1 : 0).replace(/\.0$/, "") + " 天";
}

export function renderStudy(panel, state, options) {
  const { safe, icon, inSession, chosenWord, sync, reminders } = options;
  const now = new Date();
  const plan = dailyPlan(state.words, state.learning, now);
  const settings = state.learning.settings;
  const settingsOpen = panel.querySelector("#daily-settings")?.open;
  const learned = state.words.filter(entry => memoryChart(entry, now)).sort((a, b) => a.word.localeCompare(b.word));
  const word = learned.find(entry => entry.word === chosenWord) ?? learned[0];
  const completedDays = Object.values(state.learning.days).filter(day => day.checkIn).length;
  const canStart = inSession || plan.fresh.length + plan.review.length > 0;
  const checkLabel = plan.checkedIn ? "今日已打卡" : "为今天打卡";
  const next = plan.nextAt ? clock.format(plan.nextAt) : "";
  const dueInfo = plan.due.length
    ? `有 ${plan.due.length} 个词已到复习时间，今天安排 ${plan.review.length} 个。`
    : next ? `下一次复习预计在 ${next}。` : "完成一次练习后，拾词会安排下一次复习。";
  panel.innerHTML = `
    <div class="daily-top-split">
      <section class="daily-zone daily-plan" aria-labelledby="plan-title">
        <header class="daily-head">
          <h2 id="plan-title">学习计划</h2>
          <button type="button" id="pure-mode" class="mode-toggle" role="switch" aria-checked="${settings.pure}"><span></span>纯学模式</button>
        </header>
        <p class="zone-status">${safe(dueInfo)}</p>
        <div class="daily-meters">
          <div><span>到期复习</span><strong>${plan.review.length}</strong><small>${plan.reviewed} / ${settings.reviewLimit}</small></div>
          <div><span>待学新词</span><strong>${plan.fresh.length}</strong><small>${plan.newDone} / ${settings.newLimit}</small></div>
        </div>
        <div class="daily-cta-row">
          ${!state.words.length ? '<a href="#lookup" class="primary">去查单词</a>' :
            `<button type="button" id="start-daily" class="primary" ${canStart ? "" : "disabled"}>${inSession ? "继续今日学习" : canStart ? "开始学习" : "暂无待学"}</button>`}
        </div>
      </section>

      <section class="daily-zone daily-checkin" aria-labelledby="checkin-title">
        <header class="daily-head">
          <h2 id="checkin-title">学习打卡</h2>
          <small class="mono-stat">累计 ${completedDays} 天</small>
        </header>
        <p class="zone-status">${plan.checkedIn ? "今日已记录" : "完成一题后可打卡"}</p>
        <div class="checkin-actions">
          <button type="button" id="daily-checkin" class="secondary" ${plan.checkedIn || !(plan.newDone + plan.reviewed) ? "disabled" : ""}>${checkLabel}</button>
        </div>
        ${settings.pure ? "" : `<div class="garden"><span>学习花园</span><div class="garden-leaves" aria-label="花园已长出 ${Math.min(completedDays, 7)} 片叶子">${Array.from({ length: 7 }, (_, i) => `<i class="${i < completedDays ? "grown" : ""}" aria-hidden="true"></i>`).join("")}</div></div>`}
      </section>
    </div>

    <section class="daily-zone memory-section" aria-labelledby="memory-title">
      <header class="daily-head">
        <h2 id="memory-title">记忆曲线</h2>
        ${word ? `<select id="memory-word" aria-label="选择要查看的单词">${learned.map(entry => `<option value="${safe(entry.word)}" ${entry.word === word.word ? "selected" : ""}>${safe(entry.word)}</option>`).join("")}</select>` : ""}
      </header>
      ${word ? `<div id="memory-plot"></div>` : '<p class="zone-status">完成一次作答后显示记忆曲线。</p>'}
    </section>

    <details id="daily-settings" class="daily-zone daily-settings" ${settingsOpen ? "open" : ""}>
      <summary>学习设置与数据</summary>
      <form id="study-form">
        <div class="study-fields">
          <label>每日新词上限 <input name="newLimit" type="number" min="0" max="100" required value="${settings.newLimit}"></label>
          <label>每日复习上限 <input name="reviewLimit" type="number" min="0" max="200" required value="${settings.reviewLimit}"></label>
          <label>目标记忆率（%） <input name="retention" type="number" min="75" max="97" required value="${settings.retention}"></label>
        </div>
        <label class="study-option"><input type="checkbox" name="images" ${settings.images ? "checked" : ""}> 初学时允许查看联想图</label>
        <button class="primary" type="submit">保存设置</button>
      </form>
      <div class="study-service">
        <div><h3>到期提醒</h3><p>页面打开期间提醒复习</p></div>
        <button class="secondary" type="button" id="daily-reminders" ${reminders.available ? "" : "disabled"}>${reminders.enabled ? "关闭提醒" : "开启提醒"}</button>
      </div>
      <div class="study-service">
        <div><h3>数据备份</h3><p>导出或导入 JSON 备份</p></div>
        <div class="backup-actions">
          <button class="secondary" type="button" id="export-backup">导出</button>
          <button class="secondary" type="button" id="choose-backup">导入</button>
          <input type="file" id="backup-input" accept=".json,application/json" hidden>
        </div>
      </div>
      <div class="study-service">
        <div><h3>多端同步</h3><p id="sync-status" role="status">${safe(sync.message)}</p></div>
        <button class="secondary" type="button" id="daily-sync" ${sync.available ? "" : "hidden"}>${sync.enabled ? "暂停同步" : "启用同步"}</button>
      </div>
      <div class="sync-conflict" id="sync-conflict" ${sync.conflict ? "" : "hidden"}><p>本机与云端均有改动，请选择保留版本。</p><button type="button" class="secondary" id="sync-use-local">使用本机</button> <button type="button" class="secondary" id="sync-use-cloud">使用云端</button></div>
    </details>`;
  if (word) drawMemory(panel.querySelector("#memory-plot"), word, now);
}

function drawMemory(panel, word, now) {
  const chart = memoryChart(word, now);
  const probability = Math.round(chart.chance(chart.past) * 100);
  panel.innerHTML = `
    <div class="memory-metrics">
      <div><small>当前预计记忆率</small><strong>${probability}%</strong></div>
      <div><small>记忆稳定性</small><strong>${duration(chart.stability)}</strong></div>
      <div><small>预计复习时间</small><strong>${clock.format(chart.due)}</strong></div>
    </div>
    <canvas class="memory-canvas" aria-label="预测记忆率随时间下降的曲线"></canvas>
    <p class="memory-caption">从上次作答起 · 圆点表示当前估计 · 虚线表示计划复习</p>`;
  const canvas = panel.querySelector("canvas");
  const width = Math.max(240, Math.round(canvas.getBoundingClientRect().width));
  const height = 160;
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext("2d");
  const palette = getComputedStyle(canvas);
  const accent = palette.getPropertyValue("--accent").trim() || "#d97757";
  const paper = palette.getPropertyValue("--paper").trim() || "#262624";
  const muted = palette.getPropertyValue("--muted").trim() || "#9a9c92";
  const stroke = palette.getPropertyValue("--rule").trim() || "rgba(222,220,209,0.11)";
  const warn = palette.getPropertyValue("--warn").trim() || "#d6a15e";
  ctx.scale(ratio, ratio);
  const left = 44, right = width - 12, top = 16, bottom = height - 24;
  const floor = Math.max(0, Math.floor(chart.chance(chart.range) * 10) / 10 - .1);
  const x = days => left + (right - left) * days / chart.range;
  const y = chance => bottom - (bottom - top) * (chance - floor) / (1 - floor);

  ctx.font = '11px "Anthropic Mono Variable", ui-monospace, monospace';
  ctx.fillStyle = muted;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1;
  for (const rate of [1, (1 + floor) / 2, floor]) {
    const level = Math.round(y(rate)) + 0.5;
    ctx.beginPath();
    ctx.moveTo(left, level);
    ctx.lineTo(right, level);
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillText(Math.round(rate * 100) + "%", 2, level + 4);
  }
  ctx.textAlign = "left";
  ctx.fillText("0", left, height - 6);
  ctx.textAlign = "right";
  ctx.fillText(duration(chart.range), right, height - 6);

  // Soft terracotta fill beneath the forgetting curve
  const points = [];
  for (let step = 0; step <= 80; step++) {
    const days = chart.range * step / 80;
    points.push([x(days), y(chart.chance(days))]);
  }
  const fillGrad = ctx.createLinearGradient(0, top, 0, bottom);
  const isHex6 = /^#[0-9a-f]{6}$/i.test(accent);
  fillGrad.addColorStop(0, isHex6 ? accent + "33" : "rgba(217, 119, 87, 0.2)");
  fillGrad.addColorStop(1, isHex6 ? accent + "00" : "rgba(217, 119, 87, 0)");
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.moveTo(points[0][0], bottom);
  for (const [px, py] of points) ctx.lineTo(px, py);
  ctx.lineTo(points[points.length - 1][0], bottom);
  ctx.closePath();
  ctx.fill();

  // Planned review vertical dashed line
  const dueX = x(chart.dueInDays);
  ctx.strokeStyle = warn;
  ctx.lineWidth = 1.25;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(dueX, top);
  ctx.lineTo(dueX, bottom);
  ctx.stroke();
  ctx.setLineDash([]);

  // Primary forgetting curve line
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();

  // Current position marker
  const nowX = x(chart.past);
  const nowY = y(chart.chance(chart.past));
  ctx.fillStyle = paper;
  ctx.beginPath();
  ctx.arc(nowX, nowY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(nowX, nowY, 3.8, 0, Math.PI * 2);
  ctx.fill();
}
