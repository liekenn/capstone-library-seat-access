import { SkeletonBlock } from '../ui/Empty.jsx';

export function PageSkeleton() {
  return (
    <div className="container page" aria-busy="true" aria-label="Loading page">
      <SkeletonBlock height={18} style={{ width: 160, marginBottom: 16 }} />
      <SkeletonBlock height={44} style={{ width: '60%', marginBottom: 14 }} />
      <SkeletonBlock height={20} style={{ width: '80%', marginBottom: 32 }} />
      <div className="grid-3">
        <SkeletonBlock height={180} />
        <SkeletonBlock height={180} />
        <SkeletonBlock height={180} />
      </div>
    </div>
  );
}
