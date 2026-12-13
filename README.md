# UGM 3DGS Virtual Tour — 3D Modeling

Visualisasi 3D interaktif kawasan **Universitas Gadjah Mada (Grha Sabha Pramana)** berbasis **3D Gaussian Splatting (3DGS)** di browser menggunakan Three.js & `@mkkellogg/gaussian-splats-3d`.

![UGM 3DGS VIRTUAL](docs/architecture.jpg)

## Struktur Proyek
- `viewer/` — Aplikasi Web Viewer lokal (`index.html`, `styles.css`, `app.js`, `serve.ps1`)
- `docs/` — Diagram arsitektur pipeline

## Cara Menjalankan Lokal
1. Unduh file aset **`gsp_ugm_box.ply`** (`128,41 MB`) dari halaman **Releases** repositori ini, lalu letakkan di:
   ```text
   viewer/assets/gsp_ugm_box.ply
   ```
2. Jalankan server lokal dengan PowerShell:
   ```powershell
   powershell -ExecutionPolicy Bypass -File ".\viewer\serve.ps1"
   ```
3. Buka di browser:
   ```text
   http://localhost:8080/viewer/
   ```

## Kontrol Viewer
- **Mouse:** Drag untuk memutar, Scroll untuk zoom, Klik kanan untuk menggeser.
- **Keyboard:** `WASD` / tombol panah untuk bergerak.
- **Preset UI:** `RESET VIEW`, `TOP`, `STREET`, dan toggle `MONOCHROME: ON/OFF`.
