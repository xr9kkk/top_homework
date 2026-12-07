const form = document.querySelector("form");
const input = document.querySelector("#folder");
const status = document.querySelector("#status");
const button = form.querySelector("button");
const failures = document.querySelector("#failures");

chrome.storage.local.get("folder").then(({ folder }) => {
  input.value = normalizeFolder(folder) ?? "";
  button.disabled = false;
}).catch(() => { status.textContent = "Не удалось открыть настройки. Откройте расширение ещё раз."; });

input.addEventListener("input", () => {
  input.removeAttribute("aria-invalid");
  status.textContent = "";
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  const folder = normalizeFolder(input.value);
  if (!folder) {
    input.setAttribute("aria-invalid", "true");
    status.textContent = "Введите полный путь, например D:\\Учёба\\Домашние задания.";
    input.focus();
    return;
  }
  try {
    button.disabled = true;
    await nativeRequest({ action: "checkFolder", folder });
    await chrome.storage.local.set({ folder });
    input.value = folder;
    status.textContent = "Сохранено.";
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

async function showFailures() {
  const entries = await chrome.storage.local.get(null);
  const failed = Object.entries(entries).filter(([key, job]) => key.startsWith("transfer:") && job.error);
  failures.hidden = !failed.length;
  if (failed.length) {
    const job = failed[0][1];
    document.querySelector("#problem").textContent =
      "Ожидают переноса: " + failed.length + ". " + job.name + " — " + job.error +
      (job.source ? " Файл браузера: " + job.source : "");
  }
}
showFailures();
chrome.storage.onChanged.addListener(showFailures);
document.querySelector("#retry").addEventListener("click", async event => {
  const retry = event.currentTarget;
  retry.disabled = true;
  try {
    await chrome.runtime.sendMessage({ type: "retry-transfers" });
    await showFailures();
  } finally {
    retry.disabled = false;
  }
});
