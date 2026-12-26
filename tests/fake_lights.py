"""Stand-ins for an OpenRGB server, a Govee lamp, a LIFX bulb and a WLED strip.

Needs openrgb-python and zeroconf. Prints what each one received when stopped by its timeout.
"""
import json, socket, struct, sys, threading, time
from openrgb.utils import ControllerData, DeviceType, LEDData, MetaData, ModeColors, ModeData, ModeFlags, RGBColor, ZoneData, ZoneType
from zeroconf import ServiceInfo, Zeroconf

seen = {"openrgb": [], "govee": [], "lifx": [], "wled": []}
address = socket.gethostbyname(socket.gethostname())


def controller(name, kind, count):
    colors = [RGBColor(1, 2, 3)] * count
    mode = ModeData(0, "Direct", 0, ModeFlags.HAS_PER_LED_COLOR, None, None, None, None, None, None, None, None, None, ModeColors.PER_LED, None)
    zone = ZoneData("Zone", ZoneType.LINEAR, count, count, count, 0, 0, None, [])
    leds = [LEDData(f"LED {i}", i) for i in range(count)]
    return ControllerData(name, MetaData("v", "d", "1", "s", "l"), kind, leds, [zone], [mode], colors, 0).pack(0)


DEVICES = [controller("Fake Keyboard", DeviceType.KEYBOARD, 5), controller("Fake Mouse", DeviceType.MOUSE, 2)]


def exact(conn, n):
    data = b""
    while len(data) < n:
        part = conn.recv(n - len(data))
        if not part:
            raise ConnectionError
        data += part
    return data


def client(conn):
    try:
        while True:
            _, device, kind, size = struct.unpack("<4sIII", exact(conn, 16))
            data = exact(conn, size)
            seen["openrgb"].append((device, kind, data))
            reply = struct.pack("<I", len(DEVICES)) if kind == 0 else DEVICES[device] if kind == 1 else None
            if reply is not None:
                conn.sendall(struct.pack("<4sIII", b"ORGB", device, kind, len(reply)) + reply)
    except (ConnectionError, OSError):
        pass


def openrgb():
    server = socket.create_server(("127.0.0.1", 6742))
    while True:
        threading.Thread(target=client, args=(server.accept()[0],), daemon=True).start()


def govee():
    scan = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    scan.bind(("", 4001))
    scan.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, socket.inet_aton("239.255.255.250") + socket.inet_aton("0.0.0.0"))
    control = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    control.bind(("", 4003))

    def answer():
        while True:
            _, peer = scan.recvfrom(1024)
            reply = {"msg": {"cmd": "scan", "data": {"ip": address, "device": "AA:BB", "sku": "H6000"}}}
            control.sendto(json.dumps(reply).encode(), (peer[0], 4002))

    threading.Thread(target=answer, daemon=True).start()
    while True:
        seen["govee"].append(json.loads(control.recvfrom(1024)[0]))


def lifx():
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(("", 56700))
    while True:
        data, peer = sock.recvfrom(1024)
        kind = struct.unpack("<H", data[32:34])[0]
        seen["lifx"].append((kind, data[36:]))
        if kind == 2:
            head = struct.pack("<HHI8s16sH2s", 41, 0x1400, 0, bytes.fromhex("d073d5aabbcc0000"), bytes(16), 3, bytes(2))
            sock.sendto(head + struct.pack("<BI", 1, 56700), peer)


def wled():
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(("", 21324))
    while True:
        seen["wled"].append(sock.recvfrom(2048)[0])


for task in (openrgb, govee, lifx, wled):
    threading.Thread(target=task, daemon=True).start()
zeroconf = Zeroconf()
zeroconf.register_service(ServiceInfo("_wled._tcp.local.", "Fake Strip._wled._tcp.local.", addresses=[socket.inet_aton(address)], port=80, server="fake-wled.local."))
time.sleep(float(sys.argv[1]))
updates = [(d, data[6:10]) for d, k, data in seen["openrgb"] if k == 1050]
print("openrgb custom mode", sorted({d for d, k, _ in seen["openrgb"] if k == 1100}), "updates", len(updates))
print("openrgb first", updates[:2], "last", updates[-2:])
print("govee", len(seen["govee"]), seen["govee"][:2])
print("lifx", [k for k, _ in seen["lifx"]][:6], len(seen["lifx"]))
print("wled", len(seen["wled"]), seen["wled"][0][:8] if seen["wled"] else None)
zeroconf.close()
