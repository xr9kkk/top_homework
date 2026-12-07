const NATIVE_HOST = "ru.top_academy.omni_homework_files";

function normalizeFolder(value) {
  if (typeof value !== "string") return null;
  const path = value.trim().replaceAll("/", "\\");
  const drive = /^[a-z]:\\/i.test(path);
  if (!drive && !path.startsWith("\\\\")) return null;
  const tail = path.slice(drive ? 3 : 2).replace(/\\+$/, "");
  const parts = tail ? tail.split("\\") : [];
  if (!drive && parts.length < 2) return null;
  if (parts.some(part => !part || /[<>:"|?*\u0000-\u001f]/u.test(part) ||
      /[. ]$/u.test(part) || /^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(part))) {
    return null;
  }
  return path.slice(0, drive ? 3 : 2) + tail;
}

async function nativeRequest(message) {
  let result;
  try {
    result = await chrome.runtime.sendNativeMessage(NATIVE_HOST, message);
  } catch {
    throw new Error("Нет связи с компонентом Windows. Запустите install-host.cmd из папки расширения и повторите попытку.");
  }
  if (!result.ok) throw new Error(result.error);
}
