import React, { useState } from 'react';
import { Bell, Loader2, Mail, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminAnalyticsApi } from '../../../api/adminIndex';

export type OutreachChannel = 'email' | 'push' | 'whatsapp';
export type OutreachContext = 'cart' | 'wishlist';

export interface OutreachStatus {
  channel?: OutreachChannel;
  status?: 'sent' | 'skipped' | 'failed' | 'opened' | string;
  reason?: string | null;
  message?: string | null;
  at?: string | null;
  whatsappUrl?: string | null;
}

export type OutreachMap = {
  email?: OutreachStatus | null;
  push?: OutreachStatus | null;
  whatsapp?: OutreachStatus | null;
};

interface CustomerOutreachActionsProps {
  userId?: string | null;
  context: OutreachContext;
  outreach?: OutreachMap | null;
  onOutreachChange?: (next: OutreachMap) => void;
}

interface CustomerOutreachRowActionsProps {
  userId?: string | null;
  context: OutreachContext;
}

const formatIstDateTime = (value?: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const statusTone = (status?: string) => {
  if (status === 'sent' || status === 'opened') return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (status === 'skipped') return 'text-amber-800 bg-amber-50 border-amber-200';
  if (status === 'failed') return 'text-rose-700 bg-rose-50 border-rose-200';
  return 'text-slate-500 bg-slate-50 border-slate-200';
};

const statusLabel = (entry?: OutreachStatus | null, channel?: OutreachChannel) => {
  if (!entry?.status) return 'Not sent yet';
  const when = formatIstDateTime(entry.at);
  const prefix =
    entry.status === 'sent'
      ? channel === 'email'
        ? 'Email sent'
        : 'Web push sent'
      : entry.status === 'opened'
      ? 'WhatsApp chat opened'
      : entry.status === 'skipped'
      ? 'Not sent'
      : 'Failed';
  return `${prefix}${when ? ` · ${when}` : ''}${entry.message ? ` · ${entry.message}` : ''}`;
};

const outreachActions: Array<{
  channel: OutreachChannel;
  label: string;
  icon: React.ReactNode;
  className: string;
  iconClassName: string;
}> = [
  {
    channel: 'whatsapp',
    label: 'WhatsApp',
    icon: <MessageCircle className="w-4 h-4" />,
    className: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    iconClassName: 'text-emerald-600 hover:text-emerald-700',
  },
  {
    channel: 'email',
    label: 'Email',
    icon: <Mail className="w-4 h-4" />,
    className: 'bg-indigo-600 hover:bg-indigo-700 text-white',
    iconClassName: 'text-indigo-600 hover:text-indigo-700',
  },
  {
    channel: 'push',
    label: 'Web Push',
    icon: <Bell className="w-4 h-4" />,
    className: 'bg-[#A44101] hover:bg-[#8C3701] text-white',
    iconClassName: 'text-[#A44101] hover:text-[#8C3701]',
  },
];

const useCustomerOutreachAction = (
  userId: string | null | undefined,
  context: OutreachContext,
  outreach?: OutreachMap | null,
  onOutreachChange?: (next: OutreachMap) => void
) => {
  const [sending, setSending] = useState<OutreachChannel | null>(null);
  const current = outreach || {};

  const runAction = async (channel: OutreachChannel) => {
    if (!userId) {
      toast.error('This customer account is missing, so the message cannot be sent.');
      return;
    }
    setSending(channel);
    try {
      const result = (await adminAnalyticsApi.sendCustomerOutreach(userId, {
        context,
        channel,
      })) as OutreachStatus;

      const next = { ...current, [channel]: result };
      onOutreachChange?.(next);

      if (channel === 'whatsapp') {
        if (result?.whatsappUrl) {
          window.open(result.whatsappUrl, '_blank', 'noopener,noreferrer');
          toast.success(result.message || 'WhatsApp chat opened');
        } else {
          toast.error(result?.message || 'WhatsApp could not be opened for this customer');
        }
        return;
      }

      if (result?.status === 'sent') {
        toast.success(result.message || (channel === 'email' ? 'Email sent' : 'Web push sent'));
      } else {
        toast.error(result?.message || 'This message was not sent');
      }
    } catch (err: any) {
      if (err?.outreach) {
        onOutreachChange?.({ ...current, [channel]: err.outreach });
      }
      toast.error(err?.message || 'Could not complete this action');
    } finally {
      setSending(null);
    }
  };

  return { sending, runAction };
};

export const CustomerOutreachActions: React.FC<CustomerOutreachActionsProps> = ({
  userId,
  context,
  outreach,
  onOutreachChange,
}) => {
  const current = outreach || {};
  const { sending, runAction } = useCustomerOutreachAction(userId, context, outreach, onOutreachChange);
  const actions = outreachActions;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <button
            key={action.channel}
            type="button"
            disabled={!userId || sending !== null}
            onClick={() => runAction(action.channel)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs cursor-pointer disabled:opacity-50 ${action.className}`}
          >
            {sending === action.channel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : action.icon}
            {action.label}
          </button>
        ))}
      </div>
      <div className="space-y-1.5">
        {actions.map((action) => {
          const entry = current[action.channel];
          return (
            <p
              key={`${action.channel}-status`}
              className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border ${statusTone(entry?.status)}`}
            >
              {action.label}: {statusLabel(entry, action.channel)}
            </p>
          );
        })}
      </div>
    </div>
  );
};

export const CustomerOutreachRowActions: React.FC<CustomerOutreachRowActionsProps> = ({
  userId,
  context,
}) => {
  const { sending, runAction } = useCustomerOutreachAction(userId, context);
  const missingAccount = !userId;

  return (
    <div
      className="flex items-center justify-end gap-1 whitespace-nowrap"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {outreachActions.map((action) => {
        const title = missingAccount
          ? `${action.label} unavailable: customer account missing`
          : action.label;
        return (
          <button
            key={action.channel}
            type="button"
            title={title}
            aria-label={title}
            disabled={missingAccount || sending !== null}
            onClick={(event) => {
              event.stopPropagation();
              void runAction(action.channel);
            }}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md bg-transparent hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${action.iconClassName}`}
          >
            {sending === action.channel ? <Loader2 className="w-4 h-4 animate-spin" /> : action.icon}
          </button>
        );
      })}
    </div>
  );
};

export default CustomerOutreachActions;
