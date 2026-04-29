# OfflineComm — Sistem Komunikasi Internal LAN

Aplikasi komunikasi internal berbasis Node.js yang berjalan sepenuhnya **offline di jaringan LAN** tanpa perlu internet.

## ✨ Fitur

- 💬 **Chat** — Direct message & group chat real-time
- 📁 **File Sharing** — Upload & download file hingga 100MB
- 📰 **Feed** — Posting pengumuman & konten internal
- 🔔 **Notifikasi** — Real-time + badge notifikasi
- 📱 **PWA** — Bisa di-install di Android seperti aplikasi native
- 👥 **Multi-user** — Support hingga 20 pengguna bersamaan
- 🔒 **Auth** — JWT + bcrypt, role admin/member

---

## 🚀 Instalasi

### 1. Prasyarat
```bash
# Node.js v18+
node -v

# PostgreSQL
sudo apt install postgresql postgresql-contrib

# Redis (opsional, untuk session)
sudo apt install redis-server
```

### 2. Setup Database
```bash
# Masuk ke PostgreSQL
sudo -u postgres psql

# Buat database dan user
CREATE DATABASE offlinecomm;
CREATE USER commuser WITH PASSWORD 'password_kuat';
GRANT ALL PRIVILEGES ON DATABASE offlinecomm TO commuser;
\q

# Import schema
sudo -u postgres psql offlinecomm < server/db/schema.sql
```

### 3. Konfigurasi
```bash
cp .env.example .env
nano .env
```

Edit `.env`:
```env
PORT=3000
DB_HOST=localhost
DB_NAME=offlinecomm
DB_USER=commuser
DB_PASS=password_kuat
JWT_SECRET=buat-random-string-panjang-di-sini
```

### 4. Install & Jalankan
```bash
npm install
npm start
```

### 5. Akses
```
PC/Laptop : http://localhost:3000
Android   : http://[IP-SERVER]:3000
```

Untuk tau IP server:
```bash
ip addr show | grep 'inet ' | grep -v 127
```

---

## 📱 Install di Android (PWA)

1. Buka Chrome di Android
2. Buka `http://[IP-SERVER]:3000`
3. Tap menu (⋮) → **"Add to Home screen"**
4. Aplikasi muncul di home screen seperti app native

---

## 🏗️ Struktur Proyek

```
offline-comm/
├── server/
│   ├── index.js           # Entry point server
│   ├── socket/
│   │   └── chat.js        # Socket.IO handler (chat, notif)
│   ├── routes/
│   │   ├── auth.js        # Login, register, profil
│   │   ├── messages.js    # Rooms & pesan
│   │   ├── files.js       # Upload file
│   │   ├── feed.js        # Feed & posting
│   │   └── notifications.js
│   ├── middleware/
│   │   └── auth.js        # JWT middleware
│   └── db/
│       ├── index.js       # Pool koneksi PostgreSQL
│       └── schema.sql     # Skema database
├── client/
│   ├── index.html         # PWA Frontend (single file)
│   ├── manifest.json      # PWA manifest
│   └── sw.js              # Service Worker
├── uploads/               # File yang diupload (auto-created)
├── .env.example
└── package.json
```

---

## 🔧 Menjalankan sebagai Service (Production)

```bash
# Install PM2
npm install -g pm2

# Jalankan
pm2 start server/index.js --name offlinecomm

# Auto-start saat reboot
pm2 startup
pm2 save
```

---

## 👤 Buat Admin Pertama

Setelah daftar akun pertama via web, set sebagai admin manual:

```bash
sudo -u postgres psql offlinecomm
UPDATE users SET role='admin' WHERE username='nama_user_kamu';
\q
```

Admin bisa:
- Pin/unpin postingan feed
- Kirim pengumuman ke semua user
- Hapus pesan siapapun

---

## 📹 Video Call (Opsional)

Video/voice call membutuhkan setup **mediasoup** tambahan.
Jalankan perintah berikut untuk install:

```bash
npm install mediasoup
```

Kemudian hubungi developer untuk konfigurasi lanjutan.

---

## 🔒 Keamanan

- Semua password di-hash dengan **bcrypt**
- Autentikasi menggunakan **JWT** (expired 7 hari)
- File upload divalidasi (blokir .exe, .bat, dll)
- Akses hanya dari jaringan LAN

---

## 📞 Troubleshooting

**Android tidak bisa connect:**
```bash
# Pastikan firewall mengizinkan port 3000
sudo ufw allow 3000
```

**Database error:**
```bash
# Cek PostgreSQL berjalan
sudo systemctl status postgresql
sudo systemctl start postgresql
```

**Port sudah digunakan:**
```bash
# Ganti PORT di .env, atau kill proses
sudo lsof -i :3000
sudo kill -9 [PID]
```
