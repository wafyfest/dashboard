'use client';

import React, { useState } from 'react';
import {
  getAffNoGradient,
  getStudentAvatarUrl,
  getStudentInitials,
} from '@/lib/festMoodUtils';

interface StudentAvatarProps {
  cicno: string;
  studentName: string;
  affNo?: string;
  driveFileId?: string | null;
  sizeClass?: string;
}

/**
 * Loads student photo from Google Drive via getStudentAvatarUrl(student),
 * gracefully falling back to a crisp gradient initials avatar if missing.
 */
export function StudentAvatar({
  cicno,
  studentName,
  affNo = '100',
  driveFileId,
  sizeClass = 'w-9 h-9 text-xs',
}: StudentAvatarProps) {
  const [errored, setErrored] = useState(false);
  const src = getStudentAvatarUrl({ cicno, drive_file_id: driveFileId });
  const initials = getStudentInitials(studentName);

  if (errored) {
    return (
      <div
        className={`${sizeClass} rounded-full flex items-center justify-center font-body font-bold text-white shrink-0 select-none border border-slate-200 shadow-xs`}
        style={{ background: getAffNoGradient(affNo) }}
        aria-label={studentName}
      >
        {initials}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={studentName}
      onError={() => setErrored(true)}
      className={`${sizeClass} rounded-full object-cover shrink-0 bg-slate-100 border border-slate-200`}
      loading="lazy"
      decoding="async"
    />
  );
}
