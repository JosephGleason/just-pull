// The approval page for apps that ask to use a lifter's Just Pull data.
//
// Supabase Auth sends the lifter here with ?authorization_id=... when an app
// (Claude, for one) starts connecting. The lifter signs in, sees who is asking
// and where they will be sent back, and allows or refuses. Supabase then gives
// back the address to return to.
//
// No library: three plain requests to Supabase Auth. The sign-in lives in this
// page's memory only, so closing or reloading the page signs out.
(() => {
  "use strict";

  // Both values are public by design: the key only identifies the project.
  const SUPABASE_URL = "https://glfkmzquaysedgdwtioe.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_nM3hkzLSip4LgVpS9rRyDQ_jhUHl40S";
  const AUTH = `${SUPABASE_URL}/auth/v1`;

  const VIEWS = ["signin", "consent", "leaving", "invalid", "blocked"];
  const TITLES = {
    signin: "Sign in",
    consent: "Allow access",
    leaving: "Returning",
    invalid: "Request expired",
    blocked: "Request blocked",
  };

  const $ = (id) => document.getElementById(id);

  let token = null;
  let email = "";
  let busy = false;

  const requested = new URLSearchParams(location.search).get("authorization_id") ?? "";
  const authorizationId = /^[\w.~-]{1,200}$/.test(requested) ? requested : "";

  class Failure extends Error {
    constructor(status, code) {
      super(code || `HTTP ${status}`);
      this.status = status;
      this.code = code;
    }
  }

  async function call(method, path, body) {
    const headers = { apikey: PUBLISHABLE_KEY, "X-Supabase-Api-Version": "2024-01-01" };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers["Content-Type"] = "application/json";

    let response;
    try {
      response = await fetch(AUTH + path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        credentials: "omit",
        cache: "no-store",
      });
    } catch {
      throw new Failure(0, "network");
    }

    let data = null;
    try {
      data = await response.json();
    } catch {
      // An empty or non-JSON body is only a problem when the request succeeded.
    }
    if (!response.ok) {
      const code = typeof data?.code === "string" ? data.code : data?.error_code;
      throw new Failure(response.status, typeof code === "string" ? code : "");
    }
    if (!data || typeof data !== "object") throw new Failure(response.status, "empty");
    return data;
  }

  function show(name, { focus = true } = {}) {
    for (const view of VIEWS) $(`view-${view}`).hidden = view !== name;
    document.title = `${TITLES[name]} · Just Pull`;
    if (focus) $(`view-${name}`).querySelector(".title")?.focus();
  }

  function say(id, message) {
    const line = $(id);
    line.textContent = message ?? "";
    line.hidden = !message;
  }

  // A busy button keeps its place and its focus; the guard is the `busy` flag.
  function working(button, label) {
    busy = Boolean(label);
    if (label) {
      button.dataset.label = button.textContent;
      button.textContent = label;
      button.setAttribute("aria-disabled", "true");
    } else if (button.dataset.label) {
      button.textContent = button.dataset.label;
      delete button.dataset.label;
      button.removeAttribute("aria-disabled");
    }
    for (const control of document.querySelectorAll("input, .quiet, .link")) {
      if (control !== button) control.disabled = busy;
    }
  }

  // Only ever send the lifter to a web address, or to an app on their own machine.
  function destination(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    return url.protocol === "https:" || (url.protocol === "http:" && local) ? url : null;
  }

  // The name comes from whoever registered the app, so it is shown as plain
  // text, trimmed, and never trusted on its own: the return address sits under it.
  function appName(value) {
    const name = typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";
    if (!name) return "this app";
    return name.length > 40 ? `${name.slice(0, 39)}…` : name;
  }

  function leave(address, refused) {
    token = null;
    const target = destination(address);
    if (!target) return show("blocked");
    $("leaving-title").textContent = refused ? "Not allowed" : "Access allowed";
    $("leaving-host").textContent = target.host;
    $("leaving-link").href = target.href;
    show("leaving");
    location.assign(target.href);
  }

  function signInProblem(failure) {
    if (failure.code === "network") return "Can't reach Just Pull. Check your connection, then try again.";
    if (failure.code === "invalid_credentials") return "Incorrect email or password.";
    if (failure.code === "email_not_confirmed") return "Confirm your email first: open the link Just Pull sent you.";
    if (failure.status === 429) return "Too many tries. Wait a minute, then try again.";
    return "Sign-in didn't go through. Try again.";
  }

  async function loadRequest() {
    let details;
    try {
      details = await call("GET", `/oauth/authorizations/${encodeURIComponent(authorizationId)}`);
    } catch (failure) {
      token = null;
      if (failure.code === "network" || failure.status >= 500 || failure.status === 429) {
        return say("signin-problem", "Signed in, but the request didn't load. Try again.");
      }
      if (failure.code === "feature_disabled") {
        return say("signin-problem", "Connecting apps to Just Pull is switched off right now.");
      }
      if (failure.status === 401 || failure.status === 403) {
        return say("signin-problem", "Your sign-in ran out. Sign in again.");
      }
      return show("invalid");
    }

    // Already allowed before: Supabase skips the question and hands back the way home.
    if (typeof details.redirect_url === "string") return leave(details.redirect_url, false);

    const target = destination(details.redirect_uri);
    if (!target) {
      token = null;
      return show("blocked");
    }
    $("consent-client").textContent = appName(details.client?.name);
    $("consent-host").textContent = target.host;
    $("consent-email").textContent = details.user?.email || email;
    say("consent-problem");
    show("consent");
  }

  async function signIn(event) {
    event.preventDefault();
    if (busy) return;

    const emailField = $("email");
    const passwordField = $("password");
    const typedEmail = emailField.value.trim();
    const typedPassword = passwordField.value;
    emailField.setAttribute("aria-invalid", String(!typedEmail));
    passwordField.setAttribute("aria-invalid", String(!typedPassword));
    if (!typedEmail || !typedPassword) {
      say("signin-problem", "Enter your email and password.");
      (typedEmail ? passwordField : emailField).focus();
      return;
    }

    say("signin-problem");
    const button = $("signin-submit");
    working(button, "Signing in");
    try {
      const session = await call("POST", "/token?grant_type=password", { email: typedEmail, password: typedPassword });
      if (typeof session.access_token !== "string") throw new Failure(200, "empty");
      token = session.access_token;
      email = session.user?.email || typedEmail;
      passwordField.value = "";
      await loadRequest();
    } catch (failure) {
      token = null;
      say("signin-problem", signInProblem(failure));
      if (failure.code === "invalid_credentials") {
        passwordField.setAttribute("aria-invalid", "true");
        passwordField.select();
      }
    } finally {
      working(button, null);
    }
  }

  async function decide(action) {
    if (busy || !token) return;
    say("consent-problem");
    const button = $(action);
    working(button, action === "approve" ? "Allowing" : "Refusing");
    try {
      const result = await call("POST", `/oauth/authorizations/${encodeURIComponent(authorizationId)}/consent`, { action });
      if (typeof result.redirect_url !== "string") throw new Failure(200, "empty");
      working(button, null);
      leave(result.redirect_url, action === "deny");
    } catch (failure) {
      working(button, null);
      if (failure.code === "network" || failure.status >= 500 || failure.status === 429) {
        say("consent-problem", "That didn't go through. Check your connection, then try again.");
      } else if (failure.status === 401 || failure.status === 403) {
        token = null;
        show("signin");
        say("signin-problem", "Your sign-in ran out. Sign in again.");
      } else {
        token = null;
        show("invalid");
      }
    }
  }

  function switchAccount() {
    if (busy) return;
    token = null;
    email = "";
    $("email").value = "";
    say("signin-problem");
    show("signin", { focus: false });
    $("email").focus();
  }

  $("signin-form").addEventListener("submit", signIn);
  $("approve").addEventListener("click", () => decide("approve"));
  $("deny").addEventListener("click", () => decide("deny"));
  $("switch-account").addEventListener("click", switchAccount);
  for (const field of [$("email"), $("password")]) {
    field.addEventListener("input", () => field.removeAttribute("aria-invalid"));
  }

  // Without a request there is nothing to sign in for.
  if (!authorizationId) show("invalid", { focus: false });
})();
