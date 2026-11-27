import { AppColumnHeader } from "@/components/AppColumnHeader";
import { AppRightColumn } from "@/components/AppRightColumn";
import type { RecentOrgUpdateItem } from "@/components/RecentOrgUpdatesPanel";
import { loadAppShellData } from "@/lib/app-shell-data";

export async function AppShellLayout({
  label,
  children,
  showMessagesInSidebar = true,
  showRightColumn = true,
}: {
  label: string;
  children: React.ReactNode;
  showMessagesInSidebar?: boolean;
  /** Pages that need the full width for one column of content — the design
   *  drops the right rail on those rather than squeezing them. */
  showRightColumn?: boolean;
}) {
  const orgNews: RecentOrgUpdateItem[] = showRightColumn
    ? (await loadAppShellData()).orgNews
    : [];

  return (
    <main className="flex flex-1 justify-center px-4 py-4 lg:px-6 lg:py-8">
      <div
        className={`grid w-full max-w-7xl gap-4 lg:gap-6 ${
          showRightColumn ? "lg:grid-cols-[minmax(0,1fr)_320px]" : ""
        }`}
      >
        <div className="flex min-w-0 flex-col gap-4 lg:gap-6">
          <div className="hidden lg:block">
            <AppColumnHeader label={label} />
          </div>
          {children}
        </div>

        {showRightColumn && (
          <div>
            <AppRightColumn updates={orgNews} showMessages={showMessagesInSidebar} />
          </div>
        )}
      </div>
    </main>
  );
}
