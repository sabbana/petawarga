'use client';

import ErrorPageView from '@/components/error-page-view';

export default function RouteErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <ErrorPageView code={500} referenceCode={error.digest} onRetry={reset} />;
}
