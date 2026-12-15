// Every page: the header turns frosted once the page scrolls under it, other pages load ahead when a link is
// pointed at, and moving to another page plays a short exit (the page lifts away, the footer sinks) before it loads,
// where the browser can't carry the header across pages itself.
(() => {
  const root = document.documentElement, nav = document.querySelector(".nav");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const carries = "onpagereveal" in window;   // cross-page view transitions

  if (nav) {
    const set = () => nav.classList.toggle("scrolled", scrollY > 4);
    set();
    addEventListener("scroll", set, { passive: true });
  }

  // Another page of this site (not this one, a file, or a new tab)
  const pageOf = a => {
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return null;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || u.pathname === location.pathname) return null;
    return /\.(dmg|zip|xml|png|jpe?g|mp4|svg|ico)$/i.test(u.pathname) ? null : u;
  };

  const fetched = new Set();
  const ahead = e => {
    const u = pageOf(e.target.closest && e.target.closest("a[href]"));
    if (!u || fetched.has(u.pathname)) return;
    fetched.add(u.pathname);
    document.head.append(Object.assign(document.createElement("link"), { rel: "prefetch", href: u.pathname }));
  };
  addEventListener("pointerover", ahead, { passive: true });
  addEventListener("focusin", ahead);

  addEventListener("click", e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a[href]"), u = pageOf(a);
    if (!u || carries) return;   // (the browser carries the header across itself: style.css)
    e.preventDefault();
    try { sessionStorage.setItem("arrive", "1"); } catch {}
    if (reduce.matches) { location.href = u.href; return; }
    if (a.closest(".nav") && !a.classList.contains("brand")) a.classList.add("leaving-from");
    root.classList.add("leaving");
    setTimeout(() => { location.href = u.href; }, 300);
  });

  // Back to a page kept in memory: show it again
  addEventListener("pageshow", e => {
    if (!e.persisted) return;
    root.classList.remove("leaving", "arrived");
    document.querySelectorAll(".leaving-from").forEach(a => a.classList.remove("leaving-from"));
  });
})();
