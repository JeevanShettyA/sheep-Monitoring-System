import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.js';
import {
  AlertTriangle,
  CheckCircle,
  Check,
  Search,
  Filter,
  X,
  Clock,
  ShieldAlert,
} from 'lucide-react';
import { Link } from 'react-router-dom';

const SEVERITY_BADGES: Record<string, { bg: string; text: string }> = {
  CRITICAL: { bg: 'bg-rose-100', text: 'text-rose-800' },
  HIGH: { bg: 'bg-orange-100', text: 'text-orange-800' },
  MEDIUM: { bg: 'bg-amber-100', text: 'text-amber-800' },
  LOW: { bg: 'bg-blue-100', text: 'text-blue-800' },
  INFO: { bg: 'bg-slate-100', text: 'text-slate-800' },
};

export const HealthAlerts: React.FC = () => {
  const { selectedFarmId } = useAuth();
  const queryClient = useQueryClient();

  const [severityFilter, setSeverityFilter] = useState('');
  const [resolvedFilter, setResolvedFilter] = useState('false'); // default to active unresolved alerts
  const [page, setPage] = useState(1);

  // Resolve Modal state
  const [resolvingAlert, setResolvingAlert] = useState<any | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['alerts', selectedFarmId, severityFilter, resolvedFilter, page],
    queryFn: () =>
      api.getAlerts({
        farmId: selectedFarmId,
        severity: severityFilter || undefined,
        isResolved: resolvedFilter || undefined,
        page,
        limit: 25,
      }),
  });

  // Acknowledge mutation
  const acknowledgeMutation = useMutation({
    mutationFn: (alertId: string) => api.acknowledgeAlert(alertId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
    },
  });

  // Resolve mutation
  const resolveMutation = useMutation({
    mutationFn: ({ alertId, notes }: { alertId: string; notes: string }) =>
      api.resolveAlert(alertId, notes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      setResolvingAlert(null);
      setResolutionNotes('');
    },
  });

  const handleResolveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingAlert || !resolutionNotes) return;
    resolveMutation.mutate({
      alertId: resolvingAlert.id,
      notes: resolutionNotes,
    });
  };

  const alertList = data?.data || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1 };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#223A5E]">Health & Device Alerts</h1>
          <p className="text-sm text-[#4D79A8]">Operational alerts, behavioural anomalies, and hardware health flags.</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-[#D0E1F2] shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {/* Resolution Filter */}
          <select
            value={resolvedFilter}
            onChange={(e) => {
              setResolvedFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] bg-white focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
          >
            <option value="false">Active / Unresolved Only</option>
            <option value="true">Resolved History</option>
            <option value="">All Alerts</option>
          </select>

          {/* Severity Filter */}
          <select
            value={severityFilter}
            onChange={(e) => {
              setSeverityFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] bg-white focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
          >
            <option value="">All Severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
            <option value="INFO">Info</option>
          </select>
        </div>

        <div className="text-xs text-[#4D79A8]">
          Cooldown period active: alerts do not duplicate for continuing conditions.
        </div>
      </div>

      {/* Alerts Table */}
      <div className="bg-white rounded-xl border border-[#D0E1F2] shadow-card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#223A5E]"></div>
          </div>
        ) : alertList.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            No alerts found matching the chosen filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3F8FD] text-[#4D79A8] text-xs uppercase tracking-wider font-semibold border-b border-[#D0E1F2]">
                <tr>
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Alert Details</th>
                  <th className="py-3 px-4">Subject</th>
                  <th className="py-3 px-4">Triggered</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D0E1F2]/60">
                {alertList.map((a: any) => {
                  const badge = SEVERITY_BADGES[a.severity] || SEVERITY_BADGES['MEDIUM'];

                  return (
                    <tr key={a.id} className="hover:bg-[#F3F8FD]/50 transition">
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${badge.bg} ${badge.text}`}>
                          {a.severity}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <h4 className="font-semibold text-xs text-[#223A5E]">{a.title}</h4>
                        <p className="text-[11px] text-[#4D79A8] mt-0.5">{a.description}</p>
                        {a.resolutionNotes && (
                          <p className="mt-1 text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            <strong>Resolution:</strong> {a.resolutionNotes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-medium text-[#223A5E]">
                        {a.sheepName ? (
                          <Link to={`/sheep/${a.sheepId}`} className="hover:underline flex items-center gap-1">
                            <span>{a.sheepName}</span>
                            <span className="text-[#4D79A8] font-mono">({a.sheepTag})</span>
                          </Link>
                        ) : a.deviceSerial ? (
                          <span className="font-mono text-slate-600">{a.deviceSerial}</span>
                        ) : (
                          <span className="text-slate-400">Farm system</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {new Date(a.triggeredAt).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4">
                        {a.isResolved ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            Resolved
                          </span>
                        ) : a.isAcknowledged ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            Acknowledged
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 animate-pulse">
                            New Alert
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-2 text-xs">
                          {!a.isAcknowledged && !a.isResolved && (
                            <button
                              onClick={() => acknowledgeMutation.mutate(a.id)}
                              disabled={acknowledgeMutation.isPending}
                              className="px-2.5 py-1 bg-[#D0E1F2] hover:bg-[#9FC0E3] text-[#223A5E] font-medium rounded transition"
                            >
                              Acknowledge
                            </button>
                          )}
                          {!a.isResolved && (
                            <button
                              onClick={() => setResolvingAlert(a)}
                              className="px-2.5 py-1 bg-[#223A5E] hover:bg-[#1D3252] text-white font-medium rounded transition"
                            >
                              Resolve
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* RESOLVE ALERT MODAL */}
      {resolvingAlert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#D0E1F2] max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#D0E1F2]">
              <div>
                <h3 className="font-bold text-base text-[#223A5E]">Resolve Alert</h3>
                <p className="text-xs text-[#4D79A8]">{resolvingAlert.title}</p>
              </div>
              <button onClick={() => setResolvingAlert(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleResolveSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#223A5E] mb-1">
                  Resolution Notes / Action Taken *
                </label>
                <textarea
                  required
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="e.g. Inspected sheep in paddock. Recharged collar unit. Condition cleared."
                  className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                />
              </div>

              <div className="pt-3 border-t border-[#D0E1F2] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setResolvingAlert(null)}
                  className="px-4 py-2 border border-[#D0E1F2] text-[#4D79A8] hover:bg-[#F3F8FD] rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!resolutionNotes || resolveMutation.isPending}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm shadow transition disabled:opacity-50"
                >
                  {resolveMutation.isPending ? 'Resolving...' : 'Confirm Resolved'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

