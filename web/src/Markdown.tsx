import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Tables scroll inside their own container so wide ones never widen the page. */
export default function Markdown({ children }: { children: string }) {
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
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
