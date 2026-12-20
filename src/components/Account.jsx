import { api } from "../lib/api";
import React, { useState, useRef, useEffect } from "react";
import { Eye, EyeOff } from "lucide-react";

function PasswordInput({ description = "password", ...props }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="password-field">
      <input {...props} type={visible ? "text" : "password"} />
      <button
        type="button"
        aria-label={(visible ? "Hide " : "Show ") + description}
        aria-controls={props.id}
        onClick={() => setVisible(!visible)}
      >
        <Icon aria-hidden="true" />
      </button>
    </div>
  );
}
import {
  minPasswordLength,
  passwordHint,
  validNewPassword,
} from "../../shared/password.mjs";

function usePasswordMatch(report) {
  const [matches, setMatches] = useState(null);
  function check(event) {
    const fields = event.currentTarget.elements;
    const password = fields.namedItem("password") || fields.namedItem("next");
    const confirm = fields.namedItem("confirm");
    report("");
    setMatches(confirm?.value ? password.value === confirm.value : null);
  }
  const message =
    matches === null ? null : (
      <small className="password-match" role={matches ? "status" : "alert"}>
        {matches ? "✓ Passwords match." : "Passwords do not match."}
      </small>
    );
  return {
    check,
    message,
    mismatch: matches === false,
    reset: () => setMatches(null),
  };
}

let googleReady;
function loadGoogle() {
  if (!googleReady)
    googleReady = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        googleReady = null;
        reject(Error("Google unavailable"));
      };
      document.head.appendChild(script);
    });
  return googleReady;
}

const colors = {
  orange: "#ffdfbc",
  green: "#cfe9cf",
  blue: "#cee5ff",
  purple: "#e2d6ff",
  rose: "#ffd7dd",
};

function Identity({ session, name, color }) {
  return (
    <div className="identity">
      <span
        aria-hidden="true"
        style={{ backgroundColor: colors[color], color: "#302621" }}
      >
        {Array.from(name?.trim() || session.email || "?")[0].toUpperCase()}
      </span>
      <div>
        {name?.trim() && <strong>{name.trim()}</strong>}
        <div>{session.email || "Sign in again to load your email"}</div>
        <small>
          {session.method === "Google" ? "Google" : "Email and password"} ·{" "}
          <b className={session.verified ? "verified" : ""}>
            {session.verified ? "Verified" : "Unverified"}
          </b>
        </small>
      </div>
    </div>
  );
}

function Setup({ session, onSave, cancel, logout, logoutError }) {
  const [name, setName] = useState(session.profile?.displayName || "");
  const [color, setColor] = useState(session.profile?.avatar || "orange");
  const [error, report] = useState("");
  const [saving, save] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (!name.trim()) return report("Enter a display name.");
    save(true);
    report("");
    try {
      onSave(
        await api("profile", {
          account: session.account,
          displayName: name.trim(),
          avatar: color,
        }),
      );
    } catch (e) {
      report(
        e.status
          ? e.message
          : "Could not save your profile. Check your connection and try again.",
      );
    } finally {
      save(false);
    }
  }
  return (
    <div className="auth setup">
      <h3>{cancel ? "Edit profile" : "Set up your account"}</h3>
      {!cancel && <p>Welcome to StudYah! What should we call you?</p>}
      <Identity session={session} name={name} color={color} />
      <form onSubmit={submit}>
        <label htmlFor="display-name">Display name</label>
        <input
          id="display-name"
          autoComplete="nickname"
          placeholder="Your name or nickname"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          required
        />
        <fieldset className="swatches">
          <legend>Avatar color</legend>
          {Object.entries(colors).map(([key, value]) => (
            <button
              key={key}
              type="button"
              aria-label={key + " avatar"}
              aria-pressed={color === key}
              style={{ backgroundColor: value }}
              onClick={() => setColor(key)}
            >
              {color === key ? "✓" : ""}
            </button>
          ))}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={saving || !name.trim()}>
          {saving ? "Saving…" : cancel ? "Save profile" : "Finish setup"}
        </button>
        {cancel && (
          <button
            type="button"
            className="mx-auto mt-5"
            disabled={saving}
            onClick={cancel}
          >
            Cancel
          </button>
        )}
        {!cancel && (
          <button
            type="button"
            className="mx-auto mt-5"
            disabled={saving}
            onClick={logout}
          >
            Sign out
          </button>
        )}
        {logoutError && <p role="alert">{logoutError}</p>}
      </form>
    </div>
  );
}

