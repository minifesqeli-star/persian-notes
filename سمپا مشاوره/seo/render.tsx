import { renderToStaticMarkup } from "react-dom/server";
import { PublicFooter } from "../src/PublicFooter";
import { Landing } from "../src/Landing";
import { Brand } from "../src/ui";
import PublicDetails from "../src/PublicDetails";
import { publicSections, sectionKeys, homeSearch } from "../src/publicRoutes";
export { homeSearch };
export { posts, paths, plans, buyerQuestions } from "../src/publicContent";
export const home = renderToStaticMarkup(<Landing />);
export const footer = renderToStaticMarkup(<PublicFooter />);
export const logo = renderToStaticMarkup(<Brand />);
export const detailPages = sectionKeys.map((slug) => ({
  slug,
  type: "WebPage",
  ...publicSections[slug],
  html: renderToStaticMarkup(<Landing page={slug} Details={PublicDetails} />),
}));
