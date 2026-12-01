import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import SectionCard from '../../../components/SectionCard';
import {
  listGatewaySettlements,
  rupees,
  uploadGatewaySettlement,
  type GatewayReport,
} from '../../../services/audit-core/uc03BankStatements';

function day(value: string): string {
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(new Date(`${value}T00:00:00`));
}

/**
 * PhonePe settlement reports (product owner 1 Dec 2026). A receipt paid by PhonePe / QR does not come
 * into the bank as a credit of its own but inside the day's settlement; the report names the payment
 * and the settlement, the bank statement carries the settlement. With both on file the receipt is
 * found in the bank.
 */
export default function GatewaySettlementsCard({ tenantId, accessToken, dealers, dealerId, onError }: {
  tenantId?: string;
  accessToken?: string;
  dealers: { dealerId: string; dealerName: string }[];
  dealerId: string;
  onError: (message: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dealer, setDealer] = useState(dealerId || (dealers.length === 1 ? dealers[0].dealerId : ''));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const reports = useQuery({
    queryKey: ['gateway-settlements', tenantId],
    queryFn: () => listGatewaySettlements(tenantId!, accessToken),
    enabled: Boolean(tenantId && accessToken),
  });
  const shown = (reports.data?.reports ?? []).filter((r) => !dealerId || r.dealerId === dealerId);

  const upload = async () => {
    if (!file || !dealer) return;
    setBusy(true);
    setMessage(null);
    onError(null);
    try {
      const r: GatewayReport = await uploadGatewaySettlement(tenantId!, { file, dealerId: dealer }, accessToken);
      setMessage(`${r.payments} payments (${r.newPayments} new) · ${day(r.from)} to ${day(r.to)} · ${r.settlementsOnStatement} of ${r.settlements} settlements on a bank statement on file · checking the receipts now; the figures update in a minute or two`);
      for (const wait of [45_000, 120_000]) {
        window.setTimeout(() => { void queryClient.invalidateQueries({ queryKey: ['bank-statements', tenantId] }); void queryClient.invalidateQueries({ queryKey: ['gateway-settlements', tenantId] }); }, wait);
      }
      setFile(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['gateway-settlements', tenantId] }),
        queryClient.invalidateQueries({ queryKey: ['bank-statements', tenantId] }),
        queryClient.invalidateQueries({ queryKey: ['bank-statement', tenantId] }),
        queryClient.invalidateQueries({ queryKey: ['bank-matched', tenantId] }),
        queryClient.invalidateQueries({ queryKey: ['bank-accounts', tenantId] }),
      ]);
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : 'The report could not be uploaded.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SectionCard>
      <div className="p2w-card__title">
        <h3>PhonePe settlement reports</h3>
        <p className="p2w-muted">
          The settlement report downloaded from the PhonePe business account (CSV or Excel), as it is. A receipt paid by PhonePe
          or QR is found in the bank when its payment is in the report and the report's settlement is on an uploaded bank
          statement. Upload the bank statements of the same days too. The same payments uploaded again are kept once.
        </p>
      </div>
      <div className="p2du-toolbar">
        <select aria-label="Dealership" value={dealer} disabled={busy} onChange={(e) => setDealer(e.target.value)}>
          <option value="">Dealership…</option>
          {dealers.map((x) => <option key={x.dealerId} value={x.dealerId}>{x.dealerName}</option>)}
        </select>
        <button type="button" className="p2w-button" disabled={busy} onClick={() => input.current?.click()}>
          {file ? file.name : 'Choose report…'}
        </button>
        <input ref={input} type="file" accept=".csv,.xlsx,.xls" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ''; }} />
        <button type="button" className="p2w-button p2w-button--primary" disabled={busy || !file || !dealer} onClick={() => void upload()}>
          {busy ? 'Reading and checking…' : 'Upload report'}
        </button>
      </div>
      {message ? <p className="p2w-muted" role="status">{message}</p> : null}
      {shown.length ? (
        <div className="p2du-scroll">
          <table className="p2du-table">
            <thead>
              <tr>
                <th>Dealership</th><th>Payments of</th><th className="num">Payments</th><th className="num">Amount</th>
                <th className="num">Settlements on a statement</th><th>Uploaded</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.reportId}>
                  <td>{r.dealerName}</td>
                  <td>{day(r.from)} – {day(r.to)}</td>
                  <td className="num">{r.payments}{r.newPayments < r.payments ? <span className="p2w-muted"> ({r.newPayments} new)</span> : null}</td>
                  <td className="num">{rupees(r.paymentTotal)}</td>
                  <td className="num">
                    {r.settlementsOnStatement === r.settlements
                      ? <span className="p2du-tag p2du-tag--ok">{r.settlementsOnStatement} of {r.settlements}</span>
                      : <span className="p2du-tag p2du-tag--warn" title="Upload the bank statement of these days to find these settlements">{r.settlementsOnStatement} of {r.settlements}</span>}
                  </td>
                  <td>{r.uploadedByName ?? '—'} · {new Date(r.uploadedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </SectionCard>
  );
}
