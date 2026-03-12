(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const prefersReduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const pointerFine = window.matchMedia?.("(pointer: fine)")?.matches ?? false;
  const hoverCapable = window.matchMedia?.("(hover: hover)")?.matches ?? false;

  // Footer year
  const yearEl = $("#year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Toast
  const toastEl = $("#toast");
  let toastT = null;
  function toast(text) {
    if (!toastEl) return;
    toastEl.textContent = text;
    toastEl.classList.add("is-on");
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove("is-on"), 1500);
  }

  // -----------------------
  // Theme (persisted) + selector
  // -----------------------
  const themeBtn = $("#themeBtn");
  const themeSelect = $("#themeSelect");
  const themes = ["dark", "light", "neon", "sunset", "emerald"];

  function setTheme(theme) {
    const t = themes.includes(theme) ? theme : "dark";
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("theme", t);
    if (themeSelect) themeSelect.value = t;
  }

  const saved = localStorage.getItem("theme");
  const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)")?.matches;
  setTheme(saved || (prefersLight ? "light" : "dark"));

  function cycleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") || "dark";
    const idx = themes.indexOf(cur);
    const next = themes[(idx + 1) % themes.length];
    setTheme(next);
    toast(`Theme: ${next}`);
  }

  themeBtn?.addEventListener("click", cycleTheme);
  themeSelect?.addEventListener("change", (e) => setTheme(e.target.value));

  // Shortcut: "T"
  document.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "t" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const active = document.activeElement?.tagName?.toLowerCase();
      if (active === "input" || active === "textarea" || active === "select") return;
      cycleTheme();
    }
  });

  // -----------------------
  // Mobile menu
  // -----------------------
  const menuBtn = $("#menuBtn");
  const menu = $("#menu");
  const links = $$(".nav__link");

  function setMenu(open) {
    if (!menuBtn || !menu) return;
    menuBtn.setAttribute("aria-expanded", String(open));
    menu.classList.toggle("is-open", open);
  }

  menuBtn?.addEventListener("click", () => {
    const open = menuBtn.getAttribute("aria-expanded") === "true";
    setMenu(!open);
  });

  links.forEach(a => a.addEventListener("click", () => setMenu(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

  // -----------------------
  // Scroll progress + back to top (RAF throttled)
  // -----------------------
  const bar = $("#progressBar");
  const toTop = $("#toTop");
  let ticking = false;

  function updateScrollUI() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - doc.clientHeight;
    const p = max > 0 ? (doc.scrollTop / max) : 0;
    if (bar) bar.style.width = `${Math.min(100, Math.max(0, p * 100))}%`;
    if (toTop) toTop.classList.toggle("is-on", doc.scrollTop > 700);
    ticking = false;
  }

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(updateScrollUI);
  }

  document.addEventListener("scroll", onScroll, { passive: true });
  updateScrollUI();

  toTop?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  // -----------------------
  // Scroll spy (active nav)
  // -----------------------
  const ids = ["home", "about", "projects", "skills", "certs", "contact"];
  const sections = ids.map(id => document.getElementById(id)).filter(Boolean);

  const spy = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const id = entry.target.id;
      links.forEach(a => a.classList.toggle("is-active", a.getAttribute("href") === `#${id}`));
    });
  }, { rootMargin: "-45% 0px -50% 0px", threshold: 0.01 });

  sections.forEach(s => spy.observe(s));

  // -----------------------
  // Reveal animation (disabled for reduced motion)
  // -----------------------
  if (!prefersReduced) {
    const reveals = $$(".reveal");
    const ro = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (en.isIntersecting) {
          en.target.classList.add("is-in");
          ro.unobserve(en.target);
        }
      });
    }, { threshold: 0.12 });
    reveals.forEach(el => ro.observe(el));
  } else {
    $$(".reveal").forEach(el => el.classList.add("is-in"));
  }

  // -----------------------
  // Counter animation
  // -----------------------
  const counters = $$("[data-count]");
  if (!prefersReduced) {
    const co = new IntersectionObserver((entries) => {
      entries.forEach(en => {
        if (!en.isIntersecting) return;
        const el = en.target;
        const target = Number(el.getAttribute("data-count") || "0");
        animateCount(el, target);
        co.unobserve(el);
      });
    }, { threshold: 0.5 });
    counters.forEach(el => co.observe(el));
  } else {
    counters.forEach(el => (el.textContent = el.getAttribute("data-count") || "0"));
  }

  function animateCount(el, target) {
    const start = 0;
    const dur = 900;
    const t0 = performance.now();
    function step(t) {
      const k = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(start + (target - start) * eased));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // -----------------------
  // Projects: search + tag filter + modal + empty state
  // -----------------------
  const q = $("#q");
  const filters = $$(".filter");
  const grid = $("#projectGrid");
  const cards = $$(".pCard", grid);

  const countShown = $("#countShown");
  const countTotal = $("#countTotal");
  const emptyState = $("#emptyState");
  const clearFilters = $("#clearFilters");

  if (countTotal) countTotal.textContent = String(cards.length);

  let activeTag = "all";

  function setActiveFilter(btn) {
    filters.forEach(b => {
      const on = b === btn;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", String(on));
    });
  }

  function matchCard(card, tag, text) {
    const tags = (card.dataset.tags || "").split(" ").map(s => s.trim()).filter(Boolean);
    const hay = [
      card.dataset.title || "",
      card.dataset.desc || "",
      card.dataset.stack || "",
      card.textContent || ""
    ].join(" ").toLowerCase();

    const tagOk = tag === "all" ? true : tags.includes(tag);
    const textOk = !text ? true : hay.includes(text.toLowerCase());
    return tagOk && textOk;
  }

  function updateCards() {
    const text = (q?.value || "").trim();
    let shown = 0;
    cards.forEach(card => {
      const ok = matchCard(card, activeTag, text);
      card.style.display = ok ? "" : "none";
      if (ok) shown++;
    });
    if (countShown) countShown.textContent = String(shown);
    if (emptyState) emptyState.hidden = shown !== 0;
  }

  filters.forEach(btn => {
    btn.addEventListener("click", () => {
      activeTag = btn.dataset.tag || "all";
      setActiveFilter(btn);
      updateCards();
    });
  });

  // Debounced search
  let searchT = null;
  q?.addEventListener("input", () => {
    clearTimeout(searchT);
    searchT = setTimeout(updateCards, 120);
  });

  clearFilters?.addEventListener("click", () => {
    activeTag = "all";
    const allBtn = filters.find(b => (b.dataset.tag || "all") === "all");
    if (allBtn) setActiveFilter(allBtn);
    if (q) q.value = "";
    updateCards();
  });

  updateCards();

  // Modal (projects)
  const modal = $("#modal");
  const mTitle = $("#mTitle");
  const mDesc = $("#mDesc");
  const mStack = $("#mStack");
  const mLive = $("#mLive");
  const mCode = $("#mCode");
  const mStatus = $("#mStatus");

  let lastFocus = null;

  function openModal(card) {
    if (!modal) return;

    lastFocus = document.activeElement;

    mTitle.textContent = card.dataset.title || "Project";
    mDesc.textContent = card.dataset.desc || "";
    mStatus.textContent = card.dataset.status || "Project";

    const stack = (card.dataset.stack || "").split(",").map(s => s.trim()).filter(Boolean);
    mStack.innerHTML = "";
    stack.forEach(s => {
      const span = document.createElement("span");
      span.className = "pill2";
      span.textContent = s;
      mStack.appendChild(span);
    });

    mLive.href = card.dataset.live || "#";
    mCode.href = card.dataset.code || "#";

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";

    // focus close btn
    modal.querySelector("[data-close]")?.focus();
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  // open with button or clicking card
  $$(".pCard__btn").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const card = e.target.closest(".pCard");
      if (card) openModal(card);
    });
  });

  cards.forEach(card => {
    card.addEventListener("click", () => openModal(card));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openModal(card);
      }
    });
  });

  modal?.addEventListener("click", (e) => {
    const t = e.target;
    if (t && t.matches("[data-close]")) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeModal();
  });

  // -----------------------
  // Certificates modal
  // -----------------------
  const viewAllCerts = $("#viewAllCerts");
  const certModal = $("#certModal");

  function openCerts() {
    if (!certModal) return;
    lastFocus = document.activeElement;
    certModal.classList.add("is-open");
    certModal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    certModal.querySelector("[data-close]")?.focus();
  }
  function closeCerts() {
    if (!certModal) return;
    certModal.classList.remove("is-open");
    certModal.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  viewAllCerts?.addEventListener("click", openCerts);

  certModal?.addEventListener("click", (e) => {
    const t = e.target;
    if (t && t.matches("[data-close]")) closeCerts();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeCerts();
  });

  // -----------------------
  // Contact form: validate + copy
  // -----------------------
  const form = $("#form");
  const n = $("#name");
  const em = $("#email");
  const msg = $("#msg");

  const eName = $("#eName");
  const eEmail = $("#eEmail");
  const eMsg = $("#eMsg");

  function setErr(el, text) { if (el) el.textContent = text || ""; }
  function isEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = (n?.value || "").trim();
    const email = (em?.value || "").trim();
    const message = (msg?.value || "").trim();

    let ok = true;
    setErr(eName, "");
    setErr(eEmail, "");
    setErr(eMsg, "");

    if (!name) { setErr(eName, "Please enter your name."); ok = false; }
    if (!email || !isEmail(email)) { setErr(eEmail, "Please enter a valid email."); ok = false; }
    if (!message || message.length < 10) { setErr(eMsg, "Message should be at least 10 characters."); ok = false; }

    if (!ok) { toast("Fix the form fields."); return; }

    const formatted =
`Hello Nik,

Name: ${name}
Email: ${email}

Message:
${message}
`;

    try {
      await navigator.clipboard.writeText(formatted);
      toast("Message copied!");
      form.reset();
    } catch {
      const to = "nakulchandrawat@gmail.com";
      const subject = encodeURIComponent(`Portfolio message from ${name}`);
      const body = encodeURIComponent(formatted);
      window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
      toast("Opening email app…");
      form.reset();
    }
  });

  // Copy email pill
  $("#copyEmail")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const address = btn?.dataset?.email || "nakulchandrawat@gmail.com";
    try {
      await navigator.clipboard.writeText(address);
      toast("Email copied!");
    } catch {
      toast("Could not copy email (browser blocked).");
    }
  });

  // -----------------------
  // Typing Effect (guarded)
  // -----------------------
  const typingEl = $("#typingText");
  if (typingEl && !prefersReduced) {
    const roles = ["Frontend Developer", "BTech CSE(AI) Student", "Problem Solver", "Learning Python + AI"];
    let roleIndex = 0;
    let charIndex = 0;
    let isDeleting = false;

    function typeEffect() {
      const current = roles[roleIndex];

      if (!isDeleting) {
        typingEl.textContent = current.substring(0, charIndex++);
        if (charIndex > current.length) {
          isDeleting = true;
          setTimeout(typeEffect, 900);
          return;
        }
      } else {
        typingEl.textContent = current.substring(0, charIndex--);
        if (charIndex === 0) {
          isDeleting = false;
          roleIndex = (roleIndex + 1) % roles.length;
        }
      }
      setTimeout(typeEffect, isDeleting ? 55 : 95);
    }
    typeEffect();
  } else if (typingEl) {
    typingEl.textContent = "Frontend Developer • CSE(AI) Student";
  }

  // -----------------------
  // Cursor glow (desktop only)
  // -----------------------
  const glow = $("#cursorGlow");
  if (glow && !prefersReduced && pointerFine && hoverCapable) {
    let mouseX = 0, mouseY = 0;
    let posX = 0, posY = 0;
    let rafId = null;

    const onMove = (e) => { mouseX = e.clientX; mouseY = e.clientY; };
    document.addEventListener("mousemove", onMove, { passive: true });

    function animateGlow() {
      posX += (mouseX - posX) * 0.10;
      posY += (mouseY - posY) * 0.10;
      glow.style.left = posX + "px";
      glow.style.top = posY + "px";
      rafId = requestAnimationFrame(animateGlow);
    }
    animateGlow();

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!rafId) {
        animateGlow();
      }
    });
  } else if (glow) {
    glow.style.display = "none";
  }

  // -----------------------
  // Loader (safe timeout)
  // -----------------------
  window.addEventListener("load", () => {
    const loader = $("#loader");
    if (!loader) return;
    loader.style.opacity = "0";
    setTimeout(() => (loader.style.display = "none"), 260);
  });

  setTimeout(() => {
    const loader = $("#loader");
    if (!loader) return;
    loader.style.display = "none";
  }, 2500);
})();