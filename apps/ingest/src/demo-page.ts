/**
 * A throwaway page for trying the tracker locally (served at /demo, switched
 * off in production). It loads the real, versioned, SRI-protected script.
 */

const SITE_KEY = /^st_[A-Za-z0-9]{6,}$/

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export function demoPage(opts: {
  origin: string
  version: string
  integrity: string | null
  siteKey: string | null
}): string {
  const key = opts.siteKey && SITE_KEY.test(opts.siteKey) ? opts.siteKey : null
  const tag =
    key && opts.integrity
      ? `<script defer src="${esc(opts.origin)}/v/${opts.version}/sc.js" integrity="${esc(opts.integrity)}" crossorigin="anonymous" data-site="${key}"></script>`
      : ''
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tracker demo</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; max-width: 40rem; margin: 3rem auto; padding: 0 1rem; color: #222 }
  button { font: inherit; padding: .5rem .9rem; margin: .25rem .25rem .25rem 0; cursor: pointer }
  code { background: #f2f2f2; padding: .1rem .3rem; border-radius: 3px }
  .box { background: #f7f7f7; padding: .75rem 1rem; border-radius: 6px; margin: 1rem 0 }
  #log { white-space: pre-wrap; font: 13px/1.4 ui-monospace, monospace }
</style>
</head>
<body>
<h1>Tracker demo</h1>
${
  key
    ? `<p>Site key <code>${key}</code> on <code id="host"></code>. The tracker already sent a page view.</p>
<div class="box"><p><strong>Domain check:</strong> the site must be registered in the portal with exactly this hostname, or the server refuses the events (403).</p><p id="check">Checking...</p></div>
<h2>Try it</h2>
<button id="nav">Go to another page (no reload)</button>
<button id="evt">Send custom event "demo_clicked"</button>
<button id="wallet">Visit a wallet-shaped path</button>
<button id="home">Back to /demo</button>
<h2>Sent</h2>
<div id="log" class="box">Waiting...</div>`
    : `<p>Add <code>?site=st_xxxxxx</code> to the URL, using the site key shown in the portal (Sites &gt; your site).</p>
<p>Use a site whose domain is this page's hostname, for example <code>demo.localhost</code>.</p>`
}
${tag}
<script>
  var log = document.getElementById('log');
  if (log) {
    document.getElementById('host').textContent = location.hostname;
    fetch('/demo/check?site=${key ?? ''}').then(function (r) { return r.json() }).then(function (c) {
      var el = document.getElementById('check');
      if (!c.known) el.textContent = 'PROBLEM: this site key is not known to the server. Copy the key from the portal (Sites > your site).';
      else if (!c.match) el.textContent = 'PROBLEM: this page is on "' + c.pageHost + '" but the site is registered as "' + c.domain + '". The server refuses events (403). Open this page on http://' + c.domain + ':' + location.port + '/demo?site=${key ?? ''} instead.';
      else el.textContent = 'OK: hostname matches the registered site, events will be accepted.';
    }).catch(function () { document.getElementById('check').textContent = 'Could not reach the server.' });
    var say = function (t) { log.textContent = (log.textContent === 'Waiting...' ? '' : log.textContent + '\\n') + t };
    say('page view: ' + location.pathname);
    var go = function (path) { history.pushState({}, '', path); say('page view (SPA): ' + path) };
    document.getElementById('nav').onclick = function () { go('/demo/pricing') };
    document.getElementById('home').onclick = function () { go('/demo') };
    document.getElementById('wallet').onclick = function () {
      go('/demo/account/G' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWXY'.slice(0, 55) + '?utm_source=demo');
      say('  (the server stores /demo/account/{account})');
    };
    document.getElementById('evt').onclick = function () {
      if (window.node101Analytics) { window.node101Analytics.track('demo_clicked'); say('custom event: demo_clicked') }
      else say('tracker not loaded (blocked or integrity mismatch?)');
    };
  }
</script>
</body>
</html>`
}
