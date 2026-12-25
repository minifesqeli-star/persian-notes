import {createRoot} from "react-dom/client";
import {SCMActivityPilotPanel} from "../src/SCMActivityPilotPanel";
import "../src/style.css";
import "./scm-activity-pilot-preview.css";
createRoot(document.getElementById("root")!).render(<main className="qa-scm-pilot" dir="rtl"><div className="panel"><div className="row"><img alt="سمپا" src="/mark.svg" width="46" height="46"/><div><h1>دفتر تخصیص نمونه سمپا</h1><p>محیط کاملاً مصنوعی، عرضه واقعی و قیمت فعال نیست.</p></div></div></div><SCMActivityPilotPanel/></main>);
