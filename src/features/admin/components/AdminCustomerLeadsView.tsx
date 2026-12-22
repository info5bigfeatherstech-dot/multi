import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  Search, 
  RefreshCw, 
  Phone, 
  Mail, 
  CheckCircle2, 
  ShoppingBag, 
  Heart, 
  UserCheck,
  MessageCircle,
  Copy,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Bell,
  ListChecks
} from 'lucide-react';
import { adminAnalyticsApi } from '../../../api/adminIndex';
import { CustomerLeadDetailPanel } from './CustomerLeadDetailPanel';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../components/ui/select';
import toast from 'react-hot-toast';

export interface AdminLeadItem {
  id: string;
  name: string;
  phone: string;
  email: string;
  interestCategory: string;
  source: string;
  createdAt: string;
  status: 'New' | 'Contacted';
  cartItemsCount?: number;
  cartValue?: number;
  wishlistCount?: number;
  lastActive?: string | null;
  registrationMethod?: string;
}

const formatIstDateTime = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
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

async function fetchAllCustomerLeads(): Promise<any[]> {
  const PAGE_LIMIT = 100;
  const MAX_PAGES = 200;
  const users: any[] = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages && page <= MAX_PAGES) {
    const res = await adminAnalyticsApi.getCustomersPage({ page, limit: PAGE_LIMIT });
    const pageUsers = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
    users.push(...pageUsers);
    const reportedPages = Number(res?.pagination?.totalPages);
    if (Number.isFinite(reportedPages) && reportedPages > 0) {
      totalPages = reportedPages;
    } else if (pageUsers.length < PAGE_LIMIT) {
      break;
    } else {
      totalPages = page + 1;
    }
    if (pageUsers.length < PAGE_LIMIT) break;
    page += 1;
  }

  const seen = new Set<string>();
  return users.filter((user) => {
    const id = String(user?._id || user?.id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

export const AdminCustomerLeadsView: React.FC = () => {
  const [leads, setLeads] = useState<AdminLeadItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'New' | 'Contacted'>('all');
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [isBulkSending, setIsBulkSending] = useState(false);
  const PAGE_SIZE = 20;
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLead, setSelectedLead] = useState<AdminLeadItem | null>(null);
  const [loadError, setLoadError] = useState('');

  const openLeadDetails = (lead: AdminLeadItem) => {
    setSelectedLead(lead);
  };

  const fetchLeads = async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const rawUsers = await fetchAllCustomerLeads();
      const mapped: AdminLeadItem[] = rawUsers.map((u: any) => ({
        id: String(u._id || u.id || ''),
        name: u.name || (u.phone ? `Shopper ${u.phone}` : 'Registered Shopper'),
        phone: u.phone || '',
        email: u.email || '',
        interestCategory: (u.cartItemsCount || 0) > 0 
          ? 'Active Cart Shopper' 
          : ((u.wishlistCount || 0) > 0 ? 'Wishlist Shopper' : 'Store Member'),
        source: u.registrationMethod === 'google' ? 'Google Auth' : 'Store Registration',
        createdAt: u.createdAt || '',
        status: 'New' as const,
        cartItemsCount: u.cartItemsCount || 0,
        cartValue: Number(u.cartValue || 0),
        wishlistCount: u.wishlistCount || 0,
        lastActive: u.lastSeenAt || u.lastActive || null,
        registrationMethod: u.registrationMethod || 'local',
      })).filter((lead) => Boolean(lead.id));
      setLeads(mapped);
    } catch (err: any) {
      const message = err?.message || 'Could not load customer leads from API';
      setLoadError(message);
      toast.error('Could not load customer leads from API');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLeads();
  }, []);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    toast.success(`Copied ${label}`);
    setTimeout(() => setCopiedText(null), 2000);
  };

  const handleToggleStatus = (id: string) => {
    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, status: l.status === 'New' ? 'Contacted' : 'New' } : l))
    );
    toast.success('Lead status updated');
  };

  const filteredLeads = useMemo(() => {
    return leads.filter((l) => {
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = l.name.toLowerCase().includes(q);
        const matchesPhone = l.phone.includes(q);
        const matchesEmail = l.email.toLowerCase().includes(q);
        return matchesName || matchesPhone || matchesEmail;
      }
      return true;
    });
  }, [leads, statusFilter, searchQuery]);

  // Lead metrics
  const totalLeads = leads.length;
  const activeCartShoppers = leads.filter((l) => l.interestCategory === 'Active Cart Shopper').length;
  const wishlistShoppers = leads.filter((l) => l.interestCategory === 'Wishlist Shopper').length;
  const newLeadsCount = leads.filter((l) => l.status === 'New').length;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedLeads = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredLeads.slice(start, start + PAGE_SIZE);
  }, [filteredLeads, safePage]);

  const visibleLeadIds = useMemo(() => paginatedLeads.map((l) => l.id), [paginatedLeads]);
  const allVisibleSelected =
    visibleLeadIds.length > 0 && visibleLeadIds.every((id) => selectedLeadIds.includes(id));

  const handleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedLeadIds((prev) => prev.filter((id) => !visibleLeadIds.includes(id)));
    } else {
      setSelectedLeadIds((prev) => Array.from(new Set([...prev, ...visibleLeadIds])));
    }
  };

  const handleToggleLeadSelect = (id: string) => {
    setSelectedLeadIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkReminder = async (kind: 'cart_email' | 'cart_push') => {
    if (selectedLeadIds.length === 0) return;
    setIsBulkSending(true);
    try {
      const res =
        kind === 'cart_email'
          ? await adminAnalyticsApi.sendBulkCartReminderEmail(selectedLeadIds)
          : await adminAnalyticsApi.sendBulkCartReminderPush(selectedLeadIds);

      const sent = res?.sent ?? res?.summary?.sent ?? res?.summary?.completed ?? selectedLeadIds.length;
      const skipped = res?.skipped ?? res?.summary?.skipped ?? 0;
      const label =
        kind === 'cart_email'
          ? 'cart reminder emails'
          : 'cart reminder notifications';
      toast.success(`Processed ${label}: ${sent} sent${skipped ? `, ${skipped} skipped` : ''}`);
    } catch (err: any) {
      toast.error(err?.message || 'Bulk reminder failed');
    } finally {
      setIsBulkSending(false);
    }
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* 1. Dedicated Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="p-2.5 rounded-xl bg-orange-50 text-[#A44101] border border-orange-200/60 shadow-2xs">
              <Users className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-navy tracking-tight">
                Customer Leads &amp; Contacts
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Prospective buyer profiles, active intent shoppers, and registration channels.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchLeads}
            disabled={isLoading}
            className="flex items-center gap-1.5 text-xs font-bold text-navy bg-white hover:bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs cursor-pointer transition-all active:scale-95 disabled:opacity-50"
            title="Refresh Leads from API"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#A44101] ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Syncing...' : 'Sync Leads'}</span>
          </button>
        </div>
      </div>

      {/* 2. Top Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Total Leads</span>
          <span className="text-2xl font-black text-navy mt-1 block">{totalLeads}</span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">Registered shoppers</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Cart Shoppers</span>
          <span className="text-2xl font-black text-amber-700 mt-1 block">{activeCartShoppers}</span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">Has active cart items</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Wishlist Intent</span>
          <span className="text-2xl font-black text-rose-600 mt-1 block">{wishlistShoppers}</span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">Bookmarked items</span>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">New / Uncontacted</span>
          <span className="text-2xl font-black text-emerald-600 mt-1 block">{newLeadsCount}</span>
          <span className="text-[11px] text-slate-500 mt-0.5 block">Awaiting outreach</span>
        </div>
      </div>

      {/* 3. Filter & Search Toolbar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, phone, email..."
              className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#A44101]"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-bold">Status:</span>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="w-[140px] h-9 bg-white text-xs font-bold text-navy">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="New">New</SelectItem>
                <SelectItem value="Contacted">Contacted</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {selectedLeadIds.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedLeadIds([])}
                className="text-xs font-bold text-slate-500 hover:text-navy underline cursor-pointer"
              >
                Clear
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    disabled={isBulkSending}
                    className="flex items-center gap-2 bg-[#A44101] hover:bg-[#8C3701] text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-50"
                  >
                    <ListChecks className="w-4 h-4" />
                    <span>{isBulkSending ? 'Sending...' : `Bulk Actions (${selectedLeadIds.length})`}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuItem onClick={() => handleBulkReminder('cart_email')}>
                    <Mail className="w-3.5 h-3.5 mr-2 text-indigo-600" />
                    Send cart reminder (Email)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleBulkReminder('cart_push')}>
                    <Bell className="w-3.5 h-3.5 mr-2 text-amber-500" />
                    Send cart reminder (Notification)
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled title="WhatsApp bulk — connect WATI/Meta API later">
                    <MessageCircle className="w-3.5 h-3.5 mr-2 text-slate-400" />
                    WhatsApp (coming soon)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}

          <div className="text-xs font-bold text-slate-400">
            Showing {filteredLeads.length} of {leads.length} customer leads
          </div>
        </div>
      </div>

      {/* 4. Leads Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 font-extrabold uppercase text-[10px] tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 pl-4 pr-2 w-10">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={handleSelectAll}
                    className="rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer w-4 h-4"
                    aria-label="Select all customer leads"
                  />
                </th>
                <th className="py-3 px-4">Customer Lead</th>
                <th className="py-3 px-4">Contact Info</th>
                <th className="py-3 px-4">Shopper Intent</th>
                <th className="py-3 px-4">Source Channel</th>
                <th className="py-3 px-4">Registered</th>
                <th className="py-3 px-4">Last Active</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Quick Outreach</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadError && leads.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-rose-600">
                    {loadError}
                  </td>
                </tr>
              ) : paginatedLeads.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    No customer leads match the selected filter.
                  </td>
                </tr>
              ) : (
                paginatedLeads.map((lead) => {
                  const cleanPhone = lead.phone.replace(/[^0-9]/g, '');
                  const whatsappUrl = cleanPhone 
                    ? `https://wa.me/${cleanPhone.length === 10 ? '91' + cleanPhone : cleanPhone}?text=${encodeURIComponent(`Hi ${lead.name}, thank you for visiting Mehta Mart! Can we help you find anything today?`)}`
                    : null;
                  const isSelected = selectedLeadIds.includes(lead.id);

                  return (
                    <tr
                      key={lead.id}
                      className={`hover:bg-slate-50/70 transition-colors cursor-pointer ${isSelected ? 'bg-orange-50/40' : ''}`}
                      onClick={() => openLeadDetails(lead)}
                    >
                      <td className="py-3.5 pl-4 pr-2" onClick={(event) => event.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleLeadSelect(lead.id)}
                          className="rounded border-slate-300 text-[#A44101] focus:ring-[#A44101] cursor-pointer w-4 h-4"
                          aria-label={`Select ${lead.name}`}
                        />
                      </td>
                      {/* Name */}
                      <td className="py-3.5 px-4 font-bold text-navy">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openLeadDetails(lead);
                          }}
                          className="text-left cursor-pointer group w-full"
                          title="View account, cart, wishlist, and activity"
                        >
                          <p className="text-xs font-bold text-[#A44101] underline decoration-[#A44101]/40 underline-offset-2 group-hover:decoration-[#A44101]">{lead.name}</p>
                          <span className="block mt-0.5 text-[10px] font-semibold text-slate-400 group-hover:text-[#A44101]">
                            Click name to view details
                          </span>
                          <span className={`inline-block mt-1 text-[10px] px-2 py-0.2 rounded-full font-bold ${
                            lead.source === 'Google Auth' ? 'bg-rose-50 text-rose-700 border border-rose-200' : 'bg-slate-100 text-slate-600'
                          }`}>
                            {lead.source}
                          </span>
                        </button>
                      </td>

                      {/* Contact */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-0.5">
                          {lead.phone ? (
                            <div className="flex items-center gap-1.5 font-mono text-slate-700">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{lead.phone}</span>
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleCopy(lead.phone, 'Phone');
                                }}
                                className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                                title="Copy phone"
                              >
                                {copiedText === lead.phone ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">No phone recorded</span>
                          )}

                          {lead.email && (
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                              <Mail className="w-3 h-3 text-slate-400" />
                              <span className="truncate max-w-[180px]">{lead.email}</span>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Intent */}
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl ${
                          lead.interestCategory === 'Active Cart Shopper'
                            ? 'bg-amber-50 text-amber-900 border border-amber-200'
                            : lead.interestCategory === 'Wishlist Shopper'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-slate-100 text-slate-700'
                        }`}>
                          {lead.interestCategory === 'Active Cart Shopper' && <ShoppingBag className="w-3 h-3 text-amber-600" />}
                          {lead.interestCategory === 'Wishlist Shopper' && <Heart className="w-3 h-3 text-rose-500" />}
                          {lead.interestCategory === 'Store Member' && <UserCheck className="w-3 h-3 text-slate-500" />}
                          <span>{lead.interestCategory}</span>
                        </span>
                      </td>

                      {/* Source */}
                      <td className="py-3.5 px-4 text-slate-600 text-xs">
                        {lead.registrationMethod === 'google' ? 'Google Auth' : 'Standard Web Form'}
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                        {formatIstDateTime(lead.createdAt)}
                      </td>

                      <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                        {lead.lastActive ? formatIstDateTime(lead.lastActive) : 'Not recorded yet'}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(lead.id)}
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full cursor-pointer transition-all ${
                            lead.status === 'Contacted'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-blue-50 text-blue-800 border border-blue-200'
                          }`}
                          title="Click to toggle status"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{lead.status}</span>
                        </button>
                      </td>

                      {/* Quick Outreach */}
                      <td className="py-3.5 px-4 text-right" onClick={(event) => event.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          {whatsappUrl ? (
                            <a
                              href={whatsappUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-2xs transition-all cursor-pointer"
                              title="Chat on WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          ) : (
                            <button
                              disabled
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-400 font-bold text-[11px] cursor-not-allowed"
                            >
                              No WhatsApp
                            </button>
                          )}

                          {lead.email && (
                            <a
                              href={`mailto:${lead.email}?subject=${encodeURIComponent('A special welcome from Mehta Mart!')}`}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                              title="Send Email"
                            >
                              <Mail className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls (20 per page) */}
        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 bg-slate-50/50 text-xs">
            <span className="font-semibold text-slate-500">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredLeads.length)} of {filteredLeads.length} leads
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-navy hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
                .reduce<(number | 'ellipsis')[]>((acc, p, idx, arr) => {
                  if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push('ellipsis');
                  acc.push(p);
                  return acc;
                }, [])
                .map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span key={`el-${idx}`} className="px-1.5 text-slate-400 font-bold">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCurrentPage(item)}
                      className={`min-w-[30px] h-7 px-2 rounded-lg font-bold transition-colors cursor-pointer ${
                        safePage === item
                          ? 'bg-navy text-white'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-navy hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedLead && (
        <CustomerLeadDetailPanel
          lead={selectedLead}
          onClose={() => setSelectedLead(null)}
        />
      )}
    </div>
  );
};

export default AdminCustomerLeadsView;
