import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.js';
import { useWebSocket } from '../hooks/useWebSocket.js';
import {
  Database,
  Download,
  Trash2,
  Radio,
  Square,
  Play,
  CheckCircle2,
  Save,
  FileSpreadsheet,
} from 'lucide-react';

const SHEEP_ACTIONS = [
  { id: 'GRAZING', emoji: '🌿', label: 'Grazing', desc: 'Head down foraging grass' },
  { id: 'RUMINATING', emoji: '🌾', label: 'Ruminating', desc: 'Cud chewing rhythm' },
  { id: 'WALKING', emoji: '🚶', label: 'Walking', desc: 'Steady pasture gait' },
  { id: 'RUNNING', emoji: '🏃', label: 'Running', desc: 'Fast bounding / fleeing' },
  { id: 'STANDING', emoji: '🐑', label: 'Standing', desc: 'Upright stationary rest' },
  { id: 'LYING', emoji: '🛌', label: 'Lying Down', desc: 'Recumbent posture' },
  { id: 'TROUGH_FEEDING', emoji: '🥣', label: 'Trough Feeding', desc: 'Eating from elevated feeder' },
  { id: 'DRINKING', emoji: '💧', label: 'Drinking', desc: 'Still head at water trough' },
  { id: 'SCRATCHING', emoji: '🐾', label: 'Scratching', desc: 'Lateral grooming tremor' },
  { id: 'HEAD_SHAKING', emoji: '🔄', label: 'Head Shaking', desc: 'Bilateral head shake' },
  { id: 'DEVICE_FALLEN', emoji: '💥', label: 'Sudden Fall', desc: 'Drop / floor impact shock' },
  { id: 'SENSOR_ON_TABLE', emoji: '🛑', label: 'On Table', desc: 'Static collar off animal' },
  { id: 'LIGHT_MOVEMENT_ON_TABLE', emoji: '✋', label: 'Desk Movement', desc: 'Light handling on table' },
];

