import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

export default function Home() {
  const apiMethods = Object.keys(api);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-8 text-foreground">
      <div className="flex max-w-xl flex-col items-center gap-4 text-center">
        <h1 className="text-3xl font-semibold tracking-tight">TalentOS</h1>
        <p className="text-muted-foreground">
          Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, and{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm">
            @/lib/api
          </code>{" "}
          ({apiMethods.length} methods loaded).
        </p>
        <Button type="button">Ready</Button>
      </div>
    </main>
  );
}
