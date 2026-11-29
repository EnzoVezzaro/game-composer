// Isolated player-page hook for the phone controller. Creates its own button,
// so the only change needed in player.html is this one script tag. Existing
// keyboard/gamepad handling is untouched.
(() => {
  const anchor = document.querySelector('#start');
  if (!anchor || !anchor.parentNode) return;
  const button = document.createElement('button');
  button.id = 'phone-controller';
  button.type = 'button';
  button.textContent = 'Phone controller';
  button.title = 'Show the QR code to connect a phone on this LAN';
  anchor.parentNode.insertBefore(button, anchor.nextSibling);
  const params = new URLSearchParams(location.search);
  const qrPage = params.get('vc') || 'http://127.0.0.1:4571/qr';
  button.addEventListener('click', () => { window.open(qrPage, '_blank', 'noopener,noreferrer'); });
})();
