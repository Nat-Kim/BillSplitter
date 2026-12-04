import { useEffect, useRef, useState } from 'react';
import { shrinkPhoto } from '../lib/image';
import { formatCents } from '../lib/money';
import { requestScan, ScanFailure, scanFailureMessage } from '../lib/scanApi';
import type { ScanResult, ScanWarning, TotalCheck } from '../state/scan';
import { PRIVACY_HREF } from '../useRoute';
import { Icon } from './Icon';

type Status = { kind: 'idle' } | { kind: 'reading' } | { kind: 'error'; message: string };

/**
 * "Scan a receipt": pick or take a photo, shrink it, send it to the scanner, hand back the result.
 * Prominent while the bill is empty; a small link once it has items.
 */
export function ScanReceipt({ hasItems, onScanned }: { hasItems: boolean; onScanned: (result: ScanResult) => void }) {
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  const scan = async (file: File) => {
    if (hasItems && !window.confirm('Replace the items on this bill with the scanned receipt?')) return;
    if (!navigator.onLine) return setStatus({ kind: 'error', message: scanFailureMessage('offline') });

    const controller = new AbortController();
    request.current = controller;
    setStatus({ kind: 'reading' });
    try {
      let upload;
      try {
        upload = await shrinkPhoto(file);
      } catch {
        return setStatus({ kind: 'error', message: "Couldn't open that photo. Try a JPEG or PNG." });
      }
      const result = await requestScan(upload, controller.signal);
      setStatus({ kind: 'idle' });
      onScanned(result);
    } catch (error) {
      if (controller.signal.aborted) return setStatus({ kind: 'idle' });
      const reason = error instanceof ScanFailure ? error.reason : 'failed';
      setStatus({ kind: 'error', message: scanFailureMessage(reason) });
    } finally {
      if (request.current === controller) request.current = null;
    }
  };

  if (status.kind === 'reading') {
    return (
      <div className="scan scan--reading" role="status">
        <span className="scan__printing" aria-hidden="true" />
        <span className="scan__reading-text">Reading your receipt…</span>
        <button type="button" className="text-btn text-btn--muted" onClick={() => request.current?.abort()}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <div className={`scan ${hasItems ? 'scan--compact' : ''}`}>
      {/* No `capture` attribute: phones then offer both the camera and the photo library. */}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ''; // so picking the same photo again still fires
          if (file) void scan(file);
        }}
      />
      <button
        type="button"
        className={hasItems ? 'text-btn' : 'btn btn--secondary scan__btn'}
        onClick={() => input.current?.click()}
      >
        <Icon name="camera" /> {hasItems ? 'Scan a receipt instead' : 'Scan a receipt'}
      </button>
      {!hasItems && (
        <p className="scan__note">
          Take a photo and we'll fill in the items for you to check. Your photo is sent to our AI provider to read
          it. <a href={PRIVACY_HREF}>Privacy</a>
        </p>
      )}
      {status.kind === 'error' && (
        <p className="check check--warn" role="alert">
          <Icon name="alert" size={16} /> {status.message}
        </p>
      )}
    </div>
  );
}

const WARNING_TEXT: Record<ScanWarning, string> = {
  'no-items': 'No items found. Add them by hand, or try another photo.',
  'unreadable-tax': "Couldn't read the tax. Enter it from the receipt.",
  'unreadable-service': "Couldn't read the service charge. Enter it from the receipt.",
  'unreadable-discount': "Couldn't read the discount. Enter it from the receipt.",
  'unreadable-tip': "Couldn't read the tip written on the receipt. You can set it in step 3.",
};

/** Shown after a scan: what was found, whether it adds up to the printed total, and anything to fix. */
export function ScanNotice(props: {
  itemCount: number;
  totalCheck: TotalCheck | null;
  warnings: ScanWarning[];
  tipFromReceipt: number | null;
  onDismiss: () => void;
}) {
  const { itemCount, totalCheck, warnings, tipFromReceipt, onDismiss } = props;
  return (
    <div className="scan-notice" role="status">
      <div className="scan-notice__head">
        <p className="scan-notice__title">
          {itemCount > 0 && `Scanned ${itemCount === 1 ? '1 item' : `${itemCount} items`}. `}
          Check them against your receipt.
        </p>
        <button type="button" className="icon-btn" aria-label="Dismiss" onClick={onDismiss}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {totalCheck &&
        (totalCheck.matches ? (
          <p className="check check--ok">
            <Icon name="check" size={16} /> Adds up to the receipt total, {formatCents(totalCheck.printed)}.
          </p>
        ) : (
          <p className="check check--warn">
            <Icon name="alert" size={16} /> Adds up to {formatCents(totalCheck.scanned)}, but the receipt total is{' '}
            {formatCents(totalCheck.printed)}. Look for a misread price.
          </p>
        ))}
      {tipFromReceipt !== null && (
        <p className="check check--ok">
          <Icon name="check" size={16} /> Tip of {formatCents(tipFromReceipt)} from the receipt is set for step 3.
        </p>
      )}
      {warnings.map((w) => (
        <p key={w} className="check check--warn">
          <Icon name="alert" size={16} /> {WARNING_TEXT[w]}
        </p>
      ))}
    </div>
  );
}
