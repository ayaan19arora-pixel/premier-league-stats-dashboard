// Shared JSON loader. Loaded before every page script.
// In the static build, data/*.js files fill window.DATA (keyed by path, e.g. "data/clean/teams.json")
// so pages work from file:// where fetch() is blocked. On the dev server DATA is empty and it fetches.
(() => {
  const key = (path) => String(path).replace(/^(\.?\/)+/, '');
  window.getJson = (path) => {
    const k = key(path);
    if (window.DATA && Object.prototype.hasOwnProperty.call(window.DATA, k)) {
      return Promise.resolve(window.DATA[k]);
    }
    return fetch(k).then((r) => r.json());
  };
})();
