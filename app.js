import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase as getDatabaseBaru, ref as rRefBaru, get as rGetBaru, set as setBaru, remove as hapusBaru } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup,
  signInWithRedirect, getRedirectResult, GoogleAuthProvider, signInWithCredential, signOut,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc,
  deleteField, query, where, limit, orderBy, serverTimestamp, increment,
  getCountFromServer, runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDPn1GeGFPzLKrybV1AoXnQOzzcvbeyeDQ",
  authDomain: "raps-star.firebaseapp.com",
  projectId: "raps-star",
  storageBucket: "raps-star.firebasestorage.app",
  messagingSenderId: "109949114150",
  appId: "1:109949114150:android:83625d507cff44c70c53e7",
  databaseURL: "https://raps-star-default-rtdb.asia-southeast1.firebasedatabase.app"
};
// Akun pemilik panel. Dua-duanya boleh masuk (akun lama dan akun utama).
const PEMILIK = ["fedli840@gmail.com", "bangexx01@gmail.com"];

window.addEventListener("error", (ev) => { const e = document.getElementById("pesanMasuk"); if (e && !e.textContent) { e.className = "pesan"; e.textContent = "Kesalahan skrip: " + (ev.message || "tidak diketahui"); } });
window.addEventListener("unhandledrejection", (ev) => { const e = document.getElementById("pesanMasuk"); if (e) { e.className = "pesan"; e.textContent = "Kesalahan: " + (ev.reason?.message || ev.reason || "tidak diketahui"); } });
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const ASET_ID = "https://raw.githubusercontent.com/tagalungpey-stack/RAPS-STAR-APK/main/aset/idlvl";
const db = getFirestore(app);
const rtdbBaru = getDatabaseBaru(app);

/* ================= util ================= */
const $ = (id) => document.getElementById(id);
const aman = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const angka = (n) => Number(n || 0).toLocaleString("id-ID");
const tulis = (id, teks, jenis = "") => { const e = $(id); if (e) { e.className = "pesan " + jenis; e.textContent = teks; } };
const galat = (e) => {
  const k = e?.code || "";
  if (k.includes("permission-denied")) return "Ditolak aturan Firestore. Pastikan aturan terbaru sudah dipublikasikan.";
  if (k.includes("invalid-credential") || k.includes("wrong-password") || k.includes("user-not-found")) return "Email atau sandi salah.";
  if (k.includes("popup-closed")) return "Jendela Google tertutup. Coba lagi.";
  if (k.includes("unauthorized-domain")) return "Domain ini belum diizinkan di Firebase Authentication.";
  return e?.message || "Terjadi kesalahan.";
};
const ponsel = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/** Terima ID angka, UID, atau email lalu kembalikan UID. */
async function uidDari(nilai) {
  const t = String(nilai || "").trim();
  if (!t) throw new Error("Isi ID atau UID user dulu.");
  if (t.includes("@")) {
    const q = await getDocs(query(collection(db, "users"), where("email", "==", t), limit(1)));
    if (!q.empty) return q.docs[0].id;
    throw new Error("Email itu belum punya data user.");
  }
  if (!/^\d+$/.test(t)) return t;                        // sudah UID
  // 1) Sumber utama: Realtime Database ids/i/{ID}/uid (ditulis aplikasi saat akun dibuat).
  try {
    const r = await rGetBaru(rRefBaru(rtdbBaru, "ids/i/" + t + "/uid"));
    if (r.exists() && r.val()) return String(r.val());
  } catch (e) { }
  try {
    const r2 = await rGetBaru(rRefBaru(rtdbBaru, "ids/i/" + t));
    if (r2.exists()) { const v = r2.val(); const u = typeof v === "string" ? v : (v && v.uid); if (u) return String(u); }
  } catch (e) { }
  const s = await getDoc(doc(db, "userIds", t));
  if (s.exists() && s.data().uid) return s.data().uid;
  for (const medan of ["userId", "uid"]) {
    const q = await getDocs(query(collection(db, "userIds"), where(medan, "==", t), limit(1)));
    if (!q.empty && q.docs[0].data().uid) return q.docs[0].data().uid;
  }
  const q2 = await getDocs(query(collection(db, "users"), where("userId", "==", t), limit(1)));
  if (!q2.empty) return q2.docs[0].id;
  throw new Error("ID " + t + " tidak ditemukan di Realtime Database maupun Firestore. Pakai UID panjang atau email akun itu.");
}

const profil = async (uid) => {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? s.data() : {};
};
const dompet = async (uid) => {
  const s = await getDoc(doc(db, "wallets", uid));
  return s.exists() ? s.data() : {};
};
const staf = async (uid) => {
  const s = await getDoc(doc(db, "stafApk", uid));
  return s.exists() ? s.data() : { uid, peran: {}, stok: {} };
};
const namaUser = async (uid) => {
  try { const p = await profil(uid); return p.name || p.nama || uid.slice(0, 8); } catch { return uid.slice(0, 8); }
};

/* ================= sesi ================= */
onAuthStateChanged(auth, async (u) => {
  if (!u) { $("app").style.display = "none"; $("masuk").style.display = "grid"; return; }
  const boleh = await bolehPanel(u.email || "");
  if (!boleh) {
    await signOut(auth);
    $("app").style.display = "none"; $("masuk").style.display = "grid";
    tulis("pesanMasuk", "Akun " + u.email + " tidak terdaftar sebagai admin panel.", "");
    return;
  }
  $("masuk").style.display = "none";
  $("app").style.display = "block";
  $("emailPanel").textContent = u.email || "";
  $("jejakEmail").textContent = u.email || "";
  bukaHalaman("dashboard");
});

async function bolehPanel(email) {
  const e = (email || "").toLowerCase();
  if (PEMILIK.some((x) => x.toLowerCase() === e)) return true;
  try {
    const s = await getDoc(doc(db, "panelAdmins", email.toLowerCase()));
    return s.exists() && s.data().aktif !== false;
  } catch { return false; }
}

$("masukEmail").onclick = async () => {
  tulis("pesanMasuk", "Memeriksa…", "info");
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("sandi").value);
  } catch (e) { tulis("pesanMasuk", galat(e), ""); }
};

const GOOGLE_CLIENT_ID = "109949114150-5spe8v63r5tfl1jhpqt19iddm6d5bcfl.apps.googleusercontent.com";

// Login Google lewat Google Identity Services (tanpa redirect lintas-domain),
// lalu token ditukar ke Firebase. Andal di Chrome Android.
function muatGIS() {
  return new Promise((ok, gagal) => {
    if (window.google?.accounts?.oauth2) return ok();
    const sc = document.createElement("script");
    sc.src = "https://accounts.google.com/gsi/client";
    sc.async = true;
    sc.onload = () => ok();
    sc.onerror = () => gagal(new Error("Skrip Google tidak bisa dimuat. Cek koneksi atau matikan pemblokir iklan."));
    document.head.appendChild(sc);
  });
}

$("masukGoogle").onclick = async () => {
  tulis("pesanMasuk", "Membuka Google…", "info");
  try {
    await muatGIS();
    const klien = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: "openid email profile",
      prompt: "select_account",
      callback: async (resp) => {
        try {
          if (resp.error) { tulis("pesanMasuk", "Google menolak: " + resp.error + (resp.error_description ? " (" + resp.error_description + ")" : ""), ""); return; }
          tulis("pesanMasuk", "Memverifikasi akun…", "info");
          const cred = GoogleAuthProvider.credential(null, resp.access_token);
          await signInWithCredential(auth, cred);
        } catch (e) { tulis("pesanMasuk", "Gagal masuk: " + galat(e) + (e?.code ? " [" + e.code + "]" : ""), ""); }
      },
      error_callback: (er) => tulis("pesanMasuk", "Login Google dibatalkan atau diblokir (" + (er?.type || "tidak diketahui") + "). Izinkan popup lalu coba lagi.", "")
    });
    klien.requestAccessToken();
  } catch (e) { tulis("pesanMasuk", galat(e), ""); }
};
getRedirectResult(auth).catch((e) => tulis("pesanMasuk", "Redirect gagal: " + galat(e) + (e?.code ? " [" + e.code + "]" : ""), ""));
$("keluar").onclick = () => signOut(auth);

/* ================= navigasi ================= */
const JUDUL = {
  dashboard: "Dashboard", user: "User", manager: "Manager", admin: "Admin", seller: "Coin Seller",
  frame: "Frame", banner: "Banner", vip: "VIP", game: "Game", coin: "Coin", blokir: "Blokir", diagnosa: "Diagnosa", rilis: "Rilis", vip19: "VIP 1-9", gift: "Gift", tag: "Tag Official",
  medali: "Medali", badge: "VIP Badge", idunik: "ID Unik", idcantik: "ID Cantik", cashback: "Cashback",
  idkhusus: "ID Khusus", idk_daftar: "ID Khusus · Daftar ID", idk_kategori: "ID Khusus · Kategori", idk_piringan: "ID Khusus · Piringan per Level", idk_beri: "ID Khusus · Beri ID", idk_riwayat: "ID Khusus · Riwayat"
};
const HAL = {};
let halAktif = "dashboard";

document.querySelectorAll(".menu[data-hal]").forEach((b) => {
  b.onclick = () => bukaHalaman(b.dataset.hal);
});
$("hamb").onclick = () => { $("sisi").classList.add("buka"); $("tirai").classList.add("buka"); };
$("tirai").onclick = () => { $("sisi").classList.remove("buka"); $("tirai").classList.remove("buka"); };

async function bukaHalaman(nama) {
  halAktif = nama;
  document.querySelectorAll(".menu[data-hal]").forEach((b) => b.classList.toggle("aktif", b.dataset.hal === nama));
  $("jejakHal").textContent = JUDUL[nama] || nama;
  $("sisi").classList.remove("buka");
  $("tirai").classList.remove("buka");
  $("isi").innerHTML = '<div class="kosong">Memuat…</div>';
  try { await (HAL[nama] || HAL.dashboard)(); }
  catch (e) { $("isi").innerHTML = '<div class="kosong">' + aman(galat(e)) + "</div>"; }
}

/* ================= modal ================= */
let simpanModal = null;
let modalUid = "";
function modal(judul, isiHtml, saatSimpan, labelSimpan = "Simpan") {
  $("modalJudul").textContent = judul;
  $("modalIsi").innerHTML = isiHtml + (modalUid ? `<div class="catatan" style="margin-top:12px">Tujuan UID: <b style="word-break:break-all">${modalUid}</b><br>Cocokkan dengan UID akun di HP (Pengaturan di aplikasi).</div>` : "");
  $("pesanModal").textContent = "";
  $("modalSimpan").textContent = labelSimpan;
  simpanModal = saatSimpan;
  $("modal").classList.add("buka");
}
const tutupModal = () => { $("modal").classList.remove("buka"); simpanModal = null; };
$("modalTutup").onclick = tutupModal;
$("modalBatal").onclick = tutupModal;
$("modalSimpan").onclick = async () => {
  if (!simpanModal) return;
  tulis("pesanModal", "Menyimpan…", "info");
  try { await simpanModal(); tutupModal(); bukaHalaman(halAktif); }
  catch (e) { tulis("pesanModal", galat(e), ""); }
};

/* ================= HALAMAN: dashboard ================= */
HAL.dashboard = async () => {
  const hitung = async (nama) => { try { return (await getCountFromServer(collection(db, nama))).data().count; } catch { return 0; } };
  const [users, stafN, sellerN, frameN, bannerN] = await Promise.all(
    ["users", "stafApk", "sellers", "frames", "banners"].map(hitung)
  );
  const baru = await getDocs(query(collection(db, "users"), limit(12)));
  const baris = baru.docs.map((d) => {
    const p = d.data();
    return `<tr><td>${aman(p.userId || "-")}</td><td>${aman(p.name || p.nama || "-")}</td>
      <td><span class="lencana">${aman((d.id || "").slice(0, 10))}</span></td>
      <td>${aman(p.countryCode || "-")}</td></tr>`;
  }).join("") || '<tr><td colspan="4" class="kosong">Belum ada user</td></tr>';

  $("isi").innerHTML = `
    <h1>Dashboard</h1>
    <div class="angka">
      <div class="kartu"><b>${angka(users)}</b><span>User terdaftar</span></div>
      <div class="kartu"><b>${angka(stafN)}</b><span>Staf panel</span></div>
      <div class="kartu"><b>${angka(sellerN)}</b><span>Coin seller</span></div>
      <div class="kartu"><b>${angka(frameN)}</b><span>Frame</span></div>
      <div class="kartu"><b>${angka(bannerN)}</b><span>Banner</span></div>
    </div>
    <h1>User terbaru</h1>
    <div class="kartu tbltabel">
      <table><thead><tr><th>ID</th><th>Nama</th><th>UID</th><th>Negara</th></tr></thead>
      <tbody>${baris}</tbody></table>
    </div>`;
};

