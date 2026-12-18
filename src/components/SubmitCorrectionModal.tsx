import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileEdit, ShieldAlert, X } from 'lucide-react';
import type { SubmissionQueueItem } from '../types';
import { savePendingSubmission } from '../utils/storage';

interface SubmitCorrectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialProjectName?: string;
}

export const SubmitCorrectionModal: React.FC<SubmitCorrectionModalProps> = ({
  isOpen,
  onClose,
  initialProjectName = '',
}) => {
  const [kind, setKind] = useState<SubmissionQueueItem['kind']>('New Project');
  const [projectName, setProjectName] = useState(initialProjectName);
  const [sourceUrl, setSourceUrl] = useState('');
  const [submitterEmail, setSubmitterEmail] = useState('');
  const [details, setDetails] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setProjectName(initialProjectName);
      setKind(initialProjectName ? 'Funding Correction' : 'New Project');
      setSubmitted(false);
    }
  }, [isOpen, initialProjectName]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim() || !sourceUrl.trim() || !details.trim()) return;
    savePendingSubmission({
      id: `subq_${Date.now()}`,
      kind,
      projectName: projectName.trim(),
      sourceUrl: sourceUrl.trim(),
      submitterEmail: submitterEmail.trim() || undefined,
      details: details.trim(),
      submittedAt: new Date().toISOString(),
      status: 'pending',
    });
    setSubmitted(true);
    setSourceUrl('');
    setDetails('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-correction-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-[#1E293B] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E293B] bg-slate-50 dark:bg-[#070B12] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileEdit className="w-4 h-4 text-[#0052FF]" />
            <h2
              id="submit-correction-title"
              className="text-sm font-semibold text-slate-900 dark:text-white"
            >
              Submit Project / Data Correction
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close submission modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
            <ShieldAlert className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <p>
              All public submissions enter the <strong className="text-slate-900 dark:text-white">Admin Review Queue</strong> and require primary official source verification before publication. Never auto-published.
            </p>
          </div>

          {submitted ? (
            <div className="p-5 rounded-xl bg-emerald-50 dark:bg-[#10B981]/10 border border-emerald-200 dark:border-[#10B981]/30 space-y-3 text-center">
              <CheckCircle2 className="w-8 h-8 text-[#10B981] mx-auto" />
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Queued for Admin Verification
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Your entry for <strong>{projectName}</strong> was saved to the moderation queue. Reviewers check submitted primary links before approving directory changes — claim verified Points (+3 to +5 pts) under <strong>Points &amp; Community</strong> once approved.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-xs font-semibold text-white"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Submission Type
                  </label>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value as SubmissionQueueItem['kind'])}
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                  >
                    <option value="New Project">New Project Listing</option>
                    <option value="Funding Correction">Funding Correction</option>
                    <option value="Tokenomics Update">Tokenomics / Supply Update</option>
                    <option value="Bug / Broken Link">Broken Link / Fact Correction</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Project / Protocol Name
                  </label>
                  <input
                    type="text"
                    required
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    placeholder="e.g. Morpho"
                    className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Primary Evidence URL (Official Docs, Explorer, or Blog)
                </label>
                <input
                  type="url"
                  required
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://docs.protocol.org/..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Contact Email (Optional)
                </label>
                <input
                  type="email"
                  value={submitterEmail}
                  onChange={(e) => setSubmitterEmail(e.target.value)}
                  placeholder="researcher@domain.com"
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Evidence Summary &amp; Details
                </label>
                <textarea
                  rows={3}
                  required
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Describe the project profile details or exact data discrepancy with dates..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#070B12] border border-slate-200 dark:border-[#1E293B] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#1E293B] text-slate-600 dark:text-slate-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0052FF] hover:bg-blue-600 text-white font-semibold"
                >
                  Submit for Review
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
