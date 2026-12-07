// Remember the route at the moment of the click, even if the SPA navigates later.
const recentLinks = [];
function rememberLink(url) {
  if (typeof url !== "string" || !url) return;
  recentLinks.unshift({ url: url.split("#")[0], homework: isHomeworkPage(location.href), time: Date.now() });
  recentLinks.length = Math.min(recentLinks.length, 32);
}

for (const type of ["click", "auxclick", "contextmenu"]) {
  window.addEventListener(type, event => {
    const link = event.composedPath().find(node => node instanceof HTMLAnchorElement);
    rememberLink(link?.href);
  }, true);
}
window.addEventListener("omni-download-link", event => rememberLink(event.detail));

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type !== "download-source") return;
  const link = recentLinks.find(entry =>
    message.urls.includes(entry.url) && Math.abs(entry.time - message.started) < 120_000
  );
  reply(link ?? null);
});
