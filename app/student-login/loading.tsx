import React from 'react';
import { UnifiedLoader } from '@/components/ui/UnifiedLoader';

export default function AuthLoading() {
  return <UnifiedLoader variant="portal" label="Preparing Student Sign In..." />;
}
