function isHomeworkPage(address) {
  try {
    const url = new URL(address);
    return url.origin === "https://omni.top-academy.ru" &&
      /^#\/homeWork(?:[/?#]|$)/i.test(url.hash);
  } catch {
    return false;
  }
}
