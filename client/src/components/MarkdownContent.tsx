import Markdown from "react-markdown";

interface MarkdownContentProps {
  content: string;
}

export function MarkdownContent({ content }: MarkdownContentProps) {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-700">
      <Markdown
        components={{
          h1: ({ children }) => (
            <h3 className="pt-2 text-base font-bold text-slate-900">
              {children}
            </h3>
          ),
          h2: ({ children }) => (
            <h4 className="pt-2 text-sm font-bold text-slate-900">
              {children}
            </h4>
          ),
          h3: ({ children }) => (
            <h5 className="pt-1 text-sm font-semibold text-slate-900">
              {children}
            </h5>
          ),
          ul: ({ children }) => (
            <ul className="list-disc space-y-1 pl-5">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal space-y-1 pl-5">{children}</ol>
          ),
          code: ({ children }) => (
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-blue-700">
              {children}
            </code>
          ),
          pre: ({ children }) => (
            <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
              {children}
            </pre>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#1D4ED8] underline hover:text-blue-800"
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </Markdown>
    </div>
  );
}
