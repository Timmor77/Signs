import { useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import { api } from "../api.js";
import { useTexts } from "../store.js";

// <dialog> natif : focus retenu, touche Echap et arriere-plan inerte offerts
// par le navigateur.
export function AuthDialog({ onClose, onSuccess }) {
  const t = useTexts().account;
  const dialog = useRef(null);
  const [mode, setMode] = useState("register");
  const [form, setForm] = useState({ first_name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const creating = mode === "register";
  useEffect(() => { dialog.current?.showModal(); }, []);

  const field = (name) => ({ value: form[name], onChange: (event) => setForm({ ...form, [name]: event.target.value }) });
  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      await onSuccess(await api(`/auth/${mode}/`, { method: "POST", body: form }));
    } catch (problem) {
      setError(problem.detail || t.failed);
      setLoading(false);
    }
  };

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="auth-title" onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <div className="dialog-body">
        <button className="icon-button dialog-close" onClick={() => dialog.current.close()} aria-label={t.close}><X size={20} aria-hidden="true" /></button>
        <h2 id="auth-title">{creating ? t.create : t.signIn}</h2>
        <p>{creating ? t.createLead : t.signInLead}</p>
        <form onSubmit={submit}>
          {creating && <label>{t.firstName}<input required autoComplete="given-name" maxLength={150} {...field("first_name")} /></label>}
          <label>{t.email}<input required type="email" autoComplete="email" {...field("email")} /></label>
          <label>{t.password}<input required minLength={creating ? 10 : undefined} type="password" autoComplete={creating ? "new-password" : "current-password"} aria-describedby={creating ? "password-hint" : undefined} {...field("password")} />
            {creating && <small id="password-hint">{t.passwordHint}</small>}</label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button" disabled={loading}>{loading ? t.wait : creating ? t.submit : t.signIn}</button>
        </form>
        <button className="link-button" onClick={() => { setMode(creating ? "login" : "register"); setError(""); }}>{creating ? t.haveOne : t.haveNone}</button>
      </div>
    </dialog>
  );
}
