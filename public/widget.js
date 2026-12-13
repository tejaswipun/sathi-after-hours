/*!
 * Sathi website widget — one script tag, no dependencies, no CSS collisions (Shadow DOM).
 *
 *   <script src="https://YOUR-HOST/widget.js" data-client="CLIENT_ID" async></script>
 *
 * Optional: data-color="#c8922a"  data-label="Chat with us"  data-side="right"|"left"
 */
(function () {
  var script = document.currentScript || (function () {
    var all = document.getElementsByTagName('script');
    return all[all.length - 1];
  })();

  var clientId = script && script.getAttribute('data-client');
  if (!clientId) {
    console.warn('[Sathi] missing data-client on the widget script tag');
    return;
  }
  if (window.__sathiWidgetLoaded) return;
  window.__sathiWidgetLoaded = true;

  // Origin is derived from where this script was served — works on Render, a custom domain, localhost.
  var origin = (script.src || '').replace(/\/widget\.js(\?.*)?$/, '');
  var accent = script.getAttribute('data-color') || '#c8922a';
  var label = script.getAttribute('data-label') || 'Chat with us';
  var side = script.getAttribute('data-side') === 'left' ? 'left' : 'right';

  var host = document.createElement('div');
  host.setAttribute('data-sathi-widget', '');
  document.body.appendChild(host);
  var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;

  var panelOpen = false;
  var iframe = null;

  root.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}' +
    '.frame{position:fixed;bottom:92px;' + side + ':20px;width:380px;height:min(620px,calc(100vh - 120px));' +
    'border:0;border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.28);background:#fff;z-index:2147483000;' +
    'opacity:0;transform:translateY(12px) scale(.98);pointer-events:none;transition:opacity .18s ease,transform .18s ease}' +
    '.frame.open{opacity:1;transform:none;pointer-events:auto}' +
    '.btn{position:fixed;bottom:20px;' + side + ':20px;height:56px;min-width:56px;padding:0 20px 0 16px;border:0;border-radius:28px;' +
    'background:' + accent + ';color:#111c33;font-size:15px;font-weight:600;cursor:pointer;z-index:2147483001;' +
    'display:flex;align-items:center;gap:10px;box-shadow:0 8px 24px rgba(0,0,0,.28);transition:transform .15s ease}' +
    '.btn:hover{transform:translateY(-2px)}' +
    '.btn:active{transform:scale(.97)}' +
    '.btn svg{width:22px;height:22px;fill:currentColor;flex:0 0 auto}' +
    '.btn .txt{white-space:nowrap}' +
    '.btn.open .txt{display:none}' +
    '.btn.open{padding:0;justify-content:center;width:56px}' +
    '@media(max-width:480px){' +
    '.frame{width:100%;height:100%;bottom:0;' + side + ':0;border-radius:0}' +
    '.btn{bottom:16px;' + side + ':16px}' +
    '}' +
    '</style>' +
    '<button class="btn" aria-label="' + label + '">' +
    '<svg viewBox="0 0 24 24"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>' +
    '<span class="txt">' + label + '</span></button>';

  var btn = root.querySelector('.btn');
  var iconChat = '<svg viewBox="0 0 24 24"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>';
  var iconClose = '<svg viewBox="0 0 24 24"><path d="M19 6.4L17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/></svg>';

  function toggle(open) {
    panelOpen = open;
    if (open && !iframe) {
      iframe = document.createElement('iframe');
      iframe.className = 'frame';
      iframe.title = label;
      iframe.setAttribute('allow', 'clipboard-write');
      iframe.src = origin + '/chat/' + encodeURIComponent(clientId) + '?embed=1';
      root.appendChild(iframe);
      requestAnimationFrame(function () { iframe.classList.add('open'); });
    } else if (iframe) {
      iframe.classList.toggle('open', open);
    }
    btn.classList.toggle('open', open);
    btn.innerHTML = (open ? iconClose : iconChat) + '<span class="txt">' + label + '</span>';
  }

  btn.addEventListener('click', function () { toggle(!panelOpen); });

  // Let the page open the widget: window.Sathi.open() / window.Sathi.close()
  window.Sathi = {
    open: function () { toggle(true); },
    close: function () { toggle(false); },
    clientId: clientId,
  };
})();
