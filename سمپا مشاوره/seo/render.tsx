import { renderToStaticMarkup } from "react-dom/server";
import { Landing } from "../src/Landing";
import { Brand } from "../src/ui";
export { faqs, posts, paths, plans } from "../src/publicContent";
export const home = renderToStaticMarkup(<Landing />);
export const logo = renderToStaticMarkup(<Brand />);
