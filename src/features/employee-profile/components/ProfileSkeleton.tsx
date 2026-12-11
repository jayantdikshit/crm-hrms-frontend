import { Card, CardContent, CardHeader } from "@/components/ui/card";

function SkeletonBar({ className }: { className: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-muted ${className}`}
    />
  );
}

export function ProfileSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading your employee profile"
      className="space-y-6"
    >
      <span className="sr-only">Loading your employee profile…</span>

      {/* Summary Header Skeleton */}
      <Card className="border-border">
        <CardContent className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <SkeletonBar className="h-16 w-16 rounded-full shrink-0" />
            <div className="space-y-2.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <SkeletonBar className="h-6 w-48" />
                <SkeletonBar className="h-5 w-20" />
                <SkeletonBar className="h-5 w-20" />
              </div>
              <SkeletonBar className="h-4 w-72 max-w-full" />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Cards Grid Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[0, 1, 2, 3].map((idx) => (
          <Card key={idx} className="border-border">
            <CardHeader className="pb-4 space-y-2">
              <SkeletonBar className="h-5 w-44" />
              <SkeletonBar className="h-3.5 w-60 max-w-full" />
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((field) => (
                <div key={field} className="space-y-1.5">
                  <SkeletonBar className="h-3 w-24" />
                  <SkeletonBar className="h-4 w-36 max-w-full" />
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
