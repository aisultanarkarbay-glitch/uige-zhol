/* ==========================================================================
   Үйге жол — интерактивті функциялар
   ========================================================================== */
(function () {
  "use strict";

  var WA_NUMBER = "77055525764"; // WhatsApp нөмірі
  var DEFAULTS = { price: 30000000, downPct: 20, rate: 10, term: 20 };
  var LIMITS = {
    price: { min: 1000000, max: 1000000000 },
    rate: { min: 0, max: 50 },
    term: { min: 1, max: 35 }
  };

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };

  /* ---------- Number helpers ---------- */
  function formatNum(n, digits) {
    if (!isFinite(n)) return "0";
    digits = digits || 0;
    var fixed = Math.abs(n).toFixed(digits).split(".");
    var int = fixed[0].replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
    return (n < 0 ? "−" : "") + int + (fixed[1] ? "," + fixed[1] : "");
  }
  function formatMoney(n) { return formatNum(Math.round(n)) + "\u00A0₸"; }
  function parseNum(str) {
    if (typeof str === "number") return str;
    var clean = String(str).replace(/\s|\u00A0/g, "").replace(",", ".").replace(/[^\d.]/g, "");
    var v = parseFloat(clean);
    return isNaN(v) ? 0 : v;
  }
  function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }

  /* ---------- Mortgage math (annuity) ---------- */
  function annuity(principal, annualRate, years) {
    var n = Math.round(years * 12);
    if (principal <= 0 || n <= 0) return 0;
    var r = annualRate / 12 / 100;
    if (r === 0) return principal / n;
    var k = Math.pow(1 + r, n);
    return principal * r * k / (k - 1);
  }

  function yearlySchedule(principal, annualRate, years, monthly) {
    var r = annualRate / 12 / 100;
    var balance = principal;
    var rows = [];
    var n = Math.round(years * 12);
    for (var y = 1; y <= Math.ceil(n / 12); y++) {
      var pPart = 0, iPart = 0;
      for (var m = 0; m < 12 && (y - 1) * 12 + m < n; m++) {
        var interest = balance * r;
        var princ = Math.min(monthly - interest, balance);
        balance -= princ;
        pPart += princ; iPart += interest;
      }
      rows.push({ year: y, principal: pPart, interest: iPart, balance: Math.max(balance, 0) });
    }
    return rows;
  }

  /* ---------- Calculator ---------- */
  var el = {
    price: $("#price"), priceRange: $("#priceRange"),
    down: $("#down"), downRange: $("#downRange"), downPercent: $("#downPercent"),
    rate: $("#rate"), rateRange: $("#rateRange"),
    term: $("#term"), termRange: $("#termRange"),
    monthly: $("#monthly"), loan: $("#loanAmount"), total: $("#totalPaid"),
    overpay: $("#overpay"), payments: $("#payments"),
    donut: $("#donut"), share: $("#principalShare"),
    legendP: $("#legendPrincipal"), legendI: $("#legendInterest"),
    error: $("#calcError"), scheduleBody: $("#scheduleBody")
  };

  var state = {
    price: DEFAULTS.price,
    down: DEFAULTS.price * DEFAULTS.downPct / 100,
    rate: DEFAULTS.rate,
    term: DEFAULTS.term
  };
  var lastMonthly = 0;
  var lastResult = null;

  function setFill(range) {
    var min = parseFloat(range.min), max = parseFloat(range.max), val = parseFloat(range.value);
    var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    range.style.setProperty("--fill", clamp(pct, 0, 100) + "%");
  }

  function syncUI(skip) {
    if (skip !== "price") el.price.value = formatNum(state.price);
    if (skip !== "down") el.down.value = formatNum(state.down);
    if (skip !== "rate") el.rate.value = String(state.rate).replace(".", ",");
    if (skip !== "term") el.term.value = String(state.term);

    el.priceRange.value = clamp(state.price, +el.priceRange.min, +el.priceRange.max);
    var pct = state.price > 0 ? (state.down / state.price) * 100 : 0;
    el.downRange.value = clamp(Math.round(pct), 0, +el.downRange.max);
    el.downPercent.textContent = formatNum(pct, pct % 1 === 0 ? 0 : 1) + "%";
    el.rateRange.value = clamp(state.rate, 0, +el.rateRange.max);
    el.termRange.value = clamp(state.term, 1, +el.termRange.max);
    [el.priceRange, el.downRange, el.rateRange, el.termRange].forEach(setFill);

    $$(".chip[data-term]").forEach(function (c) {
      c.classList.toggle("is-active", +c.dataset.term === state.term);
    });
  }

  function showError(msg, field) {
    $$(".field__input").forEach(function (f) { f.classList.remove("is-invalid"); });
    if (msg) {
      el.error.textContent = msg;
      el.error.hidden = false;
      if (field) field.closest(".field__input").classList.add("is-invalid");
    } else {
      el.error.hidden = true;
      el.error.textContent = "";
    }
  }

  function validate() {
    if (state.price < LIMITS.price.min) return ["Мүлік құны кемінде " + formatMoney(LIMITS.price.min) + " болуы керек.", el.price];
    if (state.price > LIMITS.price.max) return ["Мүлік құны " + formatMoney(LIMITS.price.max) + " мөлшерінен аспауы керек.", el.price];
    if (state.down < 0) return ["Бастапқы жарна теріс бола алмайды.", el.down];
    if (state.down >= state.price) return ["Бастапқы жарна мүлік құнынан аз болуы керек.", el.down];
    if (state.rate < LIMITS.rate.min || state.rate > LIMITS.rate.max) return ["Мөлшерлеме 0%-дан 50%-ға дейін болуы керек.", el.rate];
    if (state.term < LIMITS.term.min || state.term > LIMITS.term.max) return ["Несие мерзімі 1 жылдан 35 жылға дейін болуы керек.", el.term];
    return null;
  }

  function animateNumber(node, from, to) {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || from === to) { node.textContent = formatNum(Math.round(to)); return; }
    var start = null, dur = 450;
    cancelAnimationFrame(node._raf);
    function step(ts) {
      if (!start) start = ts;
      var t = Math.min((ts - start) / dur, 1);
      var e = 1 - Math.pow(1 - t, 3);
      node.textContent = formatNum(Math.round(from + (to - from) * e));
      if (t < 1) node._raf = requestAnimationFrame(step);
    }
    node._raf = requestAnimationFrame(step);
  }

  function calculate() {
    var err = validate();
    if (err) {
      showError(err[0], err[1]);
      lastResult = null;
      return;
    }
    showError(null);

    var principal = state.price - state.down;
    var monthly = annuity(principal, state.rate, state.term);
    var n = Math.round(state.term * 12);
    var total = monthly * n;
    var interest = Math.max(total - principal, 0);
    var share = total > 0 ? (principal / total) * 100 : 100;

    animateNumber(el.monthly, lastMonthly, monthly);
    lastMonthly = monthly;
    el.loan.textContent = formatMoney(principal);
    el.total.textContent = formatMoney(total);
    el.overpay.textContent = formatMoney(interest);
    el.payments.textContent = formatNum(n) + " ай";
    el.legendP.textContent = formatMoney(principal);
    el.legendI.textContent = formatMoney(interest);
    el.share.textContent = Math.round(share) + "%";
    el.donut.style.setProperty("--p", share.toFixed(2));

    lastResult = { principal: principal, monthly: monthly, total: total, interest: interest };

    if (!$("#schedulePanel").hidden) renderSchedule();
  }

  function renderSchedule() {
    if (!lastResult) { el.scheduleBody.innerHTML = ""; return; }
    var rows = yearlySchedule(lastResult.principal, state.rate, state.term, lastResult.monthly);
    el.scheduleBody.innerHTML = rows.map(function (r) {
      return "<tr><td>" + r.year + "-жыл</td><td>" + formatMoney(r.principal) + "</td><td>" +
        formatMoney(r.interest) + "</td><td>" + formatMoney(r.balance) + "</td></tr>";
    }).join("");
  }

  // Format money text inputs as the user types
  function bindMoneyInput(input, onValue) {
    input.addEventListener("input", function () {
      var digits = input.value.replace(/\D/g, "").slice(0, 13);
      var v = digits ? parseInt(digits, 10) : 0;
      input.value = digits ? formatNum(v) : "";
      onValue(v);
    });
    input.addEventListener("blur", function () { syncUI(); calculate(); });
    input.addEventListener("focus", function () { setTimeout(function () { input.select(); }, 0); });
  }

  bindMoneyInput(el.price, function (v) {
    var pct = state.price > 0 ? state.down / state.price : DEFAULTS.downPct / 100;
    state.price = v;
    state.down = Math.round(v * pct);
    syncUI("price");
    calculate();
  });

  bindMoneyInput(el.down, function (v) {
    state.down = v;
    syncUI("down");
    calculate();
  });

  el.rate.addEventListener("input", function () {
    var raw = el.rate.value.replace(/[^\d.,]/g, "").replace(".", ",");
    var parts = raw.split(",");
    if (parts.length > 2) raw = parts[0] + "," + parts.slice(1).join("");
    if (parts[1] && parts[1].length > 2) raw = parts[0] + "," + parts[1].slice(0, 2);
    el.rate.value = raw;
    state.rate = parseNum(raw);
    syncUI("rate");
    calculate();
  });
  el.rate.addEventListener("blur", function () { syncUI(); calculate(); });

  el.term.addEventListener("input", function () {
    var digits = el.term.value.replace(/\D/g, "").slice(0, 2);
    el.term.value = digits;
    state.term = digits ? parseInt(digits, 10) : 0;
    syncUI("term");
    calculate();
  });
  el.term.addEventListener("blur", function () { syncUI(); calculate(); });

  el.priceRange.addEventListener("input", function () {
    var pct = state.price > 0 ? state.down / state.price : DEFAULTS.downPct / 100;
    state.price = +el.priceRange.value;
    state.down = Math.round(state.price * pct);
    syncUI(); calculate();
  });
  el.downRange.addEventListener("input", function () {
    state.down = Math.round(state.price * (+el.downRange.value) / 100);
    syncUI(); calculate();
  });
  el.rateRange.addEventListener("input", function () {
    state.rate = Math.round(+el.rateRange.value * 10) / 10;
    syncUI(); calculate();
  });
  el.termRange.addEventListener("input", function () {
    state.term = +el.termRange.value;
    syncUI(); calculate();
  });

  $$(".chip[data-term]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      state.term = +chip.dataset.term;
      syncUI(); calculate();
    });
  });

  $("#calcReset").addEventListener("click", function () {
    state.price = DEFAULTS.price;
    state.down = DEFAULTS.price * DEFAULTS.downPct / 100;
    state.rate = DEFAULTS.rate;
    state.term = DEFAULTS.term;
    syncUI(); calculate();
  });

  $("#calcForm").addEventListener("submit", function (e) { e.preventDefault(); });

  // Year-by-year schedule toggle
  var schedToggle = $("#scheduleToggle"), schedPanel = $("#schedulePanel");
  schedToggle.addEventListener("click", function () {
    var open = schedToggle.getAttribute("aria-expanded") === "true";
    schedToggle.setAttribute("aria-expanded", String(!open));
    schedPanel.hidden = open;
    schedToggle.querySelector("span").textContent = open
      ? "Өтеу кестесін жылдар бойынша көрсету"
      : "Өтеу кестесін жасыру";
    if (!open) renderSchedule();
  });

  // Load example parameters into the calculator and scroll there
  function applyToCalculator(params) {
    if (params.rate != null) state.rate = params.rate;
    if (params.term != null) state.term = params.term;
    if (params.down != null) state.down = Math.round(state.price * params.down / 100);
    syncUI(); calculate();
    var target = $("#calculator");
    target.scrollIntoView({ behavior: "smooth" });
    var result = $(".calc__result");
    result.classList.remove("flash");
    void result.offsetWidth;
    result.classList.add("flash");
  }

  $$(".js-apply").forEach(function (btn) {
    btn.addEventListener("click", function () {
      applyToCalculator({ rate: +btn.dataset.rate, down: +btn.dataset.down, term: +btn.dataset.term });
    });
  });

  /* ---------- Banks comparison (fictional sample data) ---------- */
  var BANKS = [
    { name: "Үлгі банк А", note: "Ойдан алынған мысал", rate: 11.5, down: 20, term: 25, review: "3–5 жұмыс күні" },
    { name: "Үлгі банк Б", note: "Ойдан алынған мысал", rate: 12.8, down: 15, term: 20, review: "1–3 жұмыс күні" },
    { name: "Үлгі банк В", note: "Ойдан алынған мысал", rate: 10.9, down: 30, term: 15, review: "5–7 жұмыс күні" },
    { name: "Үлгі банк Г", note: "Ойдан алынған мысал", rate: 13.4, down: 10, term: 25, review: "2–4 жұмыс күні" },
    { name: "Үлгі банк Д", note: "Ойдан алынған мысал", rate: 12.1, down: 25, term: 20, review: "3–5 жұмыс күні" }
  ];
  var SAMPLE_PRICE = 30000000;
  var sortKey = "rate";

  function renderBanks() {
    var minRate = Math.min.apply(null, BANKS.map(function (b) { return b.rate; }));
    var sorted = BANKS.slice().sort(function (a, b) {
      if (sortKey === "term") return b.term - a.term;
      return a[sortKey] - b[sortKey];
    });
    $("#banksBody").innerHTML = sorted.map(function (b, i) {
      var principal = SAMPLE_PRICE * (1 - b.down / 100);
      var pay = annuity(principal, b.rate, b.term);
      var letter = b.name.slice(-1);
      return '<tr style="animation-delay:' + (i * 60) + 'ms">' +
        '<td data-label="Банк"><div class="bank"><span class="bank__logo">' + letter + '</span><div>' + b.name + "<small>" + b.note + "</small></div></div></td>" +
        '<td data-label="Мөлшерлеме"><span class="rate-tag' + (b.rate === minRate ? " rate-tag--best" : "") + '">' + formatNum(b.rate, 1) + "%</span></td>" +
        '<td data-label="Бастапқы жарна">' + b.down + "%-дан</td>" +
        '<td data-label="Ең ұзақ мерзім">' + b.term + " жыл</td>" +
        '<td data-label="Өтінімді қарау">' + b.review + "</td>" +
        '<td data-label="Үлгі төлем*"><span class="bank-pay">' + formatMoney(pay) + "</span></td>" +
        '<td><button type="button" class="btn btn--outline-dark js-bank" data-rate="' + b.rate + '" data-down="' + b.down + '" data-term="' + b.term + '">Есептеу</button></td>' +
        "</tr>";
    }).join("");

    $$(".js-bank").forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyToCalculator({ rate: +btn.dataset.rate, down: +btn.dataset.down, term: +btn.dataset.term });
      });
    });
  }

  $$(".segmented__btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      $$(".segmented__btn").forEach(function (b) { b.classList.remove("is-active"); });
      btn.classList.add("is-active");
      sortKey = btn.dataset.sort;
      renderBanks();
    });
  });

  /* ---------- Contact form ---------- */
  var form = $("#contactForm");
  var fields = {
    name: $("#name"), phone: $("#phone"), email: $("#email"),
    topic: $("#topic"), message: $("#message"), consent: $("#consent")
  };

  function setFieldError(key, msg) {
    var errEl = form.querySelector('.form__error[data-for="' + key + '"]');
    var input = fields[key];
    var target = key === "consent" ? input.closest(".check") : input;
    if (msg) { target.classList.add("is-invalid"); errEl.textContent = msg; input.setAttribute("aria-invalid", "true"); }
    else { target.classList.remove("is-invalid"); errEl.textContent = ""; input.removeAttribute("aria-invalid"); }
  }

  // Phone mask: +7 (XXX) XXX-XX-XX
  fields.phone.addEventListener("input", function () {
    var d = fields.phone.value.replace(/\D/g, "");
    if (d.charAt(0) === "8") d = "7" + d.slice(1);
    if (d && d.charAt(0) !== "7") d = "7" + d;
    d = d.slice(0, 11);
    var out = "";
    if (d.length > 0) out = "+7";
    if (d.length > 1) out += " (" + d.slice(1, 4);
    if (d.length >= 4) out += ")";
    if (d.length > 4) out += " " + d.slice(4, 7);
    if (d.length > 7) out += "-" + d.slice(7, 9);
    if (d.length > 9) out += "-" + d.slice(9, 11);
    fields.phone.value = out;
    if (fields.phone.classList.contains("is-invalid")) validateField("phone");
  });

  function validateField(key) {
    var v = (fields[key].value || "").trim();
    switch (key) {
      case "name":
        if (v.length < 2) return setFieldError(key, "Аты-жөніңізді енгізіңіз (кемінде 2 әріп)."), false;
        break;
      case "phone":
        if (v.replace(/\D/g, "").length !== 11) return setFieldError(key, "Телефон нөмірін толық енгізіңіз."), false;
        break;
      case "email":
        if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return setFieldError(key, "Электрондық пошта форматы дұрыс емес."), false;
        break;
      case "consent":
        if (!fields.consent.checked) return setFieldError(key, "Өтінім жіберу үшін келісім беру қажет."), false;
        break;
    }
    setFieldError(key, null);
    return true;
  }

  ["name", "phone", "email"].forEach(function (k) {
    fields[k].addEventListener("blur", function () { if (fields[k].value) validateField(k); });
    fields[k].addEventListener("input", function () { if (fields[k].classList.contains("is-invalid")) validateField(k); });
  });
  fields.consent.addEventListener("change", function () { validateField("consent"); });

  function buildWhatsappText() {
    var lines = [
      "Сәлеметсіз бе! «Үйге жол» сайтынан жазып отырмын.",
      "Аты-жөнім: " + fields.name.value.trim(),
      "Телефон: " + fields.phone.value.trim(),
      "Тақырып: " + fields.topic.value
    ];
    if (fields.email.value.trim()) lines.push("Email: " + fields.email.value.trim());
    if (fields.message.value.trim()) lines.push("Хабарлама: " + fields.message.value.trim());
    if (lastResult) {
      lines.push("Калькулятор: мүлік құны " + formatMoney(state.price) + ", бастапқы жарна " + formatMoney(state.down) +
        ", " + String(state.rate).replace(".", ",") + "%, " + state.term + " жыл → ай сайын шамамен " + formatMoney(lastResult.monthly));
    }
    return lines.join("\n");
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var ok = ["name", "phone", "email", "consent"].map(validateField).every(Boolean);
    if (!ok) {
      var firstBad = form.querySelector(".is-invalid input, input.is-invalid, .is-invalid");
      if (firstBad) {
        var focusable = firstBad.matches("input, textarea, select") ? firstBad : firstBad.querySelector("input");
        if (focusable) focusable.focus();
      }
      return;
    }
    var btn = $("#submitBtn");
    btn.classList.add("is-loading");
    btn.querySelector(".btn__label").textContent = "Жіберілуде...";

    // Демо: сервер жоқ, жіберуді имитациялаймыз
    setTimeout(function () {
      btn.classList.remove("is-loading");
      btn.querySelector(".btn__label").textContent = "Өтінім жіберу";
      $("#successName").textContent = fields.name.value.trim().split(" ")[0];
      $("#successWhatsapp").href = "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(buildWhatsappText());
      $("#formSuccess").hidden = false;
    }, 900);
  });

  $("#formAgain").addEventListener("click", function () {
    form.reset();
    Object.keys(fields).forEach(function (k) { if (k !== "topic" && k !== "message") setFieldError(k, null); });
    $("#formSuccess").hidden = true;
    fields.name.focus();
  });

  // "Consult about this calculation" — prefill the message
  $("#calcToContact").addEventListener("click", function () {
    if (!lastResult) return;
    fields.topic.value = "Төлемді есептеу";
    if (!fields.message.value.trim()) {
      fields.message.value = "Мүлік құны " + formatMoney(state.price) + ", бастапқы жарна " + formatMoney(state.down) +
        ", мөлшерлеме " + String(state.rate).replace(".", ",") + "%, мерзімі " + state.term +
        " жыл. Осы есеп бойынша кеңес алғым келеді.";
    }
  });

  /* ---------- Header, nav, scroll ---------- */
  var header = $("#header"), burger = $("#burger"), nav = $("#nav"), toTop = $("#toTop");

  function closeMenu() {
    nav.classList.remove("is-open");
    header.classList.remove("menu-open");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Мәзірді ашу");
    document.body.style.overflow = "";
  }
  burger.addEventListener("click", function () {
    var open = nav.classList.toggle("is-open");
    header.classList.toggle("menu-open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Мәзірді жабу" : "Мәзірді ашу");
    document.body.style.overflow = open ? "hidden" : "";
  });
  $$("a", nav).forEach(function (a) { a.addEventListener("click", closeMenu); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });
  window.addEventListener("resize", function () { if (window.innerWidth > 960) closeMenu(); });

  function onScroll() {
    var y = window.scrollY;
    header.classList.toggle("is-scrolled", y > 20);
    toTop.classList.toggle("is-visible", y > 700);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  toTop.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });

  // Active nav link based on visible section
  var links = $$(".nav__link");
  var sections = links.map(function (l) { return $(l.getAttribute("href")); }).filter(Boolean);

  if ("IntersectionObserver" in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var id = "#" + entry.target.id;
          links.forEach(function (l) { l.classList.toggle("is-active", l.getAttribute("href") === id); });
        }
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    sections.forEach(function (s) { spy.observe(s); });

    // Reveal on scroll with stagger for siblings
    var revealer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          revealer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });

    $$(".reveal").forEach(function (node) {
      var siblings = $$(":scope > .reveal", node.parentElement);
      var idx = siblings.indexOf(node);
      if (idx > 0) node.style.setProperty("--delay", Math.min(idx * 0.08, 0.4) + "s");
      revealer.observe(node);
    });
  } else {
    $$(".reveal").forEach(function (n) { n.classList.add("is-visible"); });
  }

  /* ---------- Init ---------- */
  $("#year").textContent = new Date().getFullYear();
  syncUI();
  calculate();
  renderBanks();

  // Expose the formula for quick checks in the browser console
  window.UigeJol = { annuity: annuity };
})();
