import { useState, useEffect } from "react";

export function CookieBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem("chessbud_cookie_consent");
    if (!consent) {
      setVisible(true);
    }
  }, []);

  const handleConsent = (choice: "all" | "essential") => {
    localStorage.setItem("chessbud_cookie_consent", choice);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="cookie-banner" role="region" aria-label="Cookie preferences">
      <p style={{ fontSize: "0.875rem", color: "var(--text-secondary)", lineHeight: 1.5 }}>
        🍪 We use essential local storage to keep you securely authenticated and preserve session state.
        No tracking cookies or advertising pixels are used.
      </p>
      <div style={{ display: "flex", gap: "0.5rem", flexShrink: 0 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => { handleConsent("essential"); }}
        >
          Essential Only
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => { handleConsent("all"); }}
        >
          Accept
        </button>
      </div>
    </div>
  );
}
