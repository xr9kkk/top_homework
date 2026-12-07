// Detached download links and window.open do not send click events to the document.
(() => {
  function report(url) {
    if (url) window.dispatchEvent(new CustomEvent("omni-download-link", { detail: url }));
  }

  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (...args) {
    if (!this.isConnected) report(this.href);
    return Reflect.apply(click, this, args);
  };

  const open = window.open;
  window.open = function (url, ...args) {
    if (typeof url === "string" && url) {
      try { report(new URL(url, document.baseURI).href); } catch { /* Let open handle the URL. */ }
    }
    return Reflect.apply(open, this, arguments);
  };
})();
