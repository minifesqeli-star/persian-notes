import sanitize from 'sanitize-html';

const tags = [...sanitize.defaults.allowedTags, 'img', 'span', 'mark', 's', 'u', 'sub', 'sup', 'del',
  'ins', 'font', 'figure', 'figcaption', 'colgroup', 'col', 'details', 'summary'];
const wordTags = [
  'v:group','v:polyline','v:rect','v:textbox','v:stroke','v:line','v:shape','v:fill',
  ...'acc accPr chr deg degHide den e f fPr type jc lim limLow limUpp m mPr mc mcJc mcs mr nary naryPr nor num oMath oMathPara oMathParaPr r rPr rad radPr sSub sSup sSubSup sub sup t d dPr begChr endChr bar barPr pos func fName grow hideBot hideTop subHide supHide'.split(' ').map(tag => 'm:' + tag),
];
const attrs = ['class','dir','lang','title','style','data-*','aria-*','align','width','height',
  'start','type','value','colspan','rowspan','span','scope','color','face','size','valign','border','cellspacing','cellpadding'];

function clean(html: string, word: boolean) {
  return sanitize(html, {
    allowedTags: word ? [...tags, ...wordTags] : tags,
    allowedAttributes: {
      '*': word ? [...attrs,'xmlns:m','m:val','xml:space','coordsize','coordorigin','points','inset',
        'filled','fillcolor','stroked','strokecolor','strokeweight','o:allowincell','o:allowoverlap','id'] : attrs,
      a: ['href'], img: ['src','alt'],
    },
    allowedSchemes: ['https','http','mailto','tel'],
    allowedSchemesByTag: { img: ['https','http','data'] },
    allowProtocolRelative: false,
    ...(word ? { parser: { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true } } : {}),
    transformTags: {
      '*': (tagName, attribs) => {
        if (attribs.style && /url\s*\(|expression\s*\(|@import|behavior\s*:|\\|\/\*/i.test(attribs.style)) delete attribs.style;
        if (tagName === 'img' && attribs.src && !/^(?:https?:\/\/|\/(?!\/)|data:image\/(?:png|jpe?g|gif|webp|avif);base64,)/i.test(attribs.src)) delete attribs.src;
        return { tagName, attribs };
      },
    },
  });
}

// Never rewrite the editable JSON document. HTML is a derived preview.
export function cleanNoteHtml(html: string) {
  return typeof html === 'string' && html ? clean(html, false) : html;
}
export function cleanWordHtml(html: string) {
  return clean(html, true);
}
