import { Trash2, Upload } from 'lucide-react';
import { ChangeEvent, FormEvent, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { BrandAsset, Department } from '../shared/types';

interface AssetManagerPanelProps {
  assets: BrandAsset[];
  departments: Department[];
  onChanged: () => Promise<void>;
}

const ASSET_TYPES = [
  { value: 'academy_logo', label: 'Academy Logo' },
  { value: 'department_logo', label: 'Department Logo' },
  { value: 'department_seal', label: 'Department Seal' },
  { value: 'certificate_background', label: 'Certificate Background' },
  { value: 'watermark', label: 'Watermark' },
  { value: 'authorized_signature', label: 'Authorized Signature' },
  { value: 'instructor_signature', label: 'Instructor Signature' },
];

export function AssetManagerPanel({ assets, departments, onChanged }: AssetManagerPanelProps) {
  const [assetType, setAssetType] = useState('department_logo');
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? '');
  const [label, setLabel] = useState('');
  const [assetKey, setAssetKey] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    setFile(picked);
    setError(null);
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Select a PNG, WebP, or SVG image file to upload.');
      return;
    }
    if (!['image/png', 'image/webp', 'image/svg+xml'].includes(file.type)) {
      setError('Only PNG, WebP, and SVG files are permitted.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Maximum file size is 2 MB.');
      return;
    }

    setUploading(true);
    setError(null);
    setStatus(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });

      const key =
        assetKey.trim() ||
        `${assetType}_${departmentId || 'academy'}`.replace(/[^a-zA-Z0-9_-]/g, '_');

      await apiRequest('/api/assets', {
        method: 'POST',
        body: {
          asset_key: key,
          asset_type: assetType,
          department_id: assetType.startsWith('department_') ? departmentId || null : null,
          label: label.trim() || file.name,
          file_name: file.name,
          content_type: file.type,
          data_base64: dataUrl,
        },
      });
      setStatus(`Uploaded "${file.name}" to R2 storage.`);
      setLabel('');
      setAssetKey('');
      setFile(null);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/assets/id/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Brand Asset &amp; Emblem Management</h2>
        <p className="text-sm text-slate-600 mt-1">
          Upload PNG, WebP, or SVG logos, seals, certificate backgrounds, watermarks, and fictional authorized signatures to R2 object storage.
        </p>
        <p className="text-xs text-slate-500 mt-2">
          To replace the default civic seals on certificates, set type to <strong className="text-slate-700">Department Seal</strong> and use key{' '}
          <code className="font-mono text-[#0B1F3A]">state_seal_FL</code>,{' '}
          <code className="font-mono text-[#0B1F3A]">city_seal_MIAMIDADE</code>,{' '}
          <code className="font-mono text-[#0B1F3A]">city_seal_MIAMI</code>, or{' '}
          <code className="font-mono text-[#0B1F3A]">city_seal_MIAMI_BEACH</code>.
        </p>
      </div>

      <form onSubmit={handleUpload} className="bg-white border border-slate-200 rounded-sm p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Asset Type</label>
            <select
              value={assetType}
              onChange={(e) => setAssetType(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white"
            >
              {ASSET_TYPES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </div>
          {assetType.startsWith('department_') && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <select
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.code} — {d.short_name}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Display Label</label>
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. MDSO Vector Seal"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Asset Key (Optional)</label>
            <input
              type="text"
              value={assetKey}
              onChange={(e) => setAssetKey(e.target.value)}
              placeholder="auto-generated"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm font-mono"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 pt-1">
          <input
            type="file"
            accept="image/png,image/webp,image/svg+xml"
            onChange={handleFileChange}
            className="text-sm text-slate-700 file:mr-4 file:py-2 file:px-4 file:rounded-sm file:border file:border-slate-300 file:text-xs file:font-medium file:bg-[#F6F7F9] file:text-[#0B1F3A] hover:file:bg-slate-200"
          />
          <button
            type="submit"
            disabled={uploading}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm disabled:opacity-60 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'Uploading...' : 'Upload Asset'}</span>
          </button>
        </div>

        {error && <p className="text-xs text-red-700">{error}</p>}
        {status && <p className="text-xs text-emerald-800">{status}</p>}
      </form>

      <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
        {assets.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            No custom assets uploaded yet. Default academy and department emblems are active on all pages and generated PDFs.
          </p>
        ) : (
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Preview</th>
                <th className="py-3 px-4">Label &amp; Key</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {assets.map((asset) => (
                <tr key={asset.id}>
                  <td className="py-3 px-4">
                    <img
                      src={asset.url}
                      alt={asset.label}
                      className="w-10 h-10 object-contain border border-slate-200 bg-white p-0.5 rounded-sm"
                    />
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-slate-900">{asset.label}</p>
                    <p className="font-mono text-xs text-slate-500">{asset.asset_key}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{asset.asset_type.replace(/_/g, ' ')}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-600">{asset.content_type}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(asset.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
