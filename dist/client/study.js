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
    <div class="daily-grid">
      <section class="card daily-plan" aria-labelledby="plan-title">
        <header class="daily-head"><div><h2 id="plan-title">学习计划</h2><p>${safe(dueInfo)}</p></div><button type="button" id="pure-mode" class="mode-toggle" role="switch" aria-checked="${settings.pure}"><span></span>纯学模式</button></header>
        <div class="daily-meters">
          <div><span>到期复习</span><strong>${plan.review.length}</strong><small>今日已复习 ${plan.reviewed} / ${settings.reviewLimit}</small></div>
          <div><span>待学新词</span><strong>${plan.fresh.length}</strong><small>今日已学 ${plan.newDone} / ${settings.newLimit}</small></div>
        </div>
        ${!state.words.length ? '<a href="#lookup" class="primary">先收藏几个生词</a>' :
          `<button type="button" id="start-daily" class="primary" ${canStart ? "" : "disabled"}>${inSession ? "继续今日学习" : canStart ? "开始学习" : "暂无待学词汇"}</button>`}
      </section>
      <section class="card daily-checkin" aria-labelledby="checkin-title">
        <span class="tile-icon wheat">${icon("check")}</span>
        <h2 id="checkin-title">学习打卡</h2>
        <p>${plan.checkedIn ? "今天的学习已记录。" : "完成至少一道题后，可以记录今天的学习。"}</p>
        <div class="checkin-actions"><button type="button" id="daily-checkin" class="secondary" ${plan.checkedIn || !(plan.newDone + plan.reviewed) ? "disabled" : ""}>${checkLabel}</button><small>累计 ${completedDays} 天</small></div>
        ${settings.pure ? "" : `<div class="garden"><span>${icon("leaf")} 学习花园</span><div class="garden-leaves" aria-label="花园已长出 ${Math.min(completedDays, 7)} 片叶子">${Array.from({ length: 7 }, (_, i) => `<i class="${i < completedDays ? "grown" : ""}" aria-hidden="true"></i>`).join("")}</div></div>`}
      </section>
    </div>
    <section class="card memory-card" aria-labelledby="memory-title">
      <header class="daily-head"><div><h2 id="memory-title">记忆曲线</h2><p>${word ? "根据每次作答估算记忆变化。" : "先答一道题，就能查看这个词的记忆曲线。"}</p></div>
        ${word ? `<select id="memory-word" aria-label="选择要查看的单词">${learned.map(entry => `<option value="${safe(entry.word)}" ${entry.word === word.word ? "selected" : ""}>${safe(entry.word)}</option>`).join("")}</select>` : ""}
      </header>
      ${word ? `<div id="memory-plot"></div>` : ""}
    </section>
    <details id="daily-settings" class="card daily-settings" ${settingsOpen ? "open" : ""}>
      <summary>学习设置</summary>
      <form id="study-form">
        <div class="study-fields">
          <label>每天最多学多少新词 <input name="newLimit" type="number" min="0" max="100" required value="${settings.newLimit}"></label>
          <label>每天最多复习多少词 <input name="reviewLimit" type="number" min="0" max="200" required value="${settings.reviewLimit}"></label>
          <label>目标记忆率（%） <input name="retention" type="number" min="75" max="97" required value="${settings.retention}"></label>
        </div>
        <p class="settings-note">目标记忆率越高，下次复习通常越早。设置从下一次作答开始生效。</p>
        <label class="study-option"><input type="checkbox" name="images" ${settings.images ? "checked" : ""}> 初学时可以主动查看联想图</label>
        <button class="primary" type="submit">保存学习设置</button>
      </form>
      <div class="study-service">
        <div><h3>到期提醒</h3><p>开启后，拾词在页面打开期间提醒你复习。每台设备可单独设置。</p></div>
        <button class="secondary" type="button" id="daily-reminders" ${reminders.available ? "" : "disabled"}>${reminders.enabled ? "关闭提醒" : "开启提醒"}</button>
      </div>
      <div class="study-service">
        <div><h3>学习数据</h3><p>导出或导入生词、词书、学习进度和装扮。</p></div>
        <div class="backup-actions">
          <button class="secondary" type="button" id="export-backup">导出备份</button>
          <button class="secondary" type="button" id="choose-backup">导入备份</button>
          <input type="file" id="backup-input" accept=".json,application/json" hidden>
        </div>
      </div>
      <div class="study-service">
        <div><h3>多端同步</h3><p id="sync-status" role="status">${safe(sync.message)}</p></div>
        <button class="secondary" type="button" id="daily-sync" ${sync.available ? "" : "hidden"}>${sync.enabled ? "暂停同步" : "启用同步"}</button>
      </div>
      <div class="sync-conflict" id="sync-conflict" ${sync.conflict ? "" : "hidden"}><p>这台设备和云端都有改动。请选择要继续使用的数据。</p><button type="button" class="secondary" id="sync-use-local">使用这台设备的数据</button> <button type="button" class="secondary" id="sync-use-cloud">使用云端数据</button></div>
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
  const height = 144;
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext("2d");
  const palette = getComputedStyle(canvas);
  const accent = palette.getPropertyValue("--accent").trim();
  ctx.scale(ratio, ratio);
  const left = 42, right = width - 10, top = 11, bottom = height - 23;
  const floor = Math.max(0, Math.floor(chart.chance(chart.range) * 10) / 10 - .1);
  const x = days => left + (right - left) * days / chart.range;
  const y = chance => bottom - (bottom - top) * (chance - floor) / (1 - floor);
  ctx.font = "12px sans-serif";
  ctx.fillStyle = palette.getPropertyValue("--muted").trim();
  ctx.strokeStyle = palette.getPropertyValue("--stroke").trim();
  for (const rate of [1, (1 + floor) / 2, floor]) {
    const level = y(rate);
    ctx.beginPath();
    ctx.moveTo(left, level);
    ctx.lineTo(right, level);
    ctx.stroke();
    ctx.fillText(Math.round(rate * 100) + "%", 0, level + 4);
  }
  ctx.fillText("0", left, height - 4);
  ctx.textAlign = "right";
  ctx.fillText(duration(chart.range), right, height - 4);
  ctx.strokeStyle = palette.getPropertyValue("--warn").trim();
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x(chart.dueInDays), top);
  ctx.lineTo(x(chart.dueInDays), bottom);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let step = 0; step <= 70; step++) {
    const days = chart.range * step / 70;
    ctx.lineTo(x(days), y(chart.chance(days)));
  }
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(x(chart.past), y(chart.chance(chart.past)), 4.5, 0, Math.PI * 2);
  ctx.fill();
}