/* ================= HALAMAN: user ================= */
function kartuCariUser() {
  return `<div class="kartu">
    <div class="baris"><input id="cariUser" placeholder="ID angka, UID, atau email" style="max-width:340px">
    <button class="tbl" id="tombolCari">Cari user</button></div>
    <div id="hasilCari"></div>
  </div>`;
}

async function tampilUser(uid) {
  const [p, w, s] = await Promise.all([profil(uid), dompet(uid), staf(uid)]);
  const ban = await getDoc(doc(db, "banned", uid));
  const peran = Object.entries(s.peran || {}).filter(([, v]) => v && v.aktif !== false).map(([k]) => k);
  const vipAktif = Number(w.vip || 0) > 0 && Number(w.vipUntil || 0) > Date.now();
  $("hasilCari").innerHTML = `
    <div class="kartu" style="margin-top:12px">
      <b style="font-size:16px">${aman(p.name || p.nama || "Tanpa nama")}</b>
      <div class="catatan">UID ${aman(uid)} · ID ${aman(p.userId || "-")} · ${aman(p.email || "-")}</div>
      <div class="baris" style="margin-top:10px">
        <span class="lencana kuning">${angka(w.coins)} coin</span>
        <span class="lencana">${angka(w.diamonds)} berlian</span>
        <span class="lencana ${vipAktif ? "hijau" : ""}">VIP ${angka(w.vip)}${vipAktif ? " aktif" : ""}</span>
        ${peran.map((r) => `<span class="lencana hijau">${aman(r)}</span>`).join("")}
        ${ban.exists() ? '<span class="lencana merah">diblokir</span>' : ""}
      </div>
      <div class="baris" style="margin-top:12px">
        <button class="tbl kecil" id="uCoin">Kirim coin</button>
        <button class="tbl kecil biru" id="uVip">Kirim VIP</button>
        <button class="tbl kecil biru" id="uPanel">Kirim panel</button>
        <button class="tbl kecil ${ban.exists() ? "abu" : "merah"}" id="uBan">${ban.exists() ? "Buka blokir" : "Blokir user"}</button>
      </div>
    </div>`;

  modalUid = uid;
  $("uCoin").onclick = () => modal("Kirim coin", `
    <label>Jumlah coin</label><input id="mCoin" type="number" value="1000">
    <div class="catatan">Saldo ditambah ke dompet user ini.</div>`,
    async () => {
      const n = Number($("mCoin").value || 0);
      if (n === 0) throw new Error("Jumlah coin belum diisi.");
      await setDoc(doc(db, "wallets", uid), { coins: increment(n), diperbarui: serverTimestamp() }, { merge: true });
      const cek = await getDoc(doc(db, "wallets", uid));
      alert("Coin terkirim.\nUID: " + uid + "\nSaldo tersimpan sekarang: " + Number(cek.data()?.coins || 0).toLocaleString("id-ID") + " coin");
    });

  $("uVip").onclick = () => modal("Kirim VIP", `
    <div class="dua"><div><label>Tier VIP</label><input id="mVip" type="number" min="1" max="9" value="1"></div>
    <div><label>Hari</label><input id="mHari" type="number" min="1" value="30"></div></div>`,
    async () => {
      const tier = Math.max(1, Number($("mVip").value || 1));
      const hari = Math.max(1, Number($("mHari").value || 30));
      await setDoc(doc(db, "wallets", uid), {
        vip: tier, vipUntil: Date.now() + hari * 86400000, diperbarui: serverTimestamp()
      }, { merge: true });
    });

  $("uPanel").onclick = () => modal("Kirim panel", `
    <label>Peran</label>
    <select id="mPeran"><option value="manager">Manager</option><option value="admin">Admin</option></select>
    <label>Stok coin (opsional)</label><input id="mStok" type="number" value="0">`,
    async () => {
      const peranBaru = $("mPeran").value;
      const stokCoin = Number($("mStok").value || 0);
      const d = await staf(uid);
      const map = { ...(d.peran || {}) };
      map[peranBaru] = { aktif: true, coins: stokCoin };
      await setDoc(doc(db, "stafApk", uid), {
        uid, peran: map, aktif: true, diperbarui: serverTimestamp()
      }, { merge: true });
    });

  $("uBan").onclick = async () => {
    try {
      if (ban.exists()) await deleteDoc(doc(db, "banned", uid));
      else await setDoc(doc(db, "banned", uid), { reason: "Diblokir dari panel", oleh: auth.currentUser?.email || "", waktu: serverTimestamp() });
      await tampilUser(uid);
    } catch (e) { alert(galat(e)); }
  };
}

HAL.user = async () => {
  $("isi").innerHTML = `<h1>User</h1>` + kartuCariUser();
  $("tombolCari").onclick = async () => {
    $("hasilCari").innerHTML = '<div class="catatan">Mencari…</div>';
    try { await tampilUser(await uidDari($("cariUser").value)); }
    catch (e) { $("hasilCari").innerHTML = '<div class="pesan">' + aman(galat(e)) + "</div>"; }
  };
  $("cariUser").addEventListener("keydown", (e) => { if (e.key === "Enter") $("tombolCari").click(); });
};

/* ================= HALAMAN: staf (manager/admin) ================= */
async function halamanStaf(peran, judul) {
  const snap = await getDocs(collection(db, "stafApk"));
  const baris = [];
  for (const d of snap.docs) {
    const data = d.data();
    const v = data.peran?.[peran];
    if (!v || v.aktif === false) continue;
    baris.push(`<tr><td>${aman(await namaUser(d.id))}</td>
      <td><span class="lencana">${aman(d.id.slice(0, 10))}</span></td>
      <td>${angka(v.coins)}</td>
      <td><button class="tbl kecil merah" data-cabut="${aman(d.id)}">Cabut</button></td></tr>`);
  }
  $("isi").innerHTML = `
    <h1>${judul}</h1>
    <div class="baris"><button class="tbl" id="tambahStaf">+ New ${judul}</button></div>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Nama</th><th>UID</th><th>Stok coin</th><th></th></tr></thead>
      <tbody>${baris.join("") || '<tr><td colspan="4" class="kosong">Belum ada</td></tr>'}</tbody></table>
    </div>`;

  $("tambahStaf").onclick = () => modal("New " + judul, `
    <label>ID atau UID user</label><input id="sUid" placeholder="10010227">
    <label>Stok coin</label><input id="sCoin" type="number" value="0">`,
    async () => {
      const uid = await uidDari($("sUid").value);
      const d = await staf(uid);
      const map = { ...(d.peran || {}) };
      map[peran] = { aktif: true, coins: Number($("sCoin").value || 0) };
      await setDoc(doc(db, "stafApk", uid), { uid, peran: map, aktif: true, diperbarui: serverTimestamp() }, { merge: true });
    });

  document.querySelectorAll("[data-cabut]").forEach((b) => {
    b.onclick = async () => {
      const uid = b.dataset.cabut;
      try {
        const d = await staf(uid);
        const map = { ...(d.peran || {}) };
        delete map[peran];
        const sisa = Object.values(map).some((x) => x && x.aktif !== false);
        await setDoc(doc(db, "stafApk", uid), { peran: map, aktif: sisa, diperbarui: serverTimestamp() }, { merge: true });
        bukaHalaman(halAktif);
      } catch (e) { alert(galat(e)); }
    };
  });
}
HAL.manager = () => halamanStaf("manager", "Manager");
HAL.admin = () => halamanStaf("admin", "Admin");

/* ================= HALAMAN: coin seller ================= */
HAL.seller = async () => {
  const snap = await getDocs(collection(db, "sellers"));
  const baris = snap.docs.map((d) => {
    const s = d.data();
    return `<tr><td>${aman(s.store || "-")}</td><td><span class="lencana">${aman(d.id.slice(0, 10))}</span></td>
      <td>${angka(s.stock)}</td><td>${aman(s.wa || "-")}</td>
      <td><span class="lencana ${s.active === false ? "merah" : "hijau"}">${s.active === false ? "nonaktif" : "aktif"}</span></td>
      <td><button class="tbl kecil biru" data-isi="${aman(d.id)}">Isi stok</button>
      <button class="tbl kecil merah" data-hapus="${aman(d.id)}">Hapus</button></td></tr>`;
  }).join("") || '<tr><td colspan="6" class="kosong">Belum ada seller</td></tr>';

  const minta = await getDocs(query(collection(db, "sellerKirim"), where("status", "==", "menunggu"), limit(20)));
  const barisMinta = minta.docs.map((d) => {
    const r = d.data();
    return `<tr><td><span class="lencana">${aman(String(r.dari || "").slice(0, 10))}</span></td>
      <td><span class="lencana">${aman(String(r.ke || "").slice(0, 10))}</span></td>
      <td>${angka(r.coins)}</td>
      <td><button class="tbl kecil" data-acc="${aman(d.id)}">Setujui</button>
      <button class="tbl kecil abu" data-tolak="${aman(d.id)}">Tolak</button></td></tr>`;
  }).join("") || '<tr><td colspan="4" class="kosong">Tidak ada permintaan</td></tr>';

  $("isi").innerHTML = `
    <h1>Coin Seller</h1>
    <div class="baris"><button class="tbl" id="tambahSeller">+ New Seller</button></div>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Toko</th><th>UID</th><th>Stok</th><th>WhatsApp</th><th>Status</th><th></th></tr></thead>
      <tbody>${baris}</tbody></table>
    </div>
    <h1 style="margin-top:22px">Permintaan kirim coin</h1>
    <div class="kartu tbltabel">
      <table><thead><tr><th>Dari</th><th>Ke</th><th>Coin</th><th></th></tr></thead>
      <tbody>${barisMinta}</tbody></table>
    </div>`;

  $("tambahSeller").onclick = () => modal("New Seller", `
    <label>ID atau UID user</label><input id="slUid" placeholder="10010227">
    <label>Nama toko</label><input id="slToko" placeholder="Toko Coin RAPS">
    <label>WhatsApp</label><input id="slWa" placeholder="08xxxxxxxxxx">
    <label>Stok coin</label><input id="slStok" type="number" value="0">`,
    async () => {
      const uid = await uidDari($("slUid").value);
      await setDoc(doc(db, "sellers", uid), {
        uid, store: $("slToko").value.trim(), wa: $("slWa").value.trim(),
        wa_link: "", stock: Number($("slStok").value || 0), pesanan: 0, active: true,
        updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-isi]").forEach((b) => {
    b.onclick = () => modal("Isi stok seller", `
      <label>Tambah stok coin</label><input id="isiStok" type="number" value="10000">
      <div class="catatan">Angka negatif akan mengurangi stok.</div>`,
      async () => {
        await setDoc(doc(db, "sellers", b.dataset.isi), { stock: increment(Number($("isiStok").value || 0)), updatedAt: Date.now() }, { merge: true });
      });
  });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus seller ini?")) return;
      await deleteDoc(doc(db, "sellers", b.dataset.hapus));
      bukaHalaman("seller");
    };
  });

  document.querySelectorAll("[data-acc]").forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.acc;
      try {
        await runTransaction(db, async (tx) => {
          const rRef = doc(db, "sellerKirim", id);
          const r = await tx.get(rRef);
          if (!r.exists() || r.data().status !== "menunggu") throw new Error("Permintaan sudah diproses.");
          const data = r.data();
          const sRef = doc(db, "sellers", data.dari);
          const wRef = doc(db, "wallets", data.ke);
          const s = await tx.get(sRef);
          const w = await tx.get(wRef);
          const stok = Number(s.data()?.stock || 0);
          const coin = Number(data.coins || 0);
          if (stok < coin) throw new Error("Stok seller tidak cukup (" + angka(stok) + ").");
          tx.set(sRef, { stock: stok - coin, pesanan: Number(s.data()?.pesanan || 0) + 1, updatedAt: Date.now() }, { merge: true });
          tx.set(wRef, { coins: Number(w.data()?.coins || 0) + coin }, { merge: true });
          tx.update(rRef, { status: "selesai", diprosesOleh: auth.currentUser?.email || "", waktu: Date.now() });
        });
        bukaHalaman("seller");
      } catch (e) { alert(galat(e)); }
    };
  });
  document.querySelectorAll("[data-tolak]").forEach((b) => {
    b.onclick = async () => {
      try {
        await updateDoc(doc(db, "sellerKirim", b.dataset.tolak), { status: "ditolak", waktu: Date.now() });
        bukaHalaman("seller");
      } catch (e) { alert(galat(e)); }
    };
  });
};

