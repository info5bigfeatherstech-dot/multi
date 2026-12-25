import React from 'react';
import { BulkUploadWizard } from './BulkUploadWizard';

interface BulkUploadTabProps {
  onSuccess: () => void;
}

export const BulkUploadTab: React.FC<BulkUploadTabProps> = ({ onSuccess }) => {
  return (
    <div className="max-w-5xl mx-auto pb-12">
      <BulkUploadWizard variant="page" onImported={onSuccess} onClose={onSuccess} />
    </div>
  );
};

export default BulkUploadTab;
