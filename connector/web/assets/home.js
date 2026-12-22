// The front page of the approval site. Most people never see it: it is where
// Supabase sends someone who opens an account email link, and where anyone
// lands who types the address by hand.
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const fragment = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);

  // Email links carry sign-in tokens in the address. They are not needed here,
  // so take them out of the address bar and the history straight away.
  if (location.hash || location.search) history.replaceState(null, "", location.pathname);

  const show = (name) => {
    for (const view of ["home", "confirmed", "stale"]) $(`view-${view}`).hidden = view !== name;
  };

  if (fragment.has("error") || query.has("error")) {
    document.title = "Link expired · Just Pull";
    show("stale");
  } else if (fragment.has("access_token")) {
    document.title = "Email confirmed · Just Pull";
    show("confirmed");
  }

  const copy = $("copy");
  if (navigator.clipboard?.writeText) {
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText($("address").textContent.trim());
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Press and hold the address to copy";
      }
      setTimeout(() => (copy.textContent = "Copy address"), 2400);
    });
  }
})();
