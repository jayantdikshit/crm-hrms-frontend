import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FileQuestion } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 space-y-4">
      <div className="h-12 w-12 rounded-full bg-muted text-muted-foreground flex items-center justify-center">
        <FileQuestion className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h2 className="text-xl font-bold text-foreground">Page Not Found</h2>
        <p className="text-sm text-muted-foreground max-w-md">
          The requested resource does not exist or has been moved to another URL.
        </p>
      </div>
      <Button asChild variant="default" size="sm">
        <Link href="/">Return to Dashboard</Link>
      </Button>
    </div>
  );
}
