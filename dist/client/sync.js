const storageKey = "shici-sync-v1";
const cloudAvailable = !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
  && !location.hostname.endsWith(".github.io")
  && location.protocol === "https:";
const invitation = "在其他设备用同一个 ChatGPT 账号打开拾词。启用后会同步生词、词书计划、联想图、查询、练习记录和装扮。";

function readPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
    return { enabled: value.enabled === true, revision: Number.isInteger(value.revision) ? value.revision : null, dirty: value.dirty === true };
  } catch {
    return { enabled: false, revision: null, dirty: false };
  }
}

export function createSync(getData, handleData, onStatus) {
  let prefs = readPreferences();
  let syncing = false;
  let changes = 0;
  let conflict = null;
  let message = cloudAvailable ? invitation : "网页版可启用账号同步。此版本可通过备份文件迁移学习数据。";
  let timer;

  function status() {
    return { available: cloudAvailable, enabled: prefs.enabled, message, conflict: Boolean(conflict) };
  }

  function publish(text) {
    message = text;
    onStatus(status());
  }

  function store() {
    try { localStorage.setItem(storageKey, JSON.stringify(prefs)); } catch {}
  }

  async function request(data, revision) {
    const response = await fetch("/api/wordbook", data ? {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ data, revision }),
    } : { cache: "no-store" });
    if (response.status === 401 || response.status === 403) throw Error("请先在同一个 ChatGPT 账号下打开拾词。");
    if (response.status === 413) throw Error("数据超出云端容量。可移除一些联想图后重试。");
    if (!response.ok && response.status !== 409) throw Error("云端暂时不可用，本机记录会继续保存。");
    return { ...await response.json(), conflict: response.status === 409 };
  }

  function applyRemote(remote) {
    if (remote.data && !handleData(remote.data)) throw Error("浏览器存储空间不足，无法接收云端数据。");
    prefs.revision = remote.revision;
    prefs.dirty = false;
    store();
  }

  async function push(revision) {
    const snapshot = changes;
    const remote = await request(getData(), revision);
    if (remote.conflict) {
      conflict = remote;
      publish("两端有需要确认的更改。");
      return;
    }
    prefs.revision = remote.revision;
    prefs.dirty = changes !== snapshot;
    store();
    publish(prefs.dirty ? "正在保存本机更改…" : "学习记录已同步。");
    if (prefs.dirty && prefs.enabled) schedule(200);
  }

  function schedule(delay = 500) {
    clearTimeout(timer);
    timer = setTimeout(refresh, delay);
  }

  async function refresh() {
    if (!cloudAvailable || !prefs.enabled || syncing || conflict) return;
    syncing = true;
    try {
      if (prefs.dirty && prefs.revision !== null) {
        await push(prefs.revision);
        return;
      }
      const remote = await request();
      if (!prefs.enabled) return;
      if (prefs.revision === null) {
        const local = getData();
        const hasBooks = local.wordbooks?.some(book => !book.source || book.plan || book.learned.length);
        const hasLocal = Boolean(local.words.length || local.history.length || Object.keys(local.learning.days).length || hasBooks || prefs.dirty);
        if (!remote.data) await push(remote.revision);
        else if (!hasLocal || JSON.stringify(local) === JSON.stringify(remote.data)) applyRemote(remote);
        else {
          conflict = remote;
          publish("云端已有学习记录，请选择要继续使用的数据。");
        }
      } else if (remote.revision !== prefs.revision) {
        if (prefs.dirty) {
          conflict = remote;
          publish("两端有需要确认的更改。");
        } else {
          applyRemote(remote);
        }
      }
      if (!conflict && !prefs.dirty) publish("学习记录已同步。");
    } catch (error) {
      publish(error instanceof TypeError ? "同步暂时无法连接，本机记录会继续保存。" : error.message);
    } finally {
      syncing = false;
    }
  }

  async function resolve(useLocal) {
    if (!conflict || syncing || !prefs.enabled) return;
    const savedConflict = conflict;
    syncing = true;
    try {
      conflict = null;
      if (useLocal) await push(savedConflict.revision);
      else {
        applyRemote(savedConflict);
        publish("已载入云端学习记录。");
      }
    } catch (error) {
      conflict = savedConflict;
      publish(error instanceof TypeError ? "同步暂时无法连接，本机记录会继续保存。" : error.message);
    } finally {
      syncing = false;
    }
  }

  return {
    status,
    refresh,
    resolve,
    markDirty() {
      changes++;
      prefs.dirty = true;
      store();
      if (prefs.enabled) schedule();
    },
    toggle() {
      if (!cloudAvailable) return;
      prefs.enabled = !prefs.enabled;
      store();
      if (prefs.enabled) {
        publish("正在连接云端…");
        void refresh();
      } else {
        conflict = null;
        clearTimeout(timer);
        publish("同步已暂停，学习记录保存在此浏览器。");
      }
    },
  };
}
