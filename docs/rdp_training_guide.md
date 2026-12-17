# Panduan Training 3DGS Kualitas Tinggi di RDP (Brush)

Panduan ini digunakan untuk menjalankan *training* **3D Gaussian Splatting (3DGS)** dengan resolusi dan jumlah *splats* tinggi pada mesin RDP yang memiliki GPU ber-VRAM besar.

---

## 1. Struktur Folder yang Harus Disiapkan di RDP

Buat folder kerja di RDP (misalnya `C:\gsp\`) dengan susunan persis seperti ini:

```text
C:\gsp\
├── brush_app.exe
├── exports\
└── drone_scene\
    ├── images\      <-- 451 foto (frame_0001..0346.jpg & part2_frame_0001..0105.jpg)
    └── sparse\
        └── 0\       <-- cameras.bin, images.bin, points3D.bin, frames.bin, rigs.bin
```

> **Penting:** Pastikan `images\` dan `sparse\0\` berada sejajar di dalam `drone_scene\`, dan foto lanjutan tetap memakai awalan `part2_` sesuai metadata pada `sparse\0\`.

---

## 2. Cek Kesiapan GPU di RDP

Buka **Command Prompt / PowerShell** di dalam RDP, lalu jalankan:

```powershell
nvidia-smi
```

Pastikan driver NVIDIA terbaca dan catat kapasitas VRAM-nya untuk menyesuaikan parameter di bawah.

---

## 3. Menjalankan Training (Pilih Salah Satu)

### Cara A — PowerShell CLI (Disarankan, Otomatis Export)

1. Buka folder `C:\gsp\` di File Explorer RDP.
2. Klik kolom alamat folder (*address bar*) di bagian atas, ketik `powershell`, lalu tekan **Enter**.
3. Jalankan perintah sesuai kapasitas VRAM GPU RDP:

**Untuk GPU VRAM 16 GB – 24 GB+:**
```powershell
mkdir exports -Force
.\brush_app.exe ".\drone_scene" --max-resolution 1920 --max-splats 3000000 --total-steps 30000 --export-every 15000 --export-path ".\exports" --export-name "gsp_ugm_hq_{iter}.ply"
```

**Untuk GPU VRAM 8 GB – 12 GB:**
```powershell
mkdir exports -Force
.\brush_app.exe ".\drone_scene" --max-resolution 1600 --max-splats 1800000 --total-steps 25000 --export-every 12500 --export-path ".\exports" --export-name "gsp_ugm_hq_{iter}.ply"
```

*(Tambahkan `--with-viewer` di akhir perintah jika ingin memantau tampilan 3D secara langsung selama proses training).*

### Cara B — Tampilan Grafis (GUI)

1. Klik dua kali `brush_app.exe`.
2. Klik **Load / Open** dan arahkan ke `C:\gsp\drone_scene\`.
3. Atur parameter:
   - **Max resolution:** `1920` *(atau `2400` jika VRAM ≥ 24 GB)*
   - **Max splats:** `3000000`
   - **Total steps:** `30000`
4. Klik **Train**, tunggu hingga selesai, lalu klik **Export** dan simpan sebagai `gsp_ugm_hq_30000.ply`.

---

## 4. Setelah Training Selesai

1. Ambil file hasil akhir `C:\gsp\exports\gsp_ugm_hq_30000.ply`.
2. Salin kembali ke laptop lokal di:
   ```text
   E:\01_Projects\virtual tour UGM\data\drone_scene\exports\
   ```
3. Lanjutkan ke tahap pembersihan *floaters*, potong kotak siku 90°, dan muat ke **Web Viewer** lokal (`viewer/assets/`).
