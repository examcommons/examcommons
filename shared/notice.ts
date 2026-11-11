// The app-wide notice. It lives here, in one place, and is imported by both the server and the
// web app. Packs have no way to replace or hide it (they may add their own `disclaimer` beside it).
export const APP_NOTICE =
  "Built only from publicly available information: published exam outlines, public reference lists and FAQs, public standards and documentation, and the general, publicly known format of certification exam questions. All questions are original. Nothing here comes from confidential exam content or represents knowledge contributors should not have. Not affiliated with or endorsed by any certification body. Best effort: coverage follows the public outlines closely but is not guaranteed to match any exam's actual focus or weighting.";

/** The first sentence, for the footer. The full text is on the About page. */
export const APP_NOTICE_SHORT = APP_NOTICE.slice(0, APP_NOTICE.indexOf(". ") + 1);
