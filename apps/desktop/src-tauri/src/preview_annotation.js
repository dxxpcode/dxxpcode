(() => {
  if (window.__dxxpcodeAnnotation) return;

  const secretRe = /(password|passwd|secret|token|api[-_]?key|credential|authorization|auth[-_]?token)/i;
  const state = {
    active: false,
    pending: null,
    hover: null,
    selected: null,
    overlay: null,
    label: null,
  };

  const esc = (value) => {
    if (window.CSS && CSS.escape) return CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`);
  };

  const clip = (value, max = 400) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);

  function redacted(name, value) {
    if (secretRe.test(name)) return "[redacted]";
    return clip(value, 240);
  }

  function ensureOverlay() {
    if (state.overlay && document.documentElement.contains(state.overlay)) return;
    const overlay = document.createElement("div");
    overlay.setAttribute("data-dxxpcode-annotation-overlay", "");
    overlay.style.cssText = [
      "position:fixed",
      "display:none",
      "z-index:2147483646",
      "pointer-events:none",
      "border:1.5px solid #0a84ff",
      "background:rgba(10,132,255,0.08)",
      "border-radius:6px",
      "box-shadow:0 0 0 1px rgba(255,255,255,0.35) inset",
    ].join(";");
    const label = document.createElement("div");
    label.style.cssText = [
      "position:absolute",
      "left:-1px",
      "top:-24px",
      "max-width:320px",
      "padding:3px 7px",
      "border-radius:5px",
      "background:#1d1d1f",
      "color:#fff",
      "font:11px/1.35 -apple-system,BlinkMacSystemFont,sans-serif",
      "white-space:nowrap",
      "overflow:hidden",
      "text-overflow:ellipsis",
    ].join(";");
    overlay.appendChild(label);
    document.documentElement.appendChild(overlay);
    state.overlay = overlay;
    state.label = label;
  }

  function placeOverlay(el, selected) {
    ensureOverlay();
    const r = el.getBoundingClientRect();
    const o = state.overlay;
    o.style.display = "block";
    o.style.left = `${Math.max(0, r.left - 2)}px`;
    o.style.top = `${Math.max(0, r.top - 2)}px`;
    o.style.width = `${Math.max(1, r.width + 4)}px`;
    o.style.height = `${Math.max(1, r.height + 4)}px`;
    o.style.borderStyle = selected ? "solid" : "solid";
    o.style.opacity = selected ? "1" : "0.82";
    state.label.textContent = elementName(el);
  }

  function hideOverlay() {
    if (state.overlay) state.overlay.style.display = "none";
  }

  function elementName(el) {
    const tag = el.tagName ? el.tagName.toLowerCase() : "element";
    const id = el.id ? `#${el.id}` : "";
    const cls = typeof el.className === "string" && el.className.trim()
      ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}`
      : "";
    return `${tag}${id}${cls}`;
  }

  function cssPath(el) {
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === Node.ELEMENT_NODE && parts.length < 8) {
      let part = cur.tagName.toLowerCase();
      if (cur.id) {
        parts.unshift(`${part}#${esc(cur.id)}`);
        break;
      }
      const dataAttr = cur.hasAttribute("data-testid") ? "data-testid" : cur.hasAttribute("data-test") ? "data-test" : null;
      const dataTest = dataAttr ? cur.getAttribute(dataAttr) : null;
      if (dataAttr && dataTest) {
        parts.unshift(`${part}[${dataAttr}=\"${dataTest.replace(/\"/g, "\\\"")}\"]`);
        break;
      }
      const parent = cur.parentElement;
      if (parent) {
        const same = Array.from(parent.children).filter((n) => n.tagName === cur.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(cur) + 1})`;
      }
      parts.unshift(part);
      cur = parent;
    }
    return parts.join(" > ");
  }

  function xpath(el) {
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === Node.ELEMENT_NODE && parts.length < 10) {
      let index = 1;
      let sib = cur.previousElementSibling;
      while (sib) {
        if (sib.tagName === cur.tagName) index += 1;
        sib = sib.previousElementSibling;
      }
      parts.unshift(`${cur.tagName.toLowerCase()}[${index}]`);
      cur = cur.parentElement;
    }
    return `/${parts.join("/")}`;
  }

  function attributes(el) {
    const out = {};
    let count = 0;
    for (const attr of Array.from(el.attributes || [])) {
      if (attr.name.startsWith("data-dxxpcode")) continue;
      if (count >= 24) break;
      if (/^(id|class|role|aria-label|aria-labelledby|aria-describedby|name|type|href|src|alt|title|placeholder|value|data-|testid)/.test(attr.name)) {
        out[attr.name] = redacted(attr.name, attr.value);
        count += 1;
      }
    }
    return out;
  }

  function componentInfo(el) {
    const names = [];
    const seen = new Set();
    const fiberKey = Object.keys(el).find((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
    let fiber = fiberKey ? el[fiberKey] : null;
    while (fiber && names.length < 7) {
      const type = fiber.type;
      const name = typeof type === "string" ? null : type && (type.displayName || type.name);
      if (name && !seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
      fiber = fiber.return;
    }
    const vue = el.__vueParentComponent;
    if (vue && vue.type && (vue.type.name || vue.type.__name)) names.push(vue.type.name || vue.type.__name);
    return names;
  }

  function ancestorInfo(el) {
    const out = [];
    let cur = el.parentElement;
    while (cur && out.length < 4) {
      out.push({
        tag: cur.tagName.toLowerCase(),
        id: cur.id || undefined,
        className: typeof cur.className === "string" ? clip(cur.className, 160) : undefined,
        selector: cssPath(cur),
        text: clip(cur.innerText, 120),
      });
      cur = cur.parentElement;
    }
    return out;
  }


  function sanitizedOuterHtml(el) {
    const clone = el.cloneNode(true);
    const scrub = (node) => {
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      for (const attr of Array.from(node.attributes || [])) {
        const secretAttr = secretRe.test(attr.name) || (attr.name === "value" && (node.tagName === "INPUT" || node.tagName === "TEXTAREA"));
        if (secretAttr) node.setAttribute(attr.name, "[redacted]");
      }
      if (node.tagName === "SCRIPT" || node.tagName === "STYLE") node.textContent = "[omitted]";
      for (const child of Array.from(node.children || [])) scrub(child);
    };
    scrub(clone);
    return String(clone.outerHTML || "").slice(0, 4000);
  }

  function serializeElement(el) {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const styleNames = [
      "color", "backgroundColor", "fontFamily", "fontSize", "fontWeight", "lineHeight",
      "letterSpacing", "textAlign", "display", "position", "flexDirection", "justifyContent",
      "alignItems", "gap", "width", "height", "marginTop", "marginRight", "marginBottom",
      "marginLeft", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderWidth",
      "borderStyle", "borderColor", "borderRadius", "boxShadow", "opacity", "overflow", "zIndex",
    ];
    const styles = {};
    for (const name of styleNames) styles[name] = s[name];
    const inputValue = "value" in el && typeof el.value === "string"
      ? secretRe.test(`${el.name || ""} ${el.id || ""} ${el.type || ""}`) || el.type === "password" ? "[redacted]" : clip(el.value, 240)
      : undefined;
    return {
      version: 1,
      capturedAt: new Date().toISOString(),
      url: location.href,
      title: document.title,
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        scrollX: window.scrollX,
        scrollY: window.scrollY,
        devicePixelRatio: window.devicePixelRatio || 1,
      },
      element: {
        tag: el.tagName.toLowerCase(),
        name: elementName(el),
        id: el.id || undefined,
        className: typeof el.className === "string" ? clip(el.className, 240) : undefined,
        role: el.getAttribute("role") || undefined,
        accessibleName: el.getAttribute("aria-label") || el.getAttribute("title") || clip(el.innerText || el.textContent, 160),
        text: clip(el.innerText || el.textContent, 500),
        value: inputValue,
        attributes: attributes(el),
      },
      selector: cssPath(el),
      xpath: xpath(el),
      box: {
        x: r.x, y: r.y, width: r.width, height: r.height,
        top: r.top, right: r.right, bottom: r.bottom, left: r.left,
      },
      styles,
      outerHtml: sanitizedOuterHtml(el),
      ancestors: ancestorInfo(el),
      components: componentInfo(el),
    };
  }

  function targetFromEvent(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    for (const item of path) {
      if (item instanceof Element && !item.hasAttribute("data-dxxpcode-annotation-overlay")) return item;
    }
    const t = event.target;
    return t instanceof Element && !t.hasAttribute("data-dxxpcode-annotation-overlay") ? t : null;
  }

  function move(event) {
    if (!state.active) return;
    const el = targetFromEvent(event);
    if (!el) return;
    state.hover = el;
    placeOverlay(el, el === state.selected);
    event.stopPropagation();
  }

  function click(event) {
    if (!state.active) return;
    const el = targetFromEvent(event);
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
    state.selected = el;
    state.pending = serializeElement(el);
    state.active = false;
    placeOverlay(el, true);
  }

  function keydown(event) {
    if (event.key === "Escape") window.__dxxpcodeAnnotation.clear();
  }

  function suppress(event) {
    if (!state.active) return;
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
  }

  document.addEventListener("mousemove", move, true);
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
    document.addEventListener(type, suppress, true);
  }
  document.addEventListener("click", click, true);
  document.addEventListener("keydown", keydown, true);

  window.__dxxpcodeAnnotation = {
    setActive(active) {
      state.active = Boolean(active);
      state.pending = null;
      if (!state.active && !state.selected) hideOverlay();
    },
    consume() {
      const payload = state.pending;
      state.pending = null;
      return payload;
    },
    poll() {
      const payload = state.pending;
      state.pending = null;
      return { payload, active: state.active, selected: Boolean(state.selected) };
    },
    selected() {
      return state.selected ? serializeElement(state.selected) : null;
    },
    clear() {
      state.active = false;
      state.pending = null;
      state.selected = null;
      hideOverlay();
    },
    isActive() {
      return state.active;
    },
  };
})();
