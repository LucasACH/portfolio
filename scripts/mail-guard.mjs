// Pressing “Sign & send” in a real browser opens the mail app of whoever runs the script. This stops the
// mailto: before it leaves the page and keeps it in `window.__mail`, so a check can read what would have opened.
export const holdMail = (ctx) =>
  ctx.addInitScript(() => {
    window.__mail = [];
    navigation.addEventListener("navigate", (e) => {
      if (/^https?:|^about:|^blob:/.test(e.destination.url)) return;
      e.preventDefault();
      window.__mail.push({ url: e.destination.url, held: e.defaultPrevented });
    });
  });
