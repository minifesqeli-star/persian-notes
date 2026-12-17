import { createRoot } from "react-dom/client";
import type { ReactNode } from "react";
import { Modal } from "./ui";

// Account linking may ask for consent before the main application mounts.
function present(title: string, content: ReactNode, action?: string) {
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
        {content}
        {action ? (
          <div className="promptActions">
            <button onClick={cancel}>انصراف</button>
            <button className="primary" onClick={() => finish(true)}>
              {action}
            </button>
          </div>
        ) : (
          <button className="primary" onClick={cancel}>
            متوجه شدم
          </button>
        )}
      </Modal>,
    );
  });
}
export function askUser(title: string, description: string, action: string) {
  return present(title, <p>{description}</p>, action);
}
export function inform(message: string) {
  return present("پیام سمپا", <p role="status">{message}</p>);
}
export function showInvite(link: string) {
  return present(
    "دعوت دانش‌آموز",
    <label>
      لینک رو انتخاب و کپی کن
      <input
        type="url"
        readOnly
        dir="ltr"
        value={link}
        onFocus={(e) => e.target.select()}
        onClick={(e) => e.currentTarget.select()}
      />
    </label>,
  );
}
