/* dc-lite.js: a small runtime for the Moeller Chemistry Help pages.
   It renders each page's <x-dc> template with its Component class:
   {{holes}}, <sc-if>, <sc-for>, and onClick / onChange / onKeyDown handlers. */
(function () {
  'use strict';
  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var EVENTS = { onclick: 'click', onchange: 'input', oninput: 'input', onkeydown: 'keydown', onkeyup: 'keyup', onsubmit: 'submit', onfocus: 'focus', onblur: 'blur' };

  function lookup(scope, path) {
    path = path.trim();
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (/^-?\d+(\.\d+)?$/.test(path)) return +path;
    var m = path.match(/^(['"])(.*)\1$/);
    if (m) return m[2];
    var v = scope, parts = path.split('.');
    for (var i = 0; i < parts.length; i++) {
      if (v === null || v === undefined) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  function single(str) {
    var m = String(str || '').match(/^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/);
    return m ? m[1] : null;
  }
  function interp(str, scope) {
    return str.replace(HOLE, function (_, p) { var v = lookup(scope, p); return v === null || v === undefined ? '' : String(v); });
  }

  /* Build fresh DOM nodes from one template node. */
  function build(t, scope, out) {
    if (t.nodeType === 3) { out.push(document.createTextNode(t.nodeValue.indexOf('{{') >= 0 ? interp(t.nodeValue, scope) : t.nodeValue)); return; }
    if (t.nodeType !== 1) return;
    var tag = t.localName, i;
    if (tag === 'sc-if') {
      var p = single(t.getAttribute('value'));
      if (p && lookup(scope, p)) for (i = 0; i < t.childNodes.length; i++) build(t.childNodes[i], scope, out);
      return;
    }
    if (tag === 'sc-for') {
      var lp = single(t.getAttribute('list'));
      var list = (lp ? lookup(scope, lp) : null) || [];
      var as = t.getAttribute('as') || 'item';
      for (var k = 0; k < list.length; k++) {
        var s = Object.create(scope); s[as] = list[k]; s.index = k;
        for (i = 0; i < t.childNodes.length; i++) build(t.childNodes[i], s, out);
      }
      return;
    }
    var el = t.cloneNode(false), evs = {};
    var attrs = Array.prototype.slice.call(t.attributes);
    for (i = 0; i < attrs.length; i++) {
      var a = attrs[i], ln = a.name.toLowerCase();
      if (ln.indexOf('hint-') === 0) { el.removeAttribute(a.name); continue; }
      if (ln.length > 2 && ln.indexOf('on') === 0 && a.value.indexOf('{{') >= 0) {
        el.removeAttribute(a.name);
        var fp = single(a.value), fn = fp ? lookup(scope, fp) : null;
        if (typeof fn === 'function') evs[EVENTS[ln] || ln.slice(2)] = fn;
        continue;
      }
      if (a.name === 'data-dc-src') { el.removeAttribute(a.name); el.setAttribute('src', interp(a.value, scope)); continue; }
      if (a.value.indexOf('{{') >= 0) el.setAttribute(a.name, interp(a.value, scope));
    }
    el.__dcEv = evs;
    var kids = [];
    for (i = 0; i < t.childNodes.length; i++) build(t.childNodes[i], scope, kids);
    for (i = 0; i < kids.length; i++) el.appendChild(kids[i]);
    out.push(el);
  }

  /* Event handlers: one listener per type, pointing at the latest function. */
  function wire(el, evs) {
    el.__dcFns = evs || {};
    el.__dcOn = el.__dcOn || {};
    Object.keys(el.__dcFns).forEach(function (type) {
      if (el.__dcOn[type]) return;
      el.__dcOn[type] = true;
      el.addEventListener(type, function (e) { var f = el.__dcFns[type]; if (f) f(e); });
    });
  }
  function wireDeep(node) {
    if (node.nodeType !== 1) return;
    if (node.__dcEv) wire(node, node.__dcEv);
    for (var i = 0; i < node.childNodes.length; i++) wireDeep(node.childNodes[i]);
  }

  /* Update the live DOM to match freshly built nodes, keeping focus and typing. */
  function same(a, b) {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType === 1) return a.namespaceURI === b.namespaceURI && a.localName === b.localName;
    return true;
  }
  function morphNode(o, n) {
    if (o.nodeType === 3 || o.nodeType === 8) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    var i, oa = Array.prototype.slice.call(o.attributes), na = n.attributes;
    for (i = 0; i < oa.length; i++) if (!n.hasAttribute(oa[i].name)) o.removeAttribute(oa[i].name);
    for (i = 0; i < na.length; i++) if (o.getAttribute(na[i].name) !== na[i].value) o.setAttribute(na[i].name, na[i].value);
    if ((o.localName === 'input' || o.localName === 'textarea' || o.localName === 'select') && n.hasAttribute('value')) {
      var v = n.getAttribute('value');
      if (o.value !== v) o.value = v;
    }
    wire(o, n.__dcEv);
    morphChildren(o, Array.prototype.slice.call(n.childNodes));
  }
  function morphChildren(parent, kids) {
    var old = Array.prototype.slice.call(parent.childNodes), i;
    for (i = 0; i < kids.length; i++) {
      var n = kids[i];
      if (i < old.length && same(old[i], n)) morphNode(old[i], n);
      else if (i < old.length) { parent.replaceChild(n, old[i]); wireDeep(n); fixValues(n); }
      else { parent.appendChild(n); wireDeep(n); fixValues(n); }
    }
    for (i = kids.length; i < old.length; i++) parent.removeChild(old[i]);
  }
  function fixValues(node) {
    if (node.nodeType !== 1) return;
    if ((node.localName === 'input' || node.localName === 'textarea') && node.hasAttribute('value')) node.value = node.getAttribute('value');
    for (var i = 0; i < node.childNodes.length; i++) fixValues(node.childNodes[i]);
  }

  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (patch) {
    if (typeof patch === 'function') patch = patch(this.state);
    for (var k in patch) if (Object.prototype.hasOwnProperty.call(patch, k)) this.state[k] = patch[k];
    if (this.__dcRender) this.__dcRender();
  };
  window.DCLogic = DCLogic;

  function start() {
    var host = document.querySelector('x-dc');
    if (!host) return;
    var helmet = host.querySelector('helmet');
    if (helmet) {
      Array.prototype.slice.call(helmet.children).forEach(function (c) { document.head.appendChild(c); });
      helmet.parentNode.removeChild(helmet);
    }
    var tpl = Array.prototype.slice.call(host.childNodes);
    var root = document.createElement('div');
    root.id = 'dc-root';
    host.parentNode.insertBefore(root, host);
    host.parentNode.removeChild(host);

    var sc = document.querySelector('script[data-dc-script]');
    var props = {};
    try {
      var decl = JSON.parse(sc.getAttribute('data-props') || '{}');
      Object.keys(decl).forEach(function (k) { if (k.charAt(0) !== '$' && decl[k] && 'default' in decl[k]) props[k] = decl[k]['default']; });
    } catch (e) {}
    var Comp = new Function('DCLogic', sc.textContent + '\n;return Component;')(DCLogic);
    var comp = new Comp(props);
    var queued = false;
    function render() {
      var vals = comp.renderVals() || {}, kids = [];
      for (var i = 0; i < tpl.length; i++) build(tpl[i], vals, kids);
      morphChildren(root, kids);
    }
    comp.__dcRender = function () {
      if (queued) return;
      queued = true;
      Promise.resolve().then(function () { queued = false; render(); });
    };
    render();
    document.documentElement.classList.add('dc-ready');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
