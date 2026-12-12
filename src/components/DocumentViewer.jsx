import React from 'react';
import DocumentPreviewer from './DocumentPreviewer';

export default function DocumentViewer({
  fileUrl,
  fileName,
  studentName = '',
  registerNumber = '',
  submissionId = '',
  userRole = '',
  apiBase = '/api',
  onClose,
  file = null,
}) {
  return (
    <DocumentPreviewer
      file={file}
      submissionId={submissionId}
      fileName={fileName}
      fileUrl={fileUrl}
      studentName={studentName}
      registerNumber={registerNumber}
      userRole={userRole}
      apiBase={apiBase}
      onClose={onClose}
    />
  );
}
