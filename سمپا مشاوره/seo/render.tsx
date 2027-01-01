import { renderToStaticMarkup } from "react-dom/server";
import { PublicFooter, SocialLinks } from "../src/PublicFooter";
import { Landing } from "../src/Landing";
import { Brand } from "../src/ui";
import PublicDetails from "../src/PublicDetails";
import { publicSections, sectionKeys, homeSearch } from "../src/publicRoutes";
export { homeSearch };
export { posts, paths, plans, buyerQuestions } from "../src/publicContent";
export const home = renderToStaticMarkup(<Landing />);
export const footer = renderToStaticMarkup(<PublicFooter />);
export const aboutSocial = renderToStaticMarkup(
  <section className="about-social" aria-labelledby="social-contact">
    <div>
      <h2 id="social-contact">ارتباط با ما</h2>
      <bdi dir="ltr">@sampastudy</bdi>
    </div>
    <div className="about-networks"><SocialLinks expanded /></div>
  </section>
);
export const logo = renderToStaticMarkup(<Brand />);
export const detailPages = sectionKeys.map((slug) => ({
  slug,
  type: "WebPage",
  ...publicSections[slug],
  html: renderToStaticMarkup(<Landing page={slug} Details={PublicDetails} />),
}));
