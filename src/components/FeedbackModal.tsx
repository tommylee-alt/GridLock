import React, {useEffect, useState} from 'react';
import {CheckCircle2, Loader2, MessageSquare, Send, Star, X} from 'lucide-react';
import type {FeedbackCategory, FeedbackSource} from '../types/game';
import {submitFeedbackToDb} from '../utils/playerDatabase';

interface FeedbackFormProps {
  playerId: string;
  username: string;
  source: FeedbackSource;
  allowUsernameEdit?: boolean;
  onSubmitted?: () => void;
}

const CATEGORIES: ReadonlyArray<{id: FeedbackCategory; label: string}> = [
  {id: 'gameplay', label: 'Gameplay'},
  {id: 'theme', label: 'Themes'},
  {id: 'bluetooth', label: 'Bluetooth'},
  {id: 'feature', label: 'Feature'},
  {id: 'bug', label: 'Bug'},
  {id: 'general', label: 'General'},
];

export const FeedbackForm: React.FC<FeedbackFormProps> = ({
  playerId,
  username,
  source,
  allowUsernameEdit = false,
  onSubmitted,
}) => {
  const [nameInput, setNameInput] = useState(username);
  const [category, setCategory] = useState<FeedbackCategory>('general');
  const [rating, setRating] = useState(5);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(username);
  }, [username]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 3) {
      setError('Please write at least 3 characters.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const id = await submitFeedbackToDb({
        playerId,
        username: nameInput.trim() || username || 'Player',
        category,
        rating,
        message,
        source,
      });
      setSubmittedId(id);
      setMessage('');
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send feedback right now.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedId) {
    return (
      <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 text-center space-y-3">
        <CheckCircle2 className="w-8 h-8 text-emerald-600 dark:text-emerald-400 mx-auto" />
        <div className="space-y-1">
          <p className="font-display text-base font-bold text-slate-900 dark:text-white">
            Feedback Sent
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Saved to the database under Player ID <span className="font-mono-tabular font-semibold">{playerId}</span>. Thank you for helping improve Gridlock XO.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSubmittedId(null)}
          className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          Send Another Note
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
        <span className="text-slate-600 dark:text-slate-300">Linked Player ID</span>
        <span className="font-mono-tabular font-bold text-slate-900 dark:text-white">
          {playerId} · {nameInput.trim() || username}
        </span>
      </div>

      {allowUsernameEdit && (
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Your Name / Handle
          </span>
          <input
            type="text"
            maxLength={16}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Player"
            className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
        </label>
      )}

      <div className="space-y-1.5">
        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
          Topic
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                category === cat.id
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Rating
        </span>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating out of 5 stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRating(n)}
              aria-label={`${n} star${n > 1 ? 's' : ''}`}
              aria-checked={rating === n}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <Star
                className={`w-5 h-5 ${
                  n <= rating
                    ? 'text-amber-500 fill-amber-500'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Message
        </span>
        <textarea
          rows={3}
          maxLength={1000}
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Tell us what works well, bugs you found, or features you want next..."
          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500 resize-y"
        />
        <span className="block text-right text-[11px] text-slate-400">
          {message.length}/1000
        </span>
      </label>

      {error && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting || message.trim().length < 3}
        className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50 transition cursor-pointer"
      >
        {submitting ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Sending...</span>
          </>
        ) : (
          <>
            <Send className="w-4 h-4" />
            <span>Submit Feedback</span>
          </>
        )}
      </button>
    </form>
  );
};

interface FeedbackModalProps {
  open: boolean;
  playerId: string;
  username: string;
  source: FeedbackSource;
  onClose: () => void;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  playerId,
  username,
  source,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <MessageSquare className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 id="feedback-modal-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Send Feedback
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Linked directly to your Player ID
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5">
          <FeedbackForm
            playerId={playerId}
            username={username}
            source={source}
            allowUsernameEdit={source === 'site'}
          />
        </div>
      </div>
    </div>
  );
};
