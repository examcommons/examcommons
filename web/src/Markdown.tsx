import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { headingSlugger } from "./guideLinks";

/** The plain text of a heading's syntax tree, for its anchor. */
type TextNode = { type: string; value?: string; children?: TextNode[] };
const textOf = (n: TextNode | undefined): string =>
  !n ? "" : n.type === "text" ? n.value ?? "" : (n.children ?? []).map(textOf).join("");

/**
 * Tables scroll inside their own container so wide ones never widen the page.
 * `anchors` gives each second-level heading an id, for a page's "On this page" links. It is off by
 * default because a page can show several Markdown blocks (notes, rationales), whose ids would collide.
 */
export default function Markdown({ children, anchors = false }: { children: string; anchors?: boolean }) {
  const slug = headingSlugger();
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ node: _n, ...props }) => (
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Table, scrolls sideways">
              <table {...props} />
            </div>
          ),
          ...(anchors && {
            h2: ({ node, children: kids, ...props }: { node?: TextNode; children?: ReactNode }) => (
              <h2 {...props} id={slug(textOf(node))}>{kids}</h2>
            ),
          }),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
