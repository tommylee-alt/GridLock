package com.gridlockxo.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "NativeBluetooth",
    permissions = {
        @Permission(
            alias = "bluetoothConnect",
            strings = { Manifest.permission.BLUETOOTH_CONNECT }
        ),
        @Permission(
            alias = "bluetoothScan",
            strings = { Manifest.permission.BLUETOOTH_SCAN }
        ),
        @Permission(
            alias = "bluetoothAdvertise",
            strings = { Manifest.permission.BLUETOOTH_ADVERTISE }
        ),
        @Permission(
            alias = "location",
            strings = { Manifest.permission.ACCESS_FINE_LOCATION }
        )
    }
)
public class NativeBluetoothPlugin extends Plugin {
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final String SERVICE_NAME = "GridlockXO";

    private final ExecutorService socketExecutor = Executors.newCachedThreadPool();
    private final ExecutorService writerExecutor = Executors.newSingleThreadExecutor();

    private volatile BluetoothServerSocket serverSocket;
    private volatile BluetoothSocket activeSocket;
    private volatile boolean manualDisconnect = false;

    private BroadcastReceiver discoveryReceiver;
    private boolean discoveryRegistered = false;
    private final Set<String> discoveredAddresses = new HashSet<>();

    private BluetoothAdapter getAdapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        if (manager != null && manager.getAdapter() != null) {
            return manager.getAdapter();
        }
        return BluetoothAdapter.getDefaultAdapter();
    }

    private boolean hasBluetoothPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_SCAN) == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private String safeDeviceName(BluetoothDevice device) {
        try {
            String name = device.getName();
            if (name != null && !name.trim().isEmpty()) {
                return name.trim();
            }
        } catch (SecurityException ignored) {
        }
        return device.getAddress();
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void isAvailable(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        JSObject ret = new JSObject();
        ret.put("supported", adapter != null);
        ret.put("enabled", adapter != null && adapter.isEnabled());
        ret.put("hasPermissions", hasBluetoothPermissions());
        String localName = "Android Device";
        if (adapter != null && (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || hasBluetoothPermissions())) {
            try {
                if (adapter.getName() != null && !adapter.getName().trim().isEmpty()) {
                    localName = adapter.getName().trim();
                }
            } catch (SecurityException ignored) {
            }
        }
        ret.put("deviceName", localName);
        call.resolve(ret);
    }

    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        if (hasBluetoothPermissions()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            requestPermissionForAliases(
                new String[] { "bluetoothConnect", "bluetoothScan", "bluetoothAdvertise" },
                call,
                "bluetoothPermsCallback"
            );
        } else {
            requestPermissionForAlias("location", call, "bluetoothPermsCallback");
        }
    }

    @PermissionCallback
    private void bluetoothPermsCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasBluetoothPermissions());
        call.resolve(ret);
    }

    @PluginMethod
    public void openBluetoothSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_BLUETOOTH_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            call.reject("Unable to open device Bluetooth settings.", ex);
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void makeDiscoverable(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermissions()) {
            call.reject("Bluetooth permission is required first.");
            return;
        }
        if (getActivity() == null) {
            call.reject("Activity unavailable.");
            return;
        }
        try {
            Intent intent = new Intent(BluetoothAdapter.ACTION_REQUEST_DISCOVERABLE);
            intent.putExtra(BluetoothAdapter.EXTRA_DISCOVERABLE_DURATION, 180);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            call.reject("Unable to request Bluetooth discoverability.", ex);
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void getPairedDevices(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device.");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermissions()) {
            call.reject("Bluetooth permission is required.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }

        JSArray devices = new JSArray();
        try {
            Set<BluetoothDevice> bonded = adapter.getBondedDevices();
            if (bonded != null) {
                for (BluetoothDevice device : bonded) {
                    JSObject item = new JSObject();
                    item.put("name", safeDeviceName(device));
                    item.put("address", device.getAddress());
                    item.put("bonded", true);
                    devices.put(item);
                }
            }
        } catch (SecurityException ex) {
            call.reject("Bluetooth permission denied.", ex);
            return;
        }

        JSObject ret = new JSObject();
        ret.put("devices", devices);
        call.resolve(ret);
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void startDiscovery(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device.");
            return;
        }
        if (!hasBluetoothPermissions()) {
            call.reject("Bluetooth and location permissions are required to scan nearby devices.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }

        registerDiscoveryReceiver();
        discoveredAddresses.clear();

        try {
            if (adapter.isDiscovering()) {
                adapter.cancelDiscovery();
            }
            boolean started = adapter.startDiscovery();
            JSObject ret = new JSObject();
            ret.put("started", started);
            call.resolve(ret);
        } catch (SecurityException ex) {
            call.reject("Permission denied starting Bluetooth discovery.", ex);
        }
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void stopDiscovery(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter != null && hasBluetoothPermissions()) {
            try {
                if (adapter.isDiscovering()) {
                    adapter.cancelDiscovery();
                }
            } catch (SecurityException ignored) {
            }
        }
        call.resolve();
    }

    private void registerDiscoveryReceiver() {
        if (discoveryRegistered) return;

        discoveryReceiver = new BroadcastReceiver() {
            @Override
            @SuppressLint("MissingPermission")
            public void onReceive(Context context, Intent intent) {
                String action = intent.getAction();
                if (BluetoothDevice.ACTION_FOUND.equals(action)) {
                    BluetoothDevice device = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                        ? intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice.class)
                        : intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
                    if (device == null) return;
                    String addr = device.getAddress();
                    if (addr == null || discoveredAddresses.contains(addr)) return;
                    discoveredAddresses.add(addr);

                    JSObject payload = new JSObject();
                    payload.put("name", safeDeviceName(device));
                    payload.put("address", addr);
                    boolean bonded = false;
                    try {
                        bonded = device.getBondState() == BluetoothDevice.BOND_BONDED;
                    } catch (SecurityException ignored) {
                    }
                    payload.put("bonded", bonded);
                    notifyListeners("deviceFound", payload);
                } else if (BluetoothAdapter.ACTION_DISCOVERY_FINISHED.equals(action)) {
                    notifyListeners("discoveryFinished", new JSObject());
                }
            }
        };

        IntentFilter filter = new IntentFilter();
        filter.addAction(BluetoothDevice.ACTION_FOUND);
        filter.addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED);
        ContextCompat.registerReceiver(getContext(), discoveryReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
        discoveryRegistered = true;
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void hostMatch(PluginCall call) {
        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device.");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermissions()) {
            call.reject("Bluetooth permission is required.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }

        closeSocketsQuietly(false);
        manualDisconnect = false;

        socketExecutor.execute(() -> {
            BluetoothServerSocket srv = null;
            try {
                if (adapter.isDiscovering()) {
                    adapter.cancelDiscovery();
                }
                srv = adapter.listenUsingRfcommWithServiceRecord(SERVICE_NAME, SPP_UUID);
                serverSocket = srv;

                JSObject listeningPayload = new JSObject();
                listeningPayload.put("listening", true);
                notifyListeners("listening", listeningPayload);
                call.resolve(listeningPayload);

                BluetoothSocket accepted = srv.accept();
                closeServerSocketQuietly();

                if (accepted != null) {
                    activeSocket = accepted;
                    BluetoothDevice remote = accepted.getRemoteDevice();
                    JSObject connPayload = new JSObject();
                    connPayload.put("deviceName", safeDeviceName(remote));
                    connPayload.put("address", remote.getAddress());
                    connPayload.put("role", "host");
                    notifyListeners("connected", connPayload);
                    startReaderLoop(accepted);
                }
            } catch (IOException | SecurityException ex) {
                closeServerSocketQuietly();
                if (!manualDisconnect) {
                    JSObject errPayload = new JSObject();
                    errPayload.put("message", "Bluetooth host stopped or could not accept connection.");
                    notifyListeners("connectionError", errPayload);
                }
            }
        });
    }

    @PluginMethod
    @SuppressLint("MissingPermission")
    public void connectToDevice(PluginCall call) {
        String address = call.getString("address");
        if (address == null || address.trim().isEmpty()) {
            call.reject("Device address is required.");
            return;
        }

        BluetoothAdapter adapter = getAdapter();
        if (adapter == null) {
            call.reject("Bluetooth is not available on this device.");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !hasBluetoothPermissions()) {
            call.reject("Bluetooth permission is required.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Please turn on device Bluetooth first.");
            return;
        }

        closeSocketsQuietly(false);
        manualDisconnect = false;

        socketExecutor.execute(() -> {
            BluetoothSocket sock = null;
            try {
                if (adapter.isDiscovering()) {
                    adapter.cancelDiscovery();
                }
                BluetoothDevice device = adapter.getRemoteDevice(address.trim());
                sock = device.createRfcommSocketToServiceRecord(SPP_UUID);
                try {
                    sock.connect();
                } catch (IOException primaryEx) {
                    try {
                        sock.close();
                    } catch (IOException ignored) {
                    }
                    // Fallback RFCOMM channel 1 for Android vendor quirks
                    sock = (BluetoothSocket) device
                        .getClass()
                        .getMethod("createRfcommSocket", int.class)
                        .invoke(device, 1);
                    sock.connect();
                }

                activeSocket = sock;
                JSObject connPayload = new JSObject();
                connPayload.put("deviceName", safeDeviceName(device));
                connPayload.put("address", device.getAddress());
                connPayload.put("role", "client");
                notifyListeners("connected", connPayload);
                call.resolve(connPayload);

                startReaderLoop(sock);
            } catch (Exception ex) {
                if (sock != null) {
                    try {
                        sock.close();
                    } catch (IOException ignored) {
                    }
                }
                call.reject("Could not connect. Make sure the friend tapped Host Match and devices are paired.");
            }
        });
    }

    private void startReaderLoop(BluetoothSocket socket) {
        try {
            BufferedReader reader = new BufferedReader(
                new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8)
            );
            String line;
            while ((line = reader.readLine()) != null) {
                String trimmed = line.trim();
                if (!trimmed.isEmpty()) {
                    JSObject payload = new JSObject();
                    payload.put("data", trimmed);
                    notifyListeners("packet", payload);
                }
            }
        } catch (IOException ignored) {
        } finally {
            closeSocketsQuietly(false);
            if (!manualDisconnect) {
                notifyListeners("disconnected", new JSObject());
            }
        }
    }

    @PluginMethod
    public void sendPacket(PluginCall call) {
        String data = call.getString("data");
        BluetoothSocket sock = activeSocket;
        if (sock == null || !sock.isConnected() || data == null) {
            call.reject("Bluetooth connection is not active.");
            return;
        }

        writerExecutor.execute(() -> {
            try {
                OutputStream out = sock.getOutputStream();
                out.write((data + "\n").getBytes(StandardCharsets.UTF_8));
                out.flush();
                call.resolve();
            } catch (IOException ex) {
                call.reject("Failed to send Bluetooth packet.", ex);
            }
        });
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        manualDisconnect = true;
        closeSocketsQuietly(true);
        call.resolve();
    }

    private void closeServerSocketQuietly() {
        BluetoothServerSocket srv = serverSocket;
        serverSocket = null;
        if (srv != null) {
            try {
                srv.close();
            } catch (IOException ignored) {
            }
        }
    }

    private void closeSocketsQuietly(boolean emitDisconnected) {
        closeServerSocketQuietly();
        BluetoothSocket sock = activeSocket;
        activeSocket = null;
        if (sock != null) {
            try {
                sock.close();
            } catch (IOException ignored) {
            }
        }
        if (emitDisconnected) {
            notifyListeners("disconnected", new JSObject());
        }
    }

    @Override
    protected void handleOnDestroy() {
        manualDisconnect = true;
        closeSocketsQuietly(false);
        if (discoveryRegistered && discoveryReceiver != null) {
            try {
                getContext().unregisterReceiver(discoveryReceiver);
            } catch (IllegalArgumentException ignored) {
            }
            discoveryRegistered = false;
        }
        socketExecutor.shutdownNow();
        writerExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}
