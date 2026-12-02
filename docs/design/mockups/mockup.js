// Shared mockup behaviour: placeholder bottle sprite, tabs, size chips, reveal, FR/AR switch, today's hours.
document.documentElement.classList.add("js");

// Placeholder flacons. Illustrative only, labelled "Visuel provisoire" in the UI. Not real products.
const SPRITE = `
<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0" aria-hidden="true">
 <defs>
  <linearGradient id="glass" x1="0" x2="1"><stop offset="0" stop-color="#3b3b40"/><stop offset=".18" stop-color="#1b1b1e"/><stop offset=".55" stop-color="#121214"/><stop offset=".82" stop-color="#26262a"/><stop offset="1" stop-color="#46464c"/></linearGradient>
  <linearGradient id="juice" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4a22"/><stop offset="1" stop-color="#2c1e0f"/></linearGradient>
  <linearGradient id="juice2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b1f1a"/><stop offset="1" stop-color="#220c0a"/></linearGradient>
  <linearGradient id="cap" x1="0" x2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".55"/><stop offset=".45" stop-color="var(--accent-vif)"/><stop offset="1" stop-color="var(--accent)" stop-opacity=".5"/></linearGradient>
  <linearGradient id="capnoir" x1="0" x2="1"><stop offset="0" stop-color="#1a1a1c"/><stop offset=".5" stop-color="#3c3c41"/><stop offset="1" stop-color="#141416"/></linearGradient>
 </defs>
 <symbol id="b1" viewBox="0 0 200 300"><rect x="78" y="18" width="44" height="52" rx="3" fill="url(#cap)"/><rect x="86" y="70" width="28" height="16" fill="#2b2b2f"/><rect x="34" y="86" width="132" height="196" rx="10" fill="url(#glass)" stroke="#55555b" stroke-width="1"/><rect x="44" y="130" width="112" height="142" rx="6" fill="url(#juice)" opacity=".9"/><rect x="48" y="96" width="5" height="170" rx="2.5" fill="#fff" opacity=".12"/></symbol>
 <symbol id="b2" viewBox="0 0 200 300"><path d="M100 6c13 0 22 9 22 22v4H78v-4c0-13 9-22 22-22z" fill="url(#cap)"/><rect x="74" y="32" width="52" height="40" fill="url(#cap)"/><rect x="84" y="72" width="32" height="14" fill="#2b2b2f"/><rect x="58" y="86" width="84" height="200" rx="6" fill="url(#glass)" stroke="#55555b"/><rect x="66" y="118" width="68" height="160" rx="3" fill="url(#juice2)" opacity=".9"/><rect x="70" y="94" width="4" height="180" rx="2" fill="#fff" opacity=".13"/></symbol>
 <symbol id="b3" viewBox="0 0 200 300"><rect x="82" y="40" width="36" height="46" rx="4" fill="url(#capnoir)" stroke="#55555b"/><rect x="88" y="86" width="24" height="14" fill="#2b2b2f"/><ellipse cx="100" cy="196" rx="84" ry="92" fill="url(#glass)" stroke="#55555b"/><path d="M28 206a72 72 0 0 0 144 0z" fill="url(#juice)" opacity=".9"/><path d="M40 160c8-30 30-52 56-58" stroke="#fff" stroke-opacity=".14" stroke-width="5" fill="none" stroke-linecap="round"/></symbol>
 <symbol id="i-search" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></symbol>
 <symbol id="i-heart" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/></symbol>
 <symbol id="i-bag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M5 8h14l-1 12H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></symbol>
 <symbol id="i-menu" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M4 8h16M4 16h16"/></symbol>
 <symbol id="i-cash" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><rect x="3" y="6.5" width="18" height="11" rx="1"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/></symbol>
 <symbol id="i-truck" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3v3h-7z"/><circle cx="6.5" cy="17" r="1.8"/><circle cx="17" cy="17" r="1.8"/></symbol>
 <symbol id="i-store" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4 10v10h16V10M3 10l2-5h14l2 5z"/><path d="M10 20v-5h4v5"/></symbol>
 <symbol id="i-chat" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M4.5 19.5l1.2-3.6A7.5 7.5 0 1 1 8.4 18.6z"/><path d="M9 9.5c.3 2.4 2.6 4.6 5 5l1-1.2"/></symbol>
 <symbol id="i-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
 <symbol id="i-pin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></symbol>
 <symbol id="b4"viewBox="0 0 200 300"><path d="M78 40 81 16 92 30 100 8 108 30 119 16 122 40z" fill="url(#cap)"/><rect x="84" y="40" width="32" height="20" fill="url(#cap)"/><rect x="76" y="60" width="48" height="12" fill="#2b2b2f"/><path d="M52 72h96l22 22v168l-22 22H52l-22-22V94z" fill="url(#glass)" stroke="#55555b"/><path d="M60 118h80l12 12v116l-12 12H60l-12-12V130z" fill="url(#juice)" opacity=".85"/><rect x="58" y="88" width="5" height="176" rx="2.5" fill="#fff" opacity=".12"/></symbol>
</svg>`;
document.body.insertAdjacentHTML("afterbegin", SPRITE);

