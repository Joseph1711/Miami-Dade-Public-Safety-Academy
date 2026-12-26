import { ArrowLeft, Download, Search, ShieldAlert } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { BrandMark, getJurisdictionSeal } from '../components/BrandMark';
import { QrCodePreview } from '../components/QrCodePreview';
import { StatusText } from '../components/StatusText';
import { apiRequest } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { generateCertificatePdf } from '../lib/pdfGenerator';
import type { BrandAsset, CertificateRecord } from '../shared/types';

interface VerifyPageProps {
  certNumber?: string;
  initialQuery?: string;
  brandAssets: BrandAsset[];
  onNavigate: (path: string) => void;
}

export function VerifyPage({ certNumber, initialQuery = '', brandAssets, onNavigate }: VerifyPageProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<CertificateRecord[]>([]);
  const [selected, setSelected] = useState<CertificateRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const runSearch = async (term: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ results: CertificateRecord[] }>(
        `/api/verify${term.trim() ? `?q=${encodeURIComponent(term.trim())}` : ''}`
      );
      setResults(res.results);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to search certificate registry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (certNumber) {
      let active = true;
      setLoading(true);
      setError(null);
      apiRequest<{ certificate: CertificateRecord }>(`/api/verify/${encodeURIComponent(certNumber)}`)
        .then((res) => {
          if (active) setSelected(res.certificate);
        })
        .catch((e) => {
          if (active) {
            setSelected(null);
            setError(e instanceof Error ? e.message : 'Certificate record not found.');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    } else {
      setSelected(null);
      runSearch(initialQuery);
    }
  }, [certNumber, initialQuery]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (/^CERT-\d{4}-[A-Z0-9]{8}$/i.test(trimmed)) {
      onNavigate(`/verify/${encodeURIComponent(trimmed.toUpperCase())}`);
    } else {
      runSearch(trimmed);
    }
  };

  const handleDownloadPdf = async (cert: CertificateRecord) => {
    setDownloading(true);
    try {
      await generateCertificatePdf(cert, {
        origin: window.location.origin,
        brandAssets,
      });
    } finally {
      setDownloading(false);
    }
  };

  if (certNumber) {
    const verifyUrl = `${window.location.origin}/verify/${encodeURIComponent(certNumber.toUpperCase())}`;

    return (
      <div className="max-w-[960px] mx-auto px-6 py-12 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('/verify')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1F3A]"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Public Verification Search
        </button>

        {loading && (
          <div className="bg-white border border-slate-200 rounded-sm p-10 text-sm text-slate-500">
            Verifying credential against academy registry...
          </div>
        )}

        {!loading && error && (
          <div className="bg-white border border-red-200 rounded-sm p-8 space-y-3">
            <div className="flex items-center gap-2 text-red-800 font-semibold">
              <ShieldAlert className="w-5 h-5" />
              <span>Certificate Record Not Found</span>
            </div>
            <p className="text-sm text-slate-600">
              No credential matching <span className="font-mono font-semibold">{certNumber}</span> exists in the MDPSA registry. Verify the Certificate ID and try again.
            </p>
          </div>
        )}

        {!loading && selected && (
          <div className="bg-white border border-slate-200 rounded-sm overflow-hidden">
            {/* Department Color Header */}
            <div
              className="px-8 py-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              style={{ backgroundColor: selected.department_primary_color || '#0B1F3A' }}
            >
              {(() => {
                const jurisdiction = getJurisdictionSeal(selected.department_code);
                const stateUrl = brandAssets.find((a) => a.asset_key === 'state_seal_FL')?.url;
                const cityUrl = brandAssets.find((a) => a.asset_key === jurisdiction.assetKey)?.url;
                const deptUrl =
                  brandAssets.find((a) => a.asset_type === 'department_seal' && a.department_id === selected.department_id)?.url ||
                  brandAssets.find((a) => a.asset_type === 'department_logo' && a.department_id === selected.department_id)?.url;
                return (
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 shrink-0">
                      <BrandMark code="STATE_FL" logoUrl={stateUrl} size={48} alt="State of Florida seal" className="bg-white p-0.5 rounded-full" />
                      <BrandMark code={jurisdiction.code} logoUrl={cityUrl} size={48} alt={`${jurisdiction.label} seal`} className="bg-white p-0.5 rounded-full" />
                      <BrandMark
                        code={selected.department_code || 'MDPSA'}
                        logoUrl={deptUrl}
                        size={48}
                        alt={`${selected.department_name || 'Department'} emblem`}
                        className={`bg-white p-0.5 ${selected.department_code === 'MDFRA' ? 'rounded-sm' : 'rounded-full'}`}
                      />
                    </div>
                    <div>
                      <p className="text-xs tracking-wider text-white/80 uppercase font-medium">
                        State of Florida · {jurisdiction.label} · {selected.department_code || 'MDPSA'}
                      </p>
                      <h1 className="font-serif text-2xl font-semibold text-white">
                        {selected.certification_name} ({selected.certification_abbreviation})
                      </h1>
                      <p className="font-mono text-xs text-white/90 mt-1">
                        ID: {selected.certificate_number}
                      </p>
                    </div>
                  </div>
                );
              })()}
              <button
                type="button"
                disabled={downloading}
                onClick={() => handleDownloadPdf(selected)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-white text-[#0B1F3A] hover:bg-slate-100 rounded-sm whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>{downloading ? 'Generating PDF...' : t('verify.download_pdf')}</span>
              </button>
            </div>

            {/* Roleplay Disclaimer */}
            <div className="px-8 py-2.5 bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold tracking-wide text-red-800">
              {t('disclaimer.banner')} · {t('disclaimer.sub')}
            </div>

            <div className="p-8 grid grid-cols-1 md:grid-cols-12 gap-8">
              <dl className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5 text-sm">
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Certificate Holder</dt>
                  <dd className="text-base font-semibold text-[#0B1F3A] mt-1">{selected.holder_name}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Registry Status</dt>
                  <dd className="mt-1.5">
                    <StatusText status={selected.effective_status} />
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Department</dt>
                  <dd className="text-slate-900 mt-1">{selected.department_name || 'Community-Wide Inter-Agency'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Tier Achieved</dt>
                  <dd className="text-slate-900 mt-1">{selected.tier_name}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Issue Date</dt>
                  <dd className="font-mono tabular-nums text-slate-900 mt-1">
                    {new Date(selected.issued_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Expiration Date</dt>
                  <dd className="font-mono tabular-nums text-slate-900 mt-1">
                    {selected.expires_at
                      ? new Date(selected.expires_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
                      : 'Non-Expiring'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Issuing Authority</dt>
                  <dd className="text-slate-900 mt-1">{selected.issuing_authority}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Authorized Fictional Signatory</dt>
                  <dd className="text-slate-900 mt-1">
                    {selected.authorized_signatory} · <span className="text-slate-600">{selected.signatory_title}</span>
                  </dd>
                </div>
                {selected.status_reason && (
                  <div className="sm:col-span-2 pt-3 border-t border-slate-200">
                    <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Status Note</dt>
                    <dd className="text-slate-700 mt-1">{selected.status_reason}</dd>
                  </div>
                )}
              </dl>

              <div className="md:col-span-4 flex flex-col items-center justify-center border-t md:border-t-0 md:border-l border-slate-200 pt-6 md:pt-0 md:pl-8 gap-3">
                <QrCodePreview url={verifyUrl} size={148} label={`QR code for ${selected.certificate_number}`} />
                <p className="text-[11px] font-mono text-slate-500 text-center break-all">
                  /verify/{selected.certificate_number}
                </p>
              </div>
            </div>

            {selected.events && selected.events.length > 0 && (
              <div className="border-t border-slate-200 px-8 py-6 bg-[#F6F7F9]">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 mb-3">
                  Credential Audit History
                </h2>
                <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-sm">
                  {selected.events.map((ev) => (
                    <div key={ev.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[#0B1F3A]">{ev.event_type}</span>
                        <span className="text-slate-500"> · {ev.actor_name}</span>
                        {ev.reason && <p className="text-slate-600 mt-0.5">{ev.reason}</p>}
                      </div>
                      <span className="font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {new Date(ev.created_at).toLocaleDateString('en-US')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-12 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase">
          {t('verify.kicker')}
        </p>
        <h1 className="font-serif text-3xl lg:text-4xl font-semibold text-[#0B1F3A]">
          {t('verify.title')}
        </h1>
        <p className="text-slate-600 max-w-2xl">
          {t('verify.subtitle')}
        </p>
      </div>

      <form onSubmit={handleSearchSubmit} className="bg-white border border-slate-200 rounded-sm p-5 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search certificate ID, holder name, or abbreviation"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('hero.verify_placeholder')}
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-sm focus:border-[#0B1F3A] focus:outline-none font-mono"
          />
        </div>
        <button
          type="submit"
          className="px-6 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm whitespace-nowrap shrink-0"
        >
          {t('verify.btn')}
        </button>
      </form>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Searching registry...</div>
        ) : results.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-slate-700">
              No certificate records found yet.
            </p>
            <p className="text-xs text-slate-500">
              Once a department supervisor approves a certification request, the issued credential appears here automatically.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Certificate ID</th>
                <th className="py-3 px-4">Holder</th>
                <th className="py-3 px-4">Certification</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Tier</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Record</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {results.map((cert) => (
                <tr key={cert.id} className="hover:bg-slate-50">
                  <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">
                    {cert.certificate_number}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-slate-900">{cert.holder_name}</td>
                  <td className="py-3.5 px-4 text-slate-700">
                    {cert.certification_name} ({cert.certification_abbreviation})
                  </td>
                  <td className="py-3.5 px-4 text-slate-600">{cert.department_code || 'COMM'}</td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">{cert.tier_name}</td>
                  <td className="py-3.5 px-4">
                    <StatusText status={cert.effective_status} />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/verify/${encodeURIComponent(cert.certificate_number)}`)}
                      className="text-xs font-medium text-[#0B1F3A] hover:text-[#9A7726] underline underline-offset-2"
                    >
                      Verify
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