export const DatasetStudio: React.FC = () => {
  const { selectedFarmId } = useAuth();
  const queryClient = useQueryClient();
  const { lastMessage } = useWebSocket(selectedFarmId);

  const [filterLabel, setFilterLabel] = useState<string>('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const { data: herd = [] } = useQuery({
    queryKey: ['live-monitoring', selectedFarmId],
    queryFn: () => api.getLiveMonitoring(selectedFarmId),
  });

  const { data: samplesData, isLoading } = useQuery({
    queryKey: ['dataset-samples', filterLabel],
    queryFn: () => api.getDatasetSamples({ label: filterLabel || undefined }),
    refetchInterval: (query) => (query.state.data?.recordingState?.isRecording ? 2000 : 10000),
  });

  const { data: savedFiles = [] } = useQuery({
    queryKey: ['saved-dataset-files'],
    queryFn: () => api.getSavedDatasetFiles(),
  });

  const recordingState = samplesData?.recordingState || {
    isRecording: false,
    label: 'GRAZING',
    target: 'ALL',
    sessionCount: 0,
  };

  // Refresh immediately when a new labeled sample is recorded over WebSocket
  useEffect(() => {
    if (lastMessage?.event === 'dataset.sample_recorded') {
      queryClient.invalidateQueries({ queryKey: ['dataset-samples'] });
    }
  }, [lastMessage, queryClient]);

  const recordingMutation = useMutation({
    mutationFn: (payload: { isRecording?: boolean; label?: string; target?: string }) =>
      api.setRecordingState(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dataset-samples'] });
    },
  });

  const clearMutation = useMutation({
    mutationFn: (label?: string) => api.clearDatasetSamples(label),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dataset-samples'] });
    },
  });

  const deleteRowMutation = useMutation({
    mutationFn: (id: string) => api.deleteDatasetSample(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dataset-samples'] });
    },
  });

  const saveFileMutation = useMutation({
    mutationFn: () => api.saveDatasetFile(),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['saved-dataset-files'] });
      setSaveMessage(`Created new file ${res.file?.fileName || res.filePath} (${res.totalSamples} rows)`);
      setTimeout(() => setSaveMessage(null), 5000);
    },
  });

  const deleteSavedFileMutation = useMutation({
    mutationFn: (id: string) => api.deleteSavedDatasetFile(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['saved-dataset-files'] });
    },
  });

  const handleSelectAction = (actionId: string) => {
    const isAlreadyRecordingThis = recordingState.isRecording && recordingState.label === actionId;
    recordingMutation.mutate({
      label: actionId,
      isRecording: !isAlreadyRecordingThis,
    });
  };

  const handleToggleRecording = () => {
    recordingMutation.mutate({ isRecording: !recordingState.isRecording });
  };

  const totalSamples = samplesData?.totalSamples ?? 0;
  const labelCounts = samplesData?.labelCounts || [];
  const rows = samplesData?.rows || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* 1. Header & Accept/Record Controls */}
      <div className="glass-panel rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl sunset-icon-box flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-white tracking-tight">
              <span className="sunset-gradient-text">ML Dataset</span> Recording Studio
            </h1>
            <p className="text-xs text-slate-400">
              Click any action button below to start recording. Saved continuously to{' '}
              <span className="font-mono text-amber-300">{samplesData?.filePath || 'backend/data/ml_training_dataset.csv'}</span> &amp; DB.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Target Sheep/Collar Selector */}
          <select
            value={recordingState.target}
            onChange={(e) => recordingMutation.mutate({ target: e.target.value })}
            className="px-3 py-2 rounded-xl text-xs glass-input font-bold"
          >
            <option value="ALL">All Live Collars</option>
            {herd.map((s: any) => (
              <option key={s.sheepId} value={s.tagNumber}>
                {s.tagNumber} ({s.deviceSerial || 'No Collar'})
              </option>
            ))}
          </select>

          {/* Start / Stop Recording Button */}
          <button
            onClick={handleToggleRecording}
            disabled={recordingMutation.isPending}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition shadow-lg ${
              recordingState.isRecording
                ? 'bg-red-600 hover:bg-red-700 text-white animate-pulse shadow-red-600/30'
                : 'sunset-btn'
            }`}
          >
            {recordingState.isRecording ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Recording ({recordingState.sessionCount})</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Accept &amp; Record: {recordingState.label}</span>
              </>
            )}
          </button>

          {/* Save All Info to One File */}
          <button
            type="button"
            onClick={() => saveFileMutation.mutate()}
            disabled={saveFileMutation.isPending}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saveFileMutation.isPending ? 'Saving...' : 'Save File'}</span>
          </button>

          {/* Export CSV */}
          <a
            href="/api/dataset/export"
            download="kuristra_ml_training_dataset.csv"
            className="glass-subtle hover:bg-white/10 px-3.5 py-2 rounded-xl text-xs font-bold text-amber-300 flex items-center gap-1.5 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download CSV ({totalSamples})</span>
          </a>

          {/* Clear Samples */}
          {totalSamples > 0 && (
            <button
              onClick={() => {
                if (window.confirm(`Delete ${filterLabel || 'ALL'} recorded ML samples?`)) {
                  clearMutation.mutate(filterLabel || undefined);
                }
              }}
              className="glass-subtle hover:bg-red-500/20 px-3 py-2 rounded-xl text-xs font-bold text-rose-300 flex items-center gap-1 transition"
              title="Clear recorded samples"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Save Confirmation Banner */}
      {saveMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{saveMessage}</span>
        </div>
      )}

      {/* Live Recording Status Banner */}
      {recordingState.isRecording && (
        <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/45 backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-3 h-3 rounded-full bg-red-500 animate-ping shrink-0" />
            <div>
              <div className="text-sm font-extrabold text-white">
                RECORDING ACTIVE &rarr; Labeling incoming packets as{' '}
                <span className="text-amber-300 font-mono">{recordingState.label}</span>
              </div>
              <p className="text-xs text-red-200">
                Target: <b>{recordingState.target}</b> &bull; Click any action button below to switch label live without stopping.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-xl bg-black/30 border border-white/15 font-mono text-xs font-bold text-amber-300">
            Session: +{recordingState.sessionCount} samples
          </span>
        </div>
      )}

      {/* 2. All Sheep Actions Button Grid */}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-white uppercase tracking-wider">
            Select What The Sheep Is Doing (Ground-Truth Label)
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            Selected: <b className="text-amber-300">{recordingState.label}</b>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
          {SHEEP_ACTIONS.map((act) => {
            const isSelected = recordingState.label === act.id;
            const countObj = labelCounts.find((c: any) => c.label === act.id);
            const count = countObj ? countObj.count : 0;

            return (
              <button
                key={act.id}
                type="button"
                onClick={() => handleSelectAction(act.id)}
                className={`text-left p-3 rounded-xl border transition-all flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'bg-gradient-to-br from-orange-500/25 to-amber-500/15 border-amber-400 shadow-[0_4px_20px_rgba(249,115,22,0.22)] ring-1 ring-amber-400/40'
                    : 'glass-card'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="text-lg">{act.emoji}</span>
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-mono font-bold text-slate-200">
                    {count}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-extrabold text-white flex items-center gap-1">
                    <span>{act.label}</span>
                    {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{act.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Saved Dataset Files Registry (Database) */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-white/[0.03] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <h3 className="font-bold text-sm text-white">Saved Dataset Files (Stored in Database)</h3>
          </div>
          <span className="text-xs text-slate-400 font-mono">{savedFiles.length} Saved File{savedFiles.length === 1 ? '' : 's'}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-[#0b101b]/70 text-slate-400 uppercase text-[10px] font-bold border-b border-white/10">
              <tr>
                <th className="py-2.5 px-4">File Name</th>
                <th className="py-2.5 px-4">Rows</th>
                <th className="py-2.5 px-4">Labels Stored</th>
                <th className="py-2.5 px-4">Saved At</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {savedFiles.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-5 text-center text-slate-400">
                    No saved snapshot files yet. Click <b>Save File</b> above to save a new file into the database.
                  </td>
                </tr>
              ) : (
                savedFiles.map((f) => (
                  <tr key={f.id} className="hover:bg-white/[0.04] transition">
                    <td className="py-2.5 px-4 font-bold text-amber-300">{f.fileName}</td>
                    <td className="py-2.5 px-4 text-white font-bold">{f.totalRows}</td>
                    <td className="py-2.5 px-4 text-slate-300">{f.labelSummary}</td>
                    <td className="py-2.5 px-4 text-slate-400">
                      {new Date(f.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right flex items-center justify-end gap-2">
                      <a
                        href={`/api/dataset/files/${f.id}/download`}
                        download={f.fileName}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 hover:bg-emerald-500/30 text-[11px] font-bold transition"
                      >
                        Download
                      </a>
                      <button
                        type="button"
                        onClick={() => deleteSavedFileMutation.mutate(f.id)}
                        className="p-1.5 rounded-lg text-rose-400 hover:text-rose-200 hover:bg-rose-500/20 transition"
                        title="Delete saved file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Recorded Dataset Filter Chips & Table */}
      <div className="glass-panel rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-white/[0.03] border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-amber-400" />
            <h3 className="font-bold text-sm text-white">Recorded ML Training Samples</h3>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setFilterLabel('')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                filterLabel === ''
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                  : 'glass-subtle text-slate-400 hover:text-white'
              }`}
            >
              ALL ({totalSamples})
            </button>
            {labelCounts.map((c: any) => (
              <button
                key={c.label}
                onClick={() => setFilterLabel(c.label)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                  filterLabel === c.label
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'glass-subtle text-slate-400 hover:text-white'
                }`}
              >
                {c.label} ({c.count})
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto max-h-[450px] overflow-y-auto custom-scrollbar">
          <table className="w-full text-left text-[11px] font-mono whitespace-nowrap">
            <thead className="bg-[#0b101b]/90 text-slate-400 uppercase text-[10px] font-bold border-b border-white/10 sticky top-0 z-10">
              <tr>
                <th className="py-2.5 px-3">Timestamp (UTC)</th>
                <th className="py-2.5 px-3">Tag</th>
                <th className="py-2.5 px-3">Ground-Truth Label</th>
                <th className="py-2.5 px-3">Ax, Ay, Az (g)</th>
                <th className="py-2.5 px-3">Gx, Gy, Gz</th>
                <th className="py-2.5 px-3">||a||</th>
                <th className="py-2.5 px-3">Temp</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Loading recorded samples...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    No labeled samples recorded yet. Click any action button above to start continuous recording!
                  </td>
                </tr>
              ) : (
                rows.slice(0, 250).map((r: any) => (
                  <tr key={r.id} className="hover:bg-white/[0.04] transition">
                    <td className="py-2 px-3 text-slate-400">
                      {new Date(r.timestamp).toLocaleTimeString([], { hour12: false })}.
                      {String(new Date(r.timestamp).getMilliseconds()).padStart(3, '0')}
                    </td>
                    <td className="py-2 px-3 font-bold text-slate-200">{r.sheepTag}</td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded bg-orange-500/20 text-amber-300 border border-orange-500/35 font-bold text-[10px]">
                        {r.label}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-300">
                      {Number(r.accelX).toFixed(3)}, {Number(r.accelY).toFixed(3)}, {Number(r.accelZ).toFixed(3)}
                    </td>
                    <td className="py-2 px-3 text-slate-400">
                      {Number(r.gyroX).toFixed(3)}, {Number(r.gyroY).toFixed(3)}, {Number(r.gyroZ).toFixed(3)}
                    </td>
                    <td className="py-2 px-3 text-white font-bold">{Number(r.accelMagnitude).toFixed(3)}g</td>
                    <td className="py-2 px-3 text-emerald-300">{Number(r.temperatureCelsius).toFixed(2)}°C</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => deleteRowMutation.mutate(r.id)}
                        disabled={deleteRowMutation.isPending}
                        className="p-1.5 rounded-lg text-rose-400 hover:text-rose-200 hover:bg-rose-500/20 transition"
                        title="Delete this sample line"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
