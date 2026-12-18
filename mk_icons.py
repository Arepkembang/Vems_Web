"""Jana icon VEMS (V putih tebal + daun hijau atas latar #0b4f5c) guna Python tulen.
PIL dan opencv takdak atas Acer, so tulis PNG sendiri (zlib + struct). Jalan: python mk_icons.py
Maskable: isi dalam 80 % tengah (zon selamat)."""
import math, os, struct, zlib

BG = (0x0b, 0x4f, 0x5c)
PUTIH = (255, 255, 255)
DAUN = (0x4f, 0xbf, 0x55)
SS = 3  # supersample untuk tepi licin


def dist_seg(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


def bentuk(skala):
    """Pulang fungsi (x,y) unit 0..1 -> warna. skala < 1 kecilkan semua ke tengah."""
    def tf(v):  # peta titik reka bentuk ke ruang imej, skala sekitar tengah
        return 0.5 + (v - 0.5) * skala
    k = lambda x, y: (tf(x), tf(y))
    a, b, c = k(0.28, 0.28), k(0.50, 0.74), k(0.72, 0.28)
    lebar = 0.07 * skala
    # daun = lens (2 bulatan bertindih) dari pangkal lengan kanan V ke atas-kanan
    p0, p1 = k(0.70, 0.30), k(0.86, 0.10)
    w = 0.05 * skala
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    R = (L * L / 4 + w * w) / (2 * w)
    mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    nx, ny = -(p1[1] - p0[1]) / L, (p1[0] - p0[0]) / L
    c1 = (mx + nx * (R - w), my + ny * (R - w))
    c2 = (mx - nx * (R - w), my - ny * (R - w))

    def warna(x, y):
        if math.hypot(x - c1[0], y - c1[1]) <= R and math.hypot(x - c2[0], y - c2[1]) <= R:
            return DAUN
        if dist_seg(x, y, *a, *b) <= lebar or dist_seg(x, y, *b, *c) <= lebar:
            return PUTIH
        return BG
    return warna


def png(path, n, skala):
    f = bentuk(skala)
    baris = []
    for j in range(n):
        r = bytearray([0])
        for i in range(n):
            s = [0, 0, 0]
            for sj in range(SS):
                for si in range(SS):
                    w = f((i + (si + .5) / SS) / n, (j + (sj + .5) / SS) / n)
                    s[0] += w[0]; s[1] += w[1]; s[2] += w[2]
            r += bytes(v // (SS * SS) for v in s)
        baris.append(bytes(r))
    def chunk(t, d):
        z = struct.pack('>I', len(d)) + t + d
        return z + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    data = (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', n, n, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(b''.join(baris), 9)) + chunk(b'IEND', b''))
    with open(path, 'wb') as fh:
        fh.write(data)
    print(path, len(data), 'bait')


if __name__ == '__main__':
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icons')
    os.makedirs(d, exist_ok=True)
    png(os.path.join(d, 'icon-192.png'), 192, 1.0)
    png(os.path.join(d, 'icon-512.png'), 512, 1.0)
    png(os.path.join(d, 'icon-maskable-512.png'), 512, 0.8)