/* ================= HALAMAN: frame / vip ================= */
async function halamanVipConfig(slot, judul) {
  const snap = await getDocs(collection(db, "vipConfig"));
  const item = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((x) => (x.slot || "") === slot && x.meta !== true);
  const kartu = item.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(x.url || "")}');display:flex;align-items:center;justify-content:center;color:#7c8bb3;font-size:12px">${x.kind === "svga" ? "SVGA" : ""}</div>
      <div class="info"><b>${aman(x.name || x.id)}</b>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari</span>
        <span>${aman(x.id)}</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button></div>
      </div>
    </div>`).join("") || '<div class="kosong">Belum ada ' + judul + "</div>";

  $("isi").innerHTML = `<h1>${judul}</h1>
    <div class="baris"><button class="tbl" id="tambahItem">+ New ${judul}</button></div>
    <div class="kisi">${kartu}</div>`;

  $("tambahItem").onclick = () => modal("New " + judul, `
    <label>ID item (huruf/angka, tanpa spasi)</label><input id="iId" placeholder="frame_neon">
    <label>Nama</label><input id="iNama" placeholder="Neon Ungu">
    <label>Tautan gambar</label><input id="iUrl" placeholder="https://cdn.jsdelivr.net/gh/...">
    <div class="dua"><div><label>Harga coin</label><input id="iHarga" type="number" value="5000"></div>
    <div><label>Hari</label><input id="iHari" type="number" value="30"></div></div>
    <div class="catatan">Gambar memakai tautan gratis (jsDelivr/GitHub), bukan Firebase Storage.</div>`,
    async () => {
      const id = $("iId").value.trim().replace(/[^a-zA-Z0-9_]/g, "");
      if (!id) throw new Error("ID item wajib diisi.");
      await setDoc(doc(db, "vipConfig", id), {
        id, slot, name: $("iNama").value.trim() || id, url: $("iUrl").value.trim(),
        kind: "image", price: Number($("iHarga").value || 0), days: Number($("iHari").value || 30),
        order: Date.now(), store: true, meta: false, hasData: false, updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus item ini?")) return;
      await deleteDoc(doc(db, "vipConfig", b.dataset.hapus));
      bukaHalaman(halAktif);
    };
  });
}
HAL.frame = () => halamanVipConfig("frame", "Frame");
HAL.vip = () => halamanVipConfig("vip", "VIP");
HAL.medali = () => halamanVipConfig("medal", "Medali");
HAL.badge = async () => {
  await halamanVipConfig("badge", "VIP Badge");
  // Tombol impor ID Level animasi (SVGA) ke Store, kategori Lencana.
  const baris = document.querySelector("#isi .baris");
  if (!baris || document.getElementById("impLevel")) return;
  const b = document.createElement("button");
  b.className = "tbl"; b.id = "impLevel"; b.style.background = "#16a34a";
  b.textContent = "Impor ID Level 4, 7, 9";
  const info = document.createElement("div");
  info.className = "pesan"; info.id = "impPesan";
  baris.appendChild(b); baris.after(info);
  b.onclick = async () => {
    const dasar = "https://tagalungpey-stack.github.io/RAPS-STAR-APK/aset/";
    const daftar = [
      { n: 4, file: "idlvl4.svga", harga: 1000 },
      { n: 7, file: "idlvl7.svga", harga: 1250 },
      { n: 9, file: "idlvl9.svga", harga: 1500 }
    ];
    info.className = "pesan info"; info.textContent = "Menyimpan…";
    try {
      let k = 0;
      for (const d of daftar) {
        const id = "panel_idlvl" + d.n;
        await setDoc(doc(db, "vipConfig", id), {
          id, slot: "badge", name: "ID Level " + d.n, url: dasar + d.file, kind: "svga",
          price: d.harga, days: 30, order: Date.now() + k,
          store: true, meta: false, hasData: false, updatedAt: Date.now()
        }, { merge: true });
        k++;
      }
      info.className = "pesan ok";
      info.textContent = "ID Level 4, 7, 9 tersimpan. Buka Store > Lencana di aplikasi.";
      setTimeout(() => bukaHalaman(halAktif), 1200);
    } catch (e) { info.className = "pesan"; info.textContent = "Gagal: " + galat(e); }
  };
};

/* ================= HALAMAN: ID cantik ================= */
HAL.idcantik = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const item = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => (x.slot || "") === "uid");
  const kartu = item.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(x.url || "")}')"></div>
      <div class="info"><b>${aman(x.name || x.id)}</b>
        <span>Nomor: ${aman(x.customId || "-")}</span>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button></div>
      </div></div>`).join("") || '<div class="kosong">Belum ada ID cantik</div>';

  $("isi").innerHTML = `<h1>ID Cantik</h1>
    <div class="baris"><button class="tbl" id="tambahId">+ New ID Cantik</button>
      <button class="tbl biru" id="massalId">Tambah banyak nomor</button></div>
    <div id="massalPesan" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;

  // Tambah banyak nomor sekaligus: satu baris = "nomor,harga,hari". Harga dan
  // hari boleh dikosongkan (bawaan 50000 coin, 30 hari). Hari 3650 = permanen.
  $("massalId").onclick = () => modal("Tambah banyak ID cantik", `
    <label>Satu baris satu ID: id,harga,hari (boleh angka atau nama)</label>
    <textarea id="mDaftar" rows="9" placeholder="6633499,360000,3650&#10;AMIRA,500000,3650&#10;BOSKU,250000,30"></textarea>
    <div class="catatan">Contoh baris: 6633499,360000,3650. Hari 3650 dihitung Permanen di Store.</div>`,
    async () => {
      const baris = $("mDaftar").value.split(/\n+/).map((x) => x.trim()).filter(Boolean);
      if (!baris.length) throw new Error("Daftar masih kosong.");
      let n = 0;
      for (const b of baris) {
        const [nomorMentah, harga, hari] = b.split(/[,;\s]+/);
        const nomor = String(nomorMentah || "").toUpperCase();
        if (!/^[A-Z0-9_]{3,16}$/.test(nomor)) throw new Error("ID tidak valid: " + b);
        const id = "uid_" + nomor;
        await setDoc(doc(db, "vipConfig", id), {
          id, slot: "uid", name: "ID " + nomor, customId: nomor, url: "", kind: "image",
          price: Number(harga || 50000), days: Number(hari || 30),
          order: Date.now() + n, store: true, meta: false, hasData: false, updatedAt: Date.now()
        }, { merge: true });
        n++;
      }
      $("massalPesan").className = "pesan ok";
      $("massalPesan").textContent = n + " nomor cantik masuk Store.";
    });

  $("tambahId").onclick = () => modal("New ID Cantik", `
    <label>ID item</label><input id="iId" placeholder="uid_100000">
    <label>Nomor atau nama ID</label><input id="iNomor" placeholder="100000 atau AMIRA">
    <label>Nama tampilan</label><input id="iNama" placeholder="ID 100000 atau ID AMIRA">
    <div class="dua"><div><label>Harga coin</label><input id="iHarga" type="number" value="50000"></div>
    <div><label>Hari</label><input id="iHari" type="number" value="30"></div></div>
    <label>Tautan gambar (opsional)</label><input id="iUrl" placeholder="https://cdn.jsdelivr.net/gh/...">`,
    async () => {
      const id = $("iId").value.trim().replace(/[^a-zA-Z0-9_]/g, "");
      if (!id) throw new Error("ID item wajib diisi.");
      const nomor = $("iNomor").value.trim().toUpperCase();
      if (!/^[A-Z0-9_]{3,16}$/.test(nomor)) {
        throw new Error("ID custom 3-16 karakter: huruf, angka, atau _");
      }
      await setDoc(doc(db, "vipConfig", id), {
        id, slot: "uid", name: $("iNama").value.trim() || nomor, customId: nomor,
        url: $("iUrl").value.trim(), kind: "image",
        price: Number($("iHarga").value || 0), days: Number($("iHari").value || 30),
        order: Date.now(), store: true, meta: false, hasData: false, updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus item ini?")) return;
      await deleteDoc(doc(db, "vipConfig", b.dataset.hapus));
      bukaHalaman(halAktif);
    };
  });
};


/* ================= HALAMAN: ID Unik ================= */
HAL.idunik = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const item = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((x) => (x.slot || "") === "idunik" && x.meta !== true);
  const kartu = item.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(x.url || "")}');display:flex;align-items:center;justify-content:center;color:#7c8bb3;font-size:12px">${x.kind === "svga" ? "SVGA" : ""}</div>
      <div class="info"><b>${aman(x.name || x.id)}</b>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari</span>
        <span>${aman(x.id)}</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button></div>
      </div>
    </div>`).join("") || '<div class="kosong">Belum ada ID Unik</div>';

  $("isi").innerHTML = `<h1>ID Unik</h1>
    <div class="baris"><button class="tbl" id="tambahIdUnik">+ New ID Unik</button>
      <button class="tbl" id="impLevel" style="background:#16a34a">Impor ID Level 4, 6, 7, 9</button></div>
    <div id="impPesan" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;

  $("impLevel").onclick = async () => {
    const dasar = "https://tagalungpey-stack.github.io/RAPS-STAR-APK/aset/";
    const daftar = [
      { n: 4, file: "idlvl4.svga", harga: 1000 },
      { n: 6, file: "idlvl6.svga", harga: 1200 },
      { n: 7, file: "idlvl7.svga", harga: 1250 },
      { n: 9, file: "idlvl9.svga", harga: 1500 }
    ];
    const info = $("impPesan");
    info.className = "pesan info"; info.textContent = "Menyimpan…";
    try {
      let k = 0;
      for (const d of daftar) {
        const id = "panel_idlvl" + d.n;
        await setDoc(doc(db, "vipConfig", id), {
          id, slot: "idunik", name: "ID Level " + d.n, url: dasar + d.file, kind: "svga",
          price: d.harga, days: 30, order: Date.now() + k,
          store: true, meta: false, hasData: false, updatedAt: Date.now()
        }, { merge: true });
        k++;
      }
      info.className = "pesan ok";
      info.textContent = "ID Level 4, 6, 7, 9 tersimpan di kategori ID Unik.";
      setTimeout(() => bukaHalaman("idunik"), 1200);
    } catch (e) { info.className = "pesan"; info.textContent = "Gagal: " + galat(e); }
  };

  $("tambahIdUnik").onclick = () => modal("New ID Unik", `
    <label>ID item (huruf/angka)</label><input id="iId" placeholder="idunik_5">
    <label>Nama</label><input id="iNama" placeholder="ID Level 5">
    <label>Tautan animasi SVGA atau gambar</label><input id="iUrl" placeholder="https://tagalungpey-stack.github.io/RAPS-STAR-APK/aset/idlvl5.svga">
    <div class="dua"><div><label>Harga coin</label><input id="iHarga" type="number" value="1100"></div>
    <div><label>Hari</label><input id="iHari" type="number" value="30"></div></div>`,
    async () => {
      const id = $("iId").value.trim().replace(/[^a-zA-Z0-9_]/g, "");
      if (!id) throw new Error("ID item wajib diisi.");
      const url = $("iUrl").value.trim();
      await setDoc(doc(db, "vipConfig", id), {
        id, slot: "idunik", name: $("iNama").value.trim() || id, url,
        kind: /\.svga$/i.test(url) ? "svga" : "image",
        price: Number($("iHarga").value || 0), days: Number($("iHari").value || 30),
        order: Date.now(), store: true, meta: false, hasData: false, updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus item ini?")) return;
      await deleteDoc(doc(db, "vipConfig", b.dataset.hapus));
      bukaHalaman("idunik");
    };
  });
};


/* ================= HALAMAN: ID Khusus (5 halaman, mengikuti modul SpecialId) ================= */
const EFEK_ID = [
  ["static", "Diam"], ["glow", "Menyala"], ["flow_gradient", "Gradasi mengalir"], ["pulse", "Berdenyut"],
  ["shimmer", "Kilau (mengkilap)"], ["neon", "Neon"], ["sparkle", "Berkilau"], ["wave", "Gelombang"], ["shine", "Kilau"]
];
const KILAU_ID = [["lewat", "Lewat (garis cahaya melintas)"], ["berkedip", "Berkedip"], ["denyut", "Denyut halus"]];
const WARNA_ID = ["#00C2FF", "#00C2FF", "#FF2BD6", "#FF2BD6"];
const warnaGrad = (x) => {
  const c = [x.c1, x.c2, x.c3, x.c4].filter(Boolean);
  return c.length ? `linear-gradient(90deg,${c.join(",")})` : "#8ea0c0";
};
const KIRI_SUB = [["idk_daftar", "Daftar ID"], ["idk_kategori", "Kategori"], ["idk_piringan", "Piringan per Level"], ["idk_beri", "Beri ID"], ["idk_riwayat", "Riwayat"]];
const subNav = (aktif) => `<div class="baris" style="flex-wrap:wrap;margin-bottom:10px">${KIRI_SUB.map(([k, t]) =>
  `<button class="tbl kecil ${k === aktif ? "" : "abu"}" data-sub="${k}">${t}</button>`).join("")}</div>`;
const pasangSub = () => document.querySelectorAll("[data-sub]").forEach((b) => { b.onclick = () => bukaHalaman(b.dataset.sub); });

/** Muat semua ID khusus, kategori, piringan. */
async function muatIdk() {
  const snap = await getDocs(collection(db, "vipConfig"));
  const daftar = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => x.slot === "idkhusus");
  daftar.sort((a, b) => (a.order || 0) - (b.order || 0));
  const kat = await getDoc(doc(db, "settings", "sidCategories"));
  const kategori = kat.exists() ? (kat.data().list || []) : [];
  const pl = await getDoc(doc(db, "settings", "sidPlates"));
  const piringan = pl.exists() ? (pl.data().levels || {}) : {};
  return { daftar, kategori, piringan };
}

/** Tulis ID khusus ke Firestore DAN Realtime Database (sumber utama Store). */
async function simpanItemIdk(x) {
  await setDoc(doc(db, "vipConfig", x.id), x, { merge: true });
  try { await setBaru(rRefBaru(rtdbBaru, "vipCfg/" + x.id), x); } catch (e) { }
}
async function hapusItemIdk(id) {
  await deleteDoc(doc(db, "vipConfig", id));
  try { await hapusBaru(rRefBaru(rtdbBaru, "vipCfg/" + id)); } catch (e) { }
}

/** Kapsul pratinjau: angka di dalam kapsul bergradasi, persis seperti di aplikasi. */
function pratinjauKapsul(x) {
  const r = Number(x.radius ?? 20), t = Number(x.tinggi ?? 22), f = Number(x.angka ?? 15);
  return `<span style="display:inline-flex;align-items:center;justify-content:center;min-width:64px;height:${t}px;padding:0 10px;border-radius:${r}px;background:${warnaGrad(x)};color:#fff;font-weight:800;font-size:${f}px;text-shadow:0 1px 2px rgba(0,0,0,.45)">${aman(x.value || x.id)}</span>`;
}

/* ---- 1. Daftar ID ---- */
HAL.idkhusus = HAL.idk_daftar = async () => {
  const { daftar, kategori } = await muatIdk();
  const kartu = daftar.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background:#0b1120;display:flex;align-items:center;justify-content:center">${pratinjauKapsul(x)}</div>
      <div class="info"><b>ID ${aman(x.value || x.id)}</b>
        <span>${aman(x.kategori || "Umum")} · piringan Lv ${angka(x.plateLevel || 0)} · ${aman(x.effect || "static")}</span>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari · ${x.dijual === false ? "tidak dijual" : "dijual di Store"}${x.aktif === false ? " · nonaktif" : ""}</span>
        <span>Pemilik: ${aman(x.pemilik || "-")}</span>
        <div class="aksi">
          <button class="tbl kecil" data-edit="${aman(x.id)}">Edit</button>
          <button class="tbl kecil merah" data-hapus="${aman(x.id)}">Delete</button>
        </div>
      </div></div>`).join("") || '<div class="kosong">Belum ada ID khusus</div>';

  $("isi").innerHTML = `<h1>ID Khusus · Daftar ID</h1>${subNav("idk_daftar")}
    <div class="baris"><button class="tbl" id="tambahIdk">+ New</button>
      <button class="tbl biru" id="kirimStore">Kirim semua ke Store</button></div>
    <div id="pesanIdk" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;
  pasangSub();

  const stepper = (id, label, ket, nilai, min, max) => `
    <label>${label}</label><div class="catatan">${ket}</div>
    <div class="baris" style="gap:6px"><button type="button" class="tbl kecil abu" data-kurang="${id}">−</button>
    <input id="${id}" type="number" min="${min}" max="${max}" value="${nilai}" style="max-width:110px;text-align:center">
    <button type="button" class="tbl kecil abu" data-tambah="${id}">+</button></div>`;

  const form = (lama) => {
    const k = ["Umum", ...kategori.filter((n) => n && n !== "Umum")];
    modal(lama ? "Edit ID Khusus" : "New ID Khusus", `
      <label>ID (2-10 huruf/angka) *</label><input id="wValue" value="${aman(lama?.value || "")}" placeholder="RAPS77">
      <label>Kategori</label><select id="wKat">${k.map((n) => `<option ${((lama?.kategori || "Umum") === n) ? "selected" : ""}>${aman(n)}</option>`).join("")}</select>
      <div class="dua"><div><label>Harga (koin)</label><input id="wHarga" type="number" value="${Number(lama?.price ?? 5000)}"></div>
        <div><label>Hari</label><input id="wHari" type="number" value="${Number(lama?.days ?? 30)}"></div></div>
      <div class="dua"><div><label>Piringan level (0-9)</label><input id="wPlate" type="number" min="0" max="9" value="${Number(lama?.plateLevel || 0)}"></div>
        <div><label>Efek</label><select id="wEfek">${EFEK_ID.map(([v, t]) => `<option value="${v}" ${lama?.effect === v ? "selected" : ""}>${t}</option>`).join("")}</select></div></div>
      <label>Warna (4 titik gradasi)</label>
      <div class="dua"><input id="wC1" type="color" value="${aman(lama?.c1 || WARNA_ID[0])}"><input id="wC2" type="color" value="${aman(lama?.c2 || WARNA_ID[1])}"></div>
      <div class="dua"><input id="wC3" type="color" value="${aman(lama?.c3 || WARNA_ID[2])}"><input id="wC4" type="color" value="${aman(lama?.c4 || WARNA_ID[3])}"></div>
      ${stepper("wRadius", "Radius kapsul", "Kelengkungan sudut kapsul. 0 = kotak, 20 = bulat, 40 = bulat penuh.", Number(lama?.radius ?? 20), 0, 40)}
      ${stepper("wTinggi", "Tinggi kapsul (px)", "Tinggi kolom angka di belakang ID. 22 = pendek (bawaan), 26 = setinggi piringan SVGA.", Number(lama?.tinggi ?? 22), 14, 40)}
      ${stepper("wAngka", "Ukuran angka (px)", "Besar angka ID di dalam kapsul. Makin besar makin menonjol.", Number(lama?.angka ?? 15), 10, 28)}
      <label>Gaya kilau</label><select id="wKilau">${KILAU_ID.map(([v, t]) => `<option value="${v}" ${lama?.kilau === v ? "selected" : ""}>${t}</option>`).join("")}</select>
      <label>Warna kilau</label><div class="catatan">Warna garis cahaya yang lewat di atas angka. Dipakai kalau efek = Kilau (mengkilap).</div>
      <input id="wKilauW" type="color" value="${aman(lama?.kilauWarna || "#FFFFFF")}">
      <label>Pemilik (opsional, UID/ID resmi)</label><input id="wPemilik" value="${aman(lama?.pemilik || "")}" placeholder="kosongkan = dijual ke semua">
      <label><input type="checkbox" id="wAktif" ${lama?.aktif === false ? "" : "checked"} style="width:auto"> Aktif</label>
      <label><input type="checkbox" id="wJual" ${lama?.dijual === false ? "" : "checked"} style="width:auto"> Dijual di Store aplikasi</label>`,
      async () => {
        const value = $("wValue").value.trim().toUpperCase();
        if (!/^[A-Z0-9]{2,10}$/.test(value)) throw new Error("ID harus 2-10 huruf atau angka.");
        const id = lama?.id || ("sid_" + value);
        if (daftar.find((x) => x.value === value && x.id !== id)) throw new Error("ID itu sudah ada.");
        const plate = Math.max(0, Math.min(9, Number($("wPlate").value || 0)));
        const dijual = $("wJual").checked;
        await simpanItemIdk({
          id, slot: "idkhusus", value, name: "ID " + value, kategori: $("wKat").value,
          price: Number($("wHarga").value || 0), days: Math.max(1, Number($("wHari").value || 30)),
          plateLevel: plate, effect: $("wEfek").value,
          c1: $("wC1").value, c2: $("wC2").value, c3: $("wC3").value, c4: $("wC4").value,
          radius: Number($("wRadius").value || 20), tinggi: Number($("wTinggi").value || 22), angka: Number($("wAngka").value || 15),
          kilau: $("wKilau").value, kilauWarna: $("wKilauW").value,
          pemilik: $("wPemilik").value.trim(), aktif: $("wAktif").checked, dijual,
          // store=true membuat item muncul di Store aplikasi (kategori ID Khusus).
          store: dijual && $("wAktif").checked, meta: false, kind: "image", url: "", hasData: false,
          order: lama?.order || Date.now(), updatedAt: Date.now(),
        });
      });
    document.querySelectorAll("[data-kurang]").forEach((b) => { b.onclick = () => { const i = $(b.dataset.kurang); i.value = Math.max(Number(i.min), Number(i.value) - 1); }; });
    document.querySelectorAll("[data-tambah]").forEach((b) => { b.onclick = () => { const i = $(b.dataset.tambah); i.value = Math.min(Number(i.max), Number(i.value) + 1); }; });
  };
  $("tambahIdk").onclick = () => form(null);
  document.querySelectorAll("[data-edit]").forEach((b) => { b.onclick = () => form(daftar.find((x) => x.id === b.dataset.edit)); });
  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus ID khusus ini dari panel dan Store?")) return;
      await hapusItemIdk(b.dataset.hapus);
      bukaHalaman("idk_daftar");
    };
  });
  $("kirimStore").onclick = async () => {
    tulis("pesanIdk", "Mengirim ke Store…", "info");
    try {
      for (const x of daftar) await simpanItemIdk({ ...x, store: x.dijual !== false && x.aktif !== false, updatedAt: Date.now() });
      tulis("pesanIdk", daftar.length + " ID dikirim ke Store aplikasi.", "ok");
    } catch (e) { tulis("pesanIdk", "Gagal: " + galat(e)); }
  };
};

/* ---- 2. Kategori ---- */
HAL.idk_kategori = async () => {
  const { kategori } = await muatIdk();
  const simpanKat = async (list) => {
    await setDoc(doc(db, "settings", "sidCategories"), { list, updatedAt: Date.now() }, { merge: true });
    try { await setBaru(rRefBaru(rtdbBaru, "sidCategories"), list); } catch (e) { }
  };
  const baris = kategori.map((n, i) => `<tr><td>${i + 1}</td><td>${aman(n)}</td>
    <td><button class="tbl kecil merah" data-hapuskat="${i}">Delete</button></td></tr>`).join("")
    || '<tr><td colspan="3" class="kosong">Belum ada kategori (selain Umum)</td></tr>';
  $("isi").innerHTML = `<h1>ID Khusus · Kategori</h1>${subNav("idk_kategori")}
    <div class="baris"><input id="katBaru" placeholder="Nama kategori, mis. Sultan" style="max-width:260px">
      <button class="tbl" id="tambahKat">+ New</button></div>
    <div id="pesanIdk" class="pesan"></div>
    <div class="kartu tbltabel"><table><thead><tr><th>Urutan</th><th>Nama</th><th></th></tr></thead><tbody>${baris}</tbody></table></div>`;
  pasangSub();
  $("tambahKat").onclick = async () => {
    const n = $("katBaru").value.trim();
    if (!n) return;
    if (kategori.includes(n)) { tulis("pesanIdk", "Kategori itu sudah ada."); return; }
    await simpanKat([...kategori, n]);
    bukaHalaman("idk_kategori");
  };
  document.querySelectorAll("[data-hapuskat]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus kategori ini?")) return;
      await simpanKat(kategori.filter((_, i) => i !== Number(b.dataset.hapuskat)));
      bukaHalaman("idk_kategori");
    };
  });
};

/* ---- 3. Piringan per Level ---- */
HAL.idk_piringan = async () => {
  const { piringan } = await muatIdk();
  const baris = Array.from({ length: 9 }, (_, i) => i + 1).map((lv) => `
    <div class="kartu"><div class="baris" style="align-items:center">
      <b style="min-width:64px">Level ${lv}</b>
      <input id="pl${lv}" value="${aman(piringan[lv] || ASET_ID + lv + ".svga")}" placeholder="https://.../idlvl${lv}.svga" style="flex:1">
    </div>
    <div class="catatan">Format: SVGA, WebP, GIF atau gambar. Tempel tautannya di atas.</div></div>`).join("");
  $("isi").innerHTML = `<h1>ID Khusus · Piringan per Level</h1>${subNav("idk_piringan")}
    ${baris}
    <div class="baris"><button class="tbl" id="simpanPiringan" style="background:#16a34a">Simpan piringan</button></div>
    <div id="pesanIdk" class="pesan"></div>`;
  pasangSub();
  $("simpanPiringan").onclick = async () => {
    const levels = {};
    for (let lv = 1; lv <= 9; lv++) { const u = $("pl" + lv).value.trim(); if (u) levels[lv] = u; }
    tulis("pesanIdk", "Menyimpan piringan…", "info");
    try {
      await setDoc(doc(db, "settings", "sidPlates"), { levels, updatedAt: Date.now() }, { merge: true });
      try { await setBaru(rRefBaru(rtdbBaru, "sidPlates"), levels); } catch (e) { }
      tulis("pesanIdk", "Piringan level tersimpan.", "ok");
    } catch (e) { tulis("pesanIdk", "Gagal: " + galat(e)); }
  };
};

/* ---- 4. Beri ID ---- */
HAL.idk_beri = async () => {
  const { daftar } = await muatIdk();
  $("isi").innerHTML = `<h1>ID Khusus · Beri ID</h1>${subNav("idk_beri")}
    <div class="kartu">
      <label>ID resmi atau UID user</label><input id="bUid" placeholder="10010227">
      <label>ID khusus</label><select id="bWare">${daftar.map((x) => `<option value="${aman(x.id)}">${aman(x.value)} (Lv ${angka(x.plateLevel || 0)})</option>`).join("") || "<option value=''>Belum ada ID khusus</option>"}</select>
      <label>Durasi hari (0 = permanen)</label><input id="bHari" type="number" value="30">
      <div class="baris"><button class="tbl" id="kirimBeri">Beri ID</button></div>
      <div id="pesanIdk" class="pesan"></div>
    </div>`;
  pasangSub();
  $("kirimBeri").onclick = async () => {
    try {
      tulis("pesanIdk", "Memasang…", "info");
      const uid = await uidDari($("bUid").value);
      const wid = $("bWare").value;
      if (!wid) throw new Error("Pilih ID khusus dulu.");
      const hari = Number($("bHari").value || 0);
      const w = daftar.find((x) => x.id === wid);
      const ref = doc(db, "wallets", uid);
      const lama = await getDoc(ref);
      const data = lama.exists() ? lama.data() : {};
      const sid = { ...(data.sid || {}) };
      sid[wid] = hari > 0 ? Date.now() + hari * 86400000 : 0;
      const riwayat = Array.isArray(data.sidRiwayat) ? data.sidRiwayat : [];
      riwayat.push({ at: Date.now(), wareId: wid, value: w?.value || "", aksi: "beri", hari, oleh: auth.currentUser?.email || "panel" });
      const isi = { uid, sid, sidWorn: wid, sidAt: Date.now(), sidRiwayat: riwayat.slice(-40), diperbarui: Date.now() };
      await setDoc(ref, isi, { merge: true });
      await setDoc(doc(db, "users", uid), isi, { merge: true });
      // Profil publik (RTDB): jalur baca cadangan yang tidak bergantung izin dompet.
      try { await setBaru(rRefBaru(rtdbBaru, "pub/" + uid + "/sidWorn"), wid); } catch (e) { }
      tulis("pesanIdk", "ID " + (w?.value || "") + " diberikan dan langsung dipakai.", "ok");
    } catch (e) { tulis("pesanIdk", "Gagal: " + galat(e)); }
  };
};

/* ---- 5. Riwayat ---- */
HAL.idk_riwayat = async () => {
  $("isi").innerHTML = `<h1>ID Khusus · Riwayat</h1>${subNav("idk_riwayat")}<div id="isiRiwayat"><div class="catatan">Memuat riwayat…</div></div>`;
  pasangSub();
  const box = $("isiRiwayat");
  try {
    const q = query(collection(db, "wallets"), orderBy("sidAt", "desc"), limit(50));
    const hasil = await getDocs(q);
    const baris = [];
    for (const d of hasil.docs) {
      const data = d.data();
      const riwayat = Array.isArray(data.sidRiwayat) ? data.sidRiwayat : [];
      for (const r of riwayat.slice(-3).reverse()) {
        baris.push(`<tr>
          <td>${aman(await namaUser(d.id))}<br><span class="lencana">${aman(d.id.slice(0, 10))}</span></td>
          <td>${aman(r.value || "-")}</td>
          <td>${aman(r.aksi || "-")}${r.hari ? " · " + angka(r.hari) + " hari" : ""}</td>
          <td>${new Date(r.at).toLocaleString("id-ID")}<br><span class="lencana">${aman(r.oleh || "")}</span></td></tr>`);
      }
      if (data.sidWorn) baris.push(`<tr><td colspan="3" style="color:#8ea0c0">↳ sedang dipakai: ${aman(data.sidWorn)}</td>
        <td><button class="tbl kecil merah" data-cabutsid="${aman(d.id)}">Cabut</button></td></tr>`);
    }
    box.innerHTML = `<div class="kartu tbltabel"><table><thead><tr><th>User</th><th>ID</th><th>Aksi</th><th>Waktu</th></tr></thead>
      <tbody>${baris.join("") || '<tr><td colspan="4" class="kosong">Belum ada riwayat</td></tr>'}</tbody></table></div>`;
    box.querySelectorAll("[data-cabutsid]").forEach((b) => {
      b.onclick = async () => {
        if (!confirm("Cabut ID khusus user ini?")) return;
        const uid = b.dataset.cabutsid;
        const ref = doc(db, "wallets", uid);
        const lama = await getDoc(ref);
        const data = lama.exists() ? lama.data() : {};
        const riwayat = Array.isArray(data.sidRiwayat) ? data.sidRiwayat : [];
        const dipakai = data.sidWorn || "";
        riwayat.push({ at: Date.now(), wareId: dipakai, value: dipakai, aksi: "cabut", hari: 0, oleh: auth.currentUser?.email || "panel" });
        const kosong = { sid: {}, sidWorn: deleteField(), sidRiwayat: riwayat.slice(-40), diperbarui: Date.now() };
        await setDoc(ref, kosong, { merge: true });
        await setDoc(doc(db, "users", uid), kosong, { merge: true });
        try { await hapusBaru(rRefBaru(rtdbBaru, "pub/" + uid + "/sidWorn")); } catch (e) { }
        bukaHalaman("idk_riwayat");
      };
    });
  } catch (e) { box.innerHTML = '<div class="pesan">' + aman(galat(e)) + "</div>"; }
};

/* ================= HALAMAN: banner ================= */
/* ================= unggah gambar banner (rasio 1:3) ================= */
const FUNGSI_ASET = "https://superagent-74f44334.base44.app/functions/rapsUnggahAset";
const RASIO_BANNER = 3; // lebar : tinggi = 3 : 1

/** Potong tengah gambar ke rasio 1:3 lalu kecilkan, hasilnya Blob JPEG. */
function potongRasio(berkas, rasio = RASIO_BANNER, lebarMaks = 1200) {
  return new Promise((selesai, gagal) => {
    const url = URL.createObjectURL(berkas);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const rasioAsli = img.width / img.height;
      let sx = 0, sy = 0, sw = img.width, sh = img.height;
      if (rasioAsli > rasio) {            // terlalu lebar: potong kiri-kanan
        sw = Math.round(img.height * rasio);
        sx = Math.round((img.width - sw) / 2);
      } else if (rasioAsli < rasio) {     // terlalu tinggi: potong atas-bawah
        sh = Math.round(img.width / rasio);
        sy = Math.round((img.height - sh) / 2);
      }
      const lebar = Math.min(lebarMaks, sw);
      const tinggi = Math.round(lebar / rasio);
      const kanvas = document.createElement("canvas");
      kanvas.width = lebar; kanvas.height = tinggi;
      const ctx = kanvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, lebar, tinggi);
      kanvas.toBlob((b) => b ? selesai(b) : gagal(new Error("Gagal mengolah gambar")), "image/jpeg", 0.9);
    };
    img.onerror = () => { URL.revokeObjectURL(url); gagal(new Error("Berkas ini bukan gambar")); };
    img.src = url;
  });
}

function blobKeBase64(b) {
  return new Promise((selesai, gagal) => {
    const r = new FileReader();
    r.onload = () => selesai(String(r.result || "").replace(/^data:[^,]*,/, ""));
    r.onerror = () => gagal(new Error("Gagal membaca berkas"));
    r.readAsDataURL(b);
  });
}

/** Unggah gambar banner ke repo aset gratis, kembalikan URL publiknya. */
async function unggahBanner(berkas, lapor) {
  if (!auth.currentUser) throw new Error("Sesi login tidak ada, muat ulang panel lalu masuk lagi");
  lapor("Memotong gambar ke rasio 1:3…");
  const blob = await potongRasio(berkas);
  if (blob.size > 8 * 1024 * 1024) throw new Error("Gambar terlalu besar setelah dipotong");
  lapor("Mengunggah…");
  const idToken = await auth.currentUser.getIdToken();
  const data = await blobKeBase64(blob);
  const nama = "banner_" + Date.now() + ".jpg";
  const r = await fetch(FUNGSI_ASET, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, folder: "banner", nama, contentType: "image/jpeg", data })
  });
  const j = await r.json().catch(() => null);
  if (!j || !j.ok) throw new Error((j && j.e) || ("HTTP " + r.status));
  return j.url;
}

/** Unggah aset umum: folder, rasio (lebar/tinggi), lebar maksimum. */
async function unggahAset(berkas, folder, rasio, lebarMaks, lapor) {
  if (!auth.currentUser) throw new Error("Sesi login tidak ada, muat ulang panel lalu masuk lagi");
  if (lapor) lapor("Menyiapkan gambar…");
  const blob = await potongRasio(berkas, rasio, lebarMaks);
  if (blob.size > 8 * 1024 * 1024) throw new Error("Gambar terlalu besar setelah dipotong");
  if (lapor) lapor("Mengunggah…");
  const idToken = await auth.currentUser.getIdToken();
  const data = await blobKeBase64(blob);
  const nama = folder + "_" + Date.now() + ".jpg";
  const r = await fetch(FUNGSI_ASET, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken, folder, nama, contentType: "image/jpeg", data })
  });
  const j = await r.json().catch(() => null);
  if (!j || !j.ok) throw new Error((j && j.e) || ("HTTP " + r.status));
  return j.url;
}

const SLOT_VIP = [
  { k: "badge", nama: "Badge", rasio: 1 },
  { k: "medal", nama: "Medali", rasio: 1 },
  { k: "frame", nama: "Bingkai", rasio: 1 },
  { k: "bubble", nama: "Balon chat", rasio: 1 },
  { k: "cardbg", nama: "Latar kartu", rasio: 0.75 },
  { k: "title", nama: "Gelar", rasio: 3 },
  { k: "entry", nama: "Entry room", rasio: 3 },
];

HAL.vip19 = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const peta = {};
  snap.docs.forEach((d) => {
    const x = d.data();
    if (x.meta !== true) return;
    peta[Number(x.n || 0) + "_" + (x.slot || "")] = x.url || "";
  });
  const baris = [];
  for (let n = 1; n <= 9; n++) {
    const sel = SLOT_VIP.map((s) => {
      const url = peta[n + "_" + s.k] || "";
      return `<div class="selVip">
        <div class="kcl">${url ? `<img src="${aman(url)}" alt="">` : '<span>kosong</span>'}</div>
        <div class="nmS">${s.nama}</div>
        <label class="tbl kecil biru" style="text-align:center;display:block">Pilih
          <input type="file" accept="image/*" hidden data-n="${n}" data-slot="${s.k}" data-rasio="${s.rasio}">
        </label>
      </div>`;
    }).join("");
    baris.push(`<div class="kartu vipBaris"><div class="vipKepala">VIP ${n}</div><div class="vipSel">${sel}</div></div>`);
  }
  $("isi").innerHTML = `<h1>VIP 1 sampai 9</h1>
    <div class="catatan" style="margin-bottom:10px">Unggah gambar untuk tiap tingkat. Rasio dipotong otomatis sesuai jenis aset, lalu tersimpan sebagai aset VIP yang dibaca aplikasi.</div>
    <div class="baris"><button class="tbl biru" id="imporSvip">Impor aset SVIP dari berkas (30 aset)</button></div>
    <div id="vipPesan" class="pesan"></div>
    ${baris.join("")}`;

  $("imporSvip").onclick = async () => {
    const pesan = $("vipPesan");
    pesan.className = "pesan";
    pesan.textContent = "Mengambil daftar aset…";
    try {
      const r = await fetch("https://cdn.jsdelivr.net/gh/tagalungpey-stack/RAPS-STAR-ASET@main/vip/manifest.json?t=" + Date.now());
      const daftar = await r.json();
      let sudah = 0;
      for (const a of daftar) {
        const id = "vip_" + a.n + "_" + a.slot;
        await setDoc(doc(db, "vipConfig", id), {
          id, n: Number(a.n), slot: a.slot, meta: true, kind: a.kind || "image",
          url: a.url, hasData: false, chunks: 0, poster: "", updatedAt: Date.now()
        }, { merge: true });
        sudah++;
        pesan.textContent = "Menyimpan " + sudah + " dari " + daftar.length + "…";
      }
      pesan.className = "pesan ok";
      pesan.textContent = "Selesai. " + sudah + " aset VIP tersimpan dan langsung terbaca aplikasi.";
      await HAL.vip19();
    } catch (e) {
      pesan.className = "pesan galat";
      pesan.textContent = "Gagal impor: " + (e.message || e);
    }
  };

  $("isi").querySelectorAll('input[type="file"]').forEach((f) => {
    f.onchange = async () => {
      const berkas = f.files && f.files[0];
      if (!berkas) return;
      const n = Number(f.dataset.n), slot = f.dataset.slot, rasio = Number(f.dataset.rasio);
      const pesan = $("vipPesan");
      pesan.className = "pesan";
      pesan.textContent = "Mengunggah VIP " + n + " " + slot + "…";
      try {
        const url = await unggahAset(berkas, "vip", rasio, rasio >= 2 ? 1200 : 600, (t) => { pesan.textContent = t; });
        const id = "vip_" + n + "_" + slot;
        await setDoc(doc(db, "vipConfig", id), {
          id, n, slot, meta: true, kind: "image", url,
          hasData: false, chunks: 0, poster: "", updatedAt: Date.now()
        }, { merge: true });
        pesan.className = "pesan ok";
        pesan.textContent = "VIP " + n + " " + slot + " tersimpan.";
        await HAL.vip19();
      } catch (e) {
        pesan.className = "pesan galat";
        pesan.textContent = "Gagal: " + (e.message || e);
      }
    };
  });
};

/* ================= Gift (tab Hadiah dan Cashback di room) ================= */
/* ================= Tag Official ================= */
HAL.tag = async () => {
  const snap = await getDocs(collection(db, "vipConfig"));
  const item = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
    .filter((x) => (x.slot || "") === "title" && String(x.id).startsWith("tag_official_"));
  const kartu = item.map((x) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(x.url || "")}');background-size:contain"></div>
      <div class="info"><b>${aman(x.name || x.id)}</b>
        <span>${angka(x.price)} coin · ${angka(x.days)} hari</span>
        <div class="aksi">
          <button class="tbl kecil biru" data-edit="${aman(x.id)}">Edit harga</button>
          <button class="tbl kecil" data-give="${aman(x.id)}">Give ke ID</button>
          <button class="tbl kecil merah" data-hapus="${aman(x.id)}">Hapus</button>
        </div>
      </div></div>`).join("") || '<div class="kosong">Belum ada tag official di aplikasi</div>';

  $("isi").innerHTML = `<h1>Tag Official</h1>
    <div class="catatan" style="margin-bottom:10px">Tag tampil sebagai gelar bergambar di sebelah nama. Tekan tombol di bawah untuk memasukkan 13 tag resmi ke Store aplikasi.</div>
    <div class="baris"><button class="tbl biru" id="imporTag">Impor 13 tag official ke Store</button></div>
    <div id="tagPesan" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;

  $("imporTag").onclick = async () => {
    const pesan = $("tagPesan");
    pesan.className = "pesan"; pesan.textContent = "Mengambil daftar tag…";
    try {
      const r = await fetch("https://cdn.jsdelivr.net/gh/tagalungpey-stack/RAPS-STAR-ASET@main/tag/manifest.json?t=" + Date.now());
      const daftar = await r.json();
      let n = 0;
      for (const a of daftar) {
        await setDoc(doc(db, "vipConfig", a.id), {
          id: a.id, slot: "title", name: a.name, url: a.url, kind: "image",
          price: 100000, days: 30, order: Date.now() + n, store: true, meta: false,
          hasData: false, updatedAt: Date.now()
        }, { merge: true });
        n++;
        pesan.textContent = "Menyimpan " + n + " dari " + daftar.length + "…";
      }
      pesan.className = "pesan ok";
      pesan.textContent = "Selesai. " + n + " tag official masuk Store.";
      await HAL.tag();
    } catch (e) { pesan.className = "pesan galat"; pesan.textContent = "Gagal: " + (e.message || e); }
  };

  document.querySelectorAll("[data-edit]").forEach((b) => {
    const id = b.dataset.edit;
    const x = item.find((y) => y.id === id) || {};
    b.onclick = () => modal("Edit " + (x.name || id), `
      <label>Harga (coin)</label><input id="tHarga" type="number" value="${Number(x.price || 0)}">
      <label>Masa aktif (hari)</label><input id="tHari" type="number" value="${Number(x.days || 30)}">
      <label>Nama tag</label><input id="tNama" value="${aman(x.name || id)}">`,
      async () => {
        await setDoc(doc(db, "vipConfig", id), {
          price: Number($("tHarga").value || 0),
          days: Number($("tHari").value || 30),
          name: $("tNama").value.trim() || x.name || id,
          updatedAt: Date.now()
        }, { merge: true });
      });
  });

  document.querySelectorAll("[data-give]").forEach((b) => {
    const id = b.dataset.give;
    const x = item.find((y) => y.id === id) || {};
    b.onclick = () => modal("Give " + (x.name || id), `
      <label>ID atau UID penerima</label><input id="gUid" placeholder="mis. 100001">
      <label>Masa aktif (hari)</label><input id="gHari" type="number" value="${Number(x.days || 30)}">
      <div class="catatan">Tag langsung masuk ke tas akun itu, dan bisa dipakai sebagai gelar tanpa membeli.</div>`,
      async () => {
        const masuk = $("gUid").value.trim();
        if (!masuk) throw new Error("ID penerima wajib diisi.");
        let uid = masuk;
        if (/^\d+$/.test(masuk)) {
          const d1 = await getDoc(doc(db, "userIds", masuk));
          uid = (d1.exists() && d1.data().uid) || "";
          if (!uid) {
            const q = await getDocs(query(collection(db, "userIds"), where("userId", "==", masuk)));
            uid = q.docs.length ? (q.docs[0].data().uid || "") : "";
          }
          if (!uid) throw new Error("ID " + masuk + " tidak ditemukan.");
        }
        const hari = Number($("gHari").value || 30);
        const habis = Date.now() + hari * 86400000;
        // Tag langsung dipakai: masuk tas, dipasang sebagai gelar, dan
        // ditulis ke profil publik supaya terlihat oleh semua orang.
        await setDoc(doc(db, "wallets", uid), {
          inv: { [id]: habis },
          equip: { title: id },
          diperbarui: Date.now()
        }, { merge: true });
        await setDoc(doc(db, "users", uid), { title: id }, { merge: true });
        try { await setBaru(rRefBaru(rtdbBaru, "pub/" + uid + "/title"), id); } catch (e) { }
        return "Tag terkirim dan langsung dipakai " + masuk;
      });
  });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus tag ini?")) return;
      await deleteDoc(doc(db, "vipConfig", b.dataset.hapus));
      bukaHalaman("tag");
    };
  });
};

HAL.gift = async () => {
  let daftar = {};
  try {
    const sn = await rGetBaru(rRefBaru(rtdbBaru, "giftCfg"));
    if (sn.exists()) daftar = sn.val() || {};
  } catch (e) {
    $("isi").innerHTML = `<h1>Gift</h1><div class="catatan">Gagal membaca gift: ${aman(e.message || e)}</div>`;
    return;
  }
  const item = Object.entries(daftar).map(([id, g]) => ({ id, ...g }));
  const kartu = item.map((g) => `
    <div class="kartu item">
      <div class="gbr" style="background-image:url('${aman(g.icon || g.mediaUrl || "")}')">${g.icon || g.mediaUrl ? "" : aman(g.emoji || "🎁")}</div>
      <div class="info"><b>${aman(g.name || g.id)}</b>
        <span>${angka(g.price)} coin</span>
        <span class="lencana ${g.cashback || Number(g.cbRate) > 0 ? "hijau" : ""}">${g.cashback || Number(g.cbRate) > 0 ? "Tab Cashback" : "Tab Hadiah"}</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(g.id)}">Hapus</button></div>
      </div></div>`).join("") || '<div class="kosong">Belum ada gift. Room akan menampilkan "Belum ada gift" sampai kamu menambah.</div>';

  $("isi").innerHTML = `<h1>Gift</h1>
    <div class="catatan" style="margin-bottom:10px">Gift biasa tampil di tab <b>Hadiah</b> room. Gift dengan saklar <b>Cashback</b> menyala tampil di tab <b>Cashback</b>.</div>
    <div class="baris"><button class="tbl" id="tambahGift">+ New Gift</button>
      <button class="tbl biru" id="giftAwal">Isi 10 gift standar</button></div>
    <div id="giftPesan" class="pesan"></div>
    <div class="kisi">${kartu}</div>`;

  $("tambahGift").onclick = () => modal("New Gift", `
    <label>Nama gift</label><input id="gfNama" placeholder="Mawar">
    <div class="dua"><div><label>Emoji</label><input id="gfEmoji" value="🎁"></div>
    <div><label>Harga (coin)</label><input id="gfHarga" type="number" value="100"></div></div>
    <label>Gambar ikon (pilih berkas)</label><input id="gfFile" type="file" accept="image/*">
    <div class="catatan" id="gfInfo"></div>
    <label>atau tautan ikon</label><input id="gfIcon" placeholder="https://cdn.jsdelivr.net/gh/...">
    <label>Tautan animasi (opsional, svga/mp4/webp)</label><input id="gfMedia" placeholder="https://...">
    <div class="dua"><div><label>Jenis animasi</label><select id="gfJenis">
      <option value="">Tanpa</option><option value="svga">SVGA</option><option value="mp4">MP4</option><option value="image">Gambar</option></select></div>
    <div><label>Tab</label><select id="gfCb">
      <option value="0">Hadiah (biasa)</option><option value="1">Cashback</option></select></div></div>
    <div class="dua"><div><label>Peluang cashback (%)</label><input id="gfCbRate" type="number" value="0"></div>
    <div><label>Hadiah cashback (coin)</label><input id="gfCbHarga" type="number" value="0"></div></div>`,
    async () => {
      const nama = $("gfNama").value.trim();
      if (!nama) throw new Error("Nama gift wajib diisi.");
      let icon = $("gfIcon").value.trim();
      const f = $("gfFile").files && $("gfFile").files[0];
      if (f) icon = await unggahAset(f, "gift", 1, 512, (t) => { $("gfInfo").textContent = t; });
      const cb = $("gfCb").value === "1";
      const id = "gift_" + Date.now();
      const data = {
        name: nama, emoji: $("gfEmoji").value.trim() || "🎁", icon,
        price: Number($("gfHarga").value || 0), mediaUrl: $("gfMedia").value.trim(),
        mediaType: $("gfJenis").value, special: false, rocket: false, cashback: cb,
        jpRate: 0, jpMult: 0, cbRate: cb ? Number($("gfCbRate").value || 0) : 0,
        cbPrice: cb ? Number($("gfCbHarga").value || 0) : 0
      };
      await setBaru(rRefBaru(rtdbBaru, "giftCfg/" + id), data);
      await setDoc(doc(db, "gifts", id), { ...data, diperbarui: serverTimestamp() }, { merge: true });
    });

  $("giftAwal").onclick = async () => {
    const standar = [
      ["Mawar","🌹",100,0],["Hati","💖",500,0],["Mahkota","👑",2000,0],
      ["Mobil","🏎️",5000,0],["Istana","🏰",20000,0],["Naga","🐉",50000,0],
      ["Kotak Hoki","🎁",1000,1],["Bintang Emas","⭐",5000,1],["Koin Emas","🪙",20000,1],["Jackpot","💎",100000,1],
    ];
    const pesan = $("giftPesan");
    pesan.className = "pesan"; pesan.textContent = "Menyimpan gift standar…";
    try {
      for (const [nama, emoji, harga, cb] of standar) {
        const id = "gift_" + nama.toLowerCase().replace(/[^a-z0-9]/g, "");
        const data = { name: nama, emoji, icon: "", price: harga, mediaUrl: "", mediaType: "",
          special: false, rocket: false, cashback: cb === 1, jpRate: 0, jpMult: 0,
          cbRate: cb === 1 ? 70 : 0, cbPrice: 0 };
        await setBaru(rRefBaru(rtdbBaru, "giftCfg/" + id), data);
        await setDoc(doc(db, "gifts", id), { ...data, diperbarui: serverTimestamp() }, { merge: true });
      }
      pesan.className = "pesan ok"; pesan.textContent = "10 gift tersimpan (6 Hadiah, 4 Cashback).";
      await HAL.gift();
    } catch (e) { pesan.className = "pesan galat"; pesan.textContent = "Gagal: " + (e.message || e); }
  };

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus gift ini?")) return;
      const id = b.dataset.hapus;
      try { await hapusBaru(rRefBaru(rtdbBaru, "giftCfg/" + id)); } catch (e) { alert(galat(e)); return; }
      try { await deleteDoc(doc(db, "gifts", id)); } catch (e) { }
      bukaHalaman("gift");
    };
  });
};

HAL.banner = async () => {
  const snap = await getDocs(collection(db, "banners"));
  const kartu = snap.docs.map((d) => {
    const b = d.data();
    const adaGambar = !!(b.imageUrl || "").trim();
    return `<div class="kartu bn">
      <div class="bnGbr">${adaGambar
        ? `<img src="${aman(b.imageUrl)}" alt="" loading="lazy">`
        : '<div class="bnKosong">Tanpa gambar</div>'}</div>
      <div class="bnInfo"><b>${aman(b.title || "(tanpa judul)")}</b>
        <span>${aman(b.subtitle || "")}</span>
        <span>${aman(b.link || "tanpa tautan")}</span>
        <span class="catatan">${b.active === false ? "Disembunyikan" : "Tampil"} · urutan ${aman(String(b.order ?? 0))}</span>
        <div class="aksi"><button class="tbl kecil merah" data-hapus="${aman(d.id)}">Hapus</button></div>
      </div></div>`;
  }).join("") || '<div class="kosong">Belum ada banner</div>';

  $("isi").innerHTML = `<h1>Banner</h1>
    <div class="catatan" style="margin-bottom:10px">Tampilan di sini sama dengan di aplikasi (rasio 3:1). Banner yang gambarnya sudah bertulisan tidak ditimpa teks.</div>
    <div class="baris"><button class="tbl" id="tambahBanner">+ New Banner</button></div>
    <div class="kisiBn">${kartu}</div>`;

  // Pemilih berkas: potong ke 1:3, unggah, lalu isi otomatis kolom tautan.
  const pasangPilih = () => {
    const f = $("bFile");
    if (!f) return;
    const u = $("bUrl");
    if (u) u.oninput = () => {
      const alamat = u.value.trim();
      const info = $("bInfo"), pr = $("bPratinjau"), gbr = $("bGbr");
      if (!alamat) { pr.style.display = "none"; return; }
      const im = new Image();
      im.onload = () => {
        pr.style.display = "block"; gbr.src = alamat;
        const r = im.width / im.height;
        info.textContent = Math.abs(r - 3) < 0.05
          ? "Rasio " + im.width + "×" + im.height + " (3:1), pas."
          : "Peringatan: gambar ini " + im.width + "×" + im.height + " (bukan 3:1), akan terpotong di aplikasi. Lebih baik pilih berkas supaya dipotong otomatis.";
      };
      im.onerror = () => { pr.style.display = "block"; info.textContent = "Gambar tidak bisa dimuat dari tautan ini."; };
      im.src = alamat;
    };
    f.onchange = async () => {
      const berkas = f.files?.[0];
      if (!berkas) return;
      window.__bannerUrlSiap = "";
      window.__unggahBannerSedang = true;
      const pratinjau = $("bPratinjau"), gbr = $("bGbr"), info = $("bInfo");
      pratinjau.style.display = "block";
      gbr.src = URL.createObjectURL(berkas);
      info.textContent = "Memotong gambar ke rasio 1:3…";
      try {
        const url = await unggahBanner(berkas, (m) => { info.textContent = m; });
        window.__bannerUrlSiap = url;
        $("bUrl").value = url;
        info.textContent = "Siap. Gambar 1:3 tersimpan.";
      } catch (e) {
        info.textContent = "Gagal: " + (e.message || e);
        $("bUrl").value = "";
      } finally {
        window.__unggahBannerSedang = false;
      }
    };
  };

  $("tambahBanner").onclick = () => { modal("New Banner", `
    <label>Judul</label><input id="bJudul" placeholder="Event Spesial">
    <label>Subjudul</label><input id="bSub" placeholder="Kumpulkan poin dan menangkan hadiah">
    <label>Gambar banner (otomatis dipotong rasio 3:1, ideal 1200×400)</label>
    <input id="bFile" type="file" accept="image/*">
    <div id="bPratinjau" style="display:none;margin-top:8px">
      <div style="width:100%;aspect-ratio:3/1;border-radius:10px;overflow:hidden;border:1px solid var(--garis)">
        <img id="bGbr" style="width:100%;height:100%;object-fit:cover;display:block">
      </div>
      <div class="catatan" id="bInfo" style="margin-top:6px"></div>
    </div>
    <label>Tautan gambar (boleh tempel URL sendiri)</label><input id="bUrl" placeholder="https://cdn.jsdelivr.net/gh/...">
    <label>Tautan saat diklik (opsional)</label><input id="bLink" placeholder="https://...">
    <div class="dua"><div><label>Urutan</label><input id="bOrder" type="number" value="0"></div>
    <div><label>Status</label><select id="bAktif"><option value="1">Tampil</option><option value="0">Sembunyi</option></select></div></div>`,
    async () => {
      const berkas = $("bFile")?.files?.[0];
      let url = $("bUrl").value.trim();
      if (berkas) {
        if (window.__unggahBannerSedang) throw new Error("Gambar masih diunggah, tunggu sebentar");
        url = window.__bannerUrlSiap || "";
        if (!url) throw new Error("Gambar belum selesai diunggah, pilih ulang lalu tunggu");
      }
      if (!url) throw new Error("Pilih gambar banner dulu");
      const id = "b" + Date.now();
      await setDoc(doc(db, "banners", id), {
        title: $("bJudul").value.trim(), subtitle: $("bSub").value.trim(),
        imageUrl: url, link: $("bLink").value.trim(),
        order: Number($("bOrder").value || 0), active: $("bAktif").value === "1"
      });
    }); pasangPilih(); };

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus banner ini?")) return;
      await deleteDoc(doc(db, "banners", b.dataset.hapus));
      bukaHalaman("banner");
    };
  });
};

/* ================= HALAMAN: game ================= */
HAL.game = async () => {
  const snap = await getDocs(collection(db, "gameConfig"));
  const baris = snap.docs.map((d) => {
    const g = d.data();
    return `<tr><td>${aman(g.name || d.id)}</td><td><span class="lencana">${aman(d.id)}</span></td>
      <td>${aman(g.url || "-")}</td>
      <td><span class="lencana ${g.active === false ? "merah" : "hijau"}">${g.active === false ? "nonaktif" : "aktif"}</span></td>
      <td><button class="tbl kecil merah" data-hapus="${aman(d.id)}">Hapus</button></td></tr>`;
  }).join("") || '<tr><td colspan="5" class="kosong">Belum ada game</td></tr>';

  $("isi").innerHTML = `<h1>Game</h1>
    <div class="baris"><button class="tbl" id="tambahGame">+ New Game</button></div>
    <div class="kartu tbltabel"><table>
      <thead><tr><th>Nama</th><th>ID</th><th>Tautan</th><th>Status</th><th></th></tr></thead>
      <tbody>${baris}</tbody></table></div>`;

  $("tambahGame").onclick = () => modal("New Game", `
    <label>ID game</label><input id="gId" placeholder="ludo">
    <label>Nama</label><input id="gNama" placeholder="Ludo Star">
    <label>Tautan game</label><input id="gUrl" placeholder="https://...">
    <label>Status</label><select id="gAktif"><option value="1">Aktif</option><option value="0">Nonaktif</option></select>`,
    async () => {
      const id = $("gId").value.trim().replace(/[^a-zA-Z0-9_-]/g, "");
      if (!id) throw new Error("ID game wajib diisi.");
      await setDoc(doc(db, "gameConfig", id), {
        id, name: $("gNama").value.trim() || id, url: $("gUrl").value.trim(),
        active: $("gAktif").value === "1", updatedAt: Date.now()
      }, { merge: true });
    });

  document.querySelectorAll("[data-hapus]").forEach((b) => {
    b.onclick = async () => {
      if (!confirm("Hapus game ini?")) return;
      await deleteDoc(doc(db, "gameConfig", b.dataset.hapus));
      bukaHalaman("game");
    };
  });
};

/* ================= HALAMAN: coin ================= */
HAL.coin = async () => {
  $("isi").innerHTML = `<h1>Coin</h1>
    <div class="kartu">
      <label>ID atau UID user</label><input id="cUid" placeholder="10010227">
      <div class="baris" style="margin-top:12px">
        <input id="cJumlah" type="number" value="1000" style="max-width:160px">
        <button class="tbl" id="cKirim">Kirim coin</button>
        <button class="tbl biru" id="cSet">Set saldo</button>
        <button class="tbl merah" id="cNol">Reset ke 0</button>
      </div>
      <div class="pesan" id="cPesan"></div>
    </div>`;

  const uid = async () => uidDari($("cUid").value);
  $("cKirim").onclick = async () => {
    try {
      const u = await uid();
      await setDoc(doc(db, "wallets", u), { coins: increment(Number($("cJumlah").value || 0)), diperbarui: serverTimestamp() }, { merge: true });
      tulis("cPesan", "Coin terkirim ke " + u.slice(0, 10) + ".", "ok");
    } catch (e) { tulis("cPesan", galat(e), ""); }
  };
  $("cSet").onclick = async () => {
    try {
      const u = await uid();
      await setDoc(doc(db, "wallets", u), { coins: Number($("cJumlah").value || 0), diperbarui: serverTimestamp() }, { merge: true });
      tulis("cPesan", "Saldo diset.", "ok");
    } catch (e) { tulis("cPesan", galat(e), ""); }
  };
  $("cNol").onclick = async () => {
    try {
      const u = await uid();
      await setDoc(doc(db, "wallets", u), { coins: 0, diperbarui: serverTimestamp() }, { merge: true });
      tulis("cPesan", "Saldo direset ke 0.", "ok");
    } catch (e) { tulis("cPesan", galat(e), ""); }
  };
};

/* ================= HALAMAN: blokir ================= */
HAL.blokir = async () => {
  const snap = await getDocs(collection(db, "banned"));
  const baris = snap.docs.map((d) => {
    const b = d.data();
    return `<tr><td><span class="lencana">${aman(d.id.slice(0, 12))}</span></td>
      <td>${aman(b.reason || "-")}</td><td>${aman(b.oleh || "-")}</td>
      <td><button class="tbl kecil abu" data-buka="${aman(d.id)}">Buka blokir</button></td></tr>`;
  }).join("") || '<tr><td colspan="4" class="kosong">Tidak ada user diblokir</td></tr>';

  $("isi").innerHTML = `<h1>Blokir</h1>
    <div class="baris"><button class="tbl" id="tambahBlokir">+ New Blokir</button></div>
    <div class="kartu tbltabel"><table>
      <thead><tr><th>UID</th><th>Alasan</th><th>Oleh</th><th></th></tr></thead>
      <tbody>${baris}</tbody></table></div>`;

  $("tambahBlokir").onclick = () => modal("New Blokir", `
    <label>ID atau UID user</label><input id="blUid" placeholder="10010227">
    <label>Alasan</label><input id="blAlasan" placeholder="Melanggar aturan">`,
    async () => {
      const uid = await uidDari($("blUid").value);
      await setDoc(doc(db, "banned", uid), {
        reason: $("blAlasan").value.trim() || "Diblokir dari panel",
        oleh: auth.currentUser?.email || "", waktu: serverTimestamp()
      });
    });

  document.querySelectorAll("[data-buka]").forEach((b) => {
    b.onclick = async () => {
      await deleteDoc(doc(db, "banned", b.dataset.buka));
      bukaHalaman("blokir");
    };
  });
};

/* ================= HALAMAN: rilis ================= */

/* ================= diagnosa dompet ================= */
HAL.diagnosa = async () => {
  $("isi").innerHTML = `<h1>Diagnosa dompet</h1>
    <div class="kartu" style="padding:16px">
      <label>ID angka, UID, atau email user</label>
      <input id="dgCari" placeholder="100000">
      <div class="baris" style="margin-top:12px"><button class="tbl" id="dgTombol">Periksa</button></div>
      <div id="dgHasil" style="margin-top:14px"></div>
    </div>
    <div class="kartu tbltabel" style="margin-top:14px">
      <div style="padding:12px 14px" class="catatan">Dompet dengan coin terbanyak (bukti coin benar-benar tersimpan):</div>
      <table><thead><tr><th>Dokumen dompet</th><th>Coin</th><th>Diamond</th></tr></thead>
      <tbody id="dgTop"><tr><td colspan="3" class="kosong">Memuat…</td></tr></tbody></table>
    </div>`;

  $("dgTombol").onclick = async () => {
    const kotak = $("dgHasil");
    kotak.innerHTML = '<div class="catatan">Memeriksa…</div>';
    try {
      const uid = await uidDari($("dgCari").value);
      const w = await getDoc(doc(db, "wallets", uid));
      const d = w.exists() ? w.data() : null;
      kotak.innerHTML = `<div class="catatan">UID tujuan: <b style="word-break:break-all">${aman(uid)}</b></div>
        <div class="catatan" style="margin-top:8px">Dokumen: <code>wallets/${aman(uid)}</code> ${d ? "ada" : "<b>tidak ada</b>"}</div>
        <div class="catatan" style="margin-top:8px">Coin: <b>${d ? aman(String(d.coins ?? 0)) : "0"}</b> · Diamond: <b>${d ? aman(String(d.diamonds ?? 0)) : "0"}</b> · VIP: <b>${d ? aman(String(d.vip ?? 0)) : "0"}</b></div>
        <div class="catatan" style="margin-top:10px">Cocokkan UID di atas dengan penanda di tab Saya aplikasi (baris kecil paling bawah: RAPS STAR v… · dompet …).</div>`;
    } catch (e) { kotak.innerHTML = `<div class="catatan">${aman(galat(e))}</div>`; }
  };

  try {
    const snap = await getDocs(query(collection(db, "wallets"), orderBy("coins", "desc"), limit(20)));
    const baris = snap.docs.map((d) => {
      const x = d.data();
      return `<tr><td><span class="lencana">${aman(d.id.slice(0, 14))}</span></td>
        <td>${aman(String(x.coins ?? 0))}</td><td>${aman(String(x.diamonds ?? 0))}</td></tr>`;
    }).join("") || '<tr><td colspan="3" class="kosong">Belum ada dompet berisi coin</td></tr>';
    $("dgTop").innerHTML = baris;
  } catch (e) {
    $("dgTop").innerHTML = `<tr><td colspan="3" class="kosong">${aman(galat(e))}</td></tr>`;
  }
};

HAL.rilis = async () => {
  const ambil = async (u) => { try { const r = await fetch(u + "?t=" + Date.now()); return await r.json(); } catch { return null; } };
  const info = await ambil("https://tagalungpey-stack.github.io/RAPS-STAR-APK/unduh/build-info.json");
  const patch = await ambil("https://tagalungpey-stack.github.io/RAPS-STAR-APK/unduh/patch-info.json");
  if (!info) { $("isi").innerHTML = '<div class="kosong">Info rilis tidak bisa dibaca.</div>'; return; }
  const mb = (n) => (Number(n || 0) / 1048576).toFixed(1) + " MB";
  const p = (patch?.patch || [])[0];
  $("isi").innerHTML = `<h1>Rilis aplikasi</h1>
    <div class="angka">
      <div class="kartu"><b>v${aman(info.versi)}</b><span>Versi terbaru</span></div>
      <div class="kartu"><b>${mb(info.ukuran_apk)}</b><span>APK penuh</span></div>
      <div class="kartu"><b>${p ? mb(p.arm64?.ukuran) : "–"}</b><span>Patch terkecil</span></div>
    </div>
    <div class="kartu">
      <div class="catatan" style="white-space:pre-wrap">${aman(info.catatan || "")}</div>
      <div class="baris" style="margin-top:12px">
        <a class="tbl" href="https://tagalungpey-stack.github.io/RAPS-STAR-APK/" target="_blank" rel="noopener">Buka halaman unduh</a>
      </div>
    </div>`;
};

/* ================= Cashback =================
 * Ditulis ke Realtime Database pub/_cashbackCfg dan langsung dipakai aplikasi,
 * tanpa perlu build ulang. Angka utama: aktif/tidak, peluang dapat cashback,
 * batas atas persen, dan peluang zonk.
 */
HAL.cashback = async () => {
  const bawaan = {
    on: true, modePersen: true, capPct: 12000, recvPct: 70,
    diamondPct: 5, diamondBiasaPct: 100, kembaliPct: 0,
    bebasZonkMulai: 0, jpMin: 50000,
  };
  let cfg = { ...bawaan };
  try {
    const sn = await rGetBaru(rRefBaru(rtdbBaru, "pub/_cashbackCfg"));
    if (sn.exists()) cfg = { ...bawaan, ...(sn.val() || {}) };
  } catch (e) {
    $("isi").innerHTML = `<h1>Cashback</h1><div class="catatan">Gagal membaca pengaturan: ${aman(e.message || e)}</div>`;
    return;
  }

  $("isi").innerHTML = `<h1>Cashback</h1>
    <div class="kartu" style="max-width:640px">
      <div class="catatan">Cashback gift diatur di sini dan langsung berlaku di aplikasi. <b>Peluang dapat</b> 70 berarti 70% kiriman gift mendapat cashback. <b>Batas atas</b> adalah persen maksimum dari harga gift. <b>Peluang zonk</b> adalah bagian yang tidak dapat apa-apa, jadi sebaiknya kecil.</div>
      <div class="dua">
        <div><label>Cashback aktif</label><select id="cbOn">
          <option value="1" ${cfg.on === false ? "" : "selected"}>Aktif</option>
          <option value="0" ${cfg.on === false ? "selected" : ""}>Mati</option></select></div>
        <div><label>Peluang dapat cashback (%)</label><input id="cbPct" type="number" min="0" max="100" value="${Number(cfg.recvPct ?? 70)}"></div>
      </div>
      <div class="dua">
        <div><label>Batas atas cashback (% dari harga)</label><input id="cbCap" type="number" min="1" max="100000" value="${Number(cfg.capPct ?? 12000)}"></div>
        <div><label>Peluang zonk (%)</label><input id="cbZonk" type="number" min="0" max="100" value="${Math.max(0, Math.min(100, Number(cfg.bebasZonkMulai ?? 0) === 0 ? 8 : Number(cfg.bebasZonkMulai)))}"></div>
      </div>
      <div class="dua">
        <div><label>Minimal gift untuk cashback (coin)</label><input id="cbMin" type="number" min="0" value="${Number(cfg.jpMin ?? 50000)}"></div>
        <div><label>Cashback ke penerima (%)</label><input id="cbRecv" type="number" min="0" max="100" value="${Number(cfg.recvPct ?? 70)}"></div>
      </div>
      <div class="baris" style="margin-top:14px">
        <button class="tbl" id="cbSimpan">Simpan</button>
        <button class="tbl abu" id="cbMuat">Muat ulang</button>
      </div>
      <div class="pesan" id="cbPesan"></div>
    </div>`;

  $("cbSimpan").onclick = async () => {
    const data = {
      ...cfg,
      on: $("cbOn").value === "1",
      modePersen: true,
      recvPct: Number($("cbPct").value || 0),
      capPct: Number($("cbCap").value || 1),
      jpMin: Number($("cbMin").value || 0),
      bebasZonkMulai: Number($("cbZonk").value || 0),
    };
    try {
      await setBaru(rRefBaru(rtdbBaru, "pub/_cashbackCfg"), data);
      pesan("cbPesan", "Tersimpan. Cashback langsung berlaku di aplikasi.", "ok");
    } catch (e) {
      pesan("cbPesan", "Gagal menyimpan: " + (e.message || e), "salah");
    }
  };
  $("cbMuat").onclick = () => HAL.cashback();
};


/* ================= HALAMAN: Room Official ================= */
// Cari UID dari ID angka user (userIds/{id}) atau dari users.userId.
async function uidDariId(idAtauUid) {
  const t = String(idAtauUid || "").trim();
  if (!t) throw new Error("ID atau UID pemilik wajib diisi.");
  if (t.length > 20) return t; // sudah UID Firebase
  try {
    const d = await getDoc(doc(db, "userIds", t));
    if (d.exists() && d.data().uid) return d.data().uid;
  } catch (e) {}
  const q1 = await getDocs(query(collection(db, "users"), where("userId", "==", t), limit(1)));
  if (!q1.empty) return q1.docs[0].id;
  throw new Error("ID " + t + " tidak ditemukan. Cek lagi ID pemiliknya.");
}

HAL.roomofficial = async () => {
  const snap = await getDocs(query(collection(db, "rooms"), orderBy("createdAt", "desc"), limit(60)));
  const rows = snap.docs.map((d) => {
    const r = d.data() || {};
    const resmi = r.official === true;
    return `<tr>
      <td>${aman(r.name || "(tanpa nama)")}</td>
      <td><span class="lencana">${aman(r.roomNo || d.id.slice(0, 6))}</span></td>
      <td>${aman(r.ownerName || r.ownerUid || "-")}</td>
      <td><span class="lencana ${resmi ? "hijau" : ""}">${resmi ? "OFFICIAL" : "biasa"}</span></td>
      <td><button class="tbl kecil ${resmi ? "merah" : "biru"}" data-tanda="${aman(d.id)}" data-nilai="${resmi ? 0 : 1}">${resmi ? "Cabut tanda" : "Tandai official"}</button></td>
    </tr>`;
  }).join("") || '<tr><td colspan="5" class="kosong">Belum ada room</td></tr>';

  $("isi").innerHTML = `<h1>Room Official</h1>
    <div class="baris"><button class="tbl" id="buatRoom">+ Buat room official</button></div>
    <div class="kartu tbltabel"><table>
      <tr><th>Nama room</th><th>Nomor</th><th>Pemilik</th><th>Tanda</th><th>Aksi</th></tr>
      ${rows}
    </table></div>
    <div class="catatan">Room official tampil di daftar room aplikasi dengan lencana OFFICIAL, di daftar maupun di dalam room.</div>`;

  document.querySelectorAll("[data-tanda]").forEach((b) => {
    b.onclick = async () => {
      await updateDoc(doc(db, "rooms", b.dataset.tanda), { official: b.dataset.nilai === "1" });
      HAL.roomofficial();
    };
  });

  $("buatRoom").onclick = () => modal("Buat room official", `
    <label>Nama room</label><input id="roNama" placeholder="RAPS STAR OFFICIAL">
    <label>ID atau UID pemilik</label><input id="roPemilik" placeholder="10010227">
    <label>Jumlah mic</label><input id="roMic" type="number" value="8">
    <label>Pengumuman (opsional)</label><input id="roUmum" placeholder="Selamat datang di room resmi">
    <label>Nomor room (opsional)</label><input id="roNo" placeholder="0001">
    <div class="catatan">Room langsung dibuat dengan tanda OFFICIAL dan tanpa PIN.</div>`,
  async () => {
    const nama = $("roNama").value.trim();
    if (!nama) throw new Error("Nama room wajib diisi.");
    const uidPemilik = await uidDariId($("roPemilik").value);
    let namaPemilik = "";
    try {
      const u = await getDoc(doc(db, "users", uidPemilik));
      if (u.exists()) namaPemilik = u.data().name || "";
    } catch (e) {}
    const no = $("roNo").value.trim() || String(Math.floor(1000 + Math.random() * 9000));
    const ref = doc(collection(db, "rooms"));
    await setDoc(ref, {
      roomNo: no,
      name: nama,
      ownerUid: uidPemilik,
      ownerName: namaPemilik || "Official",
      announcement: $("roUmum").value.trim(),
      micCount: Number($("roMic").value || 8),
      lockHash: "",
      online: 0,
      lockedSeats: [],
      admins: [],
      pinned: true,
      pinnedAt: Date.now(),
      official: true,
      createdAt: Date.now(),
    });
    HAL.roomofficial();
  });
};

// pasangGiftAwal
