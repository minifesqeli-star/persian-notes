// The installed Flutter host checks this exact fragment before revealing its WebView.
export function panelPath(search = "") {
  const native = location.pathname === "/" && location.hash === "#/panel" &&
    sessionStorage.getItem("sampa.native.system-dark") !== null;
  return native ? "/" + search + "#/panel" : "/app/" + search;
}
