import { useEffect, useRef, useState } from "react";
import { X } from "@phosphor-icons/react";
import { api } from "../api.js";

// <dialog> natif : focus retenu, touche Echap et arriere-plan inerte offerts
// par le navigateur.
export function AuthDialog({ onClose, onSuccess }) {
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
      setError(problem.message);
      setLoading(false);
    }
  };

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby="auth-title" onClose={onClose} onClick={(event) => event.target === dialog.current && dialog.current.close()}>
      <div className="dialog-body">
        <button className="icon-button dialog-close" onClick={() => dialog.current.close()} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
        <h2 id="auth-title">{creating ? "Créer un compte" : "Se connecter"}</h2>
        <p>{creating ? "Votre progression actuelle sera reprise, et vous la retrouverez sur vos autres appareils." : "Retrouvez votre progression sur cet appareil."}</p>
        <form onSubmit={submit}>
          {creating && <label>Prénom<input required autoComplete="given-name" maxLength={150} {...field("first_name")} /></label>}
          <label>Adresse e-mail<input required type="email" autoComplete="email" {...field("email")} /></label>
          <label>Mot de passe<input required minLength={creating ? 10 : undefined} type="password" autoComplete={creating ? "new-password" : "current-password"} aria-describedby={creating ? "password-hint" : undefined} {...field("password")} />
            {creating && <small id="password-hint">Au moins 10 caractères.</small>}</label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button" disabled={loading}>{loading ? "Un instant…" : creating ? "Créer mon compte" : "Se connecter"}</button>
        </form>
        <button className="link-button" onClick={() => { setMode(creating ? "login" : "register"); setError(""); }}>{creating ? "J’ai déjà un compte" : "Je n’ai pas de compte"}</button>
      </div>
    </dialog>
  );
}
