/**
 * A page for trying the tracker locally (served at /demo, switched off in
 * production). It loads the real, versioned, SRI-protected script and shows, from
 * the server, how many events were stored: the proof that the tracker works.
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
  :root { --brown: #2b1408; --orange: #f9a260; --peach: #fce9da; --line: #f4decd; --grey: #f2f2f2 }
  * { box-sizing: border-box }
  body { font: 16px/1.55 "IBM Plex Sans", system-ui, sans-serif; max-width: 44rem; margin: 2.5rem auto; padding: 0 1rem; color: #491b08; background: var(--grey) }
  h1 { font-size: 1.9rem; margin: 0 0 .25rem; color: var(--brown) }
  h2 { font-size: 1.05rem; margin: 1.6rem 0 .6rem; color: var(--brown) }
  p { margin: .4rem 0 }
  button { font: inherit; font-weight: 500; padding: .55rem 1rem; margin: 0 .4rem .5rem 0; cursor: pointer; border: 1px solid transparent; border-radius: 10px; background: var(--orange); color: var(--brown) }
  button:hover { background: #f28e44 }
  button.alt { background: #fff; border-color: #d9cec7 }
  code, pre { font-family: "IBM Plex Mono", ui-monospace, monospace }
  code { background: #fff; padding: .1rem .35rem; border-radius: 4px; font-size: .9em }
  pre { background: #1f1d1c; color: #f4e9e2; padding: .9rem 1rem; border-radius: 12px; overflow-x: auto; font-size: 12.5px; line-height: 1.7; margin: .5rem 0 }
  .box { background: #fff; padding: .85rem 1.1rem; border-radius: 14px; margin: .8rem 0; border: 1px solid #ece5e0 }
  .counts { display: flex; gap: 1rem; flex-wrap: wrap }
  .count { flex: 1 1 11rem; background: var(--peach); border: 1px solid var(--line); border-radius: 14px; padding: .8rem 1rem }
  .count b { display: block; font-size: 1.9rem; font-weight: 500; line-height: 1.15; color: var(--brown); font-variant-numeric: tabular-nums }
  .count span { font-size: .85rem; color: #6b5a52 }
  .gain { color: #0f5c4a; font-weight: 600 }
  .bad { color: #a3320b; font-weight: 600 }
  #log { white-space: pre-wrap; font: 13px/1.5 "IBM Plex Mono", ui-monospace, monospace; max-height: 11rem; overflow: auto }
  a.cta { display: inline-block; text-decoration: none; padding: .55rem 1rem; border-radius: 10px; background: var(--brown); color: #fff; font-weight: 500 }
  ol { padding-left: 1.2rem; margin: .4rem 0 }
</style>
</head>
<body>
<h1>Try the tracker</h1>
${
  key
    ? `<p>This page uses the <strong>real tracker</strong> (<code>sc.js</code>, under 1 KB, no cookies, no storage) for site key <code>${key}</code> on <code id="host"></code>.</p>
<ol>
  <li>Press the buttons below.</li>
  <li>Watch the <strong>server's own count</strong> go up. It is read back from the database, so it only moves if the tracker really sent the event.</li>
  <li>Open the dashboard: <strong>Page views</strong> rises within a few seconds, and the page is listed under Top pages.</li>
</ol>
<div class="box" id="checkbox"><strong>Check:</strong> <span id="check">Checking...</span></div>

<h2>Stored by the server today</h2>
<div class="counts">
  <div class="count"><b id="pv">-</b><span>page views <span id="pvd" class="gain"></span></span></div>
  <div class="count"><b id="ev">-</b><span>custom events <span id="evd" class="gain"></span></span></div>
</div>
<p style="font-size:.85rem;color:#6b5a52">Today's totals for this site, in UTC. The "+" is what changed since you opened this page. Updates every few seconds.</p>
<p id="dash" hidden><a class="cta" id="dashlink" href="#" target="_blank" rel="noopener">Open the dashboard</a></p>

<h2>Press these</h2>
<button id="nav">Go to another page (no reload)</button>
<button id="evt">Send custom event "demo_clicked"</button>
<button id="wallet" class="alt">Visit a wallet-shaped path</button>
<button id="home" class="alt">Back to /demo</button>
<div class="box"><div id="log">Waiting...</div></div>

<h2>The tag this page uses</h2>
<pre>${esc(tag)}</pre>
<p style="font-size:.85rem;color:#6b5a52">One versioned file with a pinned SHA-384 hash: the browser refuses it if it changes. The server stores only a normalized path, a country, browser/OS/device class and a daily key that cannot be linked across days. Never an IP address, a user agent or a wallet address.</p>`
    : `<p>Add <code>?site=st_xxxxxx</code> to the URL, using the site key shown in the portal (Sites &gt; your site).</p>
<p>Use a site whose domain is this page's hostname, for example <code>demo.localhost</code>.</p>`
}
${tag}
<script>
  var log = document.getElementById('log');
  if (log) {
    var key = ${JSON.stringify(key)};
    document.getElementById('host').textContent = location.hostname;
    var $ = function (id) { return document.getElementById(id) };
    var fmt = function (n) { return n.toLocaleString('en') };
    var base = null;
    var say = function (t) { log.textContent = (log.textContent === 'Waiting...' ? '' : log.textContent + '\\n') + t; log.scrollTop = log.scrollHeight };

    fetch('/demo/check?site=' + key).then(function (r) { return r.json() }).then(function (c) {
      var el = $('check');
      if (!c.known) { el.className = 'bad'; el.textContent = 'This site key is not known to the server. Copy the key from the portal (Sites > your site).' }
      else if (!c.match) { el.className = 'bad'; el.textContent = 'This page is on "' + c.pageHost + '" but the site is registered as "' + c.domain + '", so the server refuses the events (403). Open http://' + c.domain + ':' + location.port + '/demo?site=' + key + ' instead.' }
      else {
        el.textContent = 'hostname matches the registered site, events will be accepted.';
        if (c.dashboardUrl) { $('dashlink').href = c.dashboardUrl; $('dash').hidden = false }
      }
    }).catch(function () { $('check').textContent = 'Could not reach the server.' });

    var refresh = function () {
      return fetch('/demo/stats?site=' + key).then(function (r) { return r.ok ? r.json() : null }).then(function (s) {
        if (!s) return;
        if (base === null) base = s;
        $('pv').textContent = fmt(s.pageViews);
        $('ev').textContent = fmt(s.events);
        var dp = s.pageViews - base.pageViews, de = s.events - base.events;
        $('pvd').textContent = dp > 0 ? '+' + dp : '';
        $('evd').textContent = de > 0 ? '+' + de : '';
      }).catch(function () {});
    };
    // The tracker's first page view is already on its way; take the baseline just after it.
    setTimeout(refresh, 1200);
    setInterval(function () { if (!document.hidden) refresh() }, 3000);
    var soon = function () { setTimeout(refresh, 400); setTimeout(refresh, 1500) };

    say('page view: ' + location.pathname + ' (sent when the page loaded)');
    var go = function (path) { history.pushState({}, '', path); say('page view (no reload): ' + path); soon() };
    $('nav').onclick = function () { go('/demo/pricing') };
    $('home').onclick = function () { go('/demo') };
    $('wallet').onclick = function () {
      go('/demo/account/G' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVWXY'.slice(0, 55) + '?utm_source=demo');
      say('  the wallet is replaced before storing: the server keeps /demo/account/{account}');
    };
    $('evt').onclick = function () {
      if (window.node101Analytics) { window.node101Analytics.track('demo_clicked'); say('custom event: demo_clicked'); soon() }
      else say('tracker not loaded (blocked, or the integrity hash does not match?)');
    };
  }
</script>
</body>
</html>`
}
