import React from 'react';
import { createPortal } from 'react-dom';
import { BulkUploadWizard } from '../BulkUploadWizard';

interface BulkUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported?: () => void;
}

export const BulkUploadModal: React.FC<BulkUploadModalProps> = ({ isOpen, onClose, onImported }) => {
  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden">
        <BulkUploadWizard variant="modal" onClose={onClose} onImported={onImported} />
      </div>
    </div>,
    document.body
  );
};

export default BulkUploadModal;
