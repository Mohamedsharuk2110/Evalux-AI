import React from "react";
import DocumentPreviewer from "./DocumentPreviewer";

export interface DocumentViewerProps {
  fileUrl?: string;
  fileName?: string;
  studentName?: string;
  registerNumber?: string;
  submissionId?: string;
  downloadUrl?: string;
  renderedHtml?: string;
  isLoading?: boolean;
  onClose?: () => void;
  file?: File | null;
}

export default function DocumentViewer({
  fileUrl = "",
  fileName = "",
  studentName = "",
  registerNumber = "",
  submissionId = "",
  onClose,
  file = null
}: DocumentViewerProps): JSX.Element {
  return (
    <DocumentPreviewer
      file={file}
      submissionId={submissionId}
      fileName={fileName}
      fileUrl={fileUrl}
      studentName={studentName}
      registerNumber={registerNumber}
      onClose={onClose}
    />
  );
}
