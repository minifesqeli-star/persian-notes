import { createRoot } from "react-dom/client";
import { Landing } from "./Landing";
import { token, api, Brand, Theme } from "./ui";
import { useEffect, useState } from "react";
import "./style.css";
function Desk() {
  const [name, set] = useState("");
  useEffect(() => {
    api("auth/me")
      .then((x) => set(x.user.name))
      .catch(() => {
        sessionStorage.removeItem(token);
        location.reload();
      });
  }, []);
  return (
    <main className="wrap">
      <header>
        <Brand />
        <Theme />
        <button
          onClick={async () => {
            await api("auth/logout", {});
            sessionStorage.removeItem(token);
            location.reload();
          }}
        >
          خروج
        </button>
      </header>
      <h2>{name}، خوش اومدی</h2>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  sessionStorage.getItem(token) ? <Desk /> : <Landing />,
);
