import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { headingSlugger, quizFor } from "../web/src/guideLinks";

// The root tsconfig does not compile JSX, so the component is loaded by a path tsc does not follow.
const markdownPath = "../web/src/Markdown.tsx";
const { default: Markdown } = await import(markdownPath);

describe("guide heading anchors", () => {
  it("slugs heading text with a prefix and keeps repeated headings unique", () => {
    const slug = headingSlugger();
    expect(slug("Exam facts")).toBe("sec-exam-facts");
    expect(slug("Section 3.1 (Figure 2), revised")).toBe("sec-section-3-1-figure-2-revised");
    expect(slug("Exam facts")).toBe("sec-exam-facts-2");
    expect(slug("Main")).toBe("sec-main");
    expect(slug("***")).toBe("sec-section");
  });

  it("gives second-level headings ids only when anchors are asked for", () => {
    const md = "# Title\n\n## How to use *this* guide\n\ntext\n\n## Exam facts\n\n## Exam facts\n";
    const withAnchors = renderToStaticMarkup(createElement(Markdown, { anchors: true, children: md }));
    expect(withAnchors).toContain('<h2 id="sec-how-to-use-this-guide">How to use <em>this</em> guide</h2>');
    expect(withAnchors).toContain('<h2 id="sec-exam-facts">');
    expect(withAnchors).toContain('<h2 id="sec-exam-facts-2">');
    expect(withAnchors).not.toMatch(/<h1 id=/);
    const plain = renderToStaticMarkup(createElement(Markdown, { children: md }));
    expect(plain).not.toContain("id=");
  });

  it("starts a focus quiz with every given subdomain chosen", () => {
    expect(quizFor("pack-a", ["2.1", "2.2"])).toBe("/p/pack-a/quiz?sub=2.1&sub=2.2");
    expect(quizFor("pack-a", ["a&b"])).toBe("/p/pack-a/quiz?sub=a%26b");
  });
});
