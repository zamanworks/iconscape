// Every page: on phones and tablets every download button sends the site to a Mac instead; the header turns frosted once the page scrolls under it, other pages load ahead when a link is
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

  // Iconscape only runs on a Mac, so phones and tablets get the link to send to one instead of the .dmg.
  // Decided by the device, never the window size: a Mac always downloads. iPads report a Mac, but have touch.
  if (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    const site = "https://iconscape.app/";
    document.querySelectorAll('[data-link="download"]').forEach(a => {
      const label = a.querySelector("span:not([class])");
      label.textContent = "Send to My Mac";
      const ic = a.querySelector(".swap-lead svg");
      ic.classList.remove("apple"); ic.setAttribute("viewBox", "0 0 24 24");   // the Apple logo uses a tighter box
      ic.innerHTML = '<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M6 12H5v9h14v-9h-1"/>';
      a.href = site;
      a.addEventListener("click", e => {
        e.preventDefault();
        // The share sheet and the clipboard API need https; some in-app browsers have neither, so copy the old way there
        if (navigator.share) return navigator.share({ title: "Iconscape for Mac", url: site }).catch(() => {});
        let copied = false;
        if (navigator.clipboard && isSecureContext) navigator.clipboard.writeText(site);
        else {
          const t = Object.assign(document.createElement("textarea"), { value: site });
          t.style.cssText = "position:fixed;top:0;opacity:0;font-size:16px";
          document.body.append(t); t.select(); t.setSelectionRange(0, site.length);
          try { copied = document.execCommand("copy"); } catch {}
          t.remove();
          if (!copied) return prompt("Open this on your Mac:", site);
        }
        label.textContent = "Link Copied";
        setTimeout(() => { label.textContent = "Send to My Mac"; }, 2000);
      });
    });
  }
})();
