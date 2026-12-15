import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  Check,
  Copy,
  Info,
  Radio,
  RefreshCw,
  Search,
  Settings2,
} from 'lucide-react';
import type {ConnectionStatus, Player} from '../types/game';
import {
  ensureNativeBluetoothPermissions,
  getNativeBluetoothStatus,
  isBluetoothSerialSupported,
  isNativeBluetoothAvailable,
  isWebBluetoothSupported,
  listNativePairedDevices,
  makeDeviceBluetoothDiscoverable,
  openDeviceBluetoothSettings,
  startNativeDeviceScan,
  TTT_BLE_CHAR_UUID,
  TTT_BLE_SERVICE_UUID,
  type NativeBluetoothDeviceInfo,
} from '../utils/bluetoothTransport';

interface BluetoothPanelProps {
  connection: ConnectionStatus;
  isHostingNative: boolean;
  onHostNative: () => Promise<void>;
  onCancelHostNative: () => void;
  onConnectNativeDevice: (address: string) => Promise<void>;
  onConnectSerialBluetooth: () => Promise<void>;
  onConnectBle: (filterByService: boolean) => Promise<void>;
  onDisconnect: () => void;
  onSelectSymbol: (symbol: Player) => void;
  onSwitchToP2P: () => void;
}

export const BluetoothPanel: React.FC<BluetoothPanelProps> = ({
  connection,
  isHostingNative,
  onHostNative,
  onCancelHostNative,
  onConnectNativeDevice,
  onConnectSerialBluetooth,
  onConnectBle,
  onDisconnect,
  onSelectSymbol,
  onSwitchToP2P,
}) => {
  const nativeAvailable = isNativeBluetoothAvailable();
  const serialSupported = isBluetoothSerialSupported();
  const bleSupported = isWebBluetoothSupported();

  const [nativeRole, setNativeRole] = useState<'host' | 'join'>('host');
  const [nativeState, setNativeState] = useState<{
    enabled: boolean;
    hasPermissions: boolean;
    deviceName: string;
  } | null>(null);
  const [pairedDevices, setPairedDevices] = useState<NativeBluetoothDeviceInfo[]>([]);
  const [discoveredDevices, setDiscoveredDevices] = useState<NativeBluetoothDeviceInfo[]>([]);
  const [loadingPaired, setLoadingPaired] = useState(false);
  const [scanningNearby, setScanningNearby] = useState(false);
  const [nativeWarning, setNativeWarning] = useState<string | null>(null);
  const stopScanRef = useRef<(() => Promise<void>) | null>(null);

  const [showBleFallback, setShowBleFallback] = useState(false);
  const [showSpec, setShowSpec] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadNativeInfo = useCallback(async () => {
    if (!nativeAvailable) return;
    setLoadingPaired(true);
    setNativeWarning(null);
    try {
      const status = await getNativeBluetoothStatus();
      setNativeState({
        enabled: status.enabled,
        hasPermissions: status.hasPermissions,
        deviceName: status.deviceName,
      });
      if (!status.enabled) {
        setPairedDevices([]);
        setNativeWarning('Device Bluetooth is turned off. Enable Bluetooth in your phone settings.');
        return;
      }
      const list = await listNativePairedDevices();
      setPairedDevices(list);
    } catch (err) {
      setNativeWarning(err instanceof Error ? err.message : 'Unable to read paired Bluetooth devices.');
    } finally {
      setLoadingPaired(false);
    }
  }, [nativeAvailable]);

  useEffect(() => {
    if (nativeAvailable && connection.state === 'disconnected') {
      void loadNativeInfo();
    }
    return () => {
      if (stopScanRef.current) {
        void stopScanRef.current();
        stopScanRef.current = null;
      }
    };
  }, [nativeAvailable, connection.state, loadNativeInfo]);

  const handleToggleNearbyScan = async () => {
    if (scanningNearby && stopScanRef.current) {
      await stopScanRef.current();
      stopScanRef.current = null;
      setScanningNearby(false);
      return;
    }

    setNativeWarning(null);
    setDiscoveredDevices([]);
    setScanningNearby(true);
    try {
      const stopFn = await startNativeDeviceScan({
        onDeviceFound: (device) => {
          setDiscoveredDevices((prev) => {
            if (prev.some((d) => d.address === device.address)) return prev;
            return [...prev, device];
          });
        },
        onFinished: () => {
          setScanningNearby(false);
          stopScanRef.current = null;
        },
      });
      stopScanRef.current = stopFn;
    } catch (err) {
      setScanningNearby(false);
      setNativeWarning(err instanceof Error ? err.message : 'Could not scan nearby devices.');
    }
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (connection.state === 'connected') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {connection.deviceName || 'Bluetooth Peer'}
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  {connection.transportLabel || 'Connected via Bluetooth'}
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
      </div>
    );
  }

  // Path 1: Native Device Bluetooth inside Android APK (Classic SPP + System Paired Devices)
  if (nativeAvailable) {
    const mergedDevices = [...pairedDevices];
    for (const dev of discoveredDevices) {
      if (!mergedDevices.some((p) => p.address === dev.address)) {
        mergedDevices.push(dev);
      }
    }

    return (
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Device Bluetooth
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
              Uses your phone&apos;s built-in Classic Bluetooth. Pair once in system settings, then host or join offline.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void openDeviceBluetoothSettings()}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>BT Settings</span>
          </button>
        </div>

        {nativeState && !nativeState.hasPermissions && (
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
            <span>Bluetooth permission needed to see paired devices.</span>
            <button
              type="button"
              onClick={async () => {
                await ensureNativeBluetoothPermissions();
                await loadNativeInfo();
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-semibold whitespace-nowrap cursor-pointer"
            >
              Allow
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => setNativeRole('host')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
              nativeRole === 'host'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            1. Host Match (X)
          </button>
          <button
            type="button"
            onClick={() => {
              setNativeRole('join');
              void loadNativeInfo();
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition cursor-pointer ${
              nativeRole === 'join'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            2. Join Paired (O)
          </button>
        </div>

        {nativeRole === 'host' ? (
          <div className="space-y-3">
            {isHostingNative ? (
              <div className="rounded-xl border border-sky-300 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/30 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      Listening on {nativeState?.deviceName || 'this device'}
                    </p>
                    <p className="text-xs text-sky-700 dark:text-sky-300 mt-0.5">
                      Ask your friend to select this device under Join Paired.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onCancelHostNative}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onHostNative}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer"
              >
                <Radio className="w-4 h-4 shrink-0" />
                <span>Host Bluetooth Match</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void makeDeviceBluetoothDiscoverable()}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Make Phone Discoverable (3 min)
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loadingPaired}
                onClick={() => void loadNativeInfo()}
                className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPaired ? 'animate-spin' : ''}`} />
                <span>Refresh Paired</span>
              </button>
              <button
                type="button"
                onClick={() => void handleToggleNearbyScan()}
                className={`flex-1 min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  scanningNearby
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Search className="w-3.5 h-3.5" />
                <span>{scanningNearby ? 'Stop Scan' : 'Scan Nearby'}</span>
              </button>
            </div>

            {mergedDevices.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3.5 text-xs text-slate-600 dark:text-slate-400 space-y-2">
                <p>No paired Bluetooth devices found yet.</p>
                <p>Tap <strong>BT Settings</strong> above to pair your friend&apos;s phone or PC using Android Bluetooth, then tap <strong>Refresh Paired</strong>.</p>
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {mergedDevices.map((dev) => (
                  <div
                    key={dev.address}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {dev.name}
                      </p>
                      <p className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                        {dev.address} · {dev.bonded ? 'Paired' : 'Nearby'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={connection.state === 'connecting'}
                      onClick={() => void onConnectNativeDevice(dev.address)}
                      className="min-h-[34px] px-3 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      {connection.state === 'connecting' ? 'Connecting...' : 'Connect'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {(nativeWarning || (connection.state === 'error' && connection.errorMessage)) && (
          <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
            {connection.errorMessage || nativeWarning}
          </p>
        )}
      </div>
    );
  }

  // Path 2: Web Browser (Desktop System Bluetooth Serial SPP + Browser BLE Fallback)
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Device Bluetooth
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
            {serialSupported
              ? 'Connect to a device paired in your computer’s Bluetooth settings (Classic SPP), or use the Android APK for phone-to-phone Bluetooth.'
              : 'Web browsers cannot access your phone’s built-in Classic Bluetooth directly. Install the Android APK for native Bluetooth, or use Direct Link.'}
          </p>
        </div>
        {bleSupported && (
          <button
            type="button"
            onClick={() => setShowSpec((v) => !v)}
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            <span>{showSpec ? 'Hide UUIDs' : 'GATT Spec'}</span>
          </button>
        )}
      </div>

      {serialSupported && (
        <div className="space-y-2.5">
          <button
            type="button"
            disabled={connection.state === 'connecting'}
            onClick={onConnectSerialBluetooth}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 transition cursor-pointer"
          >
            <Bluetooth className="w-4 h-4 shrink-0" />
            <span>
              {connection.state === 'connecting' ? 'Connecting...' : 'Connect Paired Bluetooth Device'}
            </span>
          </button>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Pair the phone or PC in Windows/macOS/Linux system Bluetooth settings first, then pick its Bluetooth SPP port here.
          </p>
        </div>
      )}

      {!serialSupported && !bleSupported && (
        <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 space-y-2.5">
          <div className="flex items-center gap-2 font-semibold">
            <BluetoothOff className="w-4 h-4 shrink-0" />
            <span>Built-in device Bluetooth requires the Android APK or Desktop Chrome/Edge</span>
          </div>
          <p className="leading-relaxed">
            For instant offline two-device play right in this browser without installing the APK, use <strong>Two-Device Direct Link</strong>.
          </p>
          <button
            type="button"
            onClick={onSwitchToP2P}
            className="inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
          >
            Use Two-Device Direct Link
          </button>
        </div>
      )}

      {bleSupported && (
        <div className="space-y-2.5 border-t border-slate-200/80 dark:border-slate-800 pt-3">
          {serialSupported ? (
            <button
              type="button"
              onClick={() => setShowBleFallback((v) => !v)}
              className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
            >
              {showBleFallback ? 'Hide Browser BLE GATT options' : 'Use Browser BLE GATT (for BLE peripherals)'}
            </button>
          ) : null}

          {(!serialSupported || showBleFallback) && (
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={connection.state === 'connecting'}
                onClick={() => onConnectBle(true)}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition whitespace-nowrap cursor-pointer"
              >
                <Bluetooth className="w-4 h-4 shrink-0" />
                <span>{connection.state === 'connecting' ? 'Pairing...' : 'Scan BLE Game Devices'}</span>
              </button>

              <button
                type="button"
                disabled={connection.state === 'connecting'}
                onClick={() => onConnectBle(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 transition whitespace-nowrap cursor-pointer"
              >
                <BluetoothConnected className="w-4 h-4 shrink-0" />
                <span>All BLE</span>
              </button>
            </div>
          )}
        </div>
      )}

      {connection.state === 'error' && connection.errorMessage && (
        <p className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
          {connection.errorMessage}
        </p>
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
            Classic SPP (Android APK &amp; Desktop Serial) uses standard UUID <code className="font-mono-tabular">00001101-0000-1000-8000-00805F9B34FB</code> with newline-delimited <code className="font-mono-tabular">M:4:O</code> / <code className="font-mono-tabular">R:C</code> packets.
          </p>
        </div>
      )}
    </div>
  );
};
