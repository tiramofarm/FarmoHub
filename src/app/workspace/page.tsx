import { Suspense } from 'react';
import { SkeletonRows } from '@/components/ui/States';
import { WorkspaceOverview } from '@/features/workspace/WorkspaceOverview';

export default function WorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl p-8">
          <SkeletonRows count={6} />
        </div>
      }
    >
      <WorkspaceOverview />
    </Suspense>
  );
}
