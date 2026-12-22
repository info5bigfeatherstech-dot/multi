import React, { useState, useMemo, useEffect } from 'react';
import {
  Ticket,
  Search,
  Phone,
  Mail,
  MessageCircle,
  CheckCircle2,
  Clock,
  Trash2,
  RefreshCw,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { supportTicketsApi } from '../../../api/adminIndex';

export interface StoredSupportTicket {
  ticketId: string;
  name: string;
  phone: string;
  email: string;
  orderNumber: string;
  category: string;
  message: string;
  submittedAt: string;
  createdAt?: string;
  status?: 'Open' | 'In Progress' | 'Resolved';
}

export const AdminSupportTicketsView: React.FC = () => {
  const [tickets, setTickets] = useState<StoredSupportTicket[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Open' | 'In Progress' | 'Resolved'>('all');
  const [loading, setLoading] = useState(true);

  const fetchTickets = async (showToast = false) => {
    setLoading(true);
    try {
      const remote = await supportTicketsApi.listAdmin({
        status: statusFilter,
        search: searchQuery.trim() || undefined,
      });
      setTickets(remote);
      if (showToast) toast.success('Support tickets refreshed');
    } catch (err: any) {
      setTickets([]);
      toast.error(err?.message || 'Could not load support tickets');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [statusFilter]);

  const handleRefresh = () => {
    fetchTickets(true);
  };

  const handleStatusChange = async (ticketId: string, status: 'Open' | 'In Progress' | 'Resolved') => {
    try {
      await supportTicketsApi.updateStatus(ticketId, status);
      setTickets((prev) => prev.map((t) => (t.ticketId === ticketId ? { ...t, status } : t)));
      toast.success(`Ticket ${ticketId} marked as ${status}`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not update ticket');
    }
  };

  const handleDelete = async (ticketId: string) => {
    try {
      await supportTicketsApi.remove(ticketId);
      setTickets((prev) => prev.filter((t) => t.ticketId !== ticketId));
      toast.success(`Ticket ${ticketId} removed`);
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete ticket');
    }
  };

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const currentStatus = t.status || 'Open';
      if (statusFilter !== 'all' && currentStatus !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = `${t.ticketId} ${t.name} ${t.phone} ${t.email} ${t.orderNumber} ${t.category} ${t.message}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, statusFilter, searchQuery]);

  const counts = useMemo(() => {
    return tickets.reduce(
      (acc, t) => {
        const s = t.status || 'Open';
        if (s === 'Resolved') acc.resolved += 1;
        else if (s === 'In Progress') acc.inProgress += 1;
        else acc.open += 1;
        return acc;
      },
      { open: 0, inProgress: 0, resolved: 0 }
    );
  }, [tickets]);

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-navy tracking-tight flex items-center gap-2">
            <Ticket className="w-6 h-6 text-[#A44101]" />
            <span>Support Tickets</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {loading ? 'Loading support tickets...' : 'Customer support inquiries submitted from the Contact Us page.'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="self-start sm:self-auto flex items-center gap-1.5 text-xs font-bold text-navy bg-white hover:bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200/80 shadow-2xs cursor-pointer transition-all"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#A44101]" />
          <span>Refresh</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total</span>
          <div className="text-2xl font-black text-navy mt-1">{tickets.length}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-amber-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">Open</span>
          <div className="text-2xl font-black text-amber-700 mt-1">{counts.open}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-blue-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">In Progress</span>
          <div className="text-2xl font-black text-blue-700 mt-1">{counts.inProgress}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Resolved</span>
          <div className="text-2xl font-black text-emerald-700 mt-1">{counts.resolved}</div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Ticket ID, customer name, phone, order #, or message..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-navy focus:bg-white focus:outline-none focus:border-[#A44101]"
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['all', 'Open', 'In Progress', 'Resolved'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-navy text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {status === 'all' ? 'All' : status}
            </button>
          ))}
        </div>
      </div>

      {/* Tickets List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {filteredTickets.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Ticket className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-black text-navy">No support tickets found</h3>
            <p className="text-xs text-slate-500">
              Tickets submitted from the Contact Us form will appear here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredTickets.map((t) => {
              const status = t.status || 'Open';
              const cleanPhone = t.phone.replace(/\D/g, '');
              const waPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

              return (
                <div key={t.ticketId} className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black text-[#A44101] bg-orange-50 px-2.5 py-0.5 rounded-md border border-orange-200/70">
                        #{t.ticketId}
                      </span>
                      <span className="text-xs font-bold text-navy">{t.name}</span>
                      <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                        {t.category}
                      </span>
                      {t.orderNumber && t.orderNumber !== 'N/A' && (
                        <span className="text-[11px] font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                          Order: {t.orderNumber}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {t.createdAt ? new Date(t.createdAt).toLocaleString() : t.submittedAt}
                      </span>
                      <select
                        value={status}
                        onChange={(e) =>
                          handleStatusChange(t.ticketId, e.target.value as 'Open' | 'In Progress' | 'Resolved')
                        }
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border cursor-pointer focus:outline-none ${
                          status === 'Resolved'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : status === 'In Progress'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        <option value="Open">Open</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Resolved">Resolved</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDelete(t.ticketId)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete ticket"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100 whitespace-pre-wrap">
                    {t.message}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-mono">
                      <Phone className="w-3.5 h-3.5 text-[#A44101]" />
                      {t.phone}
                    </span>
                    {t.email && t.email !== 'N/A' && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5 text-[#A44101]" />
                        {t.email}
                      </span>
                    )}
                    {waPhone && (
                      <a
                        href={`https://wa.me/${waPhone}?text=${encodeURIComponent(`Hi ${t.name}, regarding your Mehta Mart support ticket #${t.ticketId}: `)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-bold ml-auto"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Reply on WhatsApp</span>
                      </a>
                    )}
                    {status === 'Resolved' && (
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Resolved</span>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
