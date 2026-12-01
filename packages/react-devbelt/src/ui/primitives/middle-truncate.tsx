// Truncates in the middle, so values that differ at the end (paths, query
// strings, storage keys) stay tellable apart. The tail is kept whole and the
// head gives way with an ellipsis. The full value is in the title.
export function MiddleTruncate({
  text,
  tail = 14,
  className = "",
}: {
  text: string;
  tail?: number;
  className?: string;
}) {
  const split = text.length > tail * 2 ? text.length - tail : text.length;
  return (
    <span className={`flex min-w-0 ${className}`} title={text}>
      <span className="min-w-0 truncate">{text.slice(0, split)}</span>
      {split < text.length ? <span className="shrink-0 whitespace-pre">{text.slice(split)}</span> : null}
    </span>
  );
}
