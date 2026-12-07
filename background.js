importScripts("route.js", "settings.js");

const portal = "https://omni.top-academy.ru";

async function cameFromHomework(item) {
  if (item.byExtensionId) return false;
  const ref = item.referrer ? new URL(item.referrer) : null;
  if (ref && ref.origin !== portal) return false;
  if (ref?.hash) return isHomeworkPage(ref.href);

  const tabs = (await chrome.tabs.query({ url: portal + "/*" }))
    .filter(tab => tab.incognito === item.incognito);
  const urls = [item.url, item.finalUrl].filter(Boolean).map(url => url.split("#")[0]);
  const started = Date.parse(item.startTime);
  const links = await Promise.all(tabs.map(tab =>
    chrome.tabs.sendMessage(tab.id, { type: "download-source", urls, started }, { frameId: 0 })
      .catch(() => null)
  ));
  const latest = links.filter(Boolean).sort((a, b) => b.time - a.time)[0];
  if (latest) return latest.homework;

  // Referrers normally omit the hash. For script-triggered downloads, use the
  // portal document(s) compatible with the referrer or the blob's origin.
  if (!ref && !urls.some(url => url.startsWith("blob:" + portal + "/"))) return false;
  const candidates = tabs.filter(tab => !ref || ref.href === portal + "/" ||
    tab.url.split("#")[0] === ref.href);
  return candidates.length > 0 && candidates.every(tab => isHomeworkPage(tab.url));
}

async function filenameFor(item) {
  if (!await cameFromHomework(item)) return;
  const { folder } = await chrome.storage.local.get("folder");
  const name = item.filename.split(/[\\/]/).pop();
  if (!name || !normalizeFolder(folder)) return;
  const token = crypto.randomUUID();
  await chrome.storage.local.set({ ["transfer:" + item.id]: { token, folder, name } });
  return { filename: "OMNI-transfer/" + token + "/" + name, conflictAction: "uniquify" };
}

chrome.downloads.onDeterminingFilename.addListener((item, suggest) => {
  filenameFor(item).then(result => result ? suggest(result) : suggest(), () => suggest());
  return true;
});

async function transfer(key, retry) {
  const entries = await chrome.storage.local.get([key, "folder"]);
  const job = entries[key];
  if (!job) return;
  if (!job.source) {
    const [item] = await chrome.downloads.search({ id: Number(key.slice("transfer:".length)) });
    if (!item || (item.state === "interrupted" && !item.canResume)) {
      await chrome.storage.local.remove(key);
      return;
    }
    if (item.state !== "complete") return;
    const parts = item.filename.replaceAll("/", "\\").split("\\");
    // Respect a different location explicitly selected in the browser's Save As dialog.
    if (parts.at(-2) !== job.token || parts.at(-3) !== "OMNI-transfer") {
      await chrome.storage.local.remove(key);
      return;
    }
    job.source = item.filename;
    job.name = parts.at(-1);
    await chrome.storage.local.set({ [key]: job });
  }
  if (retry && normalizeFolder(entries.folder)) job.folder = entries.folder;
  try {
    await nativeRequest({ action: "move", folder: job.folder, source: job.source, token: job.token });
  } catch (error) {
    job.error = error.message;
    await chrome.storage.local.set({ [key]: job });
    return;
  }
  await chrome.storage.local.remove(key);
}

const running = new Map();
function schedule(key, retry = false) {
  const task = (running.get(key) ?? Promise.resolve()).catch(console.error).then(() => transfer(key, retry));
  running.set(key, task);
  return task.finally(() => { if (running.get(key) === task) running.delete(key); });
}

async function recover(retry) {
  const entries = await chrome.storage.local.get(null);
  await Promise.all(Object.keys(entries)
    .filter(key => key.startsWith("transfer:") && (!retry || entries[key].error))
    .map(key => schedule(key, retry)));
}

chrome.downloads.onChanged.addListener(delta => {
  if (delta.state) schedule("transfer:" + delta.id).catch(console.error);
});
chrome.downloads.onErased.addListener(id => schedule("transfer:" + id).catch(console.error));
chrome.runtime.onStartup.addListener(() => recover(false).catch(console.error));
chrome.runtime.onInstalled.addListener(() => recover(false).catch(console.error));
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type !== "retry-transfers" || sender.url !== chrome.runtime.getURL("popup.html")) return;
  recover(true).then(() => reply(true), () => reply(false));
  return true;
});
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "local" || !Object.keys(changes).some(key => key.startsWith("transfer:"))) return;
  const jobs = await chrome.storage.local.get(null);
  const failed = Object.entries(jobs).some(([key, job]) => key.startsWith("transfer:") && job.error);
  await chrome.action.setBadgeText({ text: failed ? "!" : "" });
});