function Profile({ session, logout, editProfile }) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, report] = useState("");
  const [saved, setSaved] = useState(false);
  const match = usePasswordMatch(report);
  async function changePassword(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const currentPassword = data.get("current");
    const newPassword = data.get("next");
    if (!validNewPassword(newPassword)) return report(passwordHint);
    if (newPassword !== data.get("confirm"))
      return report("Passwords do not match.");
    report("");
    setSaving(true);
    try {
      await api("change-password", { currentPassword, newPassword });
      setEditing(false);
      setSaved(true);
    } catch (e) {
      report(e.status ? e.message : "Unable to save. Check your connection.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="profile">
      <Identity
        session={session}
        name={session.profile?.displayName}
        color={session.profile?.avatar}
      />
      {session.verified && !editing && (
        <button className="edit-profile" onClick={editProfile}>
          Edit profile
        </button>
      )}
      <section className="balance">
        <div className="flex justify-between gap-3">
          <strong>Daily AI credits</strong>
          <b>
            {session.remaining} of {session.limit} left
          </b>
        </div>
        <progress
          aria-label="Remaining AI credits"
          value={session.remaining}
          max={session.limit}
        />
        <small>Resets daily at 12:00 AM PHT (UTC+8).</small>
        <small>One credit per AI request. Local study is unlimited.</small>
        {!session.verified && (
          <p>
            Sign out and sign in again to verify your email and unlock credits.
          </p>
        )}
      </section>
      {session.method === "Google" ? (
        <a
          className="password-link"
          href="https://myaccount.google.com/signinoptions/password"
          target="_blank"
          rel="noopener noreferrer"
        >
          Change password in Google ↗
        </a>
      ) : editing ? (
        <form onSubmit={changePassword} onChange={match.check}>
          <label htmlFor="current">Current password</label>
          <PasswordInput
            description="current password"
            name="current"
            id="current"
            required
            maxLength={128}
            autoComplete="current-password"
          />
          <label htmlFor="next">New password</label>
          <PasswordInput
            description="new password"
            name="next"
            id="next"
            required
            minLength={minPasswordLength}
            maxLength={128}
            autoComplete="new-password"
          />
          <small>{passwordHint} Other sessions will be signed out.</small>
          <label htmlFor="repeat">Confirm new password</label>
          <PasswordInput
            description="new password confirmation"
            name="confirm"
            id="repeat"
            required
            minLength={minPasswordLength}
            maxLength={128}
            autoComplete="new-password"
          />
          {match.message}
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={saving || match.mismatch}>
            {saving ? "Saving…" : "Save password"}
          </button>
          <button
            type="button"
            className="mx-auto mt-5"
            disabled={saving}
            onClick={() => {
              setEditing(false);
              report("");
            }}
          >
            Cancel
          </button>
        </form>
      ) : (
        <button
          onClick={() => {
            setEditing(true);
            match.reset();
            setSaved(false);
          }}
        >
          Change password
        </button>
      )}
      {saved && (
        <p role="status">
          Password changed. Other sessions have been signed out.
        </p>
      )}
      {!editing && (
        <button className="mt-5" onClick={logout}>
          Sign out
        </button>
      )}
    </div>
  );
}

export function Account({ session, onChange, onProfile }) {
  const [editingProfile, setEditingProfile] = useState(false);
  const slot = useRef(null);
  const [error, report] = useState("");
  const [creating, setCreating] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const match = usePasswordMatch(report);
  const [waiting, setWaiting] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [emailReady, setEmailReady] = useState(session.emailReady);
  async function checkEmail() {
    setWaiting(true);
    report("");
    try {
      const current = await api("session");
      setEmailReady(current.emailReady);
      if (!current.emailReady)
        report(
          "Email delivery is still unavailable. The site owner needs to configure the sender.",
        );
    } catch {
      report("Could not reach StudYah. Please try again.");
    } finally {
      setWaiting(false);
    }
  }
  const [verification, setVerification] = useState(null);
  function continueLogin(result, email) {
    if (!result.challenge) return onChange(result);
    report("");
    setVerification({
      challenge: result.challenge,
      email: result.email || email,
      device: !!result.device,
    });
    setSeconds(60);
  }
  function existingEmail(email) {
    setVerification(null);
    setCreating(false);
    match.reset();
    setLoginEmail(email);
    report(
      "This email is already registered. Sign in with your password or continue with Google.",
    );
  }
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!verification) return;
    const timer = setInterval(
      () => setSeconds((s) => Math.max(0, s - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [verification]);
  async function confirmEmail(code) {
    setWaiting(true);
    report("");
    try {
      const { challenge } = verification;
      if (code === null) {
        const next = await api("resend", { challenge });
        setVerification({ ...verification, challenge: next.challenge });
        setSeconds(60);
      } else onChange(await api("verify", { challenge, code }));
    } catch (e) {
      if (e.status === 409) return existingEmail(verification.email);
      report(
        e.status
          ? e.message
          : "Could not reach StudYah. Check your connection.",
      );
    } finally {
      setWaiting(false);
    }
  }
  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const identifier = fields.get("identifier");
    const password = fields.get("password");
    if (creating && !validNewPassword(password)) return report(passwordHint);
    if (creating && password !== fields.get("confirm"))
      return report("The passwords do not match.");
    report("");
    setWaiting(true);
    try {
      const result = await api(creating ? "register" : "password", {
        identifier,
        password,
      });
      continueLogin(result, identifier.trim());
    } catch (e) {
      if (creating && e.status === 409) return existingEmail(identifier.trim());
      report(
        e.status
          ? e.message
          : "Could not reach StudYah. Check your connection and try again.",
      );
    } finally {
      setWaiting(false);
    }
  }
  useEffect(() => {
    if (!session.clientId || session.account || verification) return;
    let closed = false;
    loadGoogle()
      .then(() => {
        if (closed) return;
        const google = window.google.accounts.id;
        google.initialize({
          client_id: session.clientId,
          auto_select: false,
          callback: async ({ credential }) => {
            if (closed) return;
            try {
              setWaiting(true);
              const result = await api("login", { credential });
              if (!closed) continueLogin(result);
            } catch (e) {
              if (!closed)
                report(
                  e.status
                    ? e.message
                    : "Could not reach the StudYah server. Check your connection.",
                );
            } finally {
              setWaiting(false);
            }
          },
        });
        google.renderButton(slot.current, {
          theme: "outline",
          size: "large",
          text: "continue_with",
        });
      })
      .catch(() =>
        setGoogleError(
          "Google sign-in is unavailable. You can still use a password account.",
        ),
      );
    return () => {
      closed = true;
    };
  }, [session.clientId, session.account, verification]);
  async function logout() {
    try {
      onChange(await api("logout", {}));
    } catch {
      report("Could not sign out. Check your connection and try again.");
    }
  }
  if (session.needsSetup || editingProfile)
    return (
      <Setup
        session={session}
        logout={logout}
        logoutError={error}
        cancel={editingProfile ? () => setEditingProfile(false) : null}
        onSave={(next) => {
          setEditingProfile(false);
          onProfile(next);
        }}
      />
    );
  if (verification)
    return (
      <div className="auth" data-registering="true">
        <h3>
          {verification.device ? "Verify this browser" : "Check your email"}
        </h3>
        {verification.device && (
          <p>
            We don’t recognize this browser. After verification, we’ll remember
            it for 30 days.
          </p>
        )}
        <p>
          Enter the six-digit code sent to{" "}
          <strong className="break-all">{verification.email}</strong>. It
          expires in 10 minutes.
        </p>
        <form
          key={verification.challenge}
          onSubmit={(event) => {
            event.preventDefault();
            confirmEmail(new FormData(event.currentTarget).get("code"));
          }}
        >
          <label htmlFor="code">Confirmation code</label>
          <input
            id="code"
            name="code"
            autoFocus
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            placeholder="000000"
          />
          {error && <p role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={waiting}>
            {waiting
              ? "Please wait…"
              : verification.device
                ? "Verify and sign in"
                : "Confirm email"}
          </button>
        </form>
        <div className="mt-6 flex justify-between gap-3 flex-wrap">
          <button
            disabled={waiting || seconds > 0}
            onClick={() => confirmEmail(null)}
          >
            {seconds ? "Resend in " + seconds + "s" : "Resend code"}
          </button>
          <button
            disabled={waiting}
            onClick={() => {
              setLoginEmail(verification.email);
              setVerification(null);
              match.reset();
              report("");
            }}
          >
            Start again
          </button>
        </div>
      </div>
    );
  return (
    <div className="auth" data-registering={creating && !session.account}>
      <h3>
        {session.account
          ? "Account settings"
          : creating
            ? "Create account"
            : "Sign in"}
      </h3>
      {session.account ? (
        <Profile
          session={session}
          logout={logout}
          editProfile={() => setEditingProfile(true)}
        />
      ) : (
        <>
          <p>Sign in for AI questions. Local study is free for guests.</p>
          <div className="auth-switch">
            {["Sign in", "Create account"].map((label, i) => (
              <button
                key={label}
                disabled={waiting}
                aria-pressed={creating === !!i}
                onClick={() => {
                  setCreating(!!i);
                  match.reset();
                  report("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {creating && emailReady === false ? (
            <section className="mt-4">
              <p>
                Email registration is unavailable because the site has no email
                sender configured.
              </p>
              {session.clientId && (
                <p>You can still create an account with Google below.</p>
              )}
              <button
                type="button"
                className="primary"
                disabled={waiting}
                onClick={checkEmail}
              >
                {waiting ? "Checking…" : "Check email availability"}
              </button>
              {error && <p role="alert">{error}</p>}
            </section>
          ) : (
            <form
              onSubmit={submit}
              key={String(creating)}
              onChange={creating ? match.check : undefined}
            >
              <label htmlFor="identifier">Email address</label>
              <input
                id="identifier"
                defaultValue={loginEmail}
                name="identifier"
                type="email"
                autoComplete="username"
                required
                maxLength={254}
                placeholder="you@example.com"
                autoCapitalize="none"
                spellCheck={false}
              />
              <label htmlFor="password">Password</label>
              <PasswordInput
                id="password"
                name="password"
                autoComplete={creating ? "new-password" : "current-password"}
                required
                minLength={creating ? minPasswordLength : 1}
                maxLength={128}
              />
              {creating && (
                <>
                  <small>{passwordHint}</small>
                  <label htmlFor="confirm">Confirm password</label>
                  <PasswordInput
                    id="confirm"
                    name="confirm"
                    description="password confirmation"
                    autoComplete="new-password"
                    required
                    maxLength={128}
                  />
                  {match.message}
                  <small>
                    We’ll email you a confirmation code to finish creating your
                    account.
                  </small>
                </>
              )}
              {error && <p role="alert">{error}</p>}
              <button
                type="submit"
                className="primary"
                disabled={waiting || (creating && match.mismatch)}
              >
                {waiting
                  ? "Please wait…"
                  : creating
                    ? "Send confirmation code"
                    : "Sign in with password"}
              </button>
            </form>
          )}
          {session.clientId && (
            <>
              <div className="auth-or">or</div>
              <div ref={slot} className="flex justify-center" />
              {googleError && <small>{googleError}</small>}
              <small>Google creates a separate account on first sign-in.</small>
            </>
          )}
        </>
      )}
      {session.clientId && !session.enabled && (
        <p>Groq is not configured yet. Local generation is available.</p>
      )}
      {session.account && (
        <p>
          Decks stay in this browser. Each account and the guest library are
          separate.
        </p>
      )}
      {session.account && error && <p role="alert">{error}</p>}
    </div>
  );
}
