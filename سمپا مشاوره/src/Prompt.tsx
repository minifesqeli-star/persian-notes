import { createRoot } from "react-dom/client";
import { Modal } from "./ui";

// Keep explicit consent for destructive changes and account linking.
export function askUser(title: string, description: string, action: string) {
  return new Promise<boolean>((resolve) => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    let settled = false;
    const finish = (answer: boolean) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("popstate", cancel);
      root.unmount();
      host.remove();
      resolve(answer);
    };
    const cancel = () => finish(false);
    window.addEventListener("popstate", cancel);
    root.render(
      <Modal title={title} close={cancel}>
        <p>{description}</p>
        <div className="promptActions">
          <button onClick={cancel}>انصراف</button>
          <button className="primary" onClick={() => finish(true)}>
            {action}
          </button>
        </div>
      </Modal>,
    );
  });
}

export function inform(message: string) {
  const notice = document.createElement("div");
  notice.className = "toast";
  notice.setAttribute("role", "status");
  notice.textContent = message;
  document.querySelector("[data-sampa-notice]")?.remove();
  notice.dataset.sampaNotice = "true";
  (document.querySelector("dialog.planDrawer:modal") ?? document.body).append(
    notice,
  );
  window.setTimeout(() => notice.remove(), 8000);
}
