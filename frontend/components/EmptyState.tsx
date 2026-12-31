import Link from "next/link";

export function EmptyState({
  title,
  description,
  action,
  tone = "light",
}: {
  title: string;
  description: string;
  action?: { href: string; label: string };
  tone?: "light" | "dark";
}) {
  const dark = tone === "dark";
  return (
    <div
      className={`rounded-2xl border-2 border-dashed border-beedero-border p-8 text-center ${
        dark ? "bg-beedero-black" : "bg-beedero-white"
      }`}
    >
      <p className={`text-sm font-semibold ${dark ? "text-beedero-white" : "text-zinc-900"}`}>{title}</p>
      <p className={`mt-2 text-sm leading-6 ${dark ? "text-white/55" : "text-zinc-500"}`}>{description}</p>
      {action && (
        <Link
          href={action.href}
          className="mt-4 inline-flex rounded-full bg-beedero-yellow px-4 py-2 text-sm font-bold text-beedero-black hover:bg-beedero-black hover:text-beedero-white"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}
