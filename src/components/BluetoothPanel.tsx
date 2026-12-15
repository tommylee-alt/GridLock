import React, {useState} from 'react';
import {Bluetooth, BluetoothConnected, BluetoothOff, Check, Copy, Info} from 'lucide-react';
import type {ConnectionStatus, Player} from '../types/game';
import {
  isWebBluetoothSupported,
  TTT_BLE_CHAR_UUID,
  TTT_BLE_SERVICE_UUID,
} from '../utils/bluetoothTransport';

interface BluetoothPanelProps {
  connection: ConnectionStatus;
  onConnect: (filterByService: boolean) => Promise<void>;
  onDisconnect: () => void;
  onSelectSymbol: (symbol: Player) => void;
  onSwitchToP2P: () => void;
}

export const BluetoothPanel: React.FC<BluetoothPanelProps> = ({
  connection,
  onConnect,
  onDisconnect,
  onSelectSymbol,
  onSwitchToP2P,
}) => {
  const [showSpec, setShowSpec] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const supported = isWebBluetoothSupported();

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Bluetooth BLE Peer
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
            Pair with a friend&apos;s BLE GATT server (such as nRF Connect on Android) or a BLE Tic-Tac-Toe peripheral.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowSpec((v) => !v)}
          className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Info className="w-3.5 h-3.5" />
          <span>{showSpec ? 'Hide UUIDs' : 'GATT Spec'}</span>
        </button>
      </div>

      {!supported ? (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
          <div className="flex items-center gap-2 font-semibold">
            <BluetoothOff className="w-4 h-4 shrink-0" />
            <span>Web Bluetooth unavailable in this browser</span>
          </div>
          <p className="leading-relaxed">
            Web Bluetooth requires <strong>Google Chrome on Android</strong>, macOS, or Windows over HTTPS. You can still play two-phone offline using Direct Link.
          </p>
          <button
            type="button"
            onClick={onSwitchToP2P}
            className="mt-1 inline-flex items-center min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
          >
            Use Two-Phone Direct Link
          </button>
        </div>
      ) : connection.state === 'connected' ? (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {connection.deviceName || 'Bluetooth Peer'}
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Connected via Web Bluetooth
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDisconnect}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Disconnect
            </button>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-emerald-200/70 dark:border-emerald-800/60">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Your Mark</span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700">
              {(['X', 'O'] as const).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => onSelectSymbol(sym)}
                  className={`min-w-[40px] min-h-[32px] px-3 rounded-md text-xs font-bold transition cursor-pointer ${
                    connection.localSymbol === sym
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              disabled={connection.state === 'connecting'}
              onClick={() => onConnect(true)}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition whitespace-nowrap cursor-pointer"
            >
              <Bluetooth className="w-4 h-4 shrink-0" />
              <span>{connection.state === 'connecting' ? 'Pairing...' : 'Scan Game Devices'}</span>
            </button>

            <button
              type="button"
              disabled={connection.state === 'connecting'}
              onClick={() => onConnect(false)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition whitespace-nowrap cursor-pointer"
            >
              <BluetoothConnected className="w-4 h-4 shrink-0" />
              <span>All BLE</span>
            </button>
          </div>

          {connection.state === 'error' && connection.errorMessage && (
            <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
              {connection.errorMessage}
            </p>
          )}
        </div>
      )}

      {showSpec && (
        <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 text-xs">
          <p className="font-semibold text-slate-900 dark:text-white">
            BLE GATT Service Protocol
          </p>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Service UUID</span>
              <button
                type="button"
                onClick={() => handleCopy('svc', TTT_BLE_SERVICE_UUID)}
                className="font-mono-tabular text-[11px] text-slate-800 dark:text-slate-200 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span className="truncate max-w-[180px]">{TTT_BLE_SERVICE_UUID}</span>
                {copiedId === 'svc' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Move Char UUID</span>
              <button
                type="button"
                onClick={() => handleCopy('chr', TTT_BLE_CHAR_UUID)}
                className="font-mono-tabular text-[11px] text-slate-800 dark:text-slate-200 flex items-center gap-1 hover:underline cursor-pointer"
              >
                <span className="truncate max-w-[180px]">{TTT_BLE_CHAR_UUID}</span>
                {copiedId === 'chr' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Properties: Write + Notify. UTF-8 packets: <code className="font-mono-tabular">M:4:O</code> (cell 0–8) or <code className="font-mono-tabular">R:C</code> (new round). Note: Standard web browsers act as BLE Central only; to link two phones directly without a GATT server app, use{' '}
            <button
              type="button"
              onClick={onSwitchToP2P}
              className="underline font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Two-Phone Direct Link
            </button>
            .
          </p>
        </div>
      )}
    </div>
  );
};
