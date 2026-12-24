/**
 * Arabista V3 customer transport client.
 * Same window.ArabistaV243Bridge API as before (mount, call, isReady, getCapabilities, validExecUrl);
 * each call is a POST { rpc, args } to the V3 customer endpoint with the publishable key header.
 *
 * The response body is the RPC result, including { ok:false, reason } refusals, exactly as before.
 * Transport failures reject with Error('rpc_transport_failed') and timeouts with Error('rpc_timeout');
 * a request that timed out may still have been processed, so callers keep their existing
 * reconcile-before-retry handling.
 */
(function (global) {
  'use strict';

  var PUBLISHABLE_KEY = 'sb_publishable_Gk3Bywqr8j-rxlilvqKUSg_iLnjlmSp';
  var ENDPOINT_ORIGIN = 'https://gacygwvsfwoycqqpqrmm.supabase.co';
  var endpoint = '';
  var ready = false;
  var lastCapabilities = null;
  var READ_TIMEOUT_MS = 20000;
  var WRITE_TIMEOUT_MS = 60000;

  function validExecUrl(url) {
    try {
      var u = new URL(url);
      return u.protocol === 'https:'
        && u.origin === ENDPOINT_ORIGIN
        && /^\/functions\/v1\/customer\/?$/.test(u.pathname)
        && !u.search && !u.hash
        && !u.username && !u.password;
    } catch (e) {
      return false;
    }
  }

  function defaultTimeoutFor(name) {
    name = String(name || '');
    if (/PrepareSandbox|CheckoutExecute|CreatePayment|Reconcile|Remint|Settle/i.test(name)) {
      return WRITE_TIMEOUT_MS;
    }
    return READ_TIMEOUT_MS;
  }

  function mount(url) {
    endpoint = String(url || '').trim();
    if (!validExecUrl(endpoint)) {
      ready = false;
      return Promise.reject(new Error('bridge_url_invalid'));
    }
    ready = true;
    // Non-blocking diagnostics — must not gate UI or Discover/Shop reads.
    call('arabistaV243PublicFacadeCapabilities', null, { timeoutMs: 15000 })
      .then(function (caps) { lastCapabilities = caps; })
      .catch(function () { /* keep transport usable */ });
    return Promise.resolve({
      ok: true,
      mounted: true,
      capabilities_pending: true,
      facade_url_host: new URL(endpoint).host
    });
  }

  function call(name, args, opts) {
    opts = opts || {};
    if (!endpoint || !ready) return Promise.reject(new Error('bridge_not_ready'));
    var timeoutMs = opts.timeoutMs != null ? Number(opts.timeoutMs) : defaultTimeoutFor(name);
    if (!Number.isFinite(timeoutMs) || timeoutMs < 1000) timeoutMs = READ_TIMEOUT_MS;
    return new Promise(function (resolve, reject) {
      var settled = false;
      var ctl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctl) { try { ctl.abort(); } catch (e) {} }
        finish(reject, new Error('rpc_timeout'));
      }, timeoutMs);
      function finish(fn, value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        fn(value);
      }
      var body;
      try {
        body = JSON.stringify({ rpc: String(name || ''), args: args === undefined ? null : args });
      } catch (e) {
        finish(reject, new Error('rpc_args_invalid'));
        return;
      }
      fetch(endpoint, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'apikey': PUBLISHABLE_KEY },
        body: body,
        signal: ctl ? ctl.signal : undefined
      }).then(function (res) {
        return res.text().then(function (text) {
          var data;
          try { data = text ? JSON.parse(text) : null; } catch (e) { data = undefined; }
          if (data === undefined || (data === null && !res.ok)) {
            finish(reject, new Error(res.ok ? 'rpc_transport_failed' : 'rpc_transport_failed_http_' + res.status));
            return;
          }
          finish(resolve, data);
        });
      }).catch(function () {
        finish(reject, new Error('rpc_transport_failed'));
      });
    });
  }

  global.ArabistaV243Bridge = {
    mount: mount,
    call: call,
    isReady: function () { return ready === true && !!endpoint; },
    getCapabilities: function () { return lastCapabilities; },
    validExecUrl: validExecUrl
  };
})(window);
