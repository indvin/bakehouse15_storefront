/* Bake House 15 storefront
   Loads /data/content.json, /data/menu.json and /data/images.json, renders the page,
   and keeps the order in localStorage. Orders are sent as a WhatsApp message. */
(() => {
  "use strict";

  /* ---------- helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage blocked */ } }
  };
  const CART_KEY = "bh15-cart2";

  /* ---------- icons ---------- */
  const svg = (d, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
  const ICON = {
    search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
    close: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
    bag: svg('<path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>'),
    left: svg('<path d="m15 18-6-6 6-6"/>', 18),
    right: svg('<path d="m9 18 6-6-6-6"/>', 18),
    arrow: svg('<path d="M5 12h14M12 5l7 7-7 7"/>', 18),
    flame: svg('<path d="M12 2c1 3 4 4 4 8a4 4 0 1 1-8 0c0-4 3-5 4-8Z"/><path d="M5 21h14"/>', 22),
    list: svg('<path d="M4 6h16M4 12h16M4 18h10"/>', 22),
    chat: svg('<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 4a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.4Z"/>', 22),
    chatSm: svg('<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 4a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.4Z"/>', 18)
  };
  const VALUE_ICONS = { oven: ICON.flame, menu: ICON.list, whatsapp: ICON.chat };

  /* ---------- state ---------- */
  const S = { content: null, menu: [], images: null, byId: {}, size: {}, cart: [], query: "", step: "bag" };
  const C = () => S.content;

  const inr = n => (C().config.currency || "₹") + Math.round(n).toLocaleString(C().config.locale || "en-IN");
  const sizes = () => C().sizes || [];
  const hasSizes = m => typeof m.half === "number";
  const sizePrice = (m, i) => (hasSizes(m) && sizes()[i] && sizes()[i].key === "half") ? m.half : m.price;
  const linePrice = l => sizePrice(S.byId[l.id], l.v);
  const lineLabel = l => { const m = S.byId[l.id]; return hasSizes(m) ? (sizes()[l.v] || {}).label || "" : (m.unit || ""); };
  const count = () => S.cart.reduce((s, l) => s + l.q, 0);
  const total = () => S.cart.reduce((s, l) => s + linePrice(l) * l.q, 0);
  const qtyOf = (id, v) => { const l = S.cart.find(x => x.id === id && x.v === v); return l ? l.q : 0; };
  const waDigits = () => String(C().config.whatsapp || "").replace(/\D/g, "");
  const waUrl = text => `https://wa.me/${waDigits()}?text=${encodeURIComponent(text)}`;
  const vegKind = m => m.cat === "non-veg-pizzas" ? "nonveg" : (m.cat === "veg-pizzas" ? "veg" : "");

  function graphic(m) {
    const im = S.images;
    const custom = im.customImages && im.customImages[m.id];
    if (custom) return `<img src="${esc(custom)}" alt="" loading="lazy" decoding="async">`;
    return graphicFrom(m.imageKey, m.colors || []);
  }
  function graphicFrom(key, c) {
    const im = S.images;
    const tpl = im.templates[key] || im.templates.brownie;
    return tpl.replaceAll("{{shadow}}", im.shadow || "").replaceAll("{{c0}}", c[0] || "#d9a15b").replaceAll("{{c1}}", c[1] || "#5b3526").replaceAll("{{c2}}", c[2] || "#c9302c");
  }

  /* ---------- static page content ---------- */
  function hydrate() {
    const c = C(), d = c.drawer || {};
    $("#announceText").textContent = c.announcement.text;
    $("#brandLogo").innerHTML = `${esc(c.config.brandMain)} <em>${esc(c.config.brandSuffix)}</em>`;
    $("#mainNav").innerHTML = c.header.nav.map(n => `<a href="${esc(n.href)}">${esc(n.label)}</a>`).join("");
    $("#orderBtnLabel").textContent = c.header.orderBtnLabel || "Order";
    $("#orderIcon").innerHTML = ICON.bag;
    $("#searchInput").placeholder = c.header.searchPlaceholder || "Search the menu";
    $("#searchIcon").innerHTML = ICON.search;
    $("#searchToggle").innerHTML = ICON.search;
    $("#searchClear").innerHTML = ICON.close;
    $("#closeCart").innerHTML = ICON.close;
    $("#catPrev").innerHTML = ICON.left;
    $("#catNext").innerHTML = ICON.right;
    $("#barArrow").innerHTML = ICON.arrow;
    $("#emptyIcon").innerHTML = ICON.bag;

    const h = c.hero;
    $("#heroEyebrow").textContent = h.eyebrow;
    $("#heroHeadline").textContent = h.headline;
    $("#heroLead").textContent = h.lead;
    $("#heroPrimaryCta").textContent = h.primaryCta.label;
    $("#heroPrimaryCta").href = h.primaryCta.href;
    $("#customLink").innerHTML = `${ICON.chatSm}<span>${esc(h.secondaryCta.label)}</span>`;
    $("#customLink").href = waUrl(c.config.customCakePrompt);
    $("#heroCaption").textContent = h.featuredCaption;
    $("#heroBadge").textContent = h.featuredBadge;
    const hc = S.images.heroComposition;
    $("#heroArt").innerHTML =
      graphicFrom(hc.main.imageKey, hc.main.colors).replace("<svg", '<svg class="big"') +
      graphicFrom(hc.topRight.imageKey, hc.topRight.colors).replace("<svg", '<svg class="mini m2"') +
      graphicFrom(hc.bottomLeft.imageKey, hc.bottomLeft.colors).replace("<svg", '<svg class="mini m1"');

    $("#valuesList").innerHTML = c.values.map(v => `
      <li><span class="v-ico">${VALUE_ICONS[v.icon] || ICON.flame}</span>
        <div><b>${esc(v.title)}</b><span>${esc(v.description)}</span></div></li>`).join("");

    const mi = c.menuIntro || {};
    $("#menuH").textContent = mi.title || "Our menu";
    $("#menuLead").textContent = mi.lead || "";
    $("#menuLead").hidden = !mi.lead;

    $("#storyEyebrow").textContent = c.story.eyebrow;
    $("#storyH").textContent = c.story.headline;
    $("#storyCopy").innerHTML = c.story.paragraphs.map(p => `<p>${esc(p)}</p>`).join("");
    $("#storySteps").innerHTML = c.story.steps.map(st => `
      <li><span class="num" aria-hidden="true">${esc(parseInt(st.step, 10) || st.step)}</span>
        <b>${esc(st.title)}</b><span class="d">${esc(st.description)}</span></li>`).join("");

    $("#faqEyebrow").textContent = c.faq.eyebrow;
    $("#faqH").textContent = c.faq.headline;
    $("#faqMore").textContent = c.faq.moreHelp || "";
    $("#faqMore").hidden = !c.faq.moreHelp;
    $("#faqWa").innerHTML = `${ICON.chatSm}<span>${esc(c.faq.moreHelpCta || "Message us on WhatsApp")}</span>`;
    $("#faqWa").href = waUrl(c.config.generalWhatsappPrompt);
    $("#faqList").innerHTML = c.faq.items.map(i => `<details class="q"><summary>${esc(i.q)}</summary><p>${esc(i.a)}</p></details>`).join("");

    $("#cartTitle").textContent = d.title;
    $("#emptyTitle").textContent = d.emptyTitle;
    $("#emptySub").textContent = d.emptySubtitle;
    $("#formHeading").textContent = d.formHeading;
    $("#lblName").textContent = d.nameLabel;
    $("#name").placeholder = d.namePlaceholder || "";
    $("#errName").textContent = d.nameError;
    $("#lblPhone").textContent = d.phoneLabel;
    $("#phone").placeholder = d.phonePlaceholder || "";
    $("#errPhone").textContent = d.phoneError;
    $("#lblEgg").textContent = d.eggLabel;
    $("#txtEggless").textContent = d.egglessOption;
    $("#txtEgg").textContent = d.eggOption;
    $("#errEgg").textContent = d.eggError;
    $("#lblDate").textContent = d.dateLabel;
    $("#errDate").textContent = d.dateError;
    $("#lblAddr").textContent = d.addrLabel;
    $("#addr").placeholder = d.addrPlaceholder || "";
    $("#errAddr").textContent = d.addrError;
    const so = c.specialOccasions || {};
    $("#lblPhoto").innerHTML = `${esc(so.photoLinkLabel || "Google Photos reference link")}`;
    $("#photoLink").placeholder = so.photoLinkPlaceholder || "";
    $("#lblNote").textContent = d.noteLabel;
    $("#note").placeholder = d.notePlaceholder || "";
    $("#totalLabel").textContent = d.totalLabel;
    $("#deliveryNote").textContent = d.deliveryNote;
    $("#continueBtn").textContent = d.continueBtnLabel || "Continue to details";
    $("#send").innerHTML = `${ICON.chatSm}<span>${esc(d.sendBtnLabel)}</span>`;
    $("#backBtn").textContent = d.backBtnLabel || "Edit order";
    $("#copy").textContent = d.copyBtnLabel;

    const f = c.footer, phone = formatPhone(waDigits());
    $("#footBrand").textContent = c.config.brand;
    $("#footTagline").textContent = f.tagline;
    $("#footShopLinks").innerHTML = f.shopLinks.map(l => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join("");
    $("#footHelpLinks").innerHTML = f.helpLinks.map(l => `<li><a href="${esc(l.href)}">${esc(l.label)}</a></li>`).join("") +
      `<li><a href="${esc(waUrl(c.config.generalWhatsappPrompt))}" target="_blank" rel="noopener">${esc(f.whatsappLinkLabel)}</a></li>` +
      (phone ? `<li><a href="tel:+${esc(waDigits())}">${esc((f.callLabel || "Call") + " " + phone)}</a></li>` : "");
    $("#footCopy").textContent = f.copyright;
  }
  function formatPhone(d) {
    if (/^91\d{10}$/.test(d)) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
    return d ? `+${d}` : "";
  }

  /* ---------- menu ---------- */
  function cardHtml(m) {
    const sized = hasSizes(m);
    const vk = vegKind(m);
    const mark = vk ? `<span class="vm ${vk}" role="img" aria-label="${vk === "veg" ? "Vegetarian" : "Non-vegetarian"}"></span>` : "";
    const buy = sized
      ? `<div class="seg" role="group" aria-label="Choose a size for ${esc(m.name)}">${sizes().map((s, i) =>
          `<button type="button" data-size="${i}" aria-pressed="false"><span class="sz">${esc(s.label)}</span><span class="pr">${inr(sizePrice(m, i))}</span></button>`).join("")}</div>`
      : "";
    const price = sized ? "" : `<p class="price">${inr(m.price)}${m.unit ? ` <small>/ ${esc(m.unit)}</small>` : ""}</p>`;
    const act = `<div class="act">
        <button class="btn-add" type="button" data-add>Add</button>
        <div class="stepper" hidden><button type="button" data-dec aria-label="One less ${esc(m.name)}">&minus;</button><output aria-live="polite">0</output><button type="button" data-inc aria-label="One more ${esc(m.name)}">+</button></div>
      </div>`;
    return `<article class="card${sized ? " sized" : ""}" data-id="${esc(m.id)}">
      <div class="tile" style="--tint:var(--t${Number(m.tile) || 1})">${graphic(m)}</div>
      <div class="card-main">
        <h3 class="card-title">${mark}<span>${esc(m.name)}</span></h3>
        ${m.desc ? `<p class="desc">${esc(m.desc)}</p>` : ""}
        <div class="card-buy">
          ${buy}
          ${sized ? act : `<div class="buy-row">${price}${act}</div>`}
          ${sized ? `<p class="in-order" hidden></p>` : ""}
        </div>
      </div>
    </article>`;
  }

  function matches(m, s, q) {
    return !q || [m.name, m.desc || "", s.title].some(t => t.toLowerCase().includes(q));
  }

  function renderMenu() {
    const q = S.query.trim().toLowerCase();
    const so = C().specialOccasions || {};
    let shown = 0;
    const visibleKeys = [];

    $("#sections").innerHTML = C().sections.map(s => {
      const items = S.menu.filter(m => m.cat === s.key && matches(m, s, q));
      if (!items.length) return "";
      shown += items.length;
      visibleKeys.push(s.key);
      const banner = s.key === "special-occasions" ? `
        <div class="special-banner">
          <div><span class="eyebrow">${esc(so.eyebrow || "Celebrations and custom orders")}</span>
            <p>${esc(so.lead || "")}</p></div>
          <div class="special-actions">
            <a class="btn outline sm" href="${esc(C().config.googlePhotosCakesUrl || "https://photos.google.com/")}" target="_blank" rel="noopener">${esc(so.galleryBtnLabel || "View cake photos")}</a>
            <a class="btn sm" href="${esc(waUrl(C().config.specialCakePrompt || C().config.customCakePrompt))}" target="_blank" rel="noopener">${esc(so.customizeBtnLabel || "Request a custom cake")}</a>
          </div>
        </div>` : "";
      return `<section class="block" id="${esc(s.key)}" aria-labelledby="h-${esc(s.key)}">
        <div class="sec-head"><h2 id="h-${esc(s.key)}">${esc(s.title)}</h2><p>${esc(s.note || "")}</p></div>
        ${banner}
        <div class="grid">${items.map(cardHtml).join("")}</div>
      </section>`;
    }).join("");

    $("#emptySearch").hidden = shown > 0;
    const info = $("#searchInfo");
    if (q) {
      info.hidden = false;
      info.innerHTML = `<strong>${shown}</strong> ${shown === 1 ? "result" : "results"} for “${esc(S.query.trim())}”`;
    } else {
      info.hidden = true;
      info.textContent = "";
    }

    renderChips(visibleKeys);
    S.menu.forEach(m => syncCard(m.id));
    updateSpy();
  }

  function renderChips(keys) {
    $("#jump").innerHTML = C().sections.filter(s => keys.includes(s.key))
      .map(s => `<a class="chip" href="#${esc(s.key)}" data-key="${esc(s.key)}">${esc(s.jump || s.title)}</a>`).join("");
    updateArrows();
  }

  function syncCard(id) {
    const el = $(`.card[data-id="${CSS.escape(id)}"]`);
    if (!el) return;
    const m = S.byId[id];
    const v = S.size[id] ?? 0;
    const q = qtyOf(id, v);
    $$(".seg button", el).forEach((b, i) => b.setAttribute("aria-pressed", String(i === v)));
    $(".btn-add", el).hidden = q > 0;
    $(".stepper", el).hidden = q === 0;
    $(".stepper output", el).textContent = q;
    const inCart = S.cart.filter(l => l.id === id);
    el.classList.toggle("in-cart", inCart.length > 0);
    const note = $(".in-order", el);
    if (note && hasSizes(m)) {
      note.hidden = inCart.length === 0;
      note.textContent = inCart.length ? "In your order: " + inCart.map(l => `${lineLabel(l)} × ${l.q}`).join(", ") : "";
    }
  }

  /* ---------- order (cart) ---------- */
  function setQty(id, v, q) {
    const i = S.cart.findIndex(l => l.id === id && l.v === v);
    if (q <= 0) { if (i > -1) S.cart.splice(i, 1); }
    else if (i > -1) S.cart[i].q = q;
    else S.cart.push({ id, v, q });
    persistCart();
    renderCart();
    syncCard(id);
  }
  const persistCart = () => store.set(CART_KEY, JSON.stringify(S.cart));

  function renderCart(focusSel) {
    const n = count(), t = total(), has = n > 0;
    const badge = $("#cartCount");
    badge.textContent = n;
    badge.hidden = !has;
    document.body.classList.toggle("has-cart", has);
    $("#barItems").textContent = `${n} ${n === 1 ? "item" : "items"}`;
    $("#barTotal").textContent = inr(t);
    $("#cartSub").textContent = has ? `${n} ${n === 1 ? "item" : "items"}` : "";
    $("#total").textContent = inr(t);
    updateCartBar();

    $("#lines").innerHTML = S.cart.map(l => {
      const m = S.byId[l.id], label = lineLabel(l);
      return `<div class="line" data-id="${esc(l.id)}" data-v="${l.v}">
        <div class="tile" style="--tint:var(--t${Number(m.tile) || 1})">${graphic(m)}</div>
        <div>
          <h4>${esc(m.name)}</h4>
          <p class="meta">${label ? esc(label) + " · " : ""}${inr(linePrice(l))} each</p>
          <div class="mini-step">
            <button type="button" data-dec aria-label="One less ${esc(m.name)}">&minus;</button>
            <output>${l.q}</output>
            <button type="button" data-inc aria-label="One more ${esc(m.name)}">+</button>
          </div>
        </div>
        <div class="line-side">
          <span class="amt">${inr(linePrice(l) * l.q)}</span>
          <button class="rm" type="button" data-rm aria-label="Remove ${esc(m.name)}">Remove</button>
        </div>
      </div>`;
    }).join("");

    $("#emptyCart").hidden = has;
    $("#cartFoot").hidden = !has;
    if (!has && S.step !== "bag") S.step = "bag";
    applyStep();

    // The photo link only makes sense when a cake is in the order
    $("#f-photo").hidden = !S.cart.some(l => hasSizes(S.byId[l.id]));
    refreshSendLink();
    if (focusSel) { const el = $(focusSel); if (el) el.focus(); }
  }

  function applyStep() {
    const has = count() > 0, details = S.step === "details" && has;
    $("#stepBag").hidden = details;
    $("#form").hidden = !details;
    $("#continueBtn").hidden = details;
    $("#detailActions").hidden = !details;
    $("#progress").hidden = !has;
    $("#stepLabel").hidden = !has;
    $("#progress2").classList.toggle("on", details);
    const labels = (C().drawer && C().drawer.stepLabels) || ["Review your order", "Your details"];
    $("#stepLabel").textContent = `Step ${details ? 2 : 1} of 2 · ${details ? labels[1] : labels[0]}`;
  }

  function goStep(step) {
    S.step = step;
    applyStep();
    $("#cartBody").scrollTop = 0;
    const target = step === "details" ? $("#formHeading") : $("#cartTitle");
    if (target) target.focus({ preventScroll: true });
  }

  $("#lines").addEventListener("click", e => {
    const row = e.target.closest(".line");
    if (!row) return;
    const id = row.dataset.id, v = Number(row.dataset.v), q = qtyOf(id, v);
    const keep = `.line[data-id="${CSS.escape(id)}"][data-v="${v}"]`;
    if (e.target.closest("[data-inc]")) { setQty(id, v, q + 1); const b = $(`${keep} [data-inc]`); if (b) b.focus(); }
    else if (e.target.closest("[data-dec]")) { setQty(id, v, q - 1); const b = $(`${keep} [data-dec]`); if (b) b.focus(); else focusAfterRemoval(); }
    else if (e.target.closest("[data-rm]")) { setQty(id, v, 0); focusAfterRemoval(); }
  });
  function focusAfterRemoval() {
    const next = $("#lines [data-inc]") || $("#cartTitle");
    if (next) next.focus({ preventScroll: true });
  }

  /* ---------- menu interactions ---------- */
  $("#sections").addEventListener("click", e => {
    const card = e.target.closest(".card");
    if (!card) return;
    const id = card.dataset.id, v = S.size[id] ?? 0, q = qtyOf(id, v);
    const sizeBtn = e.target.closest("[data-size]");
    if (sizeBtn) { S.size[id] = Number(sizeBtn.dataset.size); syncCard(id); return; }
    if (e.target.closest("[data-add]")) { setQty(id, v, 1); const b = $("[data-inc]", card); if (b) b.focus(); return; }
    if (e.target.closest("[data-inc]")) { setQty(id, v, q + 1); return; }
    if (e.target.closest("[data-dec]")) {
      setQty(id, v, q - 1);
      if (q - 1 <= 0) { const b = $("[data-add]", card); if (b) b.focus(); }
    }
  });

  /* ---------- search ---------- */
  const header = $("#siteHeader");
  function setQuery(v) {
    S.query = v;
    $("#searchClear").hidden = !v;
    renderMenu();
  }
  $("#searchInput").addEventListener("input", e => setQuery(e.target.value));
  $("#searchClear").addEventListener("click", () => { $("#searchInput").value = ""; setQuery(""); $("#searchInput").focus(); });
  $("#emptyClear").addEventListener("click", () => { $("#searchInput").value = ""; setQuery(""); });
  $("#searchToggle").addEventListener("click", () => {
    header.classList.add("searching");
    $("#searchToggle").setAttribute("aria-expanded", "true");
    $("#searchInput").focus();
  });
  function closeSearch() {
    header.classList.remove("searching");
    $("#searchToggle").setAttribute("aria-expanded", "false");
    if (S.query) { $("#searchInput").value = ""; setQuery(""); }
  }
  $("#searchCancel").addEventListener("click", () => { closeSearch(); $("#searchToggle").focus(); });
  $("#searchInput").addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (S.query) { $("#searchInput").value = ""; setQuery(""); }
      else if (header.classList.contains("searching")) { closeSearch(); $("#searchToggle").focus(); }
    }
  });
  $("#searchInput").addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); const first = $("#sections .block"); if (first) first.scrollIntoView({ behavior: "smooth" }); $("#searchInput").blur(); }
  });

  /* ---------- category bar: scroll-spy and arrows ---------- */
  const jump = $("#jump");
  function setActiveChip(key) {
    let active = null;
    $$(".chip", jump).forEach(a => {
      const on = a.dataset.key === key;
      if (on) { a.setAttribute("aria-current", "true"); active = a; } else a.removeAttribute("aria-current");
    });
    if (active) {
      const left = active.offsetLeft - (jump.clientWidth - active.offsetWidth) / 2;
      const max = jump.scrollWidth - jump.clientWidth;
      if (Math.abs(jump.scrollLeft - left) > 4) jump.scrollTo({ left: Math.max(0, Math.min(left, max)), behavior: "smooth" });
    }
  }
  function updateSpy() {
    const root = getComputedStyle(document.documentElement);
    const offset = parseFloat(root.getPropertyValue("--hdr")) + parseFloat(root.getPropertyValue("--bar")) + 24;
    let current = null;
    $$("#sections .block").forEach(sec => { if (sec.getBoundingClientRect().top <= offset) current = sec.id; });
    const menuTop = $("#menuRoot").getBoundingClientRect().top;
    setActiveChip(menuTop > offset ? null : (current || ($("#sections .block") || {}).id));
  }
  function updateArrows() {
    const can = jump.scrollWidth > jump.clientWidth + 4;
    const prev = $("#catPrev"), next = $("#catNext");
    if (!prev || !next) return; // stale cached index.html or a different page: skip instead of crashing
    prev.hidden = next.hidden = !can;
    prev.disabled = jump.scrollLeft <= 2;
    next.disabled = jump.scrollLeft >= jump.scrollWidth - jump.clientWidth - 2;
  }
  const catPrevBtn = $("#catPrev"), catNextBtn = $("#catNext");
  if (catPrevBtn) catPrevBtn.addEventListener("click", () => jump.scrollBy({ left: -jump.clientWidth * .7, behavior: "smooth" }));
  if (catNextBtn) catNextBtn.addEventListener("click", () => jump.scrollBy({ left: jump.clientWidth * .7, behavior: "smooth" }));
  jump.addEventListener("scroll", updateArrows, { passive: true });
  let spyTick = false;
  window.addEventListener("scroll", () => {
    if (spyTick) return;
    spyTick = true;
    requestAnimationFrame(() => { spyTick = false; updateSpy(); });
  }, { passive: true });
  window.addEventListener("resize", () => { updateArrows(); updateCartMode(); });

  /* ---------- order panel: bottom sheet on small screens, sticky panel on desktop ---------- */
  const mqDesktop = window.matchMedia("(min-width:1100px)");
  const cartEl = $("#cart");
  let lastFocus = null;
  const isSheet = () => !mqDesktop.matches;
  const sheetOpen = () => cartEl.classList.contains("open");

  function updateCartMode() {
    if (isSheet()) {
      cartEl.setAttribute("role", "dialog");
      cartEl.setAttribute("aria-modal", "true");
      cartEl.setAttribute("aria-labelledby", "cartTitle");
      cartEl.removeAttribute("aria-label");
    } else {
      cartEl.removeAttribute("role");
      cartEl.removeAttribute("aria-modal");
      cartEl.removeAttribute("aria-labelledby");
      cartEl.setAttribute("aria-label", "Your order");
      if (sheetOpen()) closeCart(false);
    }
    updateCartBar();
  }
  function updateCartBar() {
    $("#cartBar").hidden = !(count() > 0) || sheetOpen();
  }
  function openCart() {
    if (!isSheet()) {
      const r = $("#menuRoot").getBoundingClientRect();
      if (r.bottom < 120 || r.top > innerHeight - 120) $("#menuRoot").scrollIntoView({ behavior: "smooth", block: "start" });
      $("#cartTitle").focus({ preventScroll: true });
      return;
    }
    lastFocus = document.activeElement;
    cartEl.classList.add("open");
    $("#scrim").hidden = false;
    document.documentElement.classList.add("lock");
    updateCartBar();
    setTimeout(() => $("#closeCart").focus({ preventScroll: true }), 30);
  }
  function closeCart(restore = true) {
    cartEl.classList.remove("open");
    $("#scrim").hidden = true;
    document.documentElement.classList.remove("lock");
    updateCartBar();
    if (restore && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $("#openCart").addEventListener("click", openCart);
  $("#cartBar").addEventListener("click", openCart);
  $("#closeCart").addEventListener("click", () => closeCart());
  $("#scrim").addEventListener("click", () => closeCart());
  mqDesktop.addEventListener("change", updateCartMode);
  document.addEventListener("keydown", e => {
    if (!sheetOpen()) return;
    if (e.key === "Escape") { e.preventDefault(); closeCart(); return; }
    if (e.key !== "Tab") return;
    const f = $$('button, a[href], input, textarea, select, [tabindex]:not([tabindex="-1"])', cartEl)
      .filter(el => !el.disabled && el.offsetParent !== null && el.type !== "hidden");
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  $("#continueBtn").addEventListener("click", () => { if (count()) goStep("details"); });
  $("#backBtn").addEventListener("click", () => goStep("bag"));

  /* ---------- details form ---------- */
  const FIELDS = ["name", "phone", "date", "addr", "photoLink", "note"];
  const val = id => ($("#" + id).value || "").trim();
  const eggPref = () => $("#eggEggless").checked ? $("#txtEggless").textContent : ($("#eggEgg").checked ? $("#txtEgg").textContent : "");

  function fmtDate(iso) {
    if (!iso) return "";
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(C().config.locale || "en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }
  function orderText() {
    const lines = S.cart.map(l => {
      const lab = lineLabel(l);
      return `• ${S.byId[l.id].name}${lab ? " (" + lab + ")" : ""} × ${l.q} – ${inr(linePrice(l) * l.q)}`;
    }).join("\n");
    const photo = $("#f-photo").hidden ? "" : val("photoLink");
    return `Hi ${C().config.brand}! I would like to order:\n${lines}\n\nItems total: ${inr(total())}\n\n` +
      `Name: ${val("name")}\nPhone: ${val("phone")}\nPreference: ${eggPref()}\nDelivery date: ${fmtDate(val("date"))}\nAddress: ${val("addr")}` +
      (photo ? `\nCake Photo Ref: ${photo}` : "") + (val("note") ? `\nNote: ${val("note")}` : "");
  }
  function refreshSendLink() { $("#send").href = count() ? waUrl(orderText()) : "#"; }

  function validate() {
    let first = null;
    const mark = (key, bad) => {
      $("#f-" + key).classList.toggle("bad", bad);
      if (bad && !first) first = key;
    };
    mark("name", !val("name"));
    mark("phone", val("phone").replace(/\D/g, "").length < 10);
    mark("egg", !$("#eggEggless").checked && !$("#eggEgg").checked);
    mark("date", !val("date") || val("date") < $("#date").min);
    mark("addr", !val("addr"));
    if (first) {
      const target = first === "egg" ? $("#eggEggless") : $("#" + (first === "addr" ? "addr" : first));
      target.focus();
      $("#f-" + first).scrollIntoView({ block: "center", behavior: "smooth" });
    }
    return !first;
  }

  FIELDS.forEach(id => $("#" + id).addEventListener("input", () => {
    const f = $("#f-" + id); if (f) f.classList.remove("bad");
    store.set("bh15-" + id, $("#" + id).value);
    refreshSendLink();
  }));
  [["eggEggless", "eggless"], ["eggEgg", "egg"]].forEach(([id, v]) => $("#" + id).addEventListener("change", () => {
    $("#f-egg").classList.remove("bad");
    store.set("bh15-egg", v);
    refreshSendLink();
  }));

  $("#send").addEventListener("click", e => {
    if (!count() || !validate()) { e.preventDefault(); return; }
    $("#send").href = waUrl(orderText());
  });
  $("#copy").addEventListener("click", async () => {
    if (!validate()) return;
    try { await navigator.clipboard.writeText(orderText()); toast("Order copied. Paste it into WhatsApp."); }
    catch (err) { toast("Copy is not available here. Use Send order on WhatsApp."); }
  });

  /* ---------- theme and toast ---------- */
  const isDark = () => {
    const t = document.documentElement.getAttribute("data-theme");
    return t ? t === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  };
  function paintThemeBtn() {
    const dark = isDark();
    $$("[data-theme-toggle]").forEach(b => {
      b.innerHTML = (dark ? ICON.sun : ICON.moon) + (b.hasAttribute("data-label") ? `<span>${dark ? "Light theme" : "Dark theme"}</span>` : "");
      b.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    });
  }
  $$("[data-theme-toggle]").forEach(b => b.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    store.set("bh15-theme", next);
    paintThemeBtn();
  }));
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paintThemeBtn);

  let toastTimer;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
  }

  /* ---------- start ---------- */
  async function init() {
    paintThemeBtn();
    try {
      const [content, menu, images] = await Promise.all(["content", "menu", "images"].map(n =>
        fetch(`/data/${n}.json`).then(r => { if (!r.ok) throw new Error(n); return r.json(); })));
      S.content = content; S.menu = menu; S.images = images;
      S.byId = Object.fromEntries(menu.map(m => [m.id, m]));
    } catch (err) {
      $("#menuRoot").innerHTML = `<div class="load-error" style="grid-column:1/-1"><h2>We could not load the menu</h2>
        <p>Check your connection and try again. If it keeps happening, message us on WhatsApp.</p>
        <button class="btn" type="button" onclick="location.reload()">Try again</button></div>`;
      return;
    }

    try { S.cart = JSON.parse(store.get(CART_KEY) || "[]").filter(l => S.byId[l.id] && sizes()[l.v] && l.q > 0); }
    catch (e) { S.cart = []; }

    const t = new Date(); t.setDate(t.getDate() + 1);
    const minDate = new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    $("#date").min = minDate;

    hydrate();
    ["name", "phone", "addr", "photoLink", "note"].forEach(id => { const v = store.get("bh15-" + id); if (v) $("#" + id).value = v; });
    const savedDate = store.get("bh15-date"); if (savedDate && savedDate >= minDate) $("#date").value = savedDate;
    const egg = store.get("bh15-egg");
    if (egg === "eggless") $("#eggEggless").checked = true; else if (egg === "egg") $("#eggEgg").checked = true;

    renderMenu();
    renderCart();
    updateCartMode();
    window.addEventListener("load", updateArrows);
    if (location.hash.length > 1) {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) setTimeout(() => target.scrollIntoView(), 60);
    }
  }
  init();
})();
