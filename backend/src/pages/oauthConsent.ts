import type { OAuthFailure } from "../oauth/supabaseOAuth.js";
import { escapeHtml, renderPage, type PageContact } from "./layout.js";

/**
 * The pages a person sees when an assistant (Claude, for example) asks to read their Fairvault balances. No script,
 * like the other public pages. The assistant's name comes from the assistant itself, so it is always shown as a claim,
 * next to the address the person will be sent back to.
 */

const page = (contact: PageContact, title: string, body: string, head = "") =>
  renderPage({ title, description: "Connect an assistant to your Fairvault balances.", path: "/oauth/consent", body, head: `<meta name="robots" content="noindex">${head}` }, contact);

const MESSAGES: Record<OAuthFailure, string> = {
  wrong_password: "That email or password isn't right.",
  email_not_confirmed: "Confirm your email address first: open the link we sent to your inbox, then try again.",
  too_many: "Too many tries. Wait a few minutes, then try again.",
  expired: "This request has expired or was already answered. Go back to the assistant and connect again.",
  unavailable: "Sign-in could not be checked right now. Try again in a moment.",
};

/** Names come from outside: one line, no control characters, never long enough to push the facts off the screen. */
export function assistantName(name: string): string {
  return name.replace(/[\p{C}\p{Z}]+/gu, " ").trim().slice(0, 60) || "An assistant";
}

/** What people should compare: the website, or the app's scheme, that gets the answer. */
export function returnAddress(uri: string): string {
  const url = new URL(uri);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]") return "an app on this computer";
  return url.protocol === "https:" || url.protocol === "http:" ? url.host : `the app that opens ${url.protocol}// links`;
}

const hidden = (authorizationId: string) => `<input type="hidden" name="authorization_id" value="${escapeHtml(authorizationId)}">`;

export function signInPage(contact: PageContact, authorizationId: string, failure?: OAuthFailure, email = ""): string {
  return page(contact, "Sign in to connect", `
<h1>Connect an assistant</h1>
<p>An assistant is asking to read your Fairvault balances. Sign in to see which one. Nothing is shared until you approve it on the next page.</p>
${failure ? `<p class="card warn" role="alert">${MESSAGES[failure]}</p>` : ""}
<form method="post" action="/oauth/consent/sign-in">
${hidden(authorizationId)}
<label>Email<input type="email" name="email" value="${escapeHtml(email)}" autocomplete="username" maxlength="254" required></label>
<label>Password<input type="password" name="password" autocomplete="current-password" maxlength="200" required></label>
<button type="submit">Sign in</button>
</form>
<p class="meta">Didn't start this yourself? Close this page.</p>`);
}

export function approvalPage(contact: PageContact, authorizationId: string, request: { clientName: string; redirectUri: string; email: string }): string {
  const name = escapeHtml(assistantName(request.clientName));
  return page(contact, "Approve access", `
<h1>Let this assistant read your balances?</h1>
<p>It calls itself <strong>${name}</strong> and will get its answer at <strong>${escapeHtml(returnAddress(request.redirectUri))}</strong>.</p>
<p class="meta">Signed in as ${escapeHtml(request.email)}</p>
<div class="card">
<h2>It can see</h2>
<ul>
<li>Who owes you, whom you owe, and how much</li>
<li>The people you saved (names only)</li>
<li>Your groups, their members' names, your role and your latest entries in them</li>
</ul>
<h2>It cannot</h2>
<ul>
<li>Add, change, settle or delete anything</li>
<li>See your password, email addresses, notes or photos through these tools</li>
</ul>
</div>
<p>What it reads is handled under that assistant's own privacy policy. Approve only if you started this yourself.</p>
<form method="post" action="/oauth/consent/decision">
${hidden(authorizationId)}
<button type="submit" name="decision" value="approve">Approve</button>
<button type="submit" name="decision" value="deny" class="quiet">Don't allow</button>
</form>`);
}

/**
 * Sends the browser back with a refresh and a link instead of a redirect: browsers apply the page's form-action rule
 * to redirects after a form, and the way back is a different address for every assistant.
 */
export function returnPage(contact: PageContact, redirectUrl: string, approved: boolean): string {
  const url = escapeHtml(redirectUrl);
  return page(contact, approved ? "Connected" : "Not connected", `
<h1>${approved ? "Approved" : "Not allowed"}</h1>
<p>${approved ? "Taking you back to the assistant." : "The assistant gets no access. Taking you back."}</p>
<p><a href="${url}">Continue</a></p>`, `<meta http-equiv="refresh" content="0;url=${url}">`);
}

export function problemPage(contact: PageContact, failure: OAuthFailure): string {
  return page(contact, "Couldn't connect", `
<h1>Couldn't connect</h1>
<p>${MESSAGES[failure]}</p>`);
}
