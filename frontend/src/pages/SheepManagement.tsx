import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.js';
import {
  Users,
  Search,
  Plus,
  Filter,
  Cpu,
  Trash2,
  ExternalLink,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const SheepManagement: React.FC = () => {
  const { selectedFarmId, user } = useAuth();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [breedFilter, setBreedFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  // Modal states
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  const [assignModalSheep, setAssignModalSheep] = useState<any | null>(null);
  const [selectedCollarId, setSelectedCollarId] = useState('');

  // Register Form State
  const [tagNumber, setTagNumber] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [breed, setBreed] = useState('Merino');
  const [gender, setGender] = useState<'MALE' | 'FEMALE' | 'WETHER'>('FEMALE');
  const [ageMonths, setAgeMonths] = useState<number>(18);
  const [weightKg, setWeightKg] = useState<number>(55);
  const [enclosureId, setEnclosureId] = useState('');
  const [notes, setNotes] = useState('');
  const [registerError, setRegisterError] = useState<string | null>(null);

  // Query sheep list
  const { data, isLoading } = useQuery({
    queryKey: ['sheep-list', selectedFarmId, searchTerm, breedFilter, statusFilter, page],
    queryFn: () =>
      api.getSheepList({
        farmId: selectedFarmId,
        search: searchTerm || undefined,
        breed: breedFilter || undefined,
        status: statusFilter || undefined,
        page,
        limit: 20,
      }),
  });

  // Query enclosures for dropdowns
  const { data: enclosures } = useQuery({
    queryKey: ['enclosures', selectedFarmId],
    queryFn: () => (selectedFarmId ? api.getFarm(selectedFarmId) : null),
  });

  // Query available unassigned devices
  const { data: allDevices } = useQuery({
    queryKey: ['devices-available', selectedFarmId],
    queryFn: () => api.getDevices({ farmId: selectedFarmId }),
  });

  // Mutation: Register Sheep
  const registerMutation = useMutation({
    mutationFn: (newSheep: any) => api.createSheep(newSheep),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sheep-list'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
      setIsRegisterOpen(false);
      resetRegisterForm();
    },
    onError: (err: any) => {
      setRegisterError(err.message || 'Failed to register sheep');
    },
  });

  // Mutation: Assign Device
  const assignMutation = useMutation({
    mutationFn: ({ sheepId, deviceId }: { sheepId: string; deviceId: string }) =>
      api.assignDeviceToSheep(sheepId, deviceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sheep-list'] });
      queryClient.invalidateQueries({ queryKey: ['devices'] });
      setAssignModalSheep(null);
    },
  });

  // Mutation: Unassign Device
  const unassignMutation = useMutation({
    mutationFn: (sheepId: string) => api.unassignDeviceFromSheep(sheepId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sheep-list'] });
      queryClient.invalidateQueries({ queryKey: ['devices'] });
    },
  });

  // Mutation: Archive Sheep
  const archiveMutation = useMutation({
    mutationFn: (sheepId: string) => api.deleteSheep(sheepId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['sheep-list'] });
      queryClient.invalidateQueries({ queryKey: ['overview'] });
    },
  });

  const resetRegisterForm = () => {
    setTagNumber('');
    setDisplayName('');
    setBreed('Merino');
    setGender('FEMALE');
    setAgeMonths(18);
    setWeightKg(55);
    setEnclosureId('');
    setNotes('');
    setRegisterError(null);
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarmId) return;
    registerMutation.mutate({
      farmId: selectedFarmId,
      tagNumber,
      displayName,
      breed,
      gender,
      estimatedAgeMonths: Number(ageMonths),
      weightKg: Number(weightKg),
      enclosureId: enclosureId || undefined,
      notes,
    });
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalSheep || !selectedCollarId) return;
    assignMutation.mutate({
      sheepId: assignModalSheep.id,
      deviceId: selectedCollarId,
    });
  };

  const sheepList = data?.data || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1 };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#223A5E]">Sheep Herd Management</h1>
          <p className="text-sm text-[#4D79A8]">Individual tag identification, breeds, paddock assignment, and collar pairings.</p>
        </div>

        {user?.role !== 'VETERINARY_VIEWER' && user?.role !== 'FARM_WORKER' && (
          <button
            onClick={() => setIsRegisterOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#223A5E] hover:bg-[#1D3252] text-white text-sm font-semibold rounded-lg shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Register New Sheep</span>
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-[#D0E1F2] shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#4D79A8] absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search ear tag or sheep name..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-9 pr-4 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          {/* Breed filter */}
          <select
            value={breedFilter}
            onChange={(e) => {
              setBreedFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] bg-white focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
          >
            <option value="">All Breeds</option>
            <option value="Merino">Merino</option>
            <option value="Suffolk">Suffolk</option>
            <option value="Dorper">Dorper</option>
            <option value="Rambouillet">Rambouillet</option>
            <option value="Hampshire Down">Hampshire Down</option>
          </select>

          {/* Monitoring Status filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] bg-white focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active in Pasture</option>
            <option value="QUARANTINE">Quarantine Pen</option>
            <option value="INACTIVE">Inactive</option>
          </select>
        </div>
      </div>

      {/* Sheep Table */}
      <div className="bg-white rounded-xl border border-[#D0E1F2] shadow-card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#223A5E]"></div>
          </div>
        ) : sheepList.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-sm">
            No registered sheep found matching criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F3F8FD] border-b border-[#D0E1F2] text-[#4D79A8] text-xs uppercase tracking-wider font-semibold">
                <tr>
                  <th className="py-3 px-4">Tag & Name</th>
                  <th className="py-3 px-4">Breed & Gender</th>
                  <th className="py-3 px-4">Enclosure / Paddock</th>
                  <th className="py-3 px-4">Assigned Collar</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Current Activity</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D0E1F2]/60">
                {sheepList.map((s: any) => (
                  <tr key={s.id} className="hover:bg-[#F3F8FD]/60 transition">
                    <td className="py-3.5 px-4 font-medium text-[#223A5E]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#D0E1F2] text-[#223A5E]">
                          {s.tagNumber}
                        </span>
                        <Link to={`/sheep/${s.id}`} className="font-semibold text-sm hover:underline">
                          {s.displayName}
                        </Link>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      <span>{s.breed}</span> &bull; <span className="capitalize">{s.gender.toLowerCase()}</span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {s.enclosureName || <span className="text-slate-400 italic">None</span>}
                    </td>
                    <td className="py-3.5 px-4">
                      {s.deviceSerial ? (
                        <div className="flex items-center gap-2">
                          <Cpu className="w-3.5 h-3.5 text-[#4D79A8]" />
                          <span className="font-mono text-xs font-semibold text-[#223A5E]">{s.deviceSerial}</span>
                          <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${s.connectivityStatus === 'ONLINE' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                            {s.connectivityStatus}
                          </span>
                        </div>
                      ) : (
                        <button
                          onClick={() => setAssignModalSheep(s)}
                          className="text-xs text-[#4D79A8] hover:text-[#223A5E] font-medium underline"
                        >
                          + Assign Collar
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                        s.monitoringStatus === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        s.monitoringStatus === 'QUARANTINE' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                        'bg-slate-100 text-slate-600'
                      }`}>
                        {s.monitoringStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="text-xs font-mono font-medium text-[#223A5E]">
                        {s.currentActivity || 'UNKNOWN'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Link
                          to={`/sheep/${s.id}`}
                          title="View Profile"
                          className="p-1.5 text-[#4D79A8] hover:text-[#223A5E] hover:bg-[#F3F8FD] rounded transition"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                        {user?.role === 'SUPER_ADMIN' || user?.role === 'FARM_ADMIN' ? (
                          <button
                            onClick={() => {
                              if (confirm(`Archive ${s.displayName} (${s.tagNumber})? Historical records will remain intact.`)) {
                                archiveMutation.mutate(s.id);
                              }
                            }}
                            title="Archive Sheep"
                            className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Controls */}
        <div className="p-4 border-t border-[#D0E1F2] flex items-center justify-between text-xs text-[#4D79A8]">
          <span>
            Page {pagination.page} of {pagination.totalPages || 1}
          </span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1 border border-[#D0E1F2] rounded hover:bg-[#F3F8FD] disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 border border-[#D0E1F2] rounded hover:bg-[#F3F8FD] disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* REGISTER SHEEP MODAL */}
      {isRegisterOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#D0E1F2] max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[#D0E1F2]">
              <h3 className="font-bold text-lg text-[#223A5E]">Register Sheep Individual</h3>
              <button onClick={() => setIsRegisterOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {registerError && (
              <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{registerError}</span>
              </div>
            )}

            <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#223A5E] mb-1">Ear Tag / RFID *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SHP-115"
                    value={tagNumber}
                    onChange={(e) => setTagNumber(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#223A5E] mb-1">Display Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Daisy"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#223A5E] mb-1">Breed *</label>
                  <select
                    value={breed}
                    onChange={(e) => setBreed(e.target.value)}
                    className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] bg-white focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                  >
                    <option value="Merino">Merino</option>
                    <option value="Suffolk">Suffolk</option>
                    <option value="Dorper">Dorper</option>
                    <option value="Rambouillet">Rambouillet</option>
                    <option value="Hampshire Down">Hampshire Down</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#223A5E] mb-1">Gender *</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as any)}
                    className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] bg-white focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                  >
                    <option value="FEMALE">Female (Ewe)</option>
                    <option value="MALE">Male (Ram)</option>
                    <option value="WETHER">Wether (Castrated)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#223A5E] mb-1">Estimated Age (Months)</label>
                  <input
                    type="number"
                    min="1"
                    value={ageMonths}
                    onChange={(e) => setAgeMonths(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#223A5E] mb-1">Weight (Kg)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="5"
                    value={weightKg}
                    onChange={(e) => setWeightKg(parseFloat(e.target.value))}
                    className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#223A5E] mb-1">Enclosure / Paddock</label>
                <select
                  value={enclosureId}
                  onChange={(e) => setEnclosureId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] bg-white focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                >
                  <option value="">Unassigned Paddock</option>
                  {enclosures?.enclosures?.map((enc: any) => (
                    <option key={enc.id} value={enc.id}>
                      {enc.name} (Cap: {enc.capacity})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#223A5E] mb-1">Health & Pedigree Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                  placeholder="Vaccination status, pedigree, shearing date..."
                />
              </div>

              <div className="pt-3 border-t border-[#D0E1F2] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsRegisterOpen(false)}
                  className="px-4 py-2 border border-[#D0E1F2] text-[#4D79A8] hover:bg-[#F3F8FD] rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={registerMutation.isPending}
                  className="px-4 py-2 bg-[#223A5E] hover:bg-[#1D3252] text-white font-semibold rounded-lg text-sm shadow transition disabled:opacity-50"
                >
                  {registerMutation.isPending ? 'Saving...' : 'Register Sheep'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN COLLAR MODAL */}
      {assignModalSheep && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#D0E1F2] max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-3 border-b border-[#D0E1F2]">
              <div>
                <h3 className="font-bold text-base text-[#223A5E]">Assign Wearable Collar</h3>
                <p className="text-xs text-[#4D79A8]">
                  For {assignModalSheep.displayName} ({assignModalSheep.tagNumber})
                </p>
              </div>
              <button onClick={() => setAssignModalSheep(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#223A5E] mb-1">
                  Select Wearable Unit
                </label>
                <select
                  required
                  value={selectedCollarId}
                  onChange={(e) => setSelectedCollarId(e.target.value)}
                  className="w-full px-3 py-2 border border-[#D0E1F2] rounded-lg text-sm text-[#223A5E] bg-white focus:outline-none focus:ring-2 focus:ring-[#4D79A8]"
                >
                  <option value="">-- Choose Collar Unit --</option>
                  {(allDevices || []).map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.deviceSerial} ({d.connectivityStatus}, Battery: {d.batteryPercentage}%)
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#4D79A8]">
                  Historical telemetry remains linked to previously assigned sheep.
                </p>
              </div>

              <div className="pt-3 border-t border-[#D0E1F2] flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setAssignModalSheep(null)}
                  className="px-4 py-2 border border-[#D0E1F2] text-[#4D79A8] hover:bg-[#F3F8FD] rounded-lg text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedCollarId || assignMutation.isPending}
                  className="px-4 py-2 bg-[#223A5E] hover:bg-[#1D3252] text-white font-semibold rounded-lg text-sm shadow transition disabled:opacity-50"
                >
                  {assignMutation.isPending ? 'Pairing...' : 'Confirm Pairing'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

