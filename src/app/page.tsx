import SnapMagicAppShell from '@/components/snapmagic-app-shell';

export default function SnapMagicPage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-start bg-app-background selection:bg-primary/30 selection:text-primary-foreground">
      <SnapMagicAppShell />
    </main>
  );
}