// Tabs (roving selection, filters cards by data-tab)
document.querySelectorAll("[data-tabs]").forEach((root) => {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const select = (t) => {
    tabs.forEach((x) => x.setAttribute("aria-selected", String(x === t)));
    const key = t.dataset.key;
    root.querySelectorAll("[data-tab]").forEach((c) => (c.hidden = !c.dataset.tab.split(" ").includes(key)));
  };
  tabs.forEach((t) => t.addEventListener("click", () => select(t)));
  root.addEventListener("keydown", (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0 || !["ArrowRight", "ArrowLeft"].includes(e.key)) return;
    const rtl = document.documentElement.dir === "rtl";
    const step = (e.key === "ArrowRight") !== rtl ? 1 : -1;
    const n = tabs[(i + step + tabs.length) % tabs.length];
    n.focus(); select(n);
  });
});

// Size chips update the price block they belong to
const fmt = (n) => n.toLocaleString("fr-FR").replace(/ | /g, " ") + " DA";
document.querySelectorAll("[data-sizes]").forEach((root) => {
  const now = root.querySelector("[data-now]");
  root.querySelectorAll(".size").forEach((b) =>
    b.addEventListener("click", () => {
      root.querySelectorAll(".size").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      if (now) now.textContent = fmt(Number(b.dataset.price));
    }),
  );
});

// Reveal on scroll (content is visible without JS; reduced motion skips it via CSS)
const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))), { rootMargin: "0px 0px -8% 0px" });
document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

// FR / AR switch: elements carry data-ar; French is the markup default
const swap = document.querySelectorAll("[data-ar]");
swap.forEach((el) => (el.dataset.fr = el.innerHTML));
document.querySelectorAll("[data-lang]").forEach((btn) =>
  btn.addEventListener("click", () => {
    const toAr = document.documentElement.lang !== "ar";
    document.documentElement.lang = toAr ? "ar" : "fr";
    document.documentElement.dir = toAr ? "rtl" : "ltr";
    swap.forEach((el) => (el.innerHTML = toAr ? el.dataset.ar : el.dataset.fr));
    document.querySelectorAll("[data-lang]").forEach((b) => (b.textContent = toAr ? "FR" : "عربي"));
  }),
);

// Highlight today's opening hours (0 = dimanche)
const today = new Date().getDay();
document.querySelectorAll(`[data-day="${today}"]`).forEach((r) => r.setAttribute("aria-current", "date"));

// Open directly in Arabic with #ar (handy for review links and screenshots)
if (location.hash === "#ar") document.querySelector("[data-lang]")?.click();
