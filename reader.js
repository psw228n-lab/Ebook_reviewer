(() => {
  const { pages, toc } = window.BOOK;
  const node = id => document.getElementById(id);
  const media = matchMedia("(max-width: 760px)");
  const key = "rezero26-reader-v1";
  let state = { index: 0, fraction: 0, size: 19, spacing: 1.75, theme: matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "paper", font: "serif", desktopContents: true, lightTheme: "paper" };
  try { state = { ...state, ...JSON.parse(localStorage.getItem(key) || "{}") }; } catch {}
  let current = -1, restoring = false;
  const save = () => { try { localStorage.setItem(key, JSON.stringify(state)); } catch {} };
  const sidebar = node("sidebar");
  const contents = node("contents");
  const settings = node("settings");
  const customize = node("customize");
  const setSettings = open => {
    settings.hidden = !open;
    customize.setAttribute("aria-expanded", String(open));
  };
  const setContents = (open, moveFocus = false) => {
    const modal = open && media.matches;
    sidebar.hidden = !open;
    contents.setAttribute("aria-expanded", String(open));
    node("contents-backdrop").hidden = !modal;
    document.body.classList.toggle("toc-open", modal);
    for (const el of [document.querySelector(".top"), node("main"), document.querySelector("footer")]) {
      el.inert = modal;
    }
    if (modal) {
      setSettings(false);
      sidebar.setAttribute("role", "dialog");
      sidebar.setAttribute("aria-modal", "true");
      if (moveFocus) node("contents-close").focus();
    } else {
      sidebar.removeAttribute("role");
      sidebar.removeAttribute("aria-modal");
      if (moveFocus) contents.focus();
    }
  };
  setContents(!media.matches && state.desktopContents);
  media.addEventListener("change", e => setContents(!e.matches && state.desktopContents));
  contents.onclick = () => {
    const open = sidebar.hidden;
    if (!media.matches) {
      state.desktopContents = open;
      save();
    }
    setContents(open, media.matches);
  };
  node("contents-close").onclick = () => contents.onclick();
  node("contents-backdrop").onclick = () => setContents(false, true);
  customize.onclick = () => setSettings(settings.hidden);
  document.addEventListener("keydown", e => {
    const modal = sidebar.getAttribute("aria-modal") === "true";
    if (e.key === "Escape") {
      if (!settings.hidden) { setSettings(false); customize.focus(); }
      else if (modal) setContents(false, true);
    }
    if (e.key === "Tab" && modal) {
      const focusable = [...sidebar.querySelectorAll("button, a[href]")];
      const first = focusable[0], last = focusable.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  const applyPrefs = () => {
    const root = document.documentElement;
    root.style.setProperty("--reader-size", state.size + "px");
    root.style.setProperty("--reader-line", state.spacing);
    root.dataset.font = state.font;
    root.dataset.theme = state.theme;
    node("dark-mode").setAttribute("aria-pressed", String(state.theme === "dark"));
    node("theme").value = state.theme;
    node("size-value").value = state.size + " px";
    node("spacing-value").value = Number(state.spacing).toFixed(1);
  };
  for (const id of ["font", "size", "spacing", "theme"]) {
    const input = node(id);
    input.value = state[id];
    input.addEventListener("input", () => {
      state[id] = input.type === "range" ? Number(input.value) : input.value;
      if (id === "theme" && state.theme !== "dark") state.lightTheme = state.theme;
      applyPrefs(); save();
    });
  }
  node("dark-mode").onclick = () => {
    if (state.theme === "dark") state.theme = state.lightTheme;
    else { state.lightTheme = state.theme; state.theme = "dark"; }
    applyPrefs();
    save();
  };
  applyPrefs();
  const route = (index, anchor = "") => "#p=" + (index + 1) + (anchor ? "&a=" + encodeURIComponent(anchor) : "");
  const parse = () => {
    const params = new URLSearchParams(location.hash.slice(1));
    const index = Number(params.get("p")) - 1;
    return Number.isInteger(index) && index >= 0 && index < pages.length ? { index, anchor: params.get("a") || "" } : null;
  };
  const sectionLinks = toc.map(entry => {
    const a = document.createElement("a");
    a.href = route(entry.index, entry.anchor);
    a.textContent = entry.label;
    a.addEventListener("click", () => { if (media.matches) { setContents(false); node("main").focus({ preventScroll: true }); } });
    node("toc").append(a);
    return a;
  });
  const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const showProgress = () => {
    const progress = (current + (maxScroll() ? scrollY / maxScroll() : 1)) / pages.length;
    node("progress").style.width = (100 * progress) + "%";
  };
  const show = (index, anchor = "", fraction = 0) => {
    const page = pages[index];
    if (!page) return;
    restoring = true;
    current = index;
    node("chapter").textContent = page.label;
    node("reading").innerHTML = page.html;
    node("position").textContent = (index + 1) + " / " + pages.length + " 구간";
    node("prev").disabled = index === 0;
    node("next").disabled = index === pages.length - 1;
    let section = toc.findLastIndex(entry => entry.index <= index);
    sectionLinks.forEach((a, i) => {
      if (i === section) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    });
    const place = () => {
      const target = anchor ? document.getElementById(anchor) : null;
      if (target && node("reading").contains(target)) {
        scrollTo(0, target.getBoundingClientRect().top + scrollY - 75);
      } else scrollTo(0, maxScroll() * fraction);
    };
    place();
    const pending = [...node("reading").images].filter(im => !im.complete);
    Promise.all(pending.map(im => im.decode().catch(() => {}))).then(() => {
      if (current !== index) return;
      place();
      restoring = false;
      state.index = index;
      state.fraction = maxScroll() ? scrollY / maxScroll() : 0;
      showProgress(); save();
    });
  };
  node("prev").onclick = () => { if (current > 0) location.hash = route(current - 1); };
  node("next").onclick = () => { if (current < pages.length - 1) location.hash = route(current + 1); };
  let scrollTimer;
  addEventListener("scroll", () => {
    if (restoring) return;
    showProgress();
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      if (restoring) return;
      state.index = current;
      state.fraction = maxScroll() ? scrollY / maxScroll() : 0;
      save();
    }, 100);
  }, { passive: true });
  addEventListener("hashchange", () => { const to = parse(); if (to) show(to.index, to.anchor); });
  const initial = parse();
  if (initial) show(initial.index, initial.anchor, initial.index === state.index ? state.fraction : 0);
  else {
    const index = Number.isInteger(state.index) && pages[state.index] ? state.index : 0;
    history.replaceState(null, "", route(index));
    show(index, "", state.fraction);
  }
})();
